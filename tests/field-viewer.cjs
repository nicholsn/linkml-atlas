// Exercise the rendered offline explorers. Run node tests/field-viewer.cjs [gallery-directory].
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const gallery=process.argv[2]||path.join(__dirname,'..','gallery');

async function open(name,check,edit,fragment=''){
  let file=fs.readFileSync(path.join(gallery,name+'.html'),'utf8');
  if(edit)file=file.replace(/(id="data">)([\s\S]+?)(<\/script>)/,(_,start,source,end)=>{
    const graphs=JSON.parse(source);
    edit(graphs[0]);
    return start+JSON.stringify(graphs).replaceAll('<','\\u003c')+end;
  });
  const errors=[],vc=new VirtualConsole();
  for(const event of ['error','jsdomError'])vc.on(event,e=>errors.push(e));
  const {window:w}=new JSDOM(file,{
    runScripts:'dangerously',url:'file:///atlas.html'+fragment,pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
    }
  });
  const $=id=>w.document.getElementById(id),all=selector=>[...w.document.querySelectorAll(selector)];
  const fill=(el,q)=>{el.value=q;el.dispatchEvent(new w.Event('input',{bubbles:true}))};
  const key=(el,key)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}));
  const selected=()=>all('#fieldList [aria-selected=true]')[0]?.dataset.owner;
  const detail=()=>$('fieldInformation').textContent;
  const close=()=>{$('closeField').click();assert(!$('fieldDialog').open)};
  const find=(q,name)=>{
    fill($('search'),q);
    const hits=all('#results button').filter(hit=>hit.dataset.field===name);
    assert.equal(hits.length,1,'Expected one result for '+name+' from '+q);
    hits[0].click();
    assert($('results').hidden&&$('fieldDialog').open);
    assert.equal($('fieldTitle').firstChild.textContent,name);
  };
  async function draw(action){
    const before=action&&$('diagram').dataset.ready,deadline=Date.now()+30000;
    action?.();
    while($('diagram').dataset.ready===before){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error($('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
  }
  try{
    await draw();
    await check({w,$,all,fill,key,find,selected,detail,close,draw});
    if(errors.length)throw errors[0];
  }finally{w.close()}
}

async function main(){
  await open('mixs',async({w,$,all,fill,key,find,selected,detail,close,draw})=>{
    const drawing=$('diagram').innerHTML;
    const rows=()=>all('#inspector .fieldRow').filter(el=>!el.hidden);
    assert.equal(rows().length,98);
    $('requiredOnly').click();assert.equal(rows().length,12);
    $('requiredOnly').click();
    find('library layout','lib_layout');
    assert.equal(selected(),'MimsSoil');
    assert.equal(all('#fieldList [role=option]').length,275);
    assert.deepEqual(all('.fieldValues strong').map(el=>el.textContent),['other','paired','single','vector']);
    assert.match(detail(),/Recommended/);assert.match(detail(),/MIXS:0000041/);
    close();
    find('collection_date','collection_date');
    assert.equal(selected(),'MimsSoil');
    assert.equal(all('#fieldList [role=option]').length,325);
    assert.match(detail(),/Required/);
    fill($('fieldSearch'),'absentXYZ');assert($('fieldDetails').hidden);
    fill($('fieldSearch'),'');key($('fieldSearch'),'ArrowDown');
    assert.equal(w.document.activeElement,$('fieldList'));
    key($('fieldList'),'End');assert.notEqual(selected(),'MimsSoil');
    key($('fieldList'),'Home');assert.equal(selected(),'MimsSoil');
    key($('fieldList'),'Enter');assert.equal(w.document.activeElement,$('fieldOwner'));
    close();
    find('MIXS:0000829','season');
    assert.equal(selected(),'MimsSoil');
    assert.equal(all('#fieldList [role=option]').length,57);
    assert.equal(all('.fieldValues li').length,4);
    assert.match(detail(),/NCIT:C94733/);assert.match(detail(),/season when sampling/);
    all('.fieldSource button')[0].click();
    assert.equal(selected(),'Soil');assert.match(detail(),/Declared on this class/);
    close();
    find('Soil.season','season');assert.equal(selected(),'Soil');close();
    find('dc:rightsHolder','permit_authority');assert.match(detail(),/close · dc:rightsHolder/);close();
    find('MimsMisip.nucleobase_atom_frac','nucleobase_atom_frac');
    assert.match(detail(),/Minimum value0Maximum value1/);close();
    rows().find(el=>el.dataset.field==='fao_class').click();
    assert($('fieldDialog').open);
    fill(all('#fieldInformation input')[0],'Acrisols');
    assert.equal(all('.fieldValues li').length,1);assert.match(all('.fieldValues li')[0].textContent,/Acrisols/);
    close();
    rows().find(el=>el.dataset.field==='experimental_factor').click();
    assert.match(detail(),/Pattern/);assert.match(detail(),/time series design \[EFO:0001779\]/);close();
    assert.equal($('diagram').innerHTML,drawing,'Looking up a field moved the drawing');

    // The clean sharing template must contain no prior dialog text.
    $('viewsBtn').click();$('downloadVisible').click();
    const shared=$('previewFrame').srcdoc;
    assert(!/NCIT:C94733|dc:rightsHolder|time series design \[EFO:0001779\]/.test(shared));
    assert(!JSON.parse(shared.split('id="data">')[1].split('</script>')[0])[0].enums);
    $('previewBack').click();$('closeViews').click();
    find('Soil.season','season');
    await draw(()=>$('focusField').click());
    assert(!$('fieldDialog').open);
    assert.equal(w.document.activeElement.dataset.field,'season');
    assert(all('#map [data-node="Soil"]').length);
  });
  await open('biolink',async({$,all,fill,find,selected,detail,close})=>{
    find('predicate','predicate');
    assert.equal(selected(),'gene to disease association');
    assert.equal(all('#fieldList [role=option]').length,108);
    assert.match(detail(),/GeneToDiseasePredicateEnum/);
    assert.deepEqual(all('.fieldValues strong').map(el=>el.textContent),
      ['biolink:contributes_to','biolink:associated_with','biolink:affects']);
    fill($('fieldSearch'),'uriorcurie');
    assert.match(detail(),/uriorcurie/);assert.equal(all('.fieldValues li').length,0);
    close();
    $('slotsBtn').click();$('slotAll').click();fill($('slotSearch'),'predicate');
    assert.match($('slotInformation').textContent,/uriorcurie/);
    $('slotUses').click();
    assert(!$('slotsDialog').open&&$('fieldDialog').open);
    assert.equal(selected(),'gene to disease association');assert.match(detail(),/GeneToDiseasePredicateEnum/);
    close();
    find('GeneToDiseasePredicateEnum','predicate');
    assert.equal(selected(),'gene to disease association');close();
  });
  await open('meta',async({find,selected,detail,close})=>{
    find('maximum_number_dimensions','maximum_number_dimensions');
    assert.equal(selected(),'array_expression');
    assert.match(detail(),/integer or boolean/);assert.match(detail(),/maximum number of dimensions/);
    close();
  });
  await open('nmdc',async({$,all,fill,find,selected,detail,close,draw})=>{
    assert($('fieldDialog').open);
    assert.equal(selected(),'Biosample');
    assert.match(detail(),/GeolocationValue/);
    close();
    const diagram=$('map').innerHTML;
    find('Biosample.lat_lon','lat_lon');
    await draw(()=>$('isolateField').click());
    assert.equal($('count').textContent,'2 classes · 1 link');
    assert.equal(all('#map [data-edge][transform]')[0].dataset.edge,'Biosample.lat_lon');
    assert.match($('inspector').textContent,/Reference.*lat_lon/);
    await draw(()=>$('back').click());
    assert.equal($('map').innerHTML,diagram);
    await draw(()=>$('forward').click());
    all('#inspector button').find(b=>b.textContent==='Back to focus').click();
    fill(all('#branchPanel input')[0],'lat_lon');
    assert.equal(all('#branchList .branchToggle').length,1);
    assert.match($('branchList').textContent,/latitude and longitude/);
    $('filterBtn').click();fill($('findPredicate'),'lat_lon');
    assert.equal(all('#predicateList .predicate').length,1);
    assert.match($('predicateList').textContent,/latitude and longitude/);
  },null,'#class=Biosample&field=lat_lon');
  // Exercise a derived enum on a scalar alternative with awkward literal text.
  await open('meta',async({all,find,detail})=>{
    find('maximum_number_dimensions','maximum_number_dimensions');
    assert.match(detail(),/Only explicit values/);
    assert.match(detail(),/<em>value<\/em>/);
    assert(!all('#fieldInformation em').length);
  },g=>{
    const owner=g.classes.find(c=>c.id==='array_expression');
    const field=owner.attributes.map(a=>g.attributeTable?g.attributeTable[a]:a)
      .find(a=>a.name==='maximum_number_dimensions');
    field.rangeExpression.any_of.push({range:'CustomEnum'});
    field.range+=' or CustomEnum';
    g.enums.push({name:'CustomEnum',values:[{text:'<em>value</em>'}],dynamic:true});
  });
  console.log('Field discovery, class uses, constraints, enum choices, required filtering, focus and excerpt isolation passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
