// Run with node tests/geometry.cjs [demo.html or demo IR.json].
// Tests the actual ELK and automatic neighborhood layouts before browser gestures.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('../src/linkml_atlas/vendor/elk.bundled.js');

const root = path.join(__dirname, '..');
const input = fs.readFileSync(process.argv[2] || path.join(root, 'demo.html'), 'utf8');
const data = input.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/);
const graphs = JSON.parse(data ? data[1] : input);
const film = graphs.find(g => g.classes.some(c => c.id === 'Movie'));
const lokf = graphs.find(g => g.classes.some(c => c.id === 'Dataset'));
assert(film && lokf, 'Generate the complete demo first with gen-atlas --demo');
assert.equal(lokf.version, '0.12.0');
assert.equal(lokf.baseline.version, '0.11.0');
const replacement = lokf.changes.find(c => c.id === 'Concept.superseded_by');
assert.equal(replacement?.kind, 'relationship');
assert.equal(replacement.status, 'added');
const code = fs.readFileSync(path.join(root, 'src/linkml_atlas/viewer/graph/graph.js'), 'utf8');
if (data) assert(input.includes(code), 'Regenerate the demo after modifying src/linkml_atlas/viewer/graph/graph.js');
// Keep the graph objects and bundled ELK in the same JavaScript realm.
const { project, layout } = vm.compileFunction(code + '\nreturn AtlasGraph;', ['ELK'])(ELK);
const epsilon = 0.01;

function overlaps(a, b) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 - epsilon
      && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - epsilon;
}
function onBoundary(rect, pt) {
  const dx = Math.abs(rect.x - pt.x) - rect.w / 2;
  const dy = Math.abs(rect.y - pt.y) - rect.h / 2;
  return Math.abs(Math.max(dx, dy)) < epsilon;
}
function checkGeometry({nodes, edges, map}) {
  assert.equal(map.size, nodes.length);
  assert.equal(new Set(edges.map(e => e.id)).size, edges.length, 'Duplicate edge identities');
  const boxes = [...nodes, ...edges.map(e => ({
    id: 'label ' + e.id, x: e.lx, y: e.ly, w: e.tag.w, h: e.tag.h,
  }))];
  for (const [i, box] of boxes.entries()) {
    assert([box.x, box.y, box.w, box.h].every(Number.isFinite), box.id);
    assert(box.w > 0 && box.h > 0, 'Invisible box ' + box.id);
    for (const other of boxes.slice(i + 1)) {
      assert(!overlaps(box, other), 'Overlap between ' + box.id + ' and ' + other.id);
    }
  }
  const routes = new Set();
  for (const e of edges) {
    assert(map.has(e.source) && map.has(e.target), 'Dangling endpoint ' + e.id);
    assert(e.tag.top && e.points.length >= 2, 'Incomplete route ' + e.id);
    assert(onBoundary(map.get(e.source), e.points[0]), 'Wrong source ' + e.id);
    assert(onBoundary(map.get(e.target), e.points.at(-1)), 'Wrong target ' + e.id);
    const signature = JSON.stringify(e.points.map(p => [p.x, p.y]));
    assert(!routes.has(signature), 'Coincident route ' + e.id);
    routes.add(signature);
    for (let i = 1; i < e.points.length; i++) {
      const a = e.points[i - 1], b = e.points[i];
      const w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
      assert([a.x, a.y, b.x, b.y].every(Number.isFinite), 'Invalid point on ' + e.id);
      assert(w < epsilon || h < epsilon, 'Non-orthogonal segment on ' + e.id);
      const segment = {x: (a.x + b.x)/2, y: (a.y + b.y)/2, w, h};
      for (const n of nodes) {
        if (n.id !== e.source && n.id !== e.target)
          assert(!overlaps(segment, n), e.id + ' crosses node ' + n.id);
      }
    }
  }
}

