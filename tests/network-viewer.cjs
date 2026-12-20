// Run after generating acme.html, acme-network.html and dependencies.html.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const page = name => fs.readFileSync(path.join(__dirname, '..', name + '.html'), 'utf8');
const layouts = ['FCOSE','COSE','RADIAL','TYPES','COMMUNITIES'];
const windows = [], errors = [], consoleProxy = new VirtualConsole();
for (const name of ['jsdomError','error']) consoleProxy.on(name, e => errors.push(e));

async function boot(source) {
  let file, filename;
  const dom = new JSDOM(source, {
    runScripts:'dangerously', pretendToBeVisual:true, url:'https://atlas.invalid/', virtualConsole:consoleProxy,
    beforeParse(w) {
      for (const [key,size] of [['clientWidth',940],['clientHeight',570]]) {
        Object.defineProperty(w.HTMLElement.prototype, key, {
          get() {return this.id === 'surface' ? size : 0}
        });
      }
      w.SVGElement.prototype.setPointerCapture = () => {};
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
  function click(el) {
    if (typeof el === 'string') el = $(el);
    assert(el && !el.disabled && !el.closest('[hidden]'), 'Unavailable control ' + el?.id);
    el.click();
  }
  async function until(check, description) {
    const end = Date.now()+10000;
    while (!check()) {
      if (errors.length) throw errors[0];
      if (Date.now()>end) throw Error(description + ' timed out. ' + $('loading').textContent);
      await new Promise(done => setTimeout(done,10));
    }
  }
  async function redraw(action) {
    const last = action ? $('diagram').dataset.ready : undefined;
    action?.();
    await until(() => $('diagram').dataset.ready !== last, 'Drawing ' + $('direction').value);
    assert(!$('export').disabled);
    assert.doesNotMatch($('map').outerHTML,/NaN|Infinity/);
  }
  async function layout(value) {
    if ($('layoutPanel').hidden) click('layoutBtn');
    const select = $('direction');
    const option = [...select.options].find(el => el.value === value);
    assert(option && !option.disabled && !option.closest('[hidden]'), 'Layout unavailable ' + value);
    await redraw(() => {
      select.value = value;
      select.dispatchEvent(new w.Event('change',{bubbles:true}));
    });
    assert.equal(select.value,value);
    if (!$('layoutPanel').hidden) click('layoutBtn');
  }
  function state() {
    return {
      mode:find('#modes [aria-pressed=true]').id,
      layer:$('layers').hidden ? null : find('#layers [aria-pressed=true]').id,
      change:find('[data-change][aria-pressed=true]')?.dataset.change,
      depth:$('depth').value, filters:$('filterSummary').textContent,
      inferred:$('inferred').checked, types:$('types').checked,
      selected:find('#inspector h1').textContent, count:$('count').textContent,
      nodes:all('#map [data-node]').map(n => n.dataset.node).sort(),
      edges:all('#map [data-edge][transform]').map(n => n.dataset.edge).sort(),
      undo:!$('branchTools').hidden
    };
  }
  function drawing() {
    const positions = (selector,key,attr) => new Map(all('#map '+selector).map(el =>
      [el.dataset[key], (attr === 'd' ? el.querySelector('path') : el).getAttribute(attr)]));
    return {
      layout:$('direction').value,
      nodes:positions('[data-node]','node','transform'),
      badges:positions('[data-edge][transform]','edge','transform'),
      routes:positions('[data-edge]:not([transform])','edge','d'),
      camera:$('map').getAttribute('transform'),
      groups:all('#map [data-layout-group]').map(el => el.textContent).sort()
    };
  }
  async function download(button,suffix) {
    file = filename = undefined;
    click(button);
    assert(filename?.endsWith(suffix), 'Expected ' + suffix + ' from ' + button);
    return new Promise((resolve,reject) => {
      const reader = new w.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }
  await redraw();
  return {w,$,find,all,node,click,until,redraw,layout,state,drawing,download};
}

async function checkModes() {
  // The network example is generated with --acme --all-records --layout communities.
  const initial = await boot(page('acme-network'));
  const bundle = initial.state(), network = initial.drawing();
  assert.equal(bundle.mode,'instances');
  assert.equal(bundle.layer,'records');
  assert.equal(network.layout,'COMMUNITIES');
  assert.equal(network.groups.filter(label=>label.includes('Community ')).length,3);
  assert(network.groups.some(title=>title.includes('User Events')));
  const {find,click,redraw,layout,state,drawing,download} = await boot(page('acme'));
  for (const mode of ['instances','schema','compare']) {
    if (state().mode !== mode) await redraw(() => click(mode));
    if (mode !== 'compare') await redraw(() => click('all'));
    const original = state();
    assert.equal(original.mode,mode);
    assert(original.nodes.length > 1);
    if (mode === 'instances') {
      assert.deepEqual(bundle.nodes,original.nodes);
      assert.deepEqual(bundle.edges,original.edges);
    }
    const options = [...layouts, 'DOWN', 'RIGHT'];
    if (mode === 'instances') options.push('AUTO');
    for (const value of options) {
      await layout(value);
      assert.deepEqual(state(), original, mode + ' changed graph or selection in ' + value);
      const current = drawing();
      if (process.argv[2] && mode==='instances' && layouts.includes(value)) {
        fs.mkdirSync(process.argv[2],{recursive:true});
        const filename=path.join(process.argv[2],'acme-'+value.toLowerCase()+'.svg');
        fs.writeFileSync(filename,await download('export','.svg'));
      }
      assert.equal(new Set(current.nodes.values()).size,original.nodes.length,'Coincident centers in '+value);
      assert.deepEqual([...current.routes.keys()].sort(),original.edges);
      if (['TYPES','COMMUNITIES'].includes(value)) {
        if (mode === 'instances') assert(current.groups.length, 'No groups in ' + value);
      } else assert.deepEqual(current.groups,[],'Group overlays left behind in ' + value);
    }
  }
  await redraw(() => click(find('[data-change]')));
  const review = state();
  assert(review.change);
  await layout('FCOSE');
  assert.deepEqual(state(),review);
  await redraw(() => click('instances'));
  await redraw(() => click('concepts'));
  const concepts = state();
  assert.equal(concepts.layer,'concepts');
  await layout('COMMUNITIES');
  assert.deepEqual(state(),concepts);
  await redraw(() => click('records'));
  for (const key of ['types','inferred']) await redraw(() => click(key));
  const records = state();
  assert(records.types && records.inferred);
  await layout('RADIAL');
  assert.deepEqual(state(),records);
}

async function checkLineage() {
  // Give the shared Field group a unique name. Its title must disappear from
  // the drawing and saved layout along with the underlying type values.
  const secret = 'Column7912';
  const source = page('dependencies').replace(/<script [^>]*id="data"[^>]*>.*?<\/script>/s,
    data => data.replaceAll('"Field"',JSON.stringify(secret)));
  const {w,$,find,all,node,click,until,redraw,layout,state,drawing,download} = await boot(source);
  const {instances,initialRecord:metric} = JSON.parse($('data').textContent)[0];
  const table = instances.edges.find(e => e.source === metric && e.label === 'derivedFrom').target;
  const event = (kind,x,y) => new w.MouseEvent(kind,{bubbles:true,clientX:x,clientY:y});
  node(table).dispatchEvent(event('click',0,0));
  async function expandFields(mode) {
    await layout(mode);
    click(find('[data-branch-flow="out"]'));
    const base = drawing();
    await redraw(() => click(find('[data-branch-label="fields"]')));
    const expanded = drawing();
    assert(expanded.nodes.size > base.nodes.size);
    assert.equal(expanded.camera,base.camera);
    for (const key of ['nodes','routes','badges']) {
      for (const [id,pos] of base[key]) assert.equal(expanded[key].get(id),pos,'Branch moved ' + id);
    }
    return base;
  }
  const base = await expandFields('FCOSE');
  const branched = state();
  assert(branched.undo);
  assert.match(branched.filters,/Outgoing.*dependsOn.*derivedFrom/);
  await redraw(() => click('undoBranch'));
  const grouped = await expandFields('TYPES');
  assert(grouped.groups.length);
  assert.deepEqual(drawing().groups,grouped.groups,'New branches should join groups only on rearrangement');
  click('layoutBtn');
  await redraw(() => click('rearrange'));
  assert.deepEqual(state(),branched);
  const before = drawing();
  assert(before.groups.some(title => title.includes(secret)),'Missing sensitive group title');
  click('in');
  node(metric).dispatchEvent(event('pointerdown',100,100));
  $('diagram').dispatchEvent(event('pointermove',118,90));
  $('diagram').dispatchEvent(event('pointerup',118,90));
  await new Promise(done => w.setTimeout(done,0));
  const saved = drawing();
  assert.notEqual(saved.nodes.get(metric),before.nodes.get(metric));
  assert.notEqual(saved.camera,before.camera);
  const svg = new w.DOMParser().parseFromString(await download('export','.svg'),'image/svg+xml');
  assert(!svg.querySelector('parsererror'));
  assert(svg.querySelector('#map [data-layout-group]'));
  assert.equal(svg.querySelectorAll('[data-node]').length,saved.nodes.size);

  click('viewsBtn');
  $('viewName').value = 'Event lineage';
  $('viewName').dispatchEvent(new w.Event('input',{bubbles:true}));
  click('saveView');
  click('closeViews');
  await layout('COSE');
  assert.deepEqual(state(),branched);
  click('viewsBtn');
  await redraw(() => click(find('[data-open-view]')));
  assert.deepEqual(drawing(),saved,'Lost grouped layout on local restore');
  click('viewsBtn');
  const full = await boot(await download('downloadHtml','.html'));
  assert.deepEqual(full.drawing(),saved,'Full export changed the grouped drawing');
  assert.deepEqual(full.state(),branched);
  await full.redraw(() => full.click('undoBranch'));
  assert.equal(full.drawing().nodes.size,base.nodes.size);

  click('downloadVisible');
  const preview = () => $('previewFrame')?.srcdoc;
  await until(() => preview()?.includes(secret),'Initial group preview');
  click(find('[data-preview-tab="values"]'));
  const input = all('[data-preview-value]').find(el => !el.disabled &&
    el.closest('label').querySelector('strong').textContent === secret);
  assert(input,'Missing group value in preview');
  click(all('[data-hide-everywhere]').find(el => el.dataset.hideEverywhere === input.dataset.previewValue));
  await until(() => preview() && !preview().includes(secret),'Redacted group preview');
  $('previewFrame').dispatchEvent(new w.Event('load'));
  await until(() => !$('previewDownload').disabled,'Preview download');
  const reviewed = preview();
  const html = await download('previewDownload','.html');
  assert.equal(html,reviewed);
  assert(!html.includes(secret) && !html.includes('Analytics API'));
  const visible = await boot(html), restored = visible.drawing();
  assert.equal(restored.layout,saved.layout);
  assert.equal(restored.camera,saved.camera);
  for (const key of ['nodes','routes','badges']) {
    // The visible export replaces source IDs with opaque local IDs.
    assert.deepEqual([...restored[key].values()].sort(),[...saved[key].values()].sort());
  }
  for (const mode of ['COMMUNITIES','TYPES']) {
    await visible.layout(mode);
    assert(!visible.$('map').outerHTML.includes(secret));
    assert.equal(visible.drawing().nodes.size,saved.nodes.size);
  }
  assert.deepEqual(drawing(),saved,'Preview changed the sender’s diagram');
}

async function checkCommunityCaption() {
  const sender = await boot(page('acme-network'));
  const {click,find,all,$,until,drawing} = sender;
  const caption = 'User Events';
  assert(drawing().groups.some(title=>title.includes(caption)));
  click('viewsBtn');
  click('downloadVisible');
  const preview = () => $('previewFrame')?.srcdoc;
  await until(()=>preview()?.includes(caption),'Initial community preview');
  click(find('[data-preview-tab="values"]'));
  const input = all('[data-preview-value]').find(el => !el.disabled &&
    el.closest('label').querySelector('strong').textContent === caption);
  assert(input,'Missing community representative');
  click(all('[data-hide-everywhere]').find(el=>el.dataset.hideEverywhere===input.dataset.previewValue));
  await until(()=>preview()&&!preview().includes(caption),'Redacted representative');
  const shared=await boot(preview());
  assert.equal(shared.drawing().layout,'COMMUNITIES');
  assert.equal(shared.drawing().nodes.size,32);
  assert.equal(shared.drawing().groups.length,drawing().groups.length);
  assert(!shared.$('map').outerHTML.includes(caption));
  assert(drawing().groups.some(title=>title.includes(caption)));
}

async function main() {
  await checkModes();
  await checkLineage();
  await checkCommunityCaption();
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Network layouts passed mode, branch, SVG, saved view and redacted sharing checks.');
}
main().catch(e => {console.error(e);process.exitCode = 1}).finally(() => windows.forEach(w => w.close()));
