// Run with node tests/hierarchy-viewer.cjs after generating demo.html.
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
const $=id=>w.document.getElementById(id),first=css=>w.document.querySelector(css);
const item=name=>first('#slotList [role=treeitem][data-name="'+name+'"]');
const field=name=>first('#slotInformation button[data-field="'+name+'"]');
const detail=()=>$('slotInformation').textContent;
function click(target){
  const el=typeof target==='string'?$(target):target;
  assert(el&&!el.disabled&&!el.closest('[hidden]'),'Unavailable control '+target);
  el.click();
}
function fill(id,text){
  const el=$(id);el.focus();el.value=text;
  el.dispatchEvent(new w.Event('input',{bubbles:true}));
}
function key(key){
  $('slotList').focus();
  $('slotList').dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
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
  const original=$('diagram').innerHTML;
  click('classesBtn');
  assert($('slotsDialog').open);
  for(const [i,name] of ['Entity','CreativeWork','Movie'].entries()){
    assert.equal(item(name).getAttribute('aria-level'),String(i+1));
  }
  click(item('CreativeWork'));
  assert.match(field('released').closest('tr').textContent,/optional/i);
  key('ArrowLeft');
  assert.equal(item('CreativeWork').getAttribute('aria-expanded'),'false');
  key('ArrowRight');
  assert.equal(item('CreativeWork').getAttribute('aria-expanded'),'true');

  // A narrower requirement on Movie must not replace its parent's rule.
  fill('slotSearch','Movie');
  assert(item('CreativeWork')&&item('Entity'),'Search lost the parent chain');
  click(item('Movie'));
  assert.match(field('released').closest('tr').textContent,/required/i);
  assert.match(field('studio').closest('tr').textContent,/linked record.*Organization/i);
  assert.match(field('locations').closest('tr').textContent,/embedded record.*LocationUse/i);
  fill('treeFieldSearch','LocationUse');
  assert(!field('studio')||field('studio').closest('[hidden]'));
  click(field('locations'));
  click(first('#slotInformation button[data-class="LocationUse"]'));
  assert.equal($('slotTitle').textContent,'LocationUse');
  click(field('predicate'));
  assert.match(detail(),/filmed_in.*A location where scenes were shot/s);
  assert.match(detail(),/set_in.*A location depicted in the story/s);
  click('slotBack');
  assert.equal($('slotTitle').textContent,'Movie');
  assert.equal($('slotSearch').value,'Movie');
  assert.equal($('treeFieldSearch').value,'LocationUse');
  assert.equal(field('locations').getAttribute('aria-expanded'),'true');
  click('closeSlots');
  assert.equal($('diagram').innerHTML,original);

  // Film declares its fields locally, with no global slot vocabulary.
  click('slotsBtn');
  const change=(el,value)=>{
    el.value=value;
    el.dispatchEvent(new w.Event('change',{bubbles:true}));
  };
  change($('treeRange'),'object');
  assert(item('studio')&&item('locations')&&!item('runtime_minutes'));
  change($('treeRange'),'literal');
  assert(item('runtime_minutes')&&!item('studio'));
  change($('treeRange'),'enum');
  assert(item('predicate')&&!item('runtime_minutes'));
  fill('slotSearch','no_such_slot');
  assert(!first('#slotList [role=treeitem]'));
  assert(!$('slotList').hasAttribute('aria-activedescendant'));
  change($('treeRange'),'');
  fill('slotSearch','runtime_minutes');
  assert.match($('slotTitle').textContent,/runtime_minutes/);
  assert.match(detail(),/Movie/);
  assert.match(detail(),/integer/);
  click('closeSlots');
  assert.equal($('diagram').innerHTML,original);

  click('classesBtn');
  fill('treeFieldSearch','');
  change(first('#slotDetails .treeRowTools select'),'object');
  assert(field('studio')&&field('locations')&&!field('released'));
  change(first('#slotDetails .treeRowTools select'),'');
  click(first('.requireFilter'));
  assert(field('released')&&!field('runtime_minutes'));
  click(field('released'));
  click(first('.treeInlineLinks button'));
  assert.equal($('slotTitle').textContent,'released');
  assert.equal(field('Movie').getAttribute('aria-expanded'),'true');
  assert.match(field('CreativeWork').closest('tr').textContent,/Optional/);
  click('slotBack');
  assert.equal(first('.requireFilter').getAttribute('aria-pressed'),'true');
  assert.equal(field('released').getAttribute('aria-expanded'),'true');
  fill('slotSearch','LocationUse');
  click(item('LocationUse'));
  click('dockTree');
  assert(!$('treeDock').hidden);
  fill('slotSearch','Person');
  click('closeDock');
  click('classesBtn');
  assert.equal($('slotTitle').textContent,'Person');
  fill('slotSearch','LocationUse');
  click('dockTree');
  click('fullTree');
  assert($('slotsDialog').open);
  assert.equal($('slotTitle').textContent,'LocationUse');
  await draw(()=>click('treeShowGraph'));
  assert(!$('slotsDialog').open);
  assert.match($('scope').textContent,/LocationUse/);
  assert.deepEqual(errors,[]);
  console.log('Film class hierarchy, effective fields, choices, Back, local slots and graph handoff passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
