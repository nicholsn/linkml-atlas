// Run with node tests/focus.cjs [demo.html or acme.html].
// Exercise the projection source using the standalone viewer's sample data.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('../src/linkml_atlas/vendor/elk.bundled.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(root, 'demo.html'), 'utf8');
const code = fs.readFileSync(path.join(root, 'src/linkml_atlas/viewer/graph/graph.js'), 'utf8');
const graphs = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
const acme = graphs.find(g => g.instances.bundle === 'Acme Knowledge Bundle');
assert(acme, 'Expected the full Acme snapshot');
const {project} = vm.compileFunction(code + '\nreturn AtlasGraph;', ['ELK'])(ELK);
const lineage = ['dependsOn', 'derivedFrom'];
let count = 0;

function focus(graph, anchor, flow, hops, predicates, extra = {}) {
  const state = {mode: 'instances', anchor, flow, hops, predicates, ...extra};
  // A cycle must terminate even when the user requests every reachable hop.
  const view = hops === Infinity
    ? vm.runInNewContext('project(graph, state)', {project, graph, state}, {timeout: 2000})
    : project(graph, state);
  const nodes = new Set(view.nodes.map(n => n.id));
  assert(nodes.has(anchor), 'Missing anchor ' + anchor);
  assert.equal(nodes.size, view.nodes.length, 'Duplicate nodes');
  assert.equal(new Set(view.edges.map(e => e.id)).size, view.edges.length, 'Duplicate edges');
  for (const e of view.edges) {
    assert(nodes.has(e.source) && nodes.has(e.target), 'Dangling edge ' + e.id);
    if (!e.hierarchy && predicates) assert(predicates.includes(e.label), 'Unexpected ' + e.label);
  }
  count++;
  return view;
}

// Specify exact directed triples, even when the traversal goes backwards.
const base = 'https://acme.example/knowledge/';
const metric = base + 'metrics/weekly-active-users';
const computation = base + 'computations/weekly-active-users-count';
const table = base + 'tables/user-events';
const term = base + 'glossary/active-user';
const run = base + 'references/skills/run-on-bq';
const first = [
  [metric, 'dependsOn', computation],
  [metric, 'dependsOn', term],
  [metric, 'derivedFrom', table],
];
const second = [computation, 'derivedFrom', table];
function expectAcme(anchor, flow, hops, predicates, expected, extra) {
  const view = focus(acme, anchor, flow, hops, predicates, extra);
  const records = view.nodes.filter(n => !n.typeNode).map(n => n.id);
  const links = view.edges.filter(e => !e.hierarchy).map(e => [e.source, e.label, e.target]);
  const expectedIds = new Set([anchor, ...expected.flatMap(([a, , b]) => [a, b])]);
  assert.deepEqual(new Set(records), expectedIds);
  assert.deepEqual(links.sort(), expected.slice().sort());
  return view;
}

expectAcme(metric, 'out', 1, lineage, first);
// The extra edge at depth two connects nodes already present at depth one.
expectAcme(metric, 'out', 2, lineage, [...first, second]);
expectAcme(metric, 'out', Infinity, lineage, [...first, second], {inferred: true});
expectAcme(metric, 'out', 4, ['dependsOn'], first.slice(0, 2));
expectAcme(metric, 'out', 4, ['derivedFrom'], [first[2]]);
expectAcme(metric, 'in', 3, lineage, []);
expectAcme(table, 'in', 1, lineage, [first[2], second]);
expectAcme(table, 'in', 2, lineage, [first[2], second, first[0]]);
expectAcme(table, 'both', 2, lineage, [...first, second]);
expectAcme(table, 'out', Infinity, lineage, []);