let count = 0;
async function run(dataset, options) {
  const s = {mode: 'schema', anchor: dataset.focus, hops: 0, attrs: true, values: true,
             direction: 'RIGHT', spacing: 48, ...options};
  const view = project(dataset, s);
  try {
    const geometry = await layout(view, s);
    assert.equal(geometry.nodes.length, view.nodes.length);
    assert.equal(geometry.edges.length, view.edges.length);
    assert(geometry.nodes.length, 'Unexpected empty view');
    if (!geometry.edges.length) {
      // Run on BigQuery has no direct concept links before resource inference.
      assert(s.concepts && !s.inferred && s.hops === 1 && geometry.nodes.length === 1 &&
        geometry.nodes[0].id === s.anchor && s.anchor.endsWith('/references/skills/run-on-bq'),
        'Unexpected isolated record');
    }
    checkGeometry(geometry);
    count++;
    return geometry;
  } catch (error) {
    console.error('Layout failure', s);
    throw error;
  }
}

// Exercise every one-hop anchor independently of the projection's own traversal.
async function checkAutoNeighborhoods() {
  const {nodes, edges, inferred} = lokf.instances;
  for (const concepts of [false, true]) {
    const available = new Set(nodes.filter(n => !concepts || n.concept || n.external).map(n => n.id));
    assert.equal(available.size, concepts ? 9 : 32);
    for (const includeInferred of [false, true]) {
      const links = (includeInferred ? [...edges, ...inferred] : edges)
        .filter(e => available.has(e.source) && available.has(e.target));
      for (const anchor of available) {
        const incident = links.filter(e => e.source === anchor || e.target === anchor);
        const expected = new Set([anchor, ...incident.flatMap(e => [e.source, e.target])]);
        for (const spacing of [24, 48, 80]) {
          const s = {mode: 'instances', direction: 'AUTO', hops: 1, anchor, spacing,
                     concepts, inferred: includeInferred};
          const view = await run(lokf, s);
          assert.deepEqual(new Set(view.map.keys()), expected);
          assert.deepEqual(new Set(view.edges.map(e => e.id)), new Set(incident.map(e => e.id)));
          const ports = new Set();
          for (const edge of view.edges) {
            // Shared ports can obscure inverse arrows even when the routes differ.
            for (const [id, p] of [[edge.source, edge.points[0]], [edge.target, edge.points.at(-1)]]) {
              const n = view.map.get(id);
              const dx = Math.abs(p.x - n.x), dy = Math.abs(p.y - n.y);
              assert(Math.abs(dx - n.w / 2) < epsilon && dy < n.h / 2, 'Port outside side of ' + id);
              const key = JSON.stringify([id, p.x.toFixed(2), p.y.toFixed(2)]);
              assert(!ports.has(key), 'Shared port on ' + edge.id);
              ports.add(key);
            }
            // Each entire label must fit on its own final horizontal track.
            const points = edge.source === anchor ? edge.points : [...edge.points].reverse();
            const a = points.at(-2), b = points.at(-1);
            assert(Math.abs(a.y - edge.ly) < epsilon && Math.abs(b.y - edge.ly) < epsilon);
            assert(edge.lx - edge.tag.w / 2 >= Math.min(a.x, b.x) - epsilon &&
                   edge.lx + edge.tag.w / 2 <= Math.max(a.x, b.x) + epsilon,
                   'Label outside track on ' + edge.id);
          }
        }
      }
    }
  }
}

