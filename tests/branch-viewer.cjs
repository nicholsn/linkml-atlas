// Run with node tests/branch-viewer.cjs after building dependencies.html.
// Exercise the standalone viewer, including its real SVG layout and gestures.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const errors = [], consoleProxy = new VirtualConsole();
for (const name of ['jsdomError', 'error']) consoleProxy.on(name, err => errors.push(err));
const page = fs.readFileSync(path.join(__dirname, '..', 'dependencies.html'), 'utf8');
const dom = new JSDOM(page, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://atlas.invalid/',
  virtualConsole: consoleProxy, beforeParse(w) {
    for (const [prop, size] of [['clientWidth', 940], ['clientHeight', 570]]) {
      Object.defineProperty(w.HTMLElement.prototype, prop, {
        get() {return this.id === 'surface' ? size : 0}
      });
    }
    w.SVGElement.prototype.setPointerCapture = () => {};
  }
});
const w = dom.window, d = w.document;
const $ = id => d.getElementById(id);
const list = css => [...d.querySelectorAll(css)];
const diagram = $('diagram');
const {instances, initialRecord: metric} = JSON.parse($('data').textContent)[0];
const labels = new Map(instances.nodes.map(n => [n.id, n.label]));
const links = (source, label) => instances.edges.filter(e => e.source === source && e.label === label);
const dependencies = links(metric, 'dependsOn');
const direct = links(metric, 'derivedFrom')[0], table = direct.target;
const viaCount = instances.edges.find(e => e.label === 'derivedFrom' && e.target === table && e.source !== metric);
const computation = viaCount.source;
const fields = links(table, 'fields');
const all = [...dependencies, viaCount, direct];
assert.equal(dependencies.length, 2);
assert.equal(fields.length, 4);

