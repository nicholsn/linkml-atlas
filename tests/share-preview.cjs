// Run after generating demo.html, acme.html and acme-lineage.html.
// jsdom doesn't execute iframe.srcdoc. Capture the exact preview document,
// compare it with the download, then boot the result as a fresh offline file.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const errors=[],windows=[],vc=new VirtualConsole();
for(const kind of ['jsdomError','error'])vc.on(kind,e=>errors.push(e));
async function until(test,description){
  const end=Date.now()+5000;
  while(!test()){
    if(errors.length)throw errors[0];
    if(Date.now()>end)throw Error('Timeout waiting for '+description);
    await new Promise(done=>setTimeout(done,10));
  }
}
function contents(html){
  const script=id=>JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0]);
  const [graph]=script('data'),saved=script('savedView');
  assert(graph.subgraph);
  const {nodes,edges}=graph.subgraph.mode==='instances'?graph.instances:
    {nodes:graph.classes,edges:graph.relationships};
  const ids=new Set(nodes.map(n=>n.id)),links=new Set(edges.map(e=>e.id));
  for(const e of edges)assert(ids.has(e.source)&&ids.has(e.target),'Link has a missing endpoint');
  assert.deepEqual(new Set(saved.nodes.map(n=>n.id)),ids);
  assert.deepEqual(new Set(saved.edges.map(e=>e.id)),links);
  if(saved.state.anchor)assert(ids.has(saved.state.anchor));
  if(saved.selected)assert(ids.has(saved.selected.node)||links.has(saved.selected.edge));
  for(const [id] of saved.state.branches)assert(links.has(id));
  assert(!saved.branchHistory.length&&!saved.cache.nodes.length&&!saved.cache.edges.length);
  return {nodes,edges,saved};
}
async function boot(source){
  let blob,filename;
  const dom=new JSDOM(source,{
    url:'file:///preview-test.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]])
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:preview-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    },
  });
  const w=dom.window,d=w.document;
  windows.push(w);
  const $=id=>d.getElementById(id);
  const all=selector=>[...d.querySelectorAll(selector)];
  function click(el){
    if(typeof el==='string')el=$(el);
    assert(el&&!el.disabled&&!el.closest('[hidden]'),'Unavailable '+el?.id);
    el.click();
  }
  function set(id,text){
    $(id).value=text;
    $(id).dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  async function ready(action){
    const prior=action?$('diagram').dataset.ready:undefined;
    action?.();
    await until(()=>$('diagram').dataset.ready!==prior,'render');
  }
  function start(name){
    blob=filename=undefined;
    click('viewsBtn');set('viewName',name);click('downloadVisible');
    assert($('sharePreview').open);
    assert.equal(filename,undefined,'Opening the preview downloaded a file');
  }
  const html=()=>$('previewFrame')?.srcdoc||'';
  async function preview(n,e){
    await until(()=>html(),'preview');
    $('previewFrame').dispatchEvent(new w.Event('load'));
    await until(()=>!$('previewDownload').disabled,'preview download');
    const item=contents(html());
    assert.deepEqual([item.nodes.length,item.edges.length],[n,e]);
    return item;
  }
  const tab=kind=>click(d.querySelector('[data-preview-tab="'+kind+'"]'));
  const options=kind=>all('input[data-preview-'+kind+']');
  function toggle(kind,match){
    const matches=options(kind).filter(el=>match.test(el.closest('label').textContent));
    assert(matches.length,'No '+kind+' matching '+match);
    // The detail line can also mention a property (e.g. a dated record).
    click(matches.find(el=>match.test(el.closest('label').querySelector('strong').textContent))||matches[0]);
  }
  const values=pattern=>options('value').filter(input=>
    pattern.test(input.closest('label').querySelector('strong').textContent));
  function everywhere(pattern){
    const input=values(pattern).find(el=>!el.disabled);
    assert(input,'Missing value for global exclusion '+pattern);
    const action=all('[data-hide-everywhere]').find(el=>el.dataset.hideEverywhere===input.dataset.previewValue);
    click(action);
  }
  async function download(){
    const reviewed=html();
    assert.equal(filename,undefined,'Editing the preview downloaded a file');
    click('previewDownload');
    assert.match(filename,/\.html$/);
    assert.match(blob.type,/^text\/html/);
    assert(!$('sharePreview').open);
    const data=await new Promise((resolve,reject)=>{
      const r=new w.FileReader();
      r.onload=()=>resolve(Buffer.from(r.result));r.onerror=reject;r.readAsArrayBuffer(blob);
    });
    assert(data.equals(Buffer.from(reviewed)),'Downloaded bytes differ from the preview');
    return data.toString('utf8');
  }
  await ready();
  return {$,all,click,set,ready,start,preview,options,html,tab,toggle,values,everywhere,download};
}

