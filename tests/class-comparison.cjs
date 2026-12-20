// Run node tests/class-comparison.cjs after generating demo.html and the gallery.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name+'.html'),'utf8');

async function examine(html,test,hash=''){
  let blob,filename;
  const errors=[],vc=new VirtualConsole();
  for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));
  const {window:w}=new JSDOM(html,{
    runScripts:'dangerously',pretendToBeVisual:true,url:'file:///class-test.html'+hash,virtualConsole:vc,
    beforeParse(w){
      for(const [name,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,name,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:comparison-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    }
  });
  const $=id=>w.document.getElementById(id),all=css=>[...w.document.querySelectorAll(css)];
  const click=id=>{assert($(id)&&!$(id).closest('[hidden]')&&!$(id).disabled,'Unavailable '+id);$(id).click()};
  async function draw(id){
    const before=id?$('diagram').dataset.ready:undefined,deadline=Date.now()+30000;
    if(id)click(id);
    while($('diagram').dataset.ready===before){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error('Layout stalled '+$('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
  }
  function change(id,value){
    $(id).value=value;
    $(id).dispatchEvent(new w.Event(id==='classFieldSearch'?'input':'change',{bubbles:true}));
  }
  function pair(left,right){
    assert($('classComparison').open);
    for(const [id,chosen,other] of [['classLeft',left,right],['classRight',right,left]]){
      assert.equal($(id).value,chosen);
      assert([...$(id).options].find(o=>o.value===other)?.disabled);
    }
  }
  const rows=()=>all('#classRows tr[data-field]').filter(row=>!row.hidden);
  const names=()=>rows().map(row=>row.dataset.field).sort();
  const scope=key=>all('#classComparison [data-scope="'+key+'"]')[0];
  function counts(expected){
    for(const [key,value] of Object.entries(expected)){
      assert.equal(Number(scope(key).querySelector('.total').textContent),value,key+' count');
    }
  }
  function expand(name){
    rows().find(r=>r.dataset.field===name).querySelector('.expandField').click();
    return all('#classRows tr[data-details]').find(r=>!r.hidden&&r.dataset.details===name);
  }
  function csv(){
    click('classCSV');
    assert.match(filename,/\.csv$/i);
    return new Promise((resolve,reject)=>{
      const reader=new w.FileReader();
      reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsText(blob);
    });
  }
  try{
    await draw();
    await test({$,click,draw,change,pair,rows,names,counts,scope,expand,csv});
    if(errors.length)throw errors[0];
  }finally{w.close()}
}

async function main(){
  await examine(read('gallery/mixs-comparison'),async({$,click,change,pair,rows,names,counts,scope,expand,csv})=>{
    const drawing=$('diagram').innerHTML;
    pair('Mims','MigsBa');
    click('closeComparison');click('compareClasses');pair('Mims','MigsBa');
    const totals={all:61,shared:44,left:2,right:15,constraint:4,guidance:11,same:29};
    counts(totals);
    assert.equal(new Set(names()).size,61);
    for(const [key,n] of Object.entries(totals)){
      scope(key).click();assert.equal(rows().length,n);
      if(key==='shared')assert.equal(rows().filter(r=>r.dataset.kind==='same').length,29);
      else if(key!=='all')assert(rows().every(r=>r.dataset.kind===key));
      if(key==='left')assert.deepEqual(names(),['mid','size_frac']);
      if(key==='constraint')assert.deepEqual(names(),['assembly_qual','assembly_software','number_contig','ref_biomaterial']);
      if(key==='guidance')assert(names().includes('lib_layout'));
    }
    scope('all').click();click('classRequired');
    assert.equal(rows().length,16);assert(names().includes('number_contig'));assert(!names().includes('lib_layout'));
    change('classFieldSearch','number contig');assert.deepEqual(names(),['number_contig']);
    assert.match(rows()[0].textContent,/Required/i);
    const filtered=await csv();
    assert.match(filtered,/"number_contig","Constraints".*"Mims".*"Recommended".*"MigsBa".*"Required"/);
    assert.doesNotMatch(filtered,/collection_date|lib_layout/);
    const details=expand('number_contig');
    assert.match(details.textContent,/MIXS:0000060/);
    assert.match(details.textContent,/Total number of contigs/);
    assert.equal(details.querySelectorAll('.inspectUse').length,2);
    for(const [i,use] of details.querySelectorAll('.inspectUse').entries()){
      use.click();assert($('fieldDialog').open);
      assert.equal($('fieldList').querySelector('[aria-selected=true]').dataset.owner,['Mims','MigsBa'][i]);
      assert.equal($('fieldTitle').firstChild.textContent,'number_contig');
      click('closeField');pair('Mims','MigsBa');
    }
    change('classFieldSearch','nothing matches this field');
    assert.equal(rows().length,0);assert(!$('classRows').textContent.includes('Total number of contigs'));
    assert($('classCSV').disabled&&!$('pairEmpty').hidden);click('clearPair');assert.equal(rows().length,61);
    change('classFieldSearch','MIXS:0000041');assert.deepEqual(names(),['lib_layout']);
    click('clearPair');
    click('swapClasses');pair('MigsBa','Mims');counts({...totals,left:15,right:2});
    change('comparePreset','1');pair('MigsBa','MigsEu');counts({all:61,shared:57,left:2,right:2});
    change('comparePreset','2');pair('MimsSoil','MimsWater');counts({all:173,shared:50,left:48,right:75});
    assert.match(expand('collection_date').textContent,/\bMims\b/);
    const origins=[...expand('elev').querySelectorAll('dt')].filter(dt=>dt.textContent==='Declarations')
      .map(dt=>dt.nextElementSibling.textContent);
    assert.deepEqual(origins,['Soil (required) · Mims (recommended)','Water (recommended) · Mims (recommended)']);
    change('comparePreset','0');pair('Mims','MigsBa');
    click('closeComparison');assert(!$('classComparison').open);
    assert.equal($('diagram').innerHTML,drawing,'Comparison changed the graph');
  });
  await examine(read('gallery/mixs'),({$,pair,counts,expand})=>{
    pair('MimsSoil','MimsWater');counts({shared:50,left:48,right:75});
    expand('season').querySelector('.inspectUse').click();
    assert($('fieldDialog').open);
    assert.equal($('fieldList').querySelector('[aria-selected=true]').dataset.owner,'MimsSoil');
  },'#left=MimsSoil&right=MimsWater');

  let excerpt;
  await examine(read('demo'),async({$,click,draw,change,pair,names,counts,expand})=>{
    const drawing=$('diagram').innerHTML;
    click('compareClasses');assert.equal($('classLeft').value,'Movie');
    change('classRight','Person');pair('Movie','Person');counts({all:9,shared:2,left:4,right:3});
    change('classFieldKind','reference');counts({all:4,shared:0,left:2,right:2});
    assert.deepEqual(names(),['home_city','locations','studio','works_for']);
    click('classRequired');assert.deepEqual(names(),['works_for']);click('classRequired');
    change('classFieldKind','attribute');counts({all:5,shared:2,left:2,right:1});
    assert.match(expand('name').textContent,/Named/);
    change('classLeft','Organization');change('classRight','Place');pair('Organization','Place');
    counts({all:2,shared:2,left:0,right:0,constraint:0,guidance:0});
    click('closeComparison');click('compareClasses');assert($('classComparison').open);click('closeComparison');
    assert.equal($('diagram').innerHTML,drawing);
    click('viewsBtn');click('downloadVisible');excerpt=$('previewFrame').srcdoc;
    assert(excerpt);click('previewBack');click('closeViews');
    await draw('compare');assert($('compareClasses').hidden);assert.match($('inspector').textContent,/Schema comparison/);
    await draw('instances');assert($('compareClasses').hidden);
    await draw('schema');assert(!$('compareClasses').hidden);
  });
  await examine(excerpt,({$})=>{
    assert($('compareClasses').hidden);assert(!$('classComparison')?.open);
  },'#left=Movie&right=Person');
  console.log('Class comparisons passed for MIxS, inherited fields, references, releases and shared excerpts.');
}

main().catch(error=>{console.error(error);process.exitCode=1});