async function checkAcme(settings) {
  const metric = 'https://acme.example/knowledge/metrics/weekly-active-users';
  const table = 'https://acme.example/knowledge/tables/user-events';
  const term = 'https://acme.example/knowledge/glossary/active-user';
  const external = 'https://wiki.acme.example/rfc/metric-defs';
  const size = graph => [graph.nodes.length, graph.edges.length];
  const ids = items => new Set(items.map(item => item.id));
  for (const concepts of [false, true]) {
    const options = {...settings, mode: 'instances', anchor: null, concepts};
    const all = await run(lokf, options);
    assert.deepEqual(size(all), concepts ? [9, 13] : [32, 43]);
    assert.equal(all.nodes.filter(n => n.concept).length, 8);
    assert.deepEqual(all.nodes.filter(n => n.external).map(n => n.id), [external]);
    assert(all.edges.some(e => e.source === term && e.target === external && e.label === 'definedBy'));
    assert.equal(all.edges.filter(e => e.label === 'fields').length, concepts ? 0 : 4);
    const part = all.edges.find(e => e.label === 'hasPart');
    assert.equal(part.target, table);
    assert(!part.tag.sub, 'Acme hasPart is a direct reference');
    assert(all.edges.some(e => e.source === table && e.target === part.source && e.label === 'isPartOf'));

    // Adding type links or inferred links must preserve every original record and edge.
    const typed = await run(lokf, {...options, types: true});
    assert.deepEqual(ids(typed.nodes.filter(n => n.record)), ids(all.nodes));
    assert.deepEqual(ids(typed.edges.filter(e => !e.hierarchy)), ids(all.edges));
    assert(typed.nodes.some(n => n.typeNode && n.classId === 'Metric'));
    const inferred = await run(lokf, {...options, inferred: true});
    assert.deepEqual(ids(inferred.nodes), ids(all.nodes));
    assert.equal(inferred.edges.length, all.edges.length + 10);
    const authored = ids(all.edges);
    const extra = inferred.edges.filter(e => !authored.has(e.id));
    assert.equal(extra.length, 10);
    assert(extra.every(e => e.label === 'relatedTo'));

    for (const [anchor, one, two] of [
      [metric, concepts ? [6, 7] : [15, 16], concepts ? [8, 13] : [32, 43]],
      [table, concepts ? [5, 5] : [10, 10], concepts ? [7, 12] : [28, 39]],
    ]) {
      const near = await run(lokf, {...options, anchor, hops: 1});
      const far = await run(lokf, {...options, anchor, hops: 2});
      assert.deepEqual(size(near), one);
      assert.deepEqual(size(far), two);
      assert(near.edges.every(e => e.source === anchor || e.target === anchor));
      assert(near.nodes.every(n => far.map.has(n.id)));
      assert(far.nodes.every(n => all.map.has(n.id)));
      assert(near.edges.some(e => e.source === metric && e.target === table && e.label === 'derivedFrom'));
      if (anchor === metric) {
        const parallel = near.edges.filter(e => e.source === metric && e.target === term);
        assert.deepEqual(parallel.map(e => e.label).sort(), ['dependsOn', 'measures']);
      }
    }
  }
}