async function lineage(){
  const page=await boot(read('acme-lineage.html'));
  const {$,click,preview,tab,toggle,options}=page;
  const drawing=$('map').outerHTML;
  page.start('User Events review');
  await preview(8,8);
  tab('nodes');
  const stale=$('previewFrame');
  toggle('node',/User Events/); // The selected node has six incident links.
  stale.dispatchEvent(new stale.ownerDocument.defaultView.Event('load'));
  assert($('previewDownload').disabled,'Earlier preview enabled a download before the new file was ready');
  await preview(7,2);
  assert(!page.html().includes('User Events'));
  tab('edges');
  assert.equal(options('edge').filter(el=>el.disabled).length,6);
  tab('nodes');
  toggle('node',/User Events/);
  await preview(8,8);
  toggle('node',/Weekly Active Users(?! count)/); // Drop the focus without dropping the rest.
  const noFocus=await preview(7,5);
  assert(!noFocus.nodes.some(n=>n.label==='Weekly Active Users'));
  click('previewReset');
  await preview(8,8);
  tab('values');toggle('value',/event_name/);
  const anonymous=await preview(8,8);
  assert(!page.html().includes('event_name'));
  assert(anonymous.nodes.some(n=>/^Record \d+$/.test(n.label)));
  assert($('previewRepeat').hidden);
  toggle('value',/Type · event_id/);
  const originalTypes=await preview(8,8);
  assert(!$('previewRepeat').hidden,'Missing warning about another occurrence of Field');
  assert.match($('previewHitCount').textContent,/of 7 matches/);
  click('previewHideAll');
  const types=await preview(8,8);
  assert(!$('previewClear').hidden);
  assert(!types.nodes.some(n=>n.classId==='Field'));
  assert.equal(types.edges.filter(e=>e.label==='Link').length,4);
  for(const [i,e] of types.edges.entries()){
    assert(e.sharedTag.w<=originalTypes.edges[i].sharedTag.w);
    assert(e.sharedTag.h<=originalTypes.edges[i].sharedTag.h);
  }
  click('previewReset');
  await preview(8,8);
  tab('edges');
  page.set('previewSearch','derivedFrom');
  assert.equal(options('edge').length,2);
  click('previewExclude');
  const bulk=await preview(8,6);
  assert(!bulk.edges.some(e=>e.label==='derivedFrom'));
  assert(!bulk.saved.state.predicates?.includes('derivedFrom'));
  click('previewInclude');
  await preview(8,8);
  tab('nodes');
  for(let i=0;i<8;i++)click(options('node').find(el=>el.checked));
  assert($('previewDownload').disabled,'An empty share could download stale content');
  assert(!page.html());
  click('previewBack');
  assert(!$('sharePreview').open&&$('viewsDialog').open);
  click('closeViews');
  assert.equal($('map').outerHTML,drawing,'Cancel changed the sender’s diagram');

  page.start('PRIVATE_DRAFT_119');
  await preview(8,8);
  tab('nodes');toggle('node',/event_name/);
  await preview(7,7);
  tab('edges');toggle('edge',/derivedFrom/);
  const reduced=await preview(7,6);
  assert.equal(reduced.edges.filter(e=>e.label==='derivedFrom').length,1);
  page.set('previewName',' ');
  assert($('previewDownload').disabled&&!page.html());
  const title='Event trace </script> & <b>fields</b>';
  page.set('previewName',title);
  await until(()=>page.html()&&!page.html().includes('PRIVATE_DRAFT_119'),'updated title');
  const final=await preview(7,6);
  assert.equal(final.saved.name,title);
  const last=page.html();
  click('previewRestart');
  await preview(7,6);
  assert.equal(page.html(),last);
  const file=await page.download();
  assert.equal($('map').outerHTML,drawing,'Download changed the sender’s diagram');
  for(const secret of ['PRIVATE_DRAFT_119','event_name','Analytics API','acme.example',title])
    assert(!file.includes(secret),'Leaked '+secret);
  const copy=await boot(file);
  assert.equal(copy.all('#map [data-node]').length,7);
  assert.equal(copy.all('#map [data-edge][transform]').length,6);
  copy.set('search','event_name');
  assert.equal(copy.all('#results button').length,0);
  await copy.ready(()=>copy.click('all'));
  assert.equal(copy.all('#map [data-edge][transform]').length,6);

  click('closeViews');
  page.start('Weekly Active Users · Shared lineage');
  tab('nodes');toggle('node',/event_name/);
  tab('edges');toggle('edge',/Weekly Active Users → User Events/);
  tab('values');toggle('value',/user_id/);
  const edited=await preview(7,6);
  const metric=edited.nodes.find(n=>n.label==='Weekly Active Users');
  assert(!edited.edges.some(e=>e.source===metric.id&&e.label==='derivedFrom'));
  assert(edited.nodes.some(n=>n.label.startsWith('Record ')));
  const reviewed=await page.download();
  for(const secret of ['user_id','event_name','Analytics API','acme.example'])
    assert(!reviewed.includes(secret),'Unexpected text in reviewed lineage '+secret);
  const third=await boot(reviewed);
  assert.equal(third.all('#map [data-node]').length,7);
  assert.equal(third.all('#map [data-edge][transform]').length,6);
  return reviewed;
}

