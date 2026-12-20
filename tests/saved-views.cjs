// Run with node tests/saved-views.cjs after generating demo.html and dependencies.html.
// Reload the exported HTML itself in a new DOM, without the original storage.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const page = fs.readFileSync(path.join(__dirname, '..', 'dependencies.html'), 'utf8');
const errors = [], consoleProxy = new VirtualConsole();
for (const name of ['jsdomError', 'error']) consoleProxy.on(name, e => errors.push(e));
const windows = [];
const name = 'Acme · events & fields';
const shared = 'Event fields </script> & <b>lineage</b>';
const other = 'A different local view 149057';

async function boot(source, storage = [], url = 'https://atlas.invalid/') {
  let file, filename;
  const dom = new JSDOM(source, {
    runScripts:'dangerously', pretendToBeVisual:true, url, virtualConsole:consoleProxy,
    beforeParse(w) {
      for (const [key,value] of storage) w.localStorage.setItem(key, value);
      for (const [key,size] of [['clientWidth',940],['clientHeight',570]]) {
        Object.defineProperty(w.HTMLElement.prototype, key, {
          get() {return this.id === 'surface' ? size : 0}
        });
      }
      w.SVGElement.prototype.setPointerCapture = () => {};
      // jsdom has no native dialog presentation or download handoff.
      const dialog = w.HTMLDialogElement.prototype;
      dialog.showModal ??= function() {this.open = true};
      dialog.close ??= function() {this.open = false;this.dispatchEvent(new w.Event('close'))};
      w.URL.createObjectURL = blob => {file = blob;return 'blob:test-view'};
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function() {filename = this.download};
    }
  });
  const w = dom.window, d = w.document;
  windows.push(w);
  const $ = id => d.getElementById(id);
  const find = selector => d.querySelector(selector);
  const all = selector => [...d.querySelectorAll(selector)];
  const node = id => all('#map [data-node]').find(n => n.dataset.node === id);
  const event = (kind,x,y) => new w.MouseEvent(kind, {bubbles:true, clientX:x, clientY:y});
  function click(el) {
    if (typeof el === 'string') el = $(el);
    assert(el && !el.disabled && !el.closest('[hidden]'), 'Control unavailable');
    el.click();
  }
  async function redraw(action) {
    const last = action ? $('diagram').dataset.ready : undefined;
    action?.();
    const end = Date.now()+10000;
    while ($('diagram').dataset.ready === last) {
      if (errors.length) throw errors[0];
      if (Date.now()>end) throw Error('Diagram did not render. ' + $('loading').textContent);
      await new Promise(done => setTimeout(done,10));
    }
    assert(!$('export').disabled);
  }
  async function drag(el,dx,dy) {
    el.dispatchEvent(event('pointerdown',100,100));
    $('diagram').dispatchEvent(event('pointermove',100+dx,100+dy));
    $('diagram').dispatchEvent(event('pointerup',100+dx,100+dy));
    await new Promise(done => w.setTimeout(done,0));
  }
  function snapshot() {
    const positions = (selector,key,attr) => new Map(all('#map '+selector).map(el =>
      [el.dataset[key], (attr === 'd' ? el.querySelector('path') : el).getAttribute(attr)]));
    return {
      nodes:positions('[data-node]','node','transform'),
      badges:positions('[data-edge][transform]','edge','transform'),
      routes:positions('[data-edge]:not([transform])','edge','d'),
      camera:$('map').getAttribute('transform'),
      mode:find('#modes [aria-pressed=true]').id,
      layer:$('layers').hidden ? null : find('#layers [aria-pressed=true]').id,
      change:find('[data-change][aria-pressed=true]')?.dataset.change,
      depth:$('depth').value,
      filters:$('filterSummary').textContent,
      selected:find('#inspector h1').textContent,
      branchFlow:find('[data-branch-flow][aria-pressed=true]')?.dataset.branchFlow,
      undo:!$('branchTools').hidden,
      count:$('count').textContent,
    };
  }
  const tab = flow => click(find('[data-branch-flow="'+flow+'"]'));
  const branch = label => redraw(() => click(find('[data-branch-label="'+label+'"]')));
  function setName(label) {
    $('viewName').value = label;
    $('viewName').dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  async function download(label,button='downloadHtml') {
    file = filename = undefined;
    setName(label);
    click(button);
    if($('sharePreview').open){
      assert(!file);
      $('previewFrame').dispatchEvent(new w.Event('load'));
      click('previewDownload');
    }
    assert.match(filename,/\.html$/i);
    assert.match(file.type,/^text\/html/);
    return new Promise((resolve,reject) => {
      const reader = new w.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }
  await redraw();
  return {w,$,find,node,click,redraw,drag,snapshot,tab,branch,setName,download,
    select:id => node(id).dispatchEvent(event('click',0,0))};
}

async function checkSchemaAndCompare() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'demo.html'), 'utf8');
  const demo = await boot(source);
  async function checkVisible(label,original) {
    const html=await demo.download(label,'downloadVisible');
    assert(!html.includes('Fictional film archive') && !html.includes('The Cartographer'));
    const copy=await boot(html);
    const [data]=JSON.parse(copy.$('data').textContent);
    assert(copy.$('modes').hidden);
    assert(!data.baseline && !data.changes && !data.warnings);
    assert.deepEqual(data.instances,{nodes:[],edges:[]});
    assert.equal(data.classes.length,original.nodes.size);
    assert.equal(data.relationships.length,original.routes.size);
    const snapshot=copy.snapshot();
    for(const key of ['nodes','routes','badges']){
      assert.deepEqual([...snapshot[key].values()],[...original[key].values()]);
    }
    const labels=page=>[...page.$('map').querySelectorAll('text')].map(el=>el.firstChild.textContent);
    assert.deepEqual(labels(copy),labels(demo));
    return {copy,data};
  }
  assert.equal(demo.$('dataset').options.length,2);
  assert(source.includes('Fictional film archive') && source.includes('The Cartographer'));
  await demo.redraw(() => {
    demo.$('dataset').value = '1';
    demo.$('dataset').dispatchEvent(new demo.w.Event('change'));
  });
  await demo.redraw(() => demo.click('solo'));
  demo.tab('in');
  await demo.branch('is a');
  const schema = demo.snapshot();
  assert.equal(schema.mode,'schema');
  assert.equal(schema.selected,'Dataset');
  assert.deepEqual(new Set(schema.nodes.keys()),new Set(['Dataset','Table']));
  demo.click('viewsBtn');
  const html = await demo.download('Dataset and Table');
  const classes=await checkVisible('Shared classes',schema);
  assert.equal(classes.data.relationships.length,1);
  assert.equal(classes.data.relationships[0].label,'is a');
  assert(!classes.data.subgraph.comparison);
  await classes.copy.redraw(()=>classes.copy.click('all'));
  assert.equal(classes.copy.snapshot().nodes.size,2);
  demo.click('closeViews');
  assert(!html.includes('Fictional film archive') && !html.includes('The Cartographer'),
    'Unrelated schema or instance data leaked into the exported file');
  const onlyLokf = await boot(html);
  assert.equal(onlyLokf.$('dataset').options.length,1);
  assert.equal(JSON.parse(onlyLokf.$('data').textContent).length,1);
  assert.deepEqual(onlyLokf.snapshot(),schema,'Schema branch was not restored');
  onlyLokf.tab('out');
  await onlyLokf.branch('is a');
  assert(onlyLokf.node('Concept') && onlyLokf.node('Table'));

  await demo.redraw(() => demo.click('compare'));
  await demo.redraw(() => demo.click(demo.find('[data-change="KnowledgeBundle.license"]')));
  const comparison = demo.snapshot();
  assert.equal(comparison.mode,'compare');
  assert.equal(comparison.change,'KnowledgeBundle.license');
  assert(comparison.nodes.has('KnowledgeBundle'));
  demo.click('viewsBtn');
  const review = await boot(await demo.download('License change'));
  const change=await checkVisible('Shared changes',comparison);
  assert(change.data.subgraph.comparison);
  assert.match(change.copy.$('map').textContent,/After · string/);
  assert(!change.copy.$('data').textContent.includes('Parameter.type'));
  assert.deepEqual(review.snapshot(),comparison,'Comparison did not retain its selected change');
  await review.redraw(() => review.click(review.find('[data-change="Parameter.type"]')));
  assert.equal(review.snapshot().change,'Parameter.type');
}

