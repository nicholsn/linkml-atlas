// node tests/group-viewer.cjs [acme-groups.html] [figures] after generating acme-network.html.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'acme-network.html'), 'utf8');
const windows = [], errors = [], consoleProxy = new VirtualConsole();
for (const event of ['jsdomError', 'error']) consoleProxy.on(event, error => errors.push(error));

async function boot(html = source) {
  let blob, filename;
  const {window:w} = new JSDOM(html, {
    url:'https://atlas.invalid/', pretendToBeVisual:true, runScripts:'dangerously', virtualConsole:consoleProxy,
    beforeParse(w) {
      for (const [key,size] of [['clientWidth',940], ['clientHeight',452]]) {
        Object.defineProperty(w.HTMLElement.prototype,key,{
          get() {return this.id === 'surface' ? size : 0}
        });
      }
      w.SVGElement.prototype.setPointerCapture = () => {};
      w.HTMLDialogElement.prototype.showModal ??= function() {this.open = true};
      w.HTMLDialogElement.prototype.close ??= function() {this.open = false;this.dispatchEvent(new w.Event('close'))};
      w.URL.createObjectURL = file => {blob = file;return 'blob:test'};
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function() {filename = this.download};
    }
  });
  windows.push(w);
  const $ = id => w.document.getElementById(id);
  const all = selector => Array.from(w.document.querySelectorAll(selector));
  const find = selector => w.document.querySelector(selector);
  const toggle = index => find('#map [data-group-toggle="'+index+'"]');
  const collapsed = () => all('#map [data-group-card]').map(el=>Number(el.dataset.groupCard)).sort((a,b)=>a-b);
  const click = target => {
    const el = typeof target === 'string' ? $(target) : target;
    assert(el && !el.disabled && !el.closest('[hidden]'), 'Unavailable control '+(target?.outerHTML || target));
    if (el instanceof w.SVGElement) el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}));
    else el.click();
  };
  async function until(check, description) {
    const end = Date.now()+10000;
    while (!check()) {
      if (errors.length) throw errors[0];
      if (Date.now()>end) throw Error(description+' timed out. '+$('loading').textContent+' '+$('viewStatus').textContent);
      await new Promise(done => setTimeout(done,10));
    }
  }
  async function layout(value) {
    const last = $('diagram').dataset.ready;
    click('layoutBtn');
    $('direction').value = value;
    $('direction').dispatchEvent(new w.Event('change',{bubbles:true}));
    await until(() => $('diagram').dataset.ready !== last, value);
    if (!$('layoutPanel').hidden) click('layoutBtn');
  }
  function snapshot() {
    assert.doesNotMatch($('map').outerHTML,/NaN|Infinity/);
    const transforms = key => new Map(all('#map [data-'+key+'][transform]').map(el =>
      [el.dataset[key], el.getAttribute('transform')]));
    return {
      nodes:transforms('node'), badges:transforms('edge'), cards:collapsed(),
      paths:new Map(all('#map [data-edge]:not([transform])').map(el =>
        [el.dataset.edge,el.querySelector('path').getAttribute('d')])),
      camera:$('map').getAttribute('transform'),
    };
  }
  async function download(button, extension) {
    blob = filename = undefined;
    click(button);
    assert(filename?.endsWith(extension),'Missing '+extension+' from '+button);
    return new Promise((resolve,reject) => {
      const reader = new w.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }
  await until(() => $('diagram').dataset.ready,'Startup');
  return {w,$,all,find,toggle,collapsed,click,until,layout,snapshot,download};
}

function stable(before,after) {
  assert.equal(after.camera,before.camera,'Camera changed');
  for (const key of ['nodes','badges','paths']) {
    let count = 0;
    for (const [id,pos] of before[key]) if (after[key].has(id)) {
      assert.equal(after[key].get(id),pos,key+' moved for '+id);
      count++;
    }
    assert(count,'No retained '+key);
  }
}

async function checkToggles() {
  const {w,$,click,layout,snapshot,find,all,toggle,collapsed} = await boot();
  const reference = snapshot();
  assert.equal(reference.nodes.size,32);
  assert.equal(reference.paths.size,43);
  assert.equal(all('#map [data-layout-group]').length,5);
  assert.match(find('#map [data-layout-group="0"]').textContent,/User Events/);
  assert($('expandGroups').disabled);
  assert.equal(toggle(0).getAttribute('aria-expanded'),'true');
  click(toggle(0));
  assert.equal(toggle(0).getAttribute('aria-expanded'),'false');
  assert.deepEqual(collapsed(),[0]);
  assert.equal(snapshot().nodes.size,28);
  stable(reference,snapshot());
  toggle(0).dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.deepEqual(snapshot(),reference);
  click('groupIndex');
  assert.equal(all('#inspector [data-group-row]').length,5);
  click(find('#inspector [data-group-row="1"]'));
  assert.equal(toggle(1).getAttribute('aria-expanded'),'false');
  assert.equal(find('#inspector [data-group-row="1"]').getAttribute('aria-expanded'),'false');
  click('groupIndex');

  click('collapseGroups');
  const overview = snapshot();
  assert($('collapseGroups').disabled);
  assert.deepEqual(overview.cards,[0,1,2,3,4]);
  assert.equal(overview.camera,reference.camera);
  assert.equal(overview.nodes.size,5);
  assert.equal(overview.paths.size,10);
  const badges = all('#map [data-edge][data-aggregate][transform]');
  assert.equal(badges.length,10);
  assert.equal(badges.reduce((sum,el)=>sum+Number(el.dataset.aggregate),0),17);
  click(badges.find(el=>el.dataset.aggregate==='3'));
  click(find('#inspector [data-expand-endpoint="target"]'));
  assert.deepEqual(collapsed(),[0,1,2,4]);
  assert.equal(snapshot().camera,overview.camera);
  click('collapseGroups');
  assert.deepEqual(snapshot(),overview);
  const four = find('#map [data-edge][data-aggregate="4"][transform]');
  assert.match(four.textContent,/concepts/);
  click(four);
  const links = all('#inspector [data-reveal-edge]');
  assert.equal(links.length,4);
  const revealed = links[0].dataset.revealEdge;
  assert(reference.paths.has(revealed));
  click(links[0]);
  assert.deepEqual(collapsed(),[0,1,3]);
  assert.equal(snapshot().camera,overview.camera);
  assert.equal(snapshot().paths.get(revealed),reference.paths.get(revealed));
  click('expandGroups');
  assert.deepEqual(snapshot(),reference);

  await layout('TYPES');
  click('in');
  const index = Number(all('#map [data-layout-group]').find(g=>g.textContent.includes('Field')).dataset.layoutGroup);
  const start = snapshot();
  const field = all('#map [data-node]').find(el=>el.textContent.includes('event_name'));
  const pointer = (kind,x,y) => new w.MouseEvent(kind,{bubbles:true,clientX:x,clientY:y});
  field.dispatchEvent(pointer('pointerdown',100,100));
  $('diagram').dispatchEvent(pointer('pointermove',108,106));
  $('diagram').dispatchEvent(pointer('pointerup',108,106));
  await new Promise(done=>w.setTimeout(done,0));
  const before = snapshot();
  assert.notEqual(before.nodes.get(field.dataset.node),start.nodes.get(field.dataset.node));
  click(toggle(index));
  assert.deepEqual(collapsed(),[index]);
  assert.equal(snapshot().nodes.size,29);
  stable(before,snapshot());
  assert.match(find('#map [data-edge][data-aggregate="4"][transform]').textContent,/fields/);
  click('collapseGroups');
  assert.equal(collapsed().length,21);
  click(toggle(index));
  assert.equal(collapsed().length,20);
  assert.equal(snapshot().camera,before.camera);
  click('expandGroups');
  assert.deepEqual(snapshot(),before);
  await layout('FCOSE');
  assert(!find('#map [data-group-toggle]'));
  assert($('collapseGroups').closest('[hidden]'));
}

async function checkSharing() {
  const {w,$,click,toggle,snapshot,download,find,until} = await boot();
  const expanded = snapshot();
  click('collapseGroups');
  const overview = snapshot();
  if (process.argv[3]) {
    fs.mkdirSync(process.argv[3],{recursive:true});
    fs.writeFileSync(path.join(process.argv[3],'acme-group-overview.svg'),await download('export','.svg'));
  }
  click(toggle(0));
  const mixed = snapshot();
  assert.deepEqual(mixed.cards,[1,2,3,4]);
  assert.equal(mixed.camera,overview.camera);
  assert.equal(mixed.nodes.size,9);
  for (const [id,pos] of mixed.nodes) {
    assert.equal(pos,expanded.nodes.get(id) ?? overview.nodes.get(id),'Moved node or card '+id);
  }
  const hidden = ['Analytics API','Jordan Smith','sql_equality.py'];
  const svg = await download('export','.svg');
  if (process.argv[3]) fs.writeFileSync(path.join(process.argv[3],'acme-group-detail.svg'),svg);
  const parsed = new w.DOMParser().parseFromString(svg,'image/svg+xml');
  assert(!parsed.querySelector('parsererror'));
  assert.equal(parsed.querySelectorAll('#map [data-node]').length,mixed.nodes.size);
  assert.equal(parsed.querySelectorAll('#map [data-edge][transform]').length,mixed.badges.size);
  for (const text of hidden) assert(!svg.includes(text),'Hidden record in SVG '+text);

  click('viewsBtn');
  $('viewName').value = 'User Events in context';
  $('viewName').dispatchEvent(new w.Event('input',{bubbles:true}));
  click('saveView');
  click('closeViews');
  click('expandGroups');
  assert.deepEqual(snapshot(),expanded);
  click('viewsBtn');
  click(find('[data-open-view]'));
  assert.deepEqual(snapshot(),mixed,'Group folds lost on local restore');
  click('viewsBtn');
  const full = await download('downloadHtml','.html');
  const reopened = await boot(full);
  assert.deepEqual(reopened.snapshot(),mixed,'Standalone file changed mixed view');
  reopened.click('expandGroups');
  assert.deepEqual(reopened.snapshot(),expanded,'Standalone expansion lost original positions');

  click('downloadVisible');
  await until(()=>$('previewFrame')?.srcdoc,'Mixed view preview');
  $('previewFrame').dispatchEvent(new w.Event('load'));
  await until(()=>!$('previewDownload').disabled,'Preview download');
  const preview = $('previewFrame').srcdoc;
  const shared = await download('previewDownload','.html');
  assert.equal(shared,preview);
  for (const text of [...hidden,'https://acme.example/knowledge/']) {
    assert(!shared.includes(text),'Hidden record or source ID in shared HTML '+text);
  }
  const recipient = await boot(shared);
  const cropped = recipient.snapshot();
  assert.equal(cropped.camera,mixed.camera);
  for (const key of ['nodes','paths','badges']) {
    // Recipient IDs are local. Compare the actual geometry after remapping.
    assert.deepEqual([...cropped[key].values()].sort(),[...mixed[key].values()].sort());
  }
  const data = JSON.parse(recipient.$('data').textContent)[0].instances;
  assert.equal(data.nodes.length,mixed.nodes.size);
  assert.equal(data.edges.length,mixed.paths.size);
  assert.equal(data.nodes.filter(n=>n.sharedShape.summary).length,4);
  for (const text of ['User Events','event_id','user_id','event_name','occurred_at']) {
    assert(recipient.$('map').textContent.includes(text),'Missing expanded record '+text);
  }
  assert.deepEqual(snapshot(),mixed,'Export changed sender view');
  if (process.argv[2]) fs.writeFileSync(process.argv[2],full);
}

async function checkBranchUndo() {
  const {all,find,click,toggle,snapshot,collapsed,download} = await boot();
  const expanded = snapshot();
  click(toggle(1));
  click(all('#map [data-node]').find(el=>el.textContent.includes('User Events')));
  click(find('[data-branch-flow="out"]'));
  click(find('[data-branch-label="fields"]'));
  assert.deepEqual(collapsed(),[1]);
  assert.equal(snapshot().nodes.size,22);
  click(toggle(2));
  click('viewsBtn');
  const restored = await boot(await download('downloadHtml','.html'));
  click('closeViews');
  click('undoBranch');
  restored.click('undoBranch');
  assert.deepEqual(restored.snapshot(),snapshot(),'Detached group members lost on save and undo');
  assert.deepEqual(collapsed(),[1,2],'Undoing a branch undid an unrelated group fold');
  const current = snapshot();
  assert.equal(current.nodes.size,11);
  assert.equal(current.camera,expanded.camera);
  for (const [id,pos] of current.nodes) {
    if (expanded.nodes.has(id)) assert.equal(pos,expanded.nodes.get(id));
  }
}

async function main() {
  await checkToggles();
  await checkBranchUndo();
  await checkSharing();
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Group controls, directed summaries, drill-down, stable geometry, saved views and sharing passed.');
}
main().catch(e => {console.error(e);process.exitCode=1}).finally(()=>windows.forEach(w=>w.close()));