async function main() {
  await checkAutoNeighborhoods();
  await checkAcme({direction: 'AUTO', spacing: 24});
  for (const direction of ['RIGHT', 'DOWN']) {
    for (const spacing of [24, 48, 80]) {
      const settings = {direction, spacing};
      for (const g of [film, lokf]) {
        const near = await run(g, {...settings, hops: 1});
        const far = await run(g, {...settings, hops: 2});
        const all = await run(g, settings);
        assert(near.map.has(g.focus) && far.nodes.length > near.nodes.length);
        assert(near.nodes.every(n => far.map.has(n.id)));
        assert(far.nodes.every(n => all.map.has(n.id)));
        if (g === lokf) {
          assert(near.map.has('Concept') && near.map.has('Table'));
          assert(all.edges.some(e => e.source === e.target), 'LOKF self-loop disappeared');
        } else {
          assert(near.map.has('CreativeWork') && near.map.has('Person'));
          assert(!all.map.has('ActedIn') && all.edges.some(e => e.id === 'ActedIn'));
        }
      }
      for (const hops of [0, 1, 2]) {
        const expanded = await run(film, {...settings, expand: true, hops});
        assert(expanded.map.has('ActedIn') && expanded.map.has('LocationUse'));
      }
      const diff = await run(film, {...settings, mode: 'compare'});
      for(const g of [film, lokf]){
        const focused = await run(g, {...settings, mode:'compare', changesOnly:true, anchor:null});
        assert(focused.edges.every(e=>e.change||e.hierarchy));
        assert(g.changes.every(c=>focused.map.has(c.owner)));
        if(g===lokf)assert.equal(focused.nodes.length,8);
      }
      assert.equal(diff.map.get('Award').change, 'removed');
      assert.equal(diff.map.get('Screening').change, 'added');
      const lokfDiff = await run(lokf, {...settings, mode: 'compare'});
      await checkAcme(settings);
      assert.equal(lokfDiff.edges.find(e => e.id === replacement.id)?.change, 'added');
      for (const [owner, name] of [['KnowledgeBundle', 'license'], ['Parameter', 'type'], ['Verification', 'at']]) {
        const field = lokfDiff.map.get(owner).lines.find(a => a.name === name);
        assert.equal(field?.change, 'changed', 'Missing visible change to ' + owner + '.' + name);
      }
      const review = await run(lokf, {...settings, mode: 'compare', anchor: 'Concept',
                                      hops: 1, review: replacement});
      assert.deepEqual(review.nodes.map(n => n.id), ['Concept']);
      assert.deepEqual(review.edges.map(e => e.id), [replacement.id]);
      const loop = review.edges[0];
      assert.equal(loop.source, 'Concept');
      assert.equal(loop.target, 'Concept');
      assert.equal(loop.change, 'added');
      assert.match(loop.tag.top, /superseded_by\s+0\.\.1/);
      assert(loop.points.length >= 4, 'Missing bends on the focused self-link');
      for (const types of [false, true]) {
        const options = {...settings, mode: 'instances', anchor: 'person:mara', types};
        const records = await run(film, options);
        const hidden = await run(film, {...options, values: false});
        assert.equal(records.nodes.filter(n => n.typeNode).length > 0, types);
        assert.deepEqual(records.edges.map(e => e.id), hidden.edges.map(e => e.id));
        assert(hidden.edges.every(e => !e.tag.sub && !e.tag.extra));
        const credits = records.edges.filter(e => e.source === 'person:mara' &&
            e.target === 'movie:after-rain' && e.relationshipId === 'ActedIn');
        assert.equal(credits.length, 2);
        for (const [role, order] of [['Narrator', 4], ['The Cartographer', 1]]) {
          const credit = credits.find(e => e.tag.sub.includes(role));
          assert(credit, 'Missing role ' + role);
          assert.equal(credit.tag.extra, 'billing_order · ' + order);
          assert(credit.tag.h >= 60, 'Both property values need space on ' + role);
        }
        assert(records.edges.some(e => e.tag.top === 'filmed_in'));
        assert.equal(records.edges.filter(e => e.source === 'screening:premiere' && !e.hierarchy).length, 3);
      }
    }
  }
  const first = await run(film, {hops: 1});
  await run(lokf, {attrs: false});
  const repeat = await run(film, {hops: 1});
  assert.deepEqual(first.nodes.map(n => [n.id, n.x, n.y]), repeat.nodes.map(n => [n.id, n.x, n.y]));
  assert.deepEqual(first.edges.map(e => e.points), repeat.edges.map(e => e.points));
  // Crowded cast, including a second distinct credit for each performer.
  const movie = film.instances.nodes.find(n=>n.classId==='Movie');
  const performer = film.instances.nodes.find(n=>n.classId==='Person');
  const credit = film.instances.edges.find(e=>e.relationshipId==='ActedIn');
  const instances = {nodes:[movie],edges:[]};
  for(let i=0;i<32;i++){
    const id='person:'+i;
    instances.nodes.push({...performer,id,label:'Performer '+i});
    for(const role of ['Lead','Narrator'])instances.edges.push({
      ...credit, id:id+'.'+role, source:id, properties:{role, billing_order:i+1}
    });
  }
  for(const direction of ['RIGHT','DOWN']){
    const dense=await run({...film,instances},{mode:'instances',hops:1,anchor:movie.id,direction,spacing:24});
    assert.equal(dense.nodes.length,33);
    assert.equal(dense.edges.length,64);
  }
  console.log(count + ' layouts passed for the film archive and LOKF (ELK and automatic neighborhoods).');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