async function main() {
  const first = await boot(page);
  const {instances, initialRecord:metric} = JSON.parse(first.$('data').textContent)[0];
  const table = instances.edges.find(e => e.source === metric && e.label === 'derivedFrom').target;
  await first.redraw(() => {
    first.$('depth').value = 'Infinity';
    first.$('depth').dispatchEvent(new first.w.Event('change'));
  });
  const original=first.snapshot();
  // Both a negative branch override and a positive one outside the base filters.
  first.tab('out');
  await first.branch('dependsOn');
  first.select(table);
  first.tab('out');
  await first.branch('fields');
  first.tab('in');
  const before = first.snapshot();
  first.click('in');
  await first.drag(first.$('diagram'),24,-32);
  await first.drag(first.node(metric),-17,19);
  const saved = first.snapshot();
  assert.equal(saved.count,'6 of 32 nodes · 5 of 43 links');
  assert.equal(saved.selected,'User Events');
  assert.equal(saved.branchFlow,'in');
  assert.equal(saved.depth,'Infinity');
  assert.match(saved.filters,/Outgoing.*dependsOn.*derivedFrom/);
  assert.notEqual(saved.nodes.get(metric),before.nodes.get(metric));
  assert.notEqual(saved.camera,before.camera);
  first.click('viewsBtn');
  first.setName(name);
  first.click('saveView');
  assert(first.find('[data-open-view]'));
  // Confirm that duplicate names cannot silently overwrite a saved state.
  first.click('saveView');
  assert.equal(first.$('saveView').textContent,'Replace view');
  first.click('saveView');
  assert.equal(first.w.document.querySelectorAll('[data-open-view]').length,1);
  first.click('closeViews');

  // A fresh document on the original origin can open a named local view.
  const local = await boot(page,Object.entries(first.w.localStorage));
  local.click('viewsBtn');
  await local.redraw(() => local.click(local.find('[data-open-view]')));
  assert.deepEqual(local.snapshot(),saved,'Local reload lost graph state or drawing geometry');
  local.click('viewsBtn');
  local.setName(other);
  local.click('saveView');
  const html = await local.download(shared);
  assert(!html.includes(other),'A different named view leaked into the shared file');
  assert(!html.includes(shared),'Literal closing script tag in shared title');
  local.click('closeViews');
  await local.redraw(()=>local.click('undoBranch'));
  local.click('viewsBtn');
  const savedRow=[...local.$('savedList').querySelectorAll('[data-open-view]')]
    .find(btn=>btn.dataset.openView===name).closest('.viewEntry');
  const savedSlice=await local.download('Unrelated input',savedRow.querySelector('[aria-label^="Preview visible"]'));
  const cropped=await boot(savedSlice);
  assert.equal(cropped.snapshot().nodes.size,6,'Export must use the saved drawing, not the live one');
  assert.equal(cropped.snapshot().routes.size,5);
  assert.equal(cropped.snapshot().camera,saved.camera);
  assert.deepEqual([...cropped.snapshot().nodes.values()],[...saved.nodes.values()]);
  assert(!savedSlice.includes(other)&&!savedSlice.includes('Unrelated input'));
  assert(!savedSlice.includes('Analytics API')&&!savedSlice.includes('Weekly Active Users count'));

  // The saved view must boot without a library, network or prior local pins.
  const copy = await boot(html);
  const payload = JSON.parse(copy.$('savedView').textContent);
  assert(JSON.stringify(payload).includes(shared),'View name did not round-trip as plain text');
  assert.deepEqual(copy.snapshot(),saved,'Standalone reload lost graph state or drawing geometry');
  await copy.redraw(() => copy.click('undoBranch'));
  assert.equal(copy.snapshot().count,'2 of 32 nodes · 1 of 43 links');
  copy.tab('out');
  await copy.branch('fields');
  assert.deepEqual(copy.snapshot().nodes,saved.nodes,'Reopening the branch moved nodes');
  await copy.branch('fields');
  assert.equal(copy.snapshot().count,'2 of 32 nodes · 1 of 43 links');
  await copy.redraw(() => copy.click('resetBranches'));
  assert.equal(copy.snapshot().count,'4 of 32 nodes · 4 of 43 links');
  assert.equal(copy.snapshot().depth,'Infinity');
  for(const [id,pos] of original.nodes)if(id!==metric)
    assert.equal(copy.snapshot().nodes.get(id),pos,'Detached branch lost its original position');

  // Opening an attachment directly can leave localStorage unavailable.
  const offline = await boot(html,[],'file:///shared-atlas.html');
  assert.deepEqual(offline.snapshot(),saved,'Opening with storage disabled lost the embedded view');
  offline.click('viewsBtn');
  assert(offline.$('saveView').disabled);
  assert.match(offline.$('savedList').textContent,/unavailable/);
  const second = await offline.download('A fresh copy');
  assert(!second.includes('Event fields '),'The previous view was nested in the new file');
  assert(Math.abs(second.length-html.length)<500,'Re-export duplicated the application');
  const reopened = await boot(second);
  assert.deepEqual(reopened.snapshot(),saved,'Exporting a shared view changed the diagram');
  // A storage limit must leave the download option available.
  const limited=await boot(page);
  limited.w.Storage.prototype.setItem=()=>{throw new limited.w.DOMException('Full','QuotaExceededError')};
  limited.click('viewsBtn');limited.setName(name);limited.click('saveView');
  assert.match(limited.$('viewStatus').textContent,/could not save/);
  assert((await limited.download(name)).includes('id="savedView"'));
  await checkSchemaAndCompare();
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Saved views passed local, offline HTML and re-export round trips for instances, schema and comparison.');
}
main().catch(e => {console.error(e);process.exitCode = 1}).finally(() => windows.forEach(w => w.close()));