async function movie(){
  const page=await boot(read('demo.html'));
  const {click,preview,tab,toggle}=page;
  page.start('Class diagram');
  await preview(6,5);
  assert(page.html().includes('runtime_minutes'));
  tab('values');toggle('value',/runtime_minutes/);
  await preview(6,5);
  assert(!page.html().includes('runtime_minutes'));
  click('previewBack');click('closeViews');

  await page.ready(()=>click('instances'));
  page.start('Credits');
  await preview(6,6);
  tab('edges');toggle('edge',/Mara Chen/);
  const one=await preview(6,5);
  assert.equal(one.edges.filter(e=>e.label==='ActedIn').length,2);
  assert.notEqual(page.html().includes('Narrator'),page.html().includes('The Cartographer'));
  click('previewReset');
  await preview(6,6);
  tab('values');toggle('value',/The Cartographer/);
  const redacted=await preview(6,6);
  assert.equal(redacted.edges.filter(e=>e.label==='ActedIn').length,3);
  const file=await page.download();
  assert(!file.includes('The Cartographer'));
  const copy=await boot(file);
  const text=copy.$('map').textContent;
  assert(text.includes('Narrator')&&text.includes('The Musician')&&text.includes('Riverfront scenes'));
  assert.match(text,/billing_order · 1/,'Hiding one role removed its sibling property');
  copy.start('Credits again');
  await copy.preview(6,6);
  assert(!copy.html().includes('The Cartographer'));
}

async function fullBundle(){
  const page=await boot(read('acme.html'));
  const {click,preview,tab,toggle}=page;
  await page.ready(()=>click('all'));
  page.start('Bundle review');
  await preview(32,43);
  tab('values');toggle('value',/2026-06-28/);
  const partial=await preview(32,43);
  assert(!page.html().includes('2026-06-28'));
  assert(partial.nodes.some(n=>n.sharedShape.subtitle.includes('2026-03-01')));
  click('previewExclude');
  const hidden=await preview(32,43);
  assert(hidden.nodes.every(n=>/^Record \d+$/.test(n.label)&&!n.sharedShape.subtitle));
  const html=await page.download();
  for(const text of ['human:jsmith@acme','process:metrics-nightly','2026-03-01','Weekly Active Users'])
    assert(!html.includes(text),'Value retained in file '+text);
  const copy=await boot(html);
  assert.equal(copy.all('#map [data-node]').length,32);
  click('closeViews');
  await page.ready(()=>click('compare'));
  page.start('Change review');
  tab('values');toggle('value',/ParameterType/);
  await preview(8,1);
  const change=await page.download();
  assert(!change.includes('ParameterType'));
  const result=await boot(change);
  assert.match(result.$('map').textContent,/Before · Hidden/);
  assert.match(result.$('map').textContent,/After · string \[1\]/);
}

