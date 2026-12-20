// node tests/expandable-share.cjs [example.html] after generating acme-groups.html.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const windows = [], errors = [], vc = new VirtualConsole();
for (const event of ['jsdomError','error']) vc.on(event, error => errors.push(error));
const computation = /Community 2.*Weekly Active Users count/;
const metric = /Community 3.*Weekly Active Users/;
const members = ['sql_equality.py','run-on-bq.md','week_end'];
const privateMembers = ['Jordan Smith','Analytics API','process:metrics-nightly','wau-staging'];
const title = 'User Events and computation';

function absent(html, values) {
  for (const value of values) assert(!html.includes(value),'Unexpected content in HTML: '+value);
}
function contents(html) {
  // Inspect both JSON blocks. Hidden records must be absent from the file,
  // including cache, group membership, positions and branches.
  const script = id => JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0]);
  const [graph] = script('data'), saved = script('savedView');
  assert.equal(graph.subgraph.mode,'instances');
  const {nodes,edges} = graph.instances, groups = saved.groups || [];
  const ids = new Set(nodes.map(n=>n.id)), links = new Set(edges.map(e=>e.id));
  assert.deepEqual(new Set(saved.nodes.map(n=>n.id)),ids);
  assert.deepEqual(new Set(saved.edges.map(e=>e.id)),links);
  for (const group of groups) for (const id of group.ids) assert(ids.has(id));
  for (const e of edges) assert(ids.has(e.source) && ids.has(e.target));
  for (const [id] of saved.state.branches) assert(links.has(id));
  assert(!saved.cache.nodes.length && !saved.cache.edges.length && !saved.branchHistory.length);
  for (const item of [...nodes,...edges]) {
    assert.deepEqual(item.properties,{});
    assert(!item.sourcePath);
  }
  absent(html,['acme.example','$.concepts[','/references/attesters/','2026-06-28T14:00:00Z','SELECT COUNT(DISTINCT']);
  return {nodes,edges,saved,closed:groups.filter(g=>g.collapsed),summaries:nodes.filter(n=>n.sharedShape.summary)};
}