function control(el) {
  assert(el && !el.disabled && !el.closest('[hidden]'), 'Expected an available branch control');
  el.click();
}
function pick(id) {
  const g = list('#map [data-node]').find(n => n.dataset.node === id);
  assert(g, 'Missing node ' + labels.get(id));
  g.dispatchEvent(new w.MouseEvent('click', {bubbles:true}));
  selection(id);
}
function selection(id) {
  assert.equal(d.querySelector('#inspector h1').textContent, labels.get(id));
  assert($('branchPanel') && !$('branchPanel').closest('[hidden]'));
}
function snapshot() {
  const pose = new Map(), boxes = [];
  for (const g of list('#map [data-node], #map [data-edge][transform]')) {
    const id = g.dataset.node || g.dataset.edge;
    assert(!pose.has(id), 'Duplicate node or label ' + id);
    const transform = g.getAttribute('transform');
    pose.set(id, transform);
    const [x,y] = transform.slice(10,-1).split(/[ ,]+/).map(Number);
    const rect = g.querySelector(g.dataset.node ? 'rect.shape' : 'rect.edgebox');
    const width = Number(rect.getAttribute('width')), height = Number(rect.getAttribute('height'));
    assert(Number.isFinite(x+y) && width > 0 && height > 0, 'Invalid geometry for ' + id);
    for (const b of boxes) assert(Math.abs(x-b.x) >= (width+b.width)/2 ||
      Math.abs(y-b.y) >= (height+b.height)/2, 'Overlapping boxes for ' + id + ' and ' + b.id);
    boxes.push({id, x, y, width, height});
  }
  return {camera:$('map').getAttribute('transform'), pose};
}
function steady(before, after) {
  assert.equal(after.camera, before.camera, 'Unexpected pan or zoom');
  for (const [id, pos] of before.pose) {
    if (after.pose.has(id)) assert.equal(after.pose.get(id), pos, 'Moved ' + id);
  }
}
async function ready(action) {
  const last = action ? diagram.dataset.ready : undefined;
  action?.();
  const deadline = Date.now() + 10000;
  while (diagram.dataset.ready === last) {
    if (errors.length) throw errors[0];
    if (Date.now() > deadline) throw Error('Diagram did not update. ' + $('loading').textContent);
    await new Promise(done => setTimeout(done, 10));
  }
  assert(!$('export').disabled);
}
function expect(edges, selected) {
  const nodes = new Set([metric, ...edges.flatMap(e => [e.source, e.target])]);
  assert.deepEqual(new Set(list('#map [data-node]').map(g => g.dataset.node)), nodes);
  const ids = edges.map(e => e.id).sort();
  for (const suffix of ['[transform]', ':not([transform])']) {
    assert.deepEqual(list('#map [data-edge]' + suffix).map(g => g.dataset.edge).sort(), ids);
  }
  if (selected) selection(selected);
}
async function edit(action, edges, selected) {
  const before = snapshot();
  await ready(action);
  expect(edges, selected);
  const after = snapshot();
  steady(before, after);
  return after;
}
function toggle(flow, label, edges, selected) {
  control(d.querySelector('#branchPanel [data-branch-flow="' + flow + '"]'));
  const row = list('#branchPanel [data-branch-label]').find(b =>
    b.dataset.branchLabel === label && !b.closest('[hidden]'));
  assert(row, 'Missing ' + flow + ' ' + label + ' control');
  return edit(() => control(row), edges, selected);
}
async function drag(el, dx, dy) {
  function send(target, name, x, y) {
    target.dispatchEvent(new w.MouseEvent(name, {bubbles:true, clientX:x, clientY:y}));
  }
  send(el, 'pointerdown', 100, 100);
  send(diagram, 'pointermove', 100+dx, 100+dy);
  send(diagram, 'pointerup', 100+dx, 100+dy);
  await new Promise(done => w.setTimeout(done, 0));
}
async function main() {
  await ready();
  expect(all, metric);
  // Closing a projected branch leaves the table connected along its other path.
  const base = snapshot();
  await toggle('out', 'dependsOn', [direct], metric);
  steady(base, await edit(() => control($('undoBranch')), all));
  await toggle('out', 'derivedFrom', [...dependencies, viaCount], metric);
  steady(base, await edit(() => control($('resetBranches')), all));

  await ready(() => control($('solo')));
  expect([], metric);
  const auto = snapshot();
  control($('out'));
  await drag(diagram, 19, -12);
  await drag(d.querySelector('#map [data-node]'), -20, 10);
  const manual = snapshot();
  assert.notEqual(manual.camera, auto.camera);
  assert.notEqual(manual.pose.get(metric), auto.pose.get(metric));
  await toggle('out', 'dependsOn', dependencies, metric);
  pick(computation);
  const indirect = await toggle('out', 'derivedFrom', [...dependencies, viaCount], computation);
  // Search leaves this exact hand-arranged route. Return without a relayout
  // and retain both the earlier branch undo stack and the viewport.
  $('search').value='user_id';
  $('search').dispatchEvent(new w.Event('input'));
  await ready(()=>control(d.querySelector('#results button')));
  await ready(()=>control($('back')));
  assert.deepEqual(snapshot(),indirect);
  expect([...dependencies, viaCount],computation);
  assert(!$('branchTools').hidden);
  await edit(()=>control($('undoBranch')),dependencies);
  await toggle('out','derivedFrom',[...dependencies,viaCount],computation);
  pick(metric);
  await toggle('out', 'dependsOn', [], metric);
  steady(indirect, await toggle('out', 'dependsOn', [...dependencies, viaCount], metric));
  const shared = await toggle('out', 'derivedFrom', all, metric);
  await toggle('out', 'dependsOn', [direct], metric);
  steady(shared, await toggle('out', 'dependsOn', all, metric));
  await edit(() => control($('undoBranch')), [direct]);
  steady(manual, await edit(() => control($('resetBranches')), []));

  // An incoming group can be partially visible. Revealing it adds only the
  // missing computation and preserves the original direction of both arrows.
  await toggle('out', 'derivedFrom', [direct], metric);
  pick(table);
  const incoming = await toggle('in', 'derivedFrom', [direct, viaCount], table);
  await toggle('out', 'fields', [direct, viaCount, ...fields], table);
  steady(incoming, await toggle('out', 'fields', [direct, viaCount], table));
  pick(computation);
  await toggle('in', 'dependsOn', [direct, viaCount, dependencies.find(e => e.target === computation)], computation);
  steady(manual, await edit(() => control($('resetBranches')), []));
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('Branch controls, shared paths, placement, pan, zoom, drag, undo and reset passed.');
}
main().catch(error => {console.error(error);process.exitCode=1}).finally(() => w.close());
