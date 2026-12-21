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
function checkHierarchy(w,$,all,g,classes,schema){
  const slots=g.slotVocabulary||[],unbound=slots.filter(s=>s.unbound);
  const byName=new Map(slots.map(s=>[s.name,s]));
  const dialog=$('slotsDialog'),query=$('slotSearch'),list=$('slotList');
  const key=(el,key)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}));
  const rows=()=>all('#slotList [role=treeitem]');
  const selected=()=>rows().find(row=>row.getAttribute('aria-selected')==='true');
  const drawing=$('diagram').innerHTML;
  // Search should retain the actual is_a path, without turning mixins into
  // extra parents. Read the path from the flattened, visible tree rows.
  function find(name,definitions){
    fill(w,query,name);
    const visible=rows(),current=selected();
    assert.equal(current?.dataset.name,name);
    let index=visible.indexOf(current),level=Number(current.getAttribute('aria-level'));
    assert(level>=1);
    for(let parent=definitions.get(name).isA;definitions.has(parent);parent=definitions.get(parent).isA){
      while(--index>=0&&Number(visible[index].getAttribute('aria-level'))>=level){}
      const row=visible[index];
      assert.equal(row?.dataset.name,parent,'Missing ancestor '+parent+' of '+name);
      assert.equal(Number(row.getAttribute('aria-level')),--level);
      assert.equal(row.getAttribute('aria-expanded'),'true');
    }
  }

  assert(!$('classesBtn').hidden&&!$('slotsBtn').hidden);
  $('classesBtn').click();
  assert(dialog.open);
  assert.equal(list.getAttribute('role'),'tree');
  find(g.focus,classes);
  fill(w,query,'');
  key(query,'ArrowDown');
  assert.equal(w.document.activeElement,list);
  key(list,'Home');
  if(g.classes.some(c=>classes.has(c.isA))){
    const firstParent=rows().findIndex(row=>row.hasAttribute('aria-expanded'));
    assert(firstParent>=0);
    for(let i=0;i<firstParent;i++)key(list,'ArrowDown');
    if(selected().getAttribute('aria-expanded')==='true')key(list,'ArrowLeft');
    assert.equal(selected().getAttribute('aria-expanded'),'false');
    const collapsed=rows().length;
    key(list,'ArrowRight');
    assert.equal(selected().getAttribute('aria-expanded'),'true');
    assert(rows().length>collapsed);
    key(list,'ArrowLeft');
    assert.equal(rows().length,collapsed);
  }
  $('closeSlots').click();

  // A fully bound vocabulary (MIxS) must be browsable too.
  $('slotsBtn').click();
  assert(dialog.open&&rows().length);
  assert.equal($('slotAll').getAttribute('aria-pressed'),'true');
  key(query,'ArrowDown');
  assert.equal(w.document.activeElement,list);
  key(list,'End');
  assert.equal(selected(),rows().at(-1));
  key(list,'Home');key(list,'Enter');
  assert.equal(w.document.activeElement,$('slotTitle'));
  if(unbound.length){
    $('slotUnbound').click();
    assert.equal($('slotUnbound').getAttribute('aria-pressed'),'true');
    assert(rows().length);
    $('slotAll').click();
  }
  // Biolink treats has a four-level slot path and two class endpoints.
  const slot=schema==='biolink'?byName.get('treats'):schema==='mixs'?byName.get('season'):
    slots.find(s=>classes.has(s.domain)||classes.has(s.range))||slots[0];
  assert(slot,'Missing slot vocabulary in '+schema);
  find(slot.name,byName);
  assert.equal($('slotTitle').textContent,slot.label);
  for(const value of [slot.domain,slot.range]){
    assert($('slotInformation').textContent.includes(value||'Unspecified'));
    if(!classes.has(value))continue;
    const link=all('#slotInformation .slotEnds button').find(el=>el.textContent===value);
    assert(link,'Missing class link to '+value);
    link.click();
    assert(dialog.open);
    assert.equal(selected().dataset.name,value);
    $('slotBack').click();
    assert.equal(query.value,slot.name);
    assert.equal(selected().dataset.name,slot.name);
  }
  if(schema==='biolink'){
    // The global literal becomes a required controlled choice on this owner.
    // Several subclasses also match the search. Open the exact class.
    find('predicate',byName);
    const owner='gene to disease association';
    const uses=()=>all('#slotInformation .treeField');
    const choices=()=>all('#slotInformation .fieldValues strong').map(el=>el.textContent);
    assert.match(all('#slotInformation .slotEnds .rangeTag.literal')[0].parentElement.textContent,/uriorcurie/);
    assert.equal(uses().length,108);
    fill(w,$('treeFieldSearch'),owner);
    const use=uses().find(el=>el.dataset.field===owner);
    assert(use&&uses().length<108);
    assert.match(use.closest('tr').querySelector('.rangeTag.enum').parentElement.textContent,/GeneToDiseasePredicateEnum/);
    assert.match(use.closest('tr').textContent,/Required/);
    use.click();
    const expected=['biolink:contributes_to','biolink:associated_with','biolink:affects'];
    assert.deepEqual(choices(),expected);
    all('.treeInlineLinks [data-class]').find(el=>el.dataset.class===owner).click();
    assert.equal(selected().dataset.name,owner);
    assert.equal(all('.treeActive .treeField')[0].dataset.field,'predicate');
    assert.deepEqual(choices(),expected);
    $('slotBack').click();
    assert.equal(query.value,'predicate');
    assert.equal(selected().dataset.name,'predicate');
    assert.equal($('treeFieldSearch').value,owner);
    assert.equal(all('.treeActive .treeField')[0].dataset.field,owner);
    assert.deepEqual(choices(),expected);
  }
  if(schema==='nmdc'){
    // Two unrelated declarations share a spelling. The class-local definition
    // must have its own range and use list, even in the field detail dialog.
    find('subject',byName);
    const subjects=rows().filter(row=>row.dataset.name==='subject');
    assert.equal(subjects.length,2);
    const checkUse=(owner,range)=>{
      const end=all('#slotInformation .slotEnds .rangeTag.object')[0];
      assert.equal(end.parentElement.querySelector('button').dataset.class,range);
      assert.deepEqual(all('#slotInformation .treeField').map(el=>el.dataset.field),[owner]);
    };
    checkUse('FunctionalAnnotation','GeneProduct');
    subjects.find(row=>row.textContent.includes('OntologyRelation')).click();
    checkUse('OntologyRelation','OntologyClass');
    $('slotUses').click();
    assert($('fieldDialog').open);
    assert.deepEqual(all('#fieldList [data-owner]').map(el=>el.dataset.owner),['OntologyRelation']);
    $('closeField').click();
    $('slotsBtn').click();
    $('slotBack').click();
    checkUse('FunctionalAnnotation','GeneProduct');
  }
  if(schema==='meta'){
    find('maximum_number_dimensions',byName);
    const ends=all('#slotInformation .slotEnds .rangeTag');
    assert(ends.at(-1).classList.contains('literal'));
    assert.match(ends.at(-1).parentElement.textContent,/integer or boolean/);
    assert(selected().querySelector('.rangeTag.literal'));
  }
  $('closeSlots').click();
  if(unbound.length)checkUnbound(w,$,all,byName,unbound);
  assert.equal($('diagram').innerHTML,drawing,'Browsing a hierarchy changed the drawing');
}

