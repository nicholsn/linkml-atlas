// Run node tests/class-matrix.cjs after generating demo.html and the gallery.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name+'.html'),'utf8');

async function examine(source,check){
  let blob,filename;
  const errors=[],vc=new VirtualConsole();
  for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));
  const {window:w}=new JSDOM(source,{
    url:'file:///matrix.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:matrix-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    }
  });
  const $=id=>w.document.getElementById(id),all=selector=>[...w.document.querySelectorAll(selector)];
  function click(target){
    const el=typeof target==='string'?$(target):target;
    assert(el&&!el.disabled&&!el.closest('[hidden]'),'Unavailable '+target);el.click();
  }
  function change(id,value){
    $(id).value=value;
    $(id).dispatchEvent(new w.Event($(id).tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  const rows=()=>all('#matrixRows tr[data-field]').filter(r=>!r.hidden);
  const cells=name=>[...rows().find(r=>r.dataset.field===name).querySelectorAll('td[data-state]')];
  const ids=name=>cells(name).map(c=>c.dataset.class);
  const choose=id=>click(all('#matrixChoices input[type=checkbox]').find(el=>el.value===id));
  function download(id){
    blob=filename=null;
    click(id);assert.match(filename,id==='classCSV'?/\.csv$/i:/\.svg$/i);
    return new Promise((resolve,reject)=>{
      const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);
    });
  }
  try{
    const deadline=Date.now()+30000;
    while(!$('diagram').dataset.ready){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error($('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
    await check({w,$,all,click,change,rows,cells,ids,choose,download});
    if(errors.length)throw errors[0];
  }finally{w.close()}
}

async function main(){
  await examine(read('gallery/mixs-matrix'),async({w,$,all,click,change,rows,cells,ids,download})=>{
    const drawing=$('diagram').innerHTML;
    const columns=JSON.parse($('data').textContent)[0].initialMatrix;
    assert.equal(columns.length,13);
    assert($('classComparison').open&&!$('matrixPanel').hidden);
    click('closeComparison');click('compareClasses');
    assert($('classComparison').open&&!$('matrixPanel').hidden);
    assert.deepEqual(ids('number_contig'),columns);
    for(const [scope,count] of Object.entries({shared:27,unique:11,variable:94,mixed:43,universal:10,all:116})){
      click(all('#matrixScopes [data-scope="'+scope+'"]')[0]);assert.equal(rows().length,count,scope);
    }
    for(const [state,any,mims] of [['Required',38,10],['Recommended',76,28],['Optional',50,8],['Absent',89,70]]){
      click(all('#matrixLegend button[data-state="'+state+'"]')[0]);
      assert.equal(rows().length,any,state);
      change('matrixColumn','Mims');assert.equal(rows().length,mims,state+' in Mims');
      click('matrixClear');assert.equal(rows().length,116);
    }
    change('matrixSearch','number_contig');assert.equal(rows().length,1);
    const row=cells('number_contig'),cell=id=>row.find(c=>c.dataset.class===id);
    assert.deepEqual(['Mims','MigsBa','MigsOrg','MimarksC'].map(id=>cell(id).dataset.state),
      ['Recommended','Required','Optional','Absent']);
    const start=cell('Miuvig').querySelector('button');
    start.focus();
    start.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    assert.equal(w.document.activeElement,cell('MimsMisip').querySelector('button'),'Skip absent fields');
    click(cell('MigsBa').querySelector('button'));
    assert($('fieldDialog').open);
    assert.equal($('fieldTitle').firstChild.textContent,'number_contig');
    assert.equal($('fieldList').querySelector('[aria-selected=true]').dataset.owner,'MigsBa');
    click('closeField');assert.equal(rows().length,1);
    const lines=(await download('classCSV')).trim().replaceAll('"','').split(/\r?\n/);
    assert.equal(lines.length,2);
    assert.deepEqual(lines[0].split(','),['field','label','uri',...columns]);
    assert.match(lines[1],/^number_contig,.*MIXS:0000060,/);
    assert.deepEqual(lines[1].split(',').slice(3),row.map(c=>c.dataset.state));
    const svg=new w.DOMParser().parseFromString(await download('matrixSVG'),'image/svg+xml');
    assert.equal(svg.documentElement.localName,'svg');
    assert.match(svg.documentElement.textContent,/number_contig/);
    assert.doesNotMatch(svg.documentElement.textContent,/collection_date|lib_layout/);
    const group=[...svg.querySelectorAll('g title')].find(el=>el.textContent.startsWith('number_contig')).parentElement;
    assert.equal(group.querySelectorAll('text').length,columns.length+1);
    change('matrixSearch','missing_field_xyz');
    assert(!rows().length&&$('classCSV').disabled&&$('matrixSVG').disabled);
    click('matrixClear');
    // Selecting the entire release paginates the table. Export still covers all matches.
    click('chooseMatrix');click('matrixAdd');click('matrixApply');
    assert.equal($('matrixColumn').options.length-1,347);
    const first=rows()[0].dataset.field;
    click(all('#matrixCount button').at(-1));
    assert.notEqual(rows()[0].dataset.field,first);
    assert.equal((await download('classCSV')).trim().split(/\r?\n/).length,1178+1);
    click('closeComparison');
    assert.equal($('diagram').innerHTML,drawing);
  });
  let excerpt;
  await examine(read('demo'),({$,click,change,rows,ids,choose})=>{
    const drawing=$('diagram').innerHTML;
    click('compareClasses');change('classRight','Person');click('matrixMode');
    assert.deepEqual(ids('name'),['Movie','Person']);
    click('chooseMatrix');assert($('matrixPicker').open);
    click('matrixNone');assert($('matrixApply').disabled);
    choose('Movie');assert($('matrixApply').disabled);
    click('matrixCancel');assert.deepEqual(ids('name'),['Movie','Person']);
    click('chooseMatrix');change('matrixClassSearch','Organization');choose('Organization');click('matrixApply');
    assert(!$('matrixPicker').open);
    assert.deepEqual(new Set(ids('name')),new Set(['Movie','Person','Organization']));
    change('matrixSearch','works_for');assert.equal(rows().length,1);
    click('pairMode');assert($('matrixPanel').hidden);
    click('closeComparison');assert.equal($('diagram').innerHTML,drawing);
    click('viewsBtn');click('downloadVisible');excerpt=$('previewFrame').srcdoc;
    assert(excerpt);
  });
  await examine(excerpt,({$})=>{
    assert($('compareClasses').hidden&&!$('classComparison').open);
    assert(!$('matrixRows').childElementCount);
  });
  console.log('Class matrix presets, counts, status filters, inspection, pagination, CSV, SVG and shared scope passed.');
}

main().catch(e=>{console.error(e);process.exitCode=1});
