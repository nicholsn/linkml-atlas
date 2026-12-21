// Check the tiny landing page example against the fully generated Film archive.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const demo = new JSDOM(read('demo.html'));
const [graph] = JSON.parse(demo.window.document.getElementById('data').textContent);
demo.window.close();

const {window} = new JSDOM(read('pages/index.html'), {
  url: 'https://atlas.invalid/linkml-atlas/', runScripts: 'outside-only',
});
const first = css => window.document.querySelector(css);
const all = css => [...window.document.querySelectorAll(css)];
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
assert.deepEqual(all('script').map(s => s.getAttribute('src')), ['film.js']);
const credits = graph.instances.edges.filter(e => e.relationshipId === 'ActedIn');
const key = edge => graph.linkKeys.edges[edge.id];
const node = id => graph.instances.nodes.find(n => n.id === id);
function checkLink(a, record, edge) {
  const url = new URL(a.href);
  assert.equal(url.pathname, '/linkml-atlas/demo.html');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.hash.slice(1))), {record, edgeKey: key(edge)});
}
const [actor, movie] = all('[data-record]').map(button => button.dataset.record);
const parallel = credits.filter(e => e.source === actor && e.target === movie);
assert.equal(parallel.length, 2);
assert.deepEqual(all('[data-edge]').map(b => b.dataset.edge).sort(), parallel.map(key).sort());
// The static link must also work before the preview script loads.
checkLink(first('#credit-link'), actor, parallel.find(e => e.properties.role === first('#credit-role').textContent));
window.eval(read('pages/film.js'));
for (const button of all('[data-edge]')) {
  const edge = parallel.find(e => key(e) === button.dataset.edge);
  button.click();
  assert.equal(first('#credit-role').textContent, edge.properties.role);
  assert.equal(first('#credit-order').textContent, String(edge.properties.billing_order));
  checkLink(first('#credit-link'), actor, edge);
  first('[aria-controls="film-schema"]').click();
  assert(first('#film-instances').hidden && !first('#film-schema').hidden);
  first('[aria-controls="film-instances"]').click();
  assert(!first('#film-instances').hidden && first('#film-schema').hidden);
  assert.equal(first('[data-edge][aria-pressed="true"]'), button);
  checkLink(first('#credit-link'), actor, edge);
}
for (const button of all('[data-record]')) {
  const id = button.dataset.record;
  button.click();
  assert(first('dialog').open);
  assert.equal(first('#record-title').textContent, node(id).label);
  const related = credits.filter(e => e.source === id || e.target === id)
    .sort((a, b) => a.properties.billing_order - b.properties.billing_order);
  const rows = all('dialog tbody tr');
  assert.equal(rows.length, related.length);
  for (const [i, edge] of related.entries()) {
    const neighbor = node(edge.source === id ? edge.target : edge.source);
    assert.deepEqual([...rows[i].cells].map(c => c.textContent),
      [neighbor.label, edge.properties.role, String(edge.properties.billing_order)]);
    checkLink(rows[i].querySelector('a'), id, edge);
  }
  first('dialog').open = false;
}
for (const link of all('#film-schema a')) {
  assert(graph.classes.some(c => c.id === link.hash.slice('#class='.length)));
}
window.close();
console.log('Film preview toggles, edge properties, node pop-outs and demo links match the generated archive.');