async function repeatedValues(){
  const page=await boot(read('acme.html'));
  const {$,all,click,set,preview,values,everywhere}=page;
  await page.ready(()=>click('all'));
  page.start('Review');
  page.tab('values');
  const who=/human:jsmith@acme/i;
  const count=item=>item.nodes.filter(n=>who.test(n.label)).length;
  assert.equal(values(who).length,2);
  click(values(who)[0]);
  assert.equal(count(await preview(32,43)),1);
  assert(!$('previewRepeat').hidden);
  assert(all('#previewList mark').some(mark=>who.test(mark.textContent)),'Missing highlighted surviving value');
  set('previewName','For HUMAN:JSMITH@ACME');
  const custom=await preview(32,43);
  assert($('previewName').classList.contains('previewMatch'),'Mixed-case title match was missed');
  // Capture the position-only instruction to the sandbox. The warning has
  // two hits, the title and the one record name that remains in the drawing.
  const before=page.html(),target=custom.nodes.find(n=>who.test(n.label));
  const messages=[];
  $('previewFrame').contentWindow.postMessage=message=>messages.push(message);
  click('previewNext');
  click('previewPrev');
  const jump=messages.find(m=>m.jump===target.id);
  assert(jump&&jump.title&&jump.marks.some(([id,indices])=>id===target.id&&indices.includes(0)));
  assert(!who.test(JSON.stringify(messages)),'The sandbox received raw exclusion text');
  assert.equal(page.html(),before,'Highlight navigation changed the shared file');

  // Scope is the entire drawing, even for a search matching just one of
  // the two dated records. Undoing this rule must leave the local hide in place.
  set('previewSearch','2026-06-30');
  assert.equal(values(who).length,1);
  everywhere(who);
  const masked=await preview(32,43);
  assert.equal(count(masked),0);
  assert(!who.test(masked.saved.name)&&!who.test(page.html()),'The name or the exclusion text leaked');
  assert(!$('previewName').classList.contains('previewMatch'));
  set('previewSearch','');
  assert(values(who).every(el=>el.disabled&&!el.checked));
  assert($('previewRepeat').hidden);
  assert.equal(all('#previewList mark').length,0);
  click('previewRestart');
  await preview(32,43);
  assert(!who.test(page.html()));
  click(all('[data-restore-everywhere]')[0]);
  const restored=await preview(32,43);
  assert.equal(count(restored),1);
  assert.equal(restored.saved.name,'For HUMAN:JSMITH@ACME');
  assert.equal(values(who).filter(el=>!el.checked).length,1);
  assert(!$('previewRepeat').hidden);
  click('previewReset');
  assert.equal(count(await preview(32,43)),2);
  assert($('previewRepeat').hidden);
  assert.equal(all('[data-restore-everywhere]').length,0);

  // With no prior individual hide, the off-list record must be caught too.
  set('previewSearch','2026-07-01');
  assert.equal(values(who).length,1);
  everywhere(who);
  assert.equal(count(await preview(32,43)),0);
  set('previewSearch','');
  // This date also occurs inside the label of a separate usage window.
  const date=/^2026-06-30$/;
  click(values(date)[0]);
  await preview(32,43);
  assert(!$('previewRepeat').hidden,'A remaining date inside a longer label was missed');
  assert(all('#previewList mark').some(mark=>mark.textContent.includes('2026-06-30')));
  click('previewHideAll');
  await preview(32,43);
  assert.equal(all('[data-restore-everywhere]').length,2);
  assert($('previewRepeat').hidden);
  const file=await page.download();
  assert(!who.test(file)&&!file.includes('2026-06-30'));
  assert(file.includes('human:kliu@acme'),'Unrelated record name was removed');
  const copy=await boot(file);
  copy.start('Second copy');
  await copy.preview(32,43);
  assert.equal(copy.all('[data-restore-everywhere]').length,0);
  assert(!who.test(copy.html())&&!copy.html().includes('2026-06-30'));
}

async function crossPropertyMatches(){
  // The same value is present under different keys, as part of a longer
  // record label, and on one of two parallel film credits.
  const fixture=read('demo.html').replace(/(<script type="application\/json" id="data">)([\s\S]*?)(<\/script>)/,
    (_,start,json,end)=>{
      const data=JSON.parse(json),{nodes,edges}=data[0].instances;
      nodes.find(n=>n.label==='Mara Chen').label='Agent RITA VANCE';
      edges.find(e=>e.properties.role==='The Cartographer').properties.role='Rita Vance';
      edges.find(e=>e.properties.role==='Narrator').properties.billing_order=10;
      edges.find(e=>e.properties.note==='Riverfront scenes').properties.note='With rita vance';
      return start+JSON.stringify(data).replaceAll('<','\\u003c')+end;
    });
  const page=await boot(fixture);
  await page.ready(()=>page.click('instances'));
  page.start('Film credits');
  page.tab('values');
  page.everywhere(/^billing_order · 1$/);
  const numbered=await page.preview(6,6);
  assert(numbered.edges.some(e=>e.sharedTag.extra==='billing_order · 10'));
  assert(!numbered.edges.some(e=>e.sharedTag.extra==='billing_order · 1'));
  page.click('previewReset');
  assert.equal(page.values(/rita vance/i).length,3);
  page.tab('edges');
  page.toggle('edge',/filmed_in/);
  page.tab('values');
  page.everywhere(/role · Rita Vance/);
  page.tab('edges');
  page.toggle('edge',/filmed_in/);
  await page.preview(6,6);
  const file=await page.download();
  assert(!/rita vance/i.test(file));
  const copy=await boot(file);
  const text=copy.$('map').textContent;
  assert(text.includes('Narrator')&&text.includes('billing_order · 1'),'An unrelated credit or sibling property was removed');
}

async function main(){
  const reviewed=await lineage();
  await movie();
  await fullBundle();
  await repeatedValues();
  await crossPropertyMatches();
  assert.equal(errors.length,0,errors.join('\n'));
  if(process.argv[2])fs.writeFileSync(process.argv[2],reviewed);
  console.log('Share preview passed byte equality, local and global exclusions, remaining matches, parallel links and offline reopening.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>windows.forEach(w=>w.close()));
