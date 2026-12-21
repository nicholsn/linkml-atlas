// Exercise the generated search index at a nested Pages URL.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const guide = path.join(process.argv[2], 'guide');
const url = 'https://example.org/linkml-atlas/guide/';
const html = fs.readFileSync(path.join(guide, 'reference/links/index.html'), 'utf8');
const {window} = new JSDOM(html, {url: url + 'reference/links/', runScripts: 'dangerously'});
const doc = window.document;
window.matchMedia = () => ({matches: true, addEventListener() {}});
const script = doc.querySelector('script[src$="guide.js"]');
assert.equal(script.src, url + 'guide.js');
// Run the built script, supplying currentScript.src without a network fetch.
const run = doc.createElement('script');
Object.defineProperty(run, 'src', {value: script.src});
run.textContent = fs.readFileSync(path.join(guide, 'guide.js'), 'utf8');
doc.body.append(run);

const input = doc.querySelector('.search input');
const results = doc.getElementById('results');
function search(query) {
  input.value = query;
  input.dispatchEvent(new window.Event('input'));
  assert.equal(results.hidden, false);
  return results.querySelector('a');
}
assert.ok(doc.querySelector('.mobile-topics .topics [aria-current=page]'));
assert.ok(doc.querySelector('.mobile-toc .toc'));
assert.equal(search('nonexistent-search-test'), null);
assert.match(results.textContent, /No matches/);
for (const [text, route] of [
  ['--cluster-metric', 'reference/cli/'],
  ['dendrogram', 'explanation/similarity/'],
  ['edge properties', 'tutorials/film/'],
  ['hide everywhere', 'how-to/redact/']
]) {
  assert.ok(search(text).href.startsWith(url + route), text);
}
input.focus();
input.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
assert.equal(doc.activeElement, results.firstElementChild);
doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
assert.equal(doc.activeElement, input);
assert.equal(results.hidden, true);
window.close();
console.log('Guide search, keyboard controls and mobile navigation passed.');
