// Run node tests/generalization-viewer.cjs [gallery-directory] [svg-directory]
// on the four standalone schemas. No downloads or web server needed.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const gallery=process.argv[2]||path.join(__dirname,'..','gallery');
const output=process.argv[3];
if(output)fs.mkdirSync(output,{recursive:true});

// Intercept the actual file from Export SVG before interacting with the view.
async function snapshot(w,$,name,nodes,links){
  let file,filename;
  w.URL.createObjectURL=blob=>{file=blob;return 'blob:atlas-test'};
  w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
  $('export').click();
  assert.match(filename,/\.svg$/);
  assert.match(file.type,/image\/svg\+xml/);
  const xml=await new Promise((resolve,reject)=>{
    const reader=new w.FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsText(file);
  });
  const svg=new w.DOMParser().parseFromString(xml,'image/svg+xml');
  assert.equal(svg.documentElement.nodeName,'svg');
  assert(!svg.querySelector('parsererror,script,[tabindex],#map[transform],#mini,.faded'));
  assert.equal(svg.querySelectorAll('#map [data-node]').length,nodes.length);
  assert.equal(svg.querySelectorAll('#map [data-edge][transform]').length,links.length);
  const [x,y,width,height]=svg.documentElement.getAttribute('viewBox').split(' ').map(Number);
  assert(Number.isFinite(x+y+width+height)&&width>0&&height>0);
  if(output)fs.writeFileSync(path.join(output,name+'.svg'),xml);
}

function fill(w,input,text){
  input.value=text;input.dispatchEvent(new w.Event('input'));
}
function checkSlots(w,$,all,g,classes){
  const slots=g.slotVocabulary||[],unbound=slots.filter(s=>s.unbound);
  assert.equal($('slotsBtn').hidden,!slots.length);
  if(!slots.length)return;
  const byName=new Map(slots.map(s=>[s.name,s]));
  const dialog=$('slotsDialog'),query=$('slotSearch'),list=$('slotList');
  const key=(el,key)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}));
  $('slotsBtn').click();
  assert(dialog.open&&list.children.length===unbound.length);
  key(query,'ArrowDown');
  assert.equal(w.document.activeElement.id,'slotList');
  key(list,'End');
  assert(list.lastElementChild.getAttribute('aria-selected')==='true');
  key(list,'Home');key(list,'Enter');
  assert.equal(w.document.activeElement.id,'slotTitle');
  $('slotAll').click();
  assert.equal(list.children.length,slots.length);
  const bound=slots.find(s=>classes.has(s.domain)||classes.has(s.range));
  if(bound){
    fill(w,query,bound.name);
    assert.equal($('slotTitle').textContent,bound.label);
    for(const value of [bound.domain,bound.range]){
      assert($('slotInformation').textContent.includes(value||'Unspecified'));
      if(classes.has(value))assert(all('.slotEnds button').some(el=>el.textContent===value));
    }
  }
  $('closeSlots').click();

  // Pick a real unbound declaration and follow its hierarchy from search.
  const children=unbound.filter(s=>byName.has(s.isA));
  const slot=children.find(s=>s.mixins.length)||children[0]||unbound[0];
  fill(w,$('search'),slot.name);
  const hit=all('#results button').find(b=>b.firstChild.textContent===slot.name&&b.textContent.includes('Global slot'));
  assert(hit);hit.click();
  assert(dialog.open&&$('slotTitle').textContent===slot.label);
  assert($('slotInformation').textContent.includes(slot.description));
  const related=name=>all('#slotInformation section button').find(el=>el.textContent===name);
  for(const name of slot.mixins)if(byName.has(name))assert(related(name));
  if(byName.has(slot.isA)){
    related(slot.isA).click();
    assert.equal($('slotTitle').textContent,byName.get(slot.isA).label);
    assert(related(slot.name));
    $('slotBack').click();
    assert.equal($('slotTitle').textContent,slot.label);
  }
  $('closeSlots').click();
}