function checkUnbound(w,$,all,byName,unbound){
  // Pick a real unbound declaration and follow its hierarchy from search.
  const children=unbound.filter(s=>byName.has(s.isA));
  const slot=children.find(s=>s.mixins.length)||children[0]||unbound[0];
  fill(w,$('search'),slot.name);
  const hit=all('#results button').find(b=>b.firstChild.textContent===slot.name&&b.textContent.includes('Global slot'));
  assert(hit);hit.click();
  assert($('slotsDialog').open&&$('slotTitle').textContent===slot.label);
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

async function checkTreeSync(schema,{w,$,all,draw}){
  $('slotsBtn').click();
  $('dockTree').click();
  const rows=()=>all('#treeDock [role=treeitem]');
  const selected=()=>rows().find(row=>row.getAttribute('aria-selected')==='true');
  const pick=(kind,id)=>{
    const item=all('#map [data-'+kind+'][transform]').find(el=>el.dataset[kind]===id);
    assert(item,'Missing '+kind+' '+id);
    item.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  };
  if(schema==='biolink'){
    $('treeCollapse').click();
    assert(!rows().some(row=>row.dataset.name==='subject'));
    pick('edge','gene to disease association.subject');
    assert.equal(selected().dataset.name,'subject');
    const parent=rows().find(row=>row.dataset.name==='association slot');
    assert.equal(parent.getAttribute('aria-expanded'),'true');
    assert.equal(selected().getAttribute('aria-level'),'2');
    rows().find(row=>row.dataset.name==='object').click();
    assert.equal(all('#inspector h1')[0].textContent,'object');
    return;
  }
  // Exercise each direction independently. The two NMDC subject slots
  // should resolve to different edges, even when neither is visible yet.
  for(const owner of ['OntologyRelation','FunctionalAnnotation']){
    fill(w,$('slotSearch'),'subject');
    const local=owner==='OntologyRelation';
    const row=rows().find(el=>el.dataset.name==='subject'&&el.textContent.includes('OntologyRelation')===local);
    await draw(()=>row.click());
    assert.equal(all('#inspector h1')[0].textContent,'subject');
    pick('node',owner);
    assert.equal(selected().dataset.name,owner);
    pick('edge',owner+'.subject');
    assert.equal(selected().dataset.name,'subject');
    assert.equal(selected().textContent.includes('OntologyRelation'),local);
  }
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
    async function draw(action){
      const before=action?$('diagram').dataset.ready:undefined,deadline=Date.now()+30000;
      action?.();
      while($('diagram').dataset.ready===before){
        if(errors.length)throw errors[0];
        if(Date.now()>deadline)throw Error('No drawing. '+$('loading').textContent);
        await new Promise(done=>setTimeout(done,10));
      }
    }
    await draw();
    const graphs=JSON.parse($('data').textContent);
    assert.equal(graphs.length,1);
    const nodes=all('#map [data-node]'),links=all('#map [data-edge][transform]');
    assert(nodes.length&&!$('viewsBtn').disabled&&!$('export').disabled);
    for(const el of all('#map [transform],#map path')){
      assert(!/NaN|Infinity/.test(el.getAttribute('transform')||el.getAttribute('d')));
    }
    const result=await check({w,$,all,g:graphs[0],nodes,links,draw});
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
    checkHierarchy(w,$,all,g,classes,name);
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
    assert(!g.profile&&!g.attributeTable&&!g.baseline&&!g.slotVocabulary&&!g.hierarchy);
    assert($('slotsBtn').hidden&&$('classesBtn').hidden);
    assert(g.classes.length<preview.classes);
    assert.equal(saved.name,'Focused excerpt');
    assert.equal($('activeView').textContent,saved.name);
    for(const count of [saved.nodes.length,nodes.length,g.classes.length])assert.equal(count,preview.nodes);
    for(const count of [saved.edges.length,links.length,g.relationships.length])assert.equal(count,preview.links);
  });
  if(name==='biolink'||name==='nmdc')await open(file,ctx=>checkTreeSync(name,ctx));
  console.log(name+' · '+preview.nodes+' nodes, '+preview.links+' links, '+preview.attrs+' focus attributes · offline replay passed');
}
async function main(){
  for(const name of ['biolink','nmdc','mixs','meta']){
    try{await verify(name)}catch(error){console.error(name);throw error}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
