// Run with node tests/branch-layout.cjs. No DOM or external packages required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('../src/linkml_atlas/vendor/elk.bundled.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const [acme] = JSON.parse(read('dependencies.html').split('id="data">')[1].split('</script>')[0]);
const source = read('src/linkml_atlas/viewer/graph/graph.js') + '\n' + read('src/linkml_atlas/viewer/graph/branches.js');
const {project, layout, branchGroups, toggleBranch, growLayout} =
  vm.compileFunction(source + '\nreturn {...AtlasGraph,growLayout}', ['ELK'])(ELK);

const overlaps = (a,b) => Math.abs(a.x-b.x) < (a.w+b.w)/2 - .01 &&
                          Math.abs(a.y-b.y) < (a.h+b.h)/2 - .01;
function check(drawing, previous, stats) {
  // Copy the coordinates. An accidental in-place layout change must fail too.
  const positions = new Map(), boxes = [...drawing.nodes];
  for (const n of drawing.nodes) positions.set(n.id, [n.x,n.y,n.w,n.h]);
  for (const e of drawing.edges) {
    assert(drawing.map.has(e.source) && drawing.map.has(e.target), 'Dangling ' + e.id);
    assert(e.points.length >= 2);
    positions.set(e.id, [e.lx,e.ly, ...e.points.flatMap(p => [p.x,p.y])]);
    boxes.push({id:e.id, x:e.lx, y:e.ly, w:e.tag.w, h:e.tag.h});
    // Count each route once. Also check new boxes against older routes.
    if (!previous.has(e.id)) stats.routes++;
    const segments = e.points.slice(1).map((p,i) => {
      const q = e.points[i];
      assert(p.x === q.x || p.y === q.y, 'Diagonal segment on ' + e.id);
      return {x:(p.x+q.x)/2, y:(p.y+q.y)/2, w:Math.abs(p.x-q.x), h:Math.abs(p.y-q.y)};
    });
    for (const n of drawing.nodes) {
      if (n.id === e.source || n.id === e.target || (previous.has(e.id) && previous.has(n.id))) continue;
      assert(!segments.some(seg => overlaps(seg,n)), 'Route ' + e.id + ' crosses node ' + n.id);
    }
  }
  assert.equal(positions.size, boxes.length);
  for (const [id, coords] of previous) {
    assert.deepEqual(positions.get(id), coords, 'Moved or lost ' + id);
  }
  for (const [i, a] of boxes.entries()) {
    assert(positions.get(a.id).every(Number.isFinite) && a.w > 0 && a.h > 0, 'Invalid box ' + a.id);
    for (let j=0; j<i; j++) {
      if (overlaps(a, boxes[j])) assert.fail('Overlap between ' + a.id + ' and ' + boxes[j].id);
    }
  }
  return positions;
}

async function exercise(mode, roots, direction) {
  const stats = {edits:0, routes:0};
  for (const [index, root] of roots.entries()) {
    const s = {mode, anchor:root.id, hops:1, solo:true, direction, spacing:24, attrs:true, values:true};
    let view = project(acme,s), drawing = await layout(view,s);
    assert.equal(drawing.nodes.length,1);
    let previous = check(drawing,new Map(),stats);
    const {x,y} = drawing.nodes[0], cache = {};
    const viewport = {left:x-190, right:x+750, top:y-285, bottom:y+285};
    for (let step=0; step<45; step++) {
      // Vary the sequence deterministically from each possible starting point.
      const choices = view.nodes.flatMap(n => branchGroups(view,n.id).filter(g => !g.visible));
      if (!choices.length) break;
      const group = choices[((index+1)*(step+5)*191) % choices.length];
      try {
        toggleBranch(view,s,group);
        view = project(acme,s);
        drawing = growLayout(view,s,drawing,cache,viewport,e => e);
        assert.equal(drawing.nodes.length,view.nodes.length);
        assert.equal(drawing.edges.length,view.edges.length);
        previous = check(drawing,previous,stats);
        stats.edits++;
      } catch (err) {
        console.error({mode, anchor:root.id, step, flow:group.flow, label:group.label});
        throw err;
      }
    }
  }
  assert(stats.edits > 1000, 'Unexpectedly low branch coverage');
  console.log(mode + ' · ' + roots.length + ' roots · ' + stats.edits +
    ' expansions, no moved boxes, changed routes or overlaps. ' +
    stats.routes + ' routes checked, none cross unrelated node boxes.');
}

async function main() {
  await exercise('instances',acme.instances.nodes,'AUTO');
  await exercise('schema',acme.classes,'RIGHT');
}
main().catch(error => {console.error(error);process.exitCode=1});