async function open(html,check){
  const errors=[],vc=new VirtualConsole();
  for(const event of ['error','jsdomError'])vc.on(event,e=>errors.push(e));
  const {window:w}=new JSDOM(html,{
    url:'file:///atlas.html',pretendToBeVisual:true,runScripts:'dangerously',virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
    }
  });
  const $=id=>w.document.getElementById(id),all=q=>[...w.document.querySelectorAll(q)];
  try{
    assert(!all('script[src],link[rel="stylesheet"][href],iframe[src]').length);
    const deadline=Date.now()+30000;
    while(!$('diagram').dataset.ready){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error('No drawing. '+$('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
    const graphs=JSON.parse($('data').textContent);
    assert.equal(graphs.length,1);
    const nodes=all('#map [data-node]'),links=all('#map [data-edge][transform]');
    assert(nodes.length&&!$('viewsBtn').disabled&&!$('export').disabled);
    for(const el of all('#map [transform],#map path')){
      assert(!/NaN|Infinity/.test(el.getAttribute('transform')||el.getAttribute('d')));
    }
    const result=await check({w,$,all,g:graphs[0],nodes,links});
    if(errors.length)throw errors[0];
    return result;
  }finally{w.close()}
}

async function verify(name){
  const file=fs.readFileSync(path.join(gallery,name+'.html'),'utf8');
  const preview=await open(file,async({w,$,all,g,nodes,links})=>{
    const classes=new Map(g.classes.map(c=>[c.id,c]));
    const focus=classes.get(g.focus);
    assert(focus&&nodes.some(el=>el.dataset.node===focus.id));
    assert(w.document.title.includes(g.schemaName));
    assert.equal($('schema').getAttribute('aria-pressed'),'true');
    assert($('instances').hidden&&$('compare').hidden&&$('layers').hidden);
    assert(!$('attrsLabel').hidden&&$('attrs').checked);
    assert.equal(all('#inspector h1')[0].textContent,focus.label);
    await snapshot(w,$,name,nodes,links);

    // Compute the effective scalar slots independently from the packed or
    // ordinary payload and check the inspector, including inherited fields.
    const attrs=focus.attributes.map(a=>g.attributeTable?g.attributeTable[a]:a)
      .filter(a=>!classes.has(a.range));
    const heading=all('#inspector .section-title').find(el=>el.textContent.startsWith('Attributes'));
    assert(heading);
    assert.equal(Number(heading.querySelector('span').textContent),attrs.length);
    const rows=all('#inspector .row').map(row=>row.textContent);
    for(const attr of attrs){
      assert(rows.some(row=>row.includes(attr.name)&&row.includes(attr.range)),
        'Missing attribute '+attr.name);
    }
    const fieldFilter=all('#inspector input[aria-label*="attributes"]')[0];
    if(attrs.length>12){
      assert(fieldFilter);
      const visible=()=>all('#inspector .row').filter(el=>!el.hidden);
      fill(w,fieldFilter,'__non_matching__');
      assert.equal(visible().length,0);
      fill(w,fieldFilter,attrs[0].name);
      assert(visible().some(el=>el.textContent.includes(attrs[0].name)));
      fill(w,fieldFilter,'');
      assert.equal(visible().length,attrs.length);
    }
    checkSlots(w,$,all,g,classes);
    fill(w,$('search'),focus.label);
    assert(!$('results').hidden&&all('#results button').some(el=>el.textContent.includes(focus.label)));
    $('filterBtn').click();
    assert(!$('filters').hidden);
    if(links.length)assert(all('#predicateList input').length);
    if(g.profile?.trace){
      const {label,predicates}=g.profile.trace;
      assert(!$('lineage').hidden&&!$('lineage').disabled);
      assert($('lineage').textContent.includes(label));
      const available=new Set(all('#predicateList input').map(el=>el.getAttribute('aria-label')));
      for(const predicate of predicates)assert(available.has(predicate),'Missing preset link '+predicate);
    }
    $('doneFilters').click();
    $('viewsBtn').click();$('viewName').value='Focused excerpt';$('downloadVisible').click();
    assert($('sharePreview').open&&$('previewFrame')?.srcdoc);
    return {html:$('previewFrame').srcdoc,classes:classes.size,attrs:attrs.length,
      nodes:nodes.length,links:links.length};
  });
  // jsdom does not execute srcdoc. Open those exact bytes in a fresh page.
  await open(preview.html,({$,g,nodes,links})=>{
    const saved=JSON.parse($('savedView').textContent);
    assert.equal(g.subgraph.mode,'schema');
    assert(!g.profile&&!g.attributeTable&&!g.baseline&&!g.slotVocabulary);
    assert($('slotsBtn').hidden);
    assert(g.classes.length<preview.classes);
    assert.equal(saved.name,'Focused excerpt');
    assert.equal($('activeView').textContent,saved.name);
    for(const count of [saved.nodes.length,nodes.length,g.classes.length])assert.equal(count,preview.nodes);
    for(const count of [saved.edges.length,links.length,g.relationships.length])assert.equal(count,preview.links);
  });
  console.log(name+' · '+preview.nodes+' nodes, '+preview.links+' links, '+preview.attrs+' focus attributes · offline replay passed');
}
async function main(){
  for(const name of ['biolink','nmdc','mixs','meta']){
    try{await verify(name)}catch(error){console.error(name);throw error}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