async function boot(source) {
  let blob, filename;
  const {window:w} = new JSDOM(source,{
    url:'file:///shared-groups.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w) {
      for (const [key,size] of [['clientWidth',940],['clientHeight',452]]) {
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal ??= function(){this.open=true};
      w.HTMLDialogElement.prototype.close ??= function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
      w.URL.createObjectURL = file => {blob=file;return 'blob:shared-groups'};
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function(){filename=this.download};
    }
  });
  windows.push(w);
  const $ = id => w.document.getElementById(id);
  const all = selector => [...w.document.querySelectorAll(selector)];
  const options = kind => all('input[data-preview-'+kind+']');
  const nodes = () => all('#map [data-node]');
  const cards = () => all('#map [data-group-card]');
  const positions = () => nodes().map(n=>n.getAttribute('transform')).sort();
  const html = () => $('previewFrame')?.srcdoc;
  function click(target) {
    const el = typeof target==='string' ? $(target) : target;
    assert(el && !el.disabled && !el.closest('[hidden]'),'Unavailable control '+(el?.id || target));
    if (el instanceof w.SVGElement) el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}));
    else el.click();
  }
  function set(id,value,event='input') {
    $(id).value=value;
    $(id).dispatchEvent(new w.Event(event,{bubbles:true}));
  }
  async function ready(action) {
    const before = action && $('diagram').dataset.ready, end = Date.now()+10000;
    action?.();
    while ($('diagram').dataset.ready===before) {
      if (errors.length) throw errors[0];
      if (Date.now()>end) throw Error('Timed out waiting for diagram');
      await new Promise(done=>setTimeout(done,10));
    }
  }
  const tab = key => click(all('[data-preview-tab="'+key+'"]')[0]);
  function option(kind,pattern) {
    const el = options(kind).find(input=>pattern.test(input.closest('label').querySelector('strong').textContent));
    assert(el,'Missing '+kind+' matching '+pattern);
    return el;
  }
  function start(count) {
    blob=filename=undefined;
    click('viewsBtn');set('viewName',title);click('downloadVisible');
    assert($('sharePreview').open);
    assert.equal(all('[data-preview-tab="groups"]')[0]?.getAttribute('aria-pressed'),'true');
    assert.equal(options('group').length,count);
    assert(options('group').every(el=>!el.checked));
  }
  function preview() {
    // jsdom leaves srcdoc unloaded. Signal frame readiness, then exercise
    // the actual bytes in a separate viewer after the download.
    assert(html(),$('previewStage').textContent);
    $('previewFrame').dispatchEvent(new w.Event('load'));
    assert(!$('previewDownload').disabled);
    return contents(html());
  }
  async function download() {
    const expected = html();
    assert.equal(filename,undefined);
    click('previewDownload');
    assert.match(filename,/\.html$/);
    assert.match(blob.type,/^text\/html/);
    const data = await new Promise((resolve,reject)=>{
      const reader = new w.FileReader();
      reader.onload=()=>resolve(Buffer.from(reader.result));
      reader.onerror=()=>reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    assert(data.equals(Buffer.from(expected)),'Downloaded bytes differ from the preview');
    return data.toString('utf8');
  }
  await ready();
  return {$,all,click,set,ready,tab,options,option,nodes,cards,positions,start,html,preview,download};
}

function summaryOnly(page) {
  const {nodes,summaries,closed} = page.preview();
  assert.deepEqual([nodes.length,summaries.length,closed.length],[9,4,0]);
  absent(page.html(),[...members,...privateMembers]);
}

async function mixedView() {
  const sender = await boot(read('acme-groups.html'));
  const original = sender.$('map').outerHTML;
  sender.start(4);
  summaryOnly(sender);
  sender.click(sender.option('group',computation));
  const {nodes,edges,saved,summaries,closed} = sender.preview();
  assert.equal(saved.name,title);
  assert.deepEqual([nodes.length,summaries.length,closed.length],[15,3,1]);
  assert.equal(closed[0].ids.length,7);
  const count = nodes.find(n=>n.label==='Weekly Active Users count');
  const table = nodes.find(n=>n.label==='User Events');
  assert(closed[0].ids.includes(count.id));
  assert(edges.some(e=>e.source===count.id && e.target===table.id && e.label==='derivedFrom'));
  assert.equal(edges.filter(e=>closed[0].ids.includes(e.source) && closed[0].ids.includes(e.target)).length,6);
  const file = await sender.download();
  absent(file,privateMembers);
  assert.equal(sender.$('map').outerHTML,original,'Sharing modified the sender drawing');

  const copy = await boot(file);
  assert.deepEqual(copy.positions(),sender.positions());
  assert.equal(copy.cards().length,1);
  assert.match(copy.cards()[0].textContent,computation);
  absent(copy.$('map').textContent,members);
  const frozen = copy.nodes().find(n=>metric.test(n.textContent));
  assert(frozen && !frozen.hasAttribute('data-group-toggle'));
  copy.click(frozen);
  assert.match(copy.$('inspector').textContent,/summary only/);
  const retained = copy.nodes().filter(n=>n!==copy.cards()[0]).map(n=>n.getAttribute('transform'));
  const camera = copy.$('map').getAttribute('transform');
  copy.click(copy.cards()[0]);
  assert.equal(copy.nodes().length,15);
  assert.equal(copy.$('map').getAttribute('transform'),camera);
  for (const pos of retained) assert(copy.positions().includes(pos),'Unrelated node moved');
  for (const name of members) assert(copy.$('map').textContent.includes(name));
  copy.click(copy.nodes().find(n=>n.textContent.includes('sql_equality.py')));
  assert.match(copy.$('inspector').textContent,/sql_equality\.py/);
  copy.set('search','Jordan Smith');
  assert.equal(copy.all('#results button').length,0);
  copy.set('search','');
  copy.click(copy.all('#map [data-group-toggle]').find(n=>computation.test(n.getAttribute('aria-label'))));
  assert.deepEqual(copy.positions(),sender.positions());

  // Re-sharing requires a new opt-in. No unshared group should be offered.
  copy.start(1);
  summaryOnly(copy);
  copy.click(copy.option('group',computation));
  assert.equal(copy.preview().nodes.length,15);
  absent(copy.html(),privateMembers);
  copy.click('previewReset');
  summaryOnly(copy);
  const flat = await boot(await copy.download());
  assert.equal(flat.cards().length,0);
  assert.equal(flat.nodes().length,9);
  return file;
}

async function redactions() {
  const page = await boot(read('acme-groups.html'));
  const {click,option,tab,preview,html} = page;
  page.start(4);
  click(option('group',computation));
  // The group's name is derived from this member. Switching back to a
  // summary must not restore a hidden name in the frozen card or its links.
  tab('values');click(option('value',/^Weekly Active Users count$/));
  preview();
  absent(html(),['Weekly Active Users count']);
  tab('groups');click(option('group',computation));
  preview();
  absent(html(),['Weekly Active Users count',...members]);
  click('previewReset');
  summaryOnly(page);
  // One arrow between the two summaries represents both about and relatedTo.
  // Excluding it must still withhold its parts when the groups open.
  tab('edges');click(page.options('edge').find(el=>el.closest('label').textContent.includes('relatedTo')));
  tab('groups');click(option('group',computation));
  tab('nodes');click(option('node',/^sql_equality\.py$/));
  tab('edges');click(option('edge',/^executor$/));
  tab('values');click(option('value',/^2026-06-28$/));
  const repeated = option('value',/^human:jsmith@acme$/);
  click(page.all('[data-hide-everywhere]').find(el=>el.dataset.hideEverywhere===repeated.dataset.previewValue));
  const hidden = ['sql_equality.py','2026-06-28','human:jsmith@acme'];
  tab('groups');click(option('group',metric));
  const both = preview();
  assert.equal(both.closed.length,2);
  const count = both.nodes.find(n=>n.label==='Weekly Active Users count');
  assert(!both.edges.some(e=>e.source===count.id && ['about','relatedTo'].includes(e.label)));
  assert(both.edges.some(e=>e.source===count.id && e.label==='derivedFrom'));
  assert(both.edges.some(e=>e.target===count.id && e.label==='dependsOn'));
  assert(html().includes('Jordan Smith'));
  absent(html(),hidden);
  const pair = await boot(html());
  assert.equal(pair.cards().length,2);
  pair.click(pair.cards().find(card=>metric.test(card.textContent)));
  assert.equal(pair.cards().length,1);
  assert.match(pair.cards()[0].textContent,computation);
  assert(pair.$('map').textContent.includes('Jordan Smith'));
  absent(pair.$('map').textContent,[...members,...hidden]);
  pair.click('expandGroups');
  assert.equal(pair.nodes().length,both.nodes.length);
  absent(pair.$('map').textContent,hidden);
  click(option('group',computation));
  assert.equal(preview().closed.length,1);
  absent(html(),[...members,...hidden]);
  click(option('group',computation));
  click(option('group',metric));
  const edited = preview();
  assert.deepEqual([edited.nodes.length,edited.closed[0].ids.length],[14,6]);
  assert(!edited.edges.some(e=>e.label==='executor'));
  assert(edited.nodes.some(n=>n.label==='run-on-bq.md'));
  const file = await page.download();
  absent(file,[...privateMembers,...hidden]);
  const copy = await boot(file);
  copy.click('expandGroups');
  assert.equal(copy.nodes().length,14);
  assert(copy.$('map').textContent.includes('run-on-bq.md'));
  absent(copy.$('map').textContent,hidden);
}

async function switchingGroups() {
  const page = await boot(read('acme-groups.html'));
  const {click,option,tab,preview,html,set,$} = page;
  page.start(4);
  // A group-to-group arrow represents two different directed edges.
  // Neither should return as the sender permits one, then both endpoints.
  tab('edges');
  click(option('edge',/^about$/));
  tab('groups');
  click(option('group',computation));
  const between = ({nodes,edges})=>{
    const byID=new Map(nodes.map(n=>[n.id,n.label]));
    return edges.filter(e=>byID.get(e.source)==='Weekly Active Users count'&&
      byID.get(e.target)!=='User Events').map(e=>e.label);
  };
  assert(!between(preview()).includes('about'));
  click(option('group',metric));
  const pair=preview();
  assert(!between(pair).some(name=>name==='about'||name==='relatedTo'));
  assert(pair.edges.some(e=>e.label==='dependsOn'),'Reverse arrow was suppressed');
  click('previewReset');
  summaryOnly(page);
  // Limit the bulk action to a search, and verify a local hide still
  // reports matches in a second group after we remove the first one.
  set('previewSearch','Community 2');
  click('previewInclude');
  assert.equal(preview().closed.length,1);
  tab('values');
  click(option('value',/^human:jsmith@acme$/));
  tab('groups');
  click(option('group',metric));
  click(option('group',computation));
  preview();
  assert(!$('previewRepeat').hidden);
  assert.match($('previewLocation').textContent,/human:jsmith@acme/);
  click('previewHideAll');
  preview();
  absent(html(),['human:jsmith@acme']);
  click('previewExclude');
  summaryOnly(page);
  click('previewBack');
  click('downloadVisible');
  summaryOnly(page);
  assert($('previewRules').hidden);
}

async function typeGroups() {
  // Give a Field an overlong subtitle. Neither the preview nor the offline
  // inspector should have access to the tail clipped from the drawing.
  const fixture = read('acme-network.html').replace(/(<script type="application\/json" id="data">)([\s\S]*?)(<\/script>)/,
    (_,start,json,end)=>{
      const data = JSON.parse(json);
      data[0].instances.nodes.find(n=>n.label==='event_id').detail='Public field description PRIVATE_TAIL_123';
      return start+JSON.stringify(data).replaceAll('<','\\u003c')+end;
    });
  const sender = await boot(fixture);
  sender.click('layoutBtn');
  await sender.ready(()=>sender.set('direction','TYPES','change'));
  if (!sender.$('layoutPanel').hidden) sender.click('layoutBtn');
  sender.click('collapseGroups');
  sender.start(21);
  sender.click(sender.option('group',/^Field$/));
  const {nodes,closed,summaries} = sender.preview();
  assert.deepEqual([nodes.length,closed.length,closed[0].ids.length,summaries.length],[24,1,4,20]);
  const file = await sender.download();
  absent(file,[...privateMembers,...members,'PRIVATE_TAIL_123','Globally unique event identifier.']);
  const copy = await boot(file);
  assert.equal(copy.cards().length,1);
  assert.match(copy.cards()[0].textContent,/Field/);
  assert.deepEqual(copy.positions(),sender.positions());
  copy.click('expandGroups');
  assert.equal(copy.nodes().length,24);
  for (const label of ['event_id','user_id','event_name','occurred_at']) assert(copy.$('map').textContent.includes(label));
  copy.click(copy.nodes().find(n=>n.textContent.includes('event_id')));
  assert.match(copy.$('inspector').textContent,/Field · Public field.*…/);
}

async function main() {
  const example = await mixedView();
  await redactions();
  await switchingGroups();
  await typeGroups();
  assert.equal(errors.length,0,errors.join('\n'));
  if (process.argv[2]) fs.writeFileSync(process.argv[2],example);
  console.log('Expandable shares passed opt-in, offline drill-down, redactions, re-sharing and type groups.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>windows.forEach(w=>w.close()));
