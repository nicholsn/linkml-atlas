// Run with node tests/network-geometry.cjs after generating demo.html.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const graphs = JSON.parse(read('demo.html').split('id="data">')[1].split('</script>')[0]);
const film = graphs.find(g => g.classes.some(c => c.id === 'Movie'));
const acme = graphs.find(g => g.classes.some(c => c.id === 'Dataset'));
assert(film && acme, 'Generate both demo datasets with gen-atlas --demo');
const files = [
  'src/linkml_atlas/vendor/cytoscape.bundled.js', 'src/linkml_atlas/viewer/graph/force.js', 'src/linkml_atlas/viewer/graph/network.js',
  'src/linkml_atlas/viewer/graph/graph.js', 'src/linkml_atlas/viewer/graph/branches.js', 'src/linkml_atlas/viewer/sharing/subgraph.js'
];
const source = files.map(read).join('\n;\n');
const {project, layout, prepare, frames, liveRoutes} = vm.compileFunction(
  source + '\nreturn {...AtlasGraph, ...AtlasSubgraph, frames:AtlasNetwork.frames, liveRoutes:AtlasNetwork.routes};', ['ELK']
)(require('../src/linkml_atlas/vendor/elk.bundled.js'));

const epsilon = .01;
const metric = 'https://acme.example/knowledge/metrics/weekly-active-users';
const directions = ['FCOSE', 'COSE', 'TYPES', 'COMMUNITIES', 'RADIAL'];
const centers = drawing => drawing.nodes.map(n => [n.id, n.x, n.y]);
const routes = drawing => drawing.edges.map(e => [e.id, e.lx, e.ly, e.points]);
let count = 0;

function boundary(node, point) {
  return Math.abs(Math.max(Math.abs(point.x - node.x) - node.w / 2,
                           Math.abs(point.y - node.y) - node.h / 2)) < epsilon;
}

// For diagonal routes test all three separating axes: horizontal, vertical,
// and the segment normal. Touching the edge of a card is allowed.
function crosses(a, b, box) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const x = box.x - (a.x + b.x) / 2, y = box.y - (a.y + b.y) / 2;
  const w = box.w / 2 - epsilon, h = box.h / 2 - epsilon;
  return Math.abs(x) < w + Math.abs(dx) / 2 && Math.abs(y) < h + Math.abs(dy) / 2 &&
         Math.abs(x * dy - y * dx) < w * Math.abs(dy) + h * Math.abs(dx);
}

function check(view, drawing) {
  const {nodes, edges, map} = drawing;
  assert.equal(nodes.length, view.nodes.length);
  assert.equal(edges.length, view.edges.length);
  assert.deepEqual(new Set(map.keys()), new Set(view.nodes.map(n => n.id)));
  const links = list => new Map(list.map(e => [e.id, [e.source, e.target]]));
  assert.deepEqual(links(edges), links(view.edges));
  const boxes = [...nodes];
  for (const {label, header} of frames(drawing)) boxes.push({...header, id:'header ' + label});
  const badges = edges.map(e => ({
    id:'badge ' + e.id, x:e.lx, y:e.ly, w:e.tag.w, h:e.tag.h,
  }));
  boxes.push(...badges);
  for (const n of nodes) {
    assert.equal(map.get(n.id), n);
    assert.deepEqual([n.x0, n.y0], [n.x, n.y], 'Missing initial position for ' + n.id);
  }
  const seen = new Set();
  for (const [index, e] of edges.entries()) {
    assert(e.tag.top && e.points.length >= 2, 'Missing route or label for ' + e.id);
    assert(e.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), e.id);
    const source = map.get(e.source), target = map.get(e.target), badge = badges[index];
    assert(boundary(source, e.points[0]), 'Detached source ' + e.id);
    assert(boundary(target, e.points.at(-1)), 'Detached target ' + e.id);
    const ends = e.points.slice(1);
    const hits = box => ends.some((p, i) => crosses(e.points[i], p, box));
    assert(hits(badge), 'Detached badge ' + e.id);
    for (const box of boxes) {
      if (box !== source && box !== target && box !== badge && hits(box))
        assert.fail(e.id + ' crosses ' + box.id);
    }
    const route = e.points.map(p => [p.x, p.y]);
    assert(!seen.has(JSON.stringify(route)), 'Coincident route ' + e.id);
    seen.add(JSON.stringify(route));
    seen.add(JSON.stringify(route.reverse()));
    if (e.source === e.target) assert(e.points.length >= 4, 'Collapsed self-link ' + e.id);
  }
  for (const [i, a] of boxes.entries()) {
    assert([a.x, a.y, a.w, a.h].every(Number.isFinite) && a.w > 0 && a.h > 0, a.id);
    for (let j = 0; j < i; j++) {
      const b = boxes[j];
      if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - epsilon &&
          Math.abs(a.y - b.y) < (a.h + b.h) / 2 - epsilon)
        assert.fail('Overlap between ' + a.id + ' and ' + b.id);
    }
  }
  count++;
}