// Layer switches must take effect before traversal. Type links are decoration.
const typed = expectAcme(metric, 'out', 3, lineage, [...first, second], {types: true, concepts: true});
assert.equal(typed.nodes.filter(n => n.typeNode).length, 4);
assert.equal(typed.edges.filter(e => e.hierarchy).length, 4);
expectAcme(table, 'out', 3, ['fields'], [], {concepts: true});
assert.equal(focus(acme, table, 'out', 3, ['fields']).edges.length, 4);
expectAcme(run, 'in', 1, ['relatedTo'], []);
const inferred = expectAcme(run, 'in', 1, ['relatedTo'], [[computation, 'relatedTo', run]], {inferred: true});
assert(inferred.edges[0].inferred);
expectAcme(run, 'out', 1, ['relatedTo'], [], {inferred: true});

// Schema filters also apply to inheritance and each expanded participant role.
const parent = focus(acme, 'Dataset', 'out', 1, ['is a'], {mode: 'schema'});
assert.deepEqual(parent.edges.map(e => e.target), ['Concept']);
const child = focus(acme, 'Dataset', 'in', 1, ['is a'], {mode: 'schema'});
assert.deepEqual(child.edges.map(e => e.source), ['Table']);
const self = focus(acme, 'Concept', 'both', Infinity, lineage, {mode: 'schema'});
assert.equal(self.nodes.length, 1);
assert.deepEqual(self.edges.map(e => e.label).sort(), lineage);
const owner = focus(acme, 'Concept', 'out', 2, ['relations'], {mode: 'schema', expand: true});
assert.deepEqual(owner.edges.map(e => [e.source, e.label, e.target]), [['Concept', 'relations', 'Relation']]);

// Deliberately put the links in non-topological order. A hidden shortcut
// must never shorten the requested path or unlock a disconnected component.
const graph = {
  classes: [{id: 'Thing'}], relationships: [],
  instances: {
    nodes: [...'ABCDEFGH'].map(id => ({id, classId: 'Thing', label: id})),
    edges: [
      ['island', 'G', 'dependsOn', 'H'],
      ['shortcut', 'A', 'other', 'D'],
      ['bridge', 'B', 'other', 'G'],
      ['de', 'D', 'derivedFrom', 'E'],
      ['cd', 'C', 'dependsOn', 'D'],
      ['ca', 'C', 'derivedFrom', 'A'],
      ['cb', 'C', 'dependsOn', 'B'],
      ['bc', 'B', 'derivedFrom', 'C'],
      ['bb', 'B', 'dependsOn', 'B'],
      ['ab1', 'A', 'dependsOn', 'B'],
      ['ab2', 'A', 'dependsOn', 'B'],
      ['fa', 'F', 'dependsOn', 'A'],
    ].map(([id, source, label, target]) => ({id, source, label, target})),
  },
};
function check(flow, hops, predicates, nodes, edges) {
  const view = focus(graph, 'A', flow, hops, predicates);
  assert.deepEqual(new Set(view.nodes.map(n => n.id)), new Set(nodes));
  assert.deepEqual(new Set(view.edges.map(e => e.id)), new Set(edges));
}
const ab = ['ab1', 'ab2'];
const two = [...ab, 'bb', 'bc'];
const three = [...two, 'ca', 'cb', 'cd'];
check('out', 1, lineage, 'AB', ab);
check('out', 2, lineage, 'ABC', two);
check('out', 3, lineage, 'ABCD', three);
check('out', 4, lineage, 'ABCDE', [...three, 'de']);
check('out', Infinity, lineage, 'ABCDE', [...three, 'de']);
check('in', 2, lineage, 'ABCF', ['ca', 'fa', 'bc']);
check('in', Infinity, lineage, 'ABCF', [...two, 'ca', 'cb', 'fa']);
check('both', Infinity, lineage, 'ABCDEF', [...three, 'de', 'fa']);
check('both', 1, null, 'ABCDF', [...ab, 'ca', 'fa', 'shortcut']);
check(undefined, 1, undefined, 'ABCDF', [...ab, 'ca', 'fa', 'shortcut']);
check('out', Infinity, [], 'A', []);
check('both', 5, ['notPresent'], 'A', []);
console.log(count + ' focus projections passed for Acme and the cyclic multigraph.');
