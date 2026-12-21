// Run with node tests/branches.cjs [demo.html or acme.html].
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(root, 'demo.html'), 'utf8');
const graphs = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
const acme = graphs.find(g => g.instances.bundle === 'Acme Knowledge Bundle');
const source = fs.readFileSync(path.join(root, 'src/linkml_atlas/viewer/graph/graph.js'), 'utf8');
const {project, branchGroups, toggleBranch} =
  vm.compileFunction(source + '\nreturn AtlasGraph;', ['ELK'])(require('../src/linkml_atlas/vendor/elk.bundled.js'));
const metric = 'https://acme.example/knowledge/metrics/weekly-active-users';
const table = 'https://acme.example/knowledge/tables/user-events';
const computation = 'https://acme.example/knowledge/computations/weekly-active-users-count';
const ids = rows => new Set(rows.map(x => x.id));
let count = 0;

function explore(graph, state) {
  const base = project(graph, state);
  function current() {
    const v = project(graph, state);
    const nodes = ids(v.nodes);
    assert.equal(nodes.size, v.nodes.length);
    assert.equal(ids(v.edges).size, v.edges.length);
    assert.deepEqual(v.baseIds, base.baseIds);
    assert.deepEqual(v.dist, base.dist);
    assert.equal(v.branched, !!state.branches?.size);
    for (const e of v.edges) {
      assert(nodes.has(e.source) && nodes.has(e.target));
      if (v.branched && (state.mode === 'schema' || e.record)) {
        assert(v.branchDepth.get(e.id) >= 1);
      }
    }
    count++;
    return v;
  }
  function toggle(id, flow, label, before, total) {
    const view = project(graph, state);
    assert(ids(view.nodes).has(id));
    const group = branchGroups(view, id).find(g => g.flow === flow && g.label === label);
    assert(group, [id, flow, label].join(' '));
    assert.equal(group.visible, before);
    assert.equal(group.edges.length, total);
    toggleBranch(view, state, group);
    return current();
  }
  return {base, current, toggle};
}

// Build the two paths to User Events manually. Adding a partially visible
// incoming group should connect two existing nodes without duplicating them.
{
  const s = {mode:'instances', anchor:metric, hops:1, solo:true};
  const {base, toggle, current} = explore(acme, s);
  assert.equal(base.restricted, false);
  assert.equal(base.baseIds.size, 0);
  assert.deepEqual(ids(base.nodes), new Set([metric]));
  assert.equal(toggle(metric, 'out', 'dependsOn', 0, 2).nodes.length, 3);
  const two = toggle(computation, 'out', 'derivedFrom', 0, 1);
  const viaCount = two.edges.find(e => e.source === computation);
  assert.equal(two.branchDepth.get(viaCount.id), 2);
  const direct = toggle(table, 'in', 'derivedFrom', 1, 2);
  assert.equal(direct.nodes.length, 4);
  assert.equal(direct.edges.length, 4);
  // This edge was opened from the table, two hops away from the metric.
  assert.equal(direct.branchDepth.get(direct.edges.find(e => e.source === metric && e.target === table).id), 3);
  toggle(metric, 'out', 'derivedFrom', 1, 1);
  const fromRoot = toggle(metric, 'out', 'derivedFrom', 0, 1);
  assert.equal(fromRoot.branchDepth.get(fromRoot.edges.find(e => e.source === metric && e.target === table).id), 1);
  assert.equal(toggle(table, 'out', 'fields', 0, 4).nodes.length, 8);
  assert.equal(toggle(computation, 'out', 'derivedFrom', 1, 1).nodes.length, 8);
  assert.equal(toggle(metric, 'out', 'derivedFrom', 1, 1).nodes.length, 3);
  assert.equal(toggle(metric, 'out', 'derivedFrom', 0, 1).nodes.length, 8);
  s.branches.clear();
  assert.deepEqual(current(), base);
}

// A local expansion can explicitly add one relationship beyond the default
// filters. The initial graph, filters and inferred-link layer stay independent.
{
  const s = {mode:'instances', anchor:metric, flow:'out', predicates:['dependsOn'], hops:2, types:true};
  const {base, toggle} = explore(acme, s);
  assert.equal(base.baseIds.size, 2);
  assert.equal(base.edges.filter(e => e.hierarchy).length, 3);
  assert(!branchGroups(base, metric).some(g => g.label === 'instance of'));
  const v = toggle(computation, 'out', 'derivedFrom', 0, 1);
  assert.equal(v.edges.filter(e => e.hierarchy).length, 4);
  assert.deepEqual(s.predicates, ['dependsOn']);
  assert.deepEqual(toggle(computation, 'out', 'derivedFrom', 1, 1), base);
  assert.equal(toggle(metric, 'out', 'dependsOn', 2, 2).nodes.length, 2);
  assert.deepEqual(toggle(metric, 'out', 'dependsOn', 0, 2), base);
  const concepts = project(acme, {...s, anchor:table, concepts:true});
  assert(!branchGroups(concepts, table).some(g => g.label === 'fields'));
}