async function exercise(direction) {
  async function run(graph, options, share = false) {
    const s = {mode:'schema', anchor:null, hops:0, attrs:true, values:true,
               direction, spacing:24, branches:new Map(), ...options};
    try {
      const view = project(graph, s);
      const drawing = await layout(view, s);
      assert(view.nodes.length, 'Unexpected empty view');
      check(view, drawing);
      if (share) {
        // Shared graphs have remapped IDs, pre-sized cards and no raw schema.
        const shared = prepare(graph, {s, placed:drawing, camera:{x:0,y:0,k:1,w:900,h:600}});
        const copy = await run(shared.graph, shared.model.s);
        assert.equal(copy.nodes.length, drawing.nodes.length);
        assert.equal(copy.edges.length, drawing.edges.length);
      }
      return drawing;
    } catch (error) {
      console.error({direction, dataset:graph.focus || 'shared', options});
      throw error;
    }
  }

  const records = {mode:'instances'};
  const overview = await run(acme, records);
  assert.deepEqual([overview.nodes.length, overview.edges.length], [32, 43]);
  await run(acme, {...records, types:true, inferred:true, spacing:80}, true);
  const focus = {...records, anchor:metric, hops:1};
  const solo = await run(acme, {...focus, solo:true});
  assert.deepEqual(solo.nodes.map(n => n.id), [metric]);
  const nearby = await run(acme, focus);
  assert.deepEqual([nearby.nodes.length, nearby.edges.length], [15, 16]);
  if (direction === 'RADIAL') {
    // Every other record is one hop away. The metric is the unique hub.
    const hub = nearby.map.get(metric);
    const ring = nearby.nodes.filter(n => n !== hub);
    for (const axis of ['x', 'y']) {
      const mean = ring.reduce((sum, n) => sum + n[axis], 0) / ring.length;
      assert(Math.abs(hub[axis] - mean) < epsilon, 'Hub is off-center on ' + axis);
    }
  }
  const lineage = await run(acme, {...focus, hops:Infinity, flow:'out',
                                  predicates:['dependsOn', 'derivedFrom']}, true);
  assert.deepEqual([lineage.nodes.length, lineage.edges.length], [4, 4]);
  const broad = await run(acme, {...focus, hops:2, inferred:true, spacing:48});
  assert.deepEqual([broad.nodes.length, broad.edges.length], [32, 53]);

  const schema = await run(acme, {attrs:true});
  assert(schema.edges.some(e => e.source === e.target));
  // Changes include the five revised patterns on by, plus one self-link.
  const changes = await run(acme, {mode:'compare', changesOnly:true}, true);
  assert.deepEqual([changes.nodes.length, changes.edges.length], [8, 1]);
  const review = acme.changes.find(c => c.id === 'Concept.superseded_by');
  const loop = await run(acme, {mode:'compare', anchor:'Concept', hops:1, review});
  assert.deepEqual(loop.edges.map(e => e.id), [review.id]);
  assert.equal(loop.nodes.length, 1);
  loop.nodes[0].x+=32;
  const translated=liveRoutes(loop)(loop.edges[0]);
  assert.deepEqual(translated.points,loop.edges[0].points.map(({x,y})=>({x:x+32,y})));
  assert.equal(translated.lx,loop.edges[0].lx+32);

  await run(film, {expand:true}, true);
  await run(film, {mode:'compare', spacing:48}, true);
  const cast = await run(film, records, true);
  const credits = cast.edges.filter(e => e.source === 'person:mara' &&
    e.target === 'movie:after-rain' && e.relationshipId === 'ActedIn');
  assert.equal(credits.length, 2);
  assert(credits.every(e => e.tag.sub && e.tag.extra && e.tag.h >= 60));
  // Sharing can leave a set of cards without any relationships.
  await run({...film, instances:{nodes:film.instances.nodes, edges:[]}}, records);

  // Exercise a second time after other graphs to catch leaked random state.
  const repeat = await run(acme, records);
  assert.deepEqual(centers(repeat), centers(overview), 'Unstable node positions for ' + direction);
  assert.deepEqual(routes(repeat), routes(overview), 'Unstable routes for ' + direction);
  return JSON.stringify(centers(overview));
}

