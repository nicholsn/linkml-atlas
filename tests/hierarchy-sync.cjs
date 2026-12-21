// Run node tests/hierarchy-sync.cjs after generating demo.html.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();
for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));
const source=fs.readFileSync(path.join(__dirname,'..','demo.html'),'utf8');
const {window:w}=new JSDOM(source,{
  url:'file:///demo.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){
    for(const [name,size] of [['clientWidth',940],['clientHeight',570]]){
      Object.defineProperty(w.HTMLElement.prototype,name,{get(){return this.id==='surface'?size:0}});
    }
    w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
    w.HTMLDialogElement.prototype.close??=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  }
});
const $=id=>w.document.getElementById(id),all=css=>[...w.document.querySelectorAll(css)];
const tree=()=>all('#treeDock [role=treeitem]');
const row=name=>tree().find(el=>el.dataset.name===name);
const item=(kind,id)=>all('#map [data-'+kind+'][transform]').find(el=>el.dataset[kind]===id);
function pick(kind,id){
  const el=item(kind,id);
  assert(el,'Missing graph '+kind+' '+id);
  el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
}
function search(value){
  $('slotSearch').value=value;
  $('slotSearch').dispatchEvent(new w.Event('input',{bubbles:true}));
}
function expectTree(tab,name,owner){
  assert.equal($('treeDock').hidden,false);
  assert.equal($(tab).getAttribute('aria-pressed'),'true');
  const chosen=tree().filter(el=>el.getAttribute('aria-selected')==='true');
  assert.deepEqual(chosen.map(el=>el.dataset.name),[name]);
  assert.equal($('slotList').getAttribute('aria-activedescendant'),chosen[0].id);
  if(owner)assert(chosen[0].textContent.includes(owner),'Expected '+owner+'.'+name);
}
function geometry(){
  return {
    scope:$('scope').textContent,count:$('count').textContent,
    items:all('#map [data-node], #map [data-edge]').map(el=>[
      el.dataset.node||el.dataset.edge,el.getAttribute('transform')||el.querySelector('path').getAttribute('d')
    ])
  };
}
async function draw(action){
  const before=action?$('diagram').dataset.ready:undefined,end=Date.now()+10000;
  action?.();
  while($('diagram').dataset.ready===before){
    if(errors.length)throw errors[0];
    if(Date.now()>end)throw Error('No diagram after '+action);
    await new Promise(done=>setTimeout(done,10));
  }
}
async function main(){
  await draw();
  $('classesBtn').click();
  $('dockTree').click();
  const initial=geometry();
  pick('node','Person');
  expectTree('classTree','Person');
  const person=item('node','Person').querySelector('.shape').getAttribute('stroke-width');
  $('treeCollapse').click();
  assert(!row('Movie'));
  pick('node','Movie');
  expectTree('classTree','Movie');
  for(const name of ['Entity','CreativeWork'])assert.equal(row(name).getAttribute('aria-expanded'),'true');

  // Selecting a neighbor should give the same highlight as a graph click.
  row('Person').click();
  assert.equal(all('#inspector h1')[0].textContent,'Person');
  assert.equal(item('node','Person').querySelector('.shape').getAttribute('stroke-width'),person);
  pick('edge','Movie.studio');
  expectTree('slotTree','studio','Movie');
  const studio=item('edge','Movie.studio').querySelector('.edgebox').getAttribute('stroke-width');
  pick('edge','LocationUse');
  expectTree('slotTree','locations','Movie');
  row('studio').click();
  assert.equal(all('#inspector h1')[0].textContent,'studio');
  assert.equal(item('edge','Movie.studio').querySelector('.edgebox').getAttribute('stroke-width'),studio);
  pick('edge','ActedIn');
  expectTree('classTree','ActedIn');
  assert.deepEqual(geometry(),initial,'Picking visible classes or links changed the drawing');

  // A role not drawn on the compact edge can be opened directly. Graph
  // Back restores the original projection and the matching tree selection.
  $('slotTree').click();
  await draw(()=>row('object').click());
  expectTree('slotTree','object','ActedIn');
  assert(item('edge',JSON.stringify(['ActedIn','target'])));
  await draw(()=>$('back').click());
  expectTree('classTree','ActedIn');
  assert.deepEqual(geometry(),initial);

  // An expanded binary relationship has separate participant slots.
  await draw(()=>$('expand').click());
  const expanded=geometry();
  pick('edge',JSON.stringify(['ActedIn','target']));
  expectTree('slotTree','object','ActedIn');
  pick('edge',JSON.stringify(['LocationUse','source']));
  expectTree('slotTree','locations','Movie');
  row('object').click();
  assert.equal(all('#inspector h1')[0].textContent,'object');
  assert.deepEqual(geometry(),expanded);

  // Search is exploratory. Only activating a result selects in the network.
  search('runtime_minutes');
  assert.equal(all('#inspector h1')[0].textContent,'object');
  $('slotList').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  expectTree('slotTree','runtime_minutes','Movie');
  assert.equal(all('#inspector .fieldMatch')[0].dataset.field,'runtime_minutes');
  pick('edge','Movie.studio');
  assert.equal($('slotSearch').value,'');
  expectTree('slotTree','studio','Movie');
  search('stu');
  pick('edge','Movie.studio');
  assert.equal($('slotSearch').value,'stu');
  assert.deepEqual(geometry(),expanded);

  // Undocked browsing should open on the selected edge and leave the
  // drawing alone until the explicit Show in graph action.
  $('closeDock').click();
  pick('edge','Screening.movie');
  $('slotsBtn').click();
  assert.equal($('slotTitle').textContent,'movie');
  search('studio');
  $('treeShowGraph').click();
  assert(!$('slotsDialog').open);
  assert.equal(all('#inspector h1')[0].textContent,'studio');
  assert.deepEqual(geometry(),expanded);

  // One class can describe multiple edges between the same two records.
  pick('node','Movie');
  $('classesBtn').click();$('dockTree').click();
  await draw(()=>$('instances').click());
  pick('edge','$.credits[0]');
  expectTree('classTree','ActedIn');
  const credits=geometry(),matches=$('treeGraphMatches');
  assert.equal(matches.options.length,4);
  assert.match(matches.selectedOptions[0].textContent,/The Cartographer/);
  const narrator=[...matches.options].find(o=>o.textContent.includes('Narrator'));
  assert(narrator);
  matches.value=narrator.value;
  matches.dispatchEvent(new w.Event('change'));
  assert.match($('inspector').textContent,/Narrator/);
  assert.deepEqual(geometry(),credits);
  pick('node','person:mara');
  expectTree('classTree','Person');
  await draw(()=>$('types').click());
  pick('edge',JSON.stringify(['type','movie:after-rain']));
  expectTree('classTree','Movie');
  assert.deepEqual(errors,[]);
  console.log('Class and slot tree synchronization, relationship roles and stable geometry passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