// Class inheritance keeps its source orientation even when expanded in reverse.
{
  const s = {mode:'schema', anchor:'Dataset', hops:1, solo:true};
  const {toggle} = explore(acme, s);
  const child = toggle('Dataset', 'in', 'is a', 0, 1);
  assert.equal(child.edges[0].source, 'Table');
  const parent = toggle('Dataset', 'out', 'is a', 0, 1);
  assert.deepEqual(ids(parent.nodes), new Set(['Dataset', 'Table', 'Concept']));
  assert.deepEqual(toggle('Dataset', 'out', 'is a', 1, 1), child);
}

// Two parallel edges, a self-loop, a cycle and two separate components.
const small = {
  classes:[{id:'Thing'}], relationships:[],
  instances:{
    nodes:[...'ABCDEFGH'].map(id => ({id, label:id, classId:'Thing'})),
    edges:[
      ['AB1','A','B'], ['AB2','A','B'], ['BC','B','C'], ['CD','C','D'],
      ['DB','D','B'], ['BB','B','B'], ['EA','E','A'], ['FG','F','G'],
    ].map(([id, source, target]) => ({id, source, target, label:'uses'})),
  },
};
{
  const {toggle} = explore(small, {mode:'instances', anchor:'A', hops:1, solo:true});
  const out = toggle('A', 'out', 'uses', 0, 2);
  assert.deepEqual(ids(out.edges), new Set(['AB1','AB2']));
  assert.equal(toggle('A', 'in', 'uses', 0, 1).edges.length, 3);
  const self = toggle('B', 'out', 'uses', 0, 2);
  assert.equal(branchGroups(self, 'B').find(g => g.flow === 'in').visible, 3);
  assert.equal(toggle('C', 'out', 'uses', 0, 1).edges.length, 6);
  const cycle = toggle('D', 'out', 'uses', 0, 1);
  assert.deepEqual(ids(toggle('A', 'out', 'uses', 2, 2).nodes), new Set(['A', 'E']));
  assert.deepEqual(toggle('A', 'out', 'uses', 0, 2), cycle);
}
{
  const {base, toggle} = explore(small, {mode:'instances', hops:0, branchRoot:'B'});
  const cut = toggle('A', 'out', 'uses', 2, 2);
  assert.deepEqual(ids(cut.nodes), new Set('BCDFGH'));
  assert.deepEqual(ids(cut.edges), new Set(['BC','CD','DB','BB','FG']));
  // Reopen from the remaining endpoint. This group includes two hidden
  // parallel edges plus two visible edges, including the self-loop.
  assert.deepEqual(toggle('B', 'in', 'uses', 2, 4), base);
}

// Shared dependencies survive the loss of a parent. A path ending at D
// cannot be traversed backward to bring back a parent without a manual edit.
const diamond = {
  ...small, instances:{
    nodes:small.instances.nodes.slice(0, 4),
    edges:[['A','left','B'],['A','right','C'],['B','uses','D'],['C','uses','D']]
      .map(([source,label,target]) => ({id:source+target,source,label,target})),
  },
};
for (const solo of [true, false]) {
  const s = {mode:'instances', anchor:'A', hops:solo ? 1 : 2, solo, flow:solo ? 'both' : 'out'};
  const {toggle} = explore(diamond, s);
  if (solo) {
    toggle('A', 'out', 'left', 0, 1);
    toggle('B', 'out', 'uses', 0, 1);
    toggle('A', 'out', 'right', 0, 1);
    toggle('C', 'out', 'uses', 0, 1);
  }
  const cut = toggle('A', 'out', 'left', 1, 1);
  assert.deepEqual(ids(cut.nodes), new Set('ACD'));
  assert.deepEqual(ids(cut.edges), new Set(['AC','CD']));
  assert.equal(cut.branchDepth.get('CD'), 2);
  const reopen = toggle('D', 'in', 'uses', 1, 2);
  assert.deepEqual(ids(reopen.nodes), new Set('ABCD'));
  assert.equal(reopen.branchDepth.get('BD'), 3);
  assert.equal(reopen.branchDepth.get('CD'), 2);
  assert.deepEqual(ids(toggle('A', 'out', 'right', 1, 1).nodes), new Set('A'));
}
{
  const s = {mode:'instances', anchor:'D', hops:2, flow:'in'};
  const {toggle} = explore(diamond, s);
  // The two parents form one group from D. Hide just BD from its other end.
  const cut = toggle('B', 'out', 'uses', 1, 1);
  assert.deepEqual(ids(cut.nodes), new Set('ACD'));
  assert.equal(cut.branchDepth.get('AC'), 2);
  const back = toggle('A', 'out', 'left', 0, 1);
  assert.equal(back.branchDepth.get('AB'), 3);
}
console.log(count + ' branch projections passed for Acme, schema inheritance and a cyclic multigraph.');