async function dragCredits(){
  const s={mode:'instances',anchor:'person:mara',hops:1,direction:'AUTO',
    predicates:['ActedIn'],flow:'both',values:true,spacing:24};
  const drawing=await layout(project(film,s),s);
  const actor=drawing.map.get(s.anchor),movie=drawing.map.get('movie:after-rain');
  const original=structuredClone(routes(drawing));
  assert.equal(drawing.edges.length,2);
  let corner=false;
  function onRecord(n,p){
    // Distance from the inset rectangle to its rounded outer boundary.
    const u=Math.max(0,Math.abs(n.x-p.x)-n.w/2+12);
    const v=Math.max(0,Math.abs(n.y-p.y)-n.h/2+12);
    assert(Math.abs(Math.hypot(u,v)-12)<epsilon,'Detached port on '+n.id);
    if(u>epsilon&&v>epsilon)corner=true;
  }
  for(const [x,y] of [[-400,0],[0,440],[425,100],[0,-440],[400,0]]){
    movie.x=x;movie.y=y;
    const path=liveRoutes(drawing),pair=drawing.edges.map(path);
    assert.notDeepEqual(pair[0].points,pair[1].points);
    for(const [i,{points,lx,ly}] of pair.entries()){
      onRecord(actor,points[0]);onRecord(movie,points.at(-1));
      // The tip and tail must switch sides after crossing the other record.
      if(!y){
        assert.equal(Math.sign(points[0].x-actor.x),Math.sign(x));
        assert.equal(Math.sign(points.at(-1).x-movie.x),-Math.sign(x));
      }
      const badge={x:lx,y:ly,...drawing.edges[i].tag},other=pair[1-i].points;
      assert(points.some(p=>p.x===lx&&p.y===ly));
      assert(!other.slice(1).some((p,j)=>crosses(other[j],p,badge)),'Route crossed the parallel credit');
    }
  }
  assert(corner,'Expected a port on the rounded corner');
  assert.deepEqual(routes(drawing),original,'Dragging overwrote the original layout');
}

async function main() {
  await dragCredits();
  const variants = new Set();
  for (const direction of directions) variants.add(await exercise(direction));
  assert.equal(variants.size, directions.length, 'Two network layouts gave identical Acme positions');
  console.log(count + ' network layouts passed across ' + directions.join(', ') + '.');
}
main().catch(error => {console.error(error); process.exitCode = 1;});
