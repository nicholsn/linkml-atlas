// Run node tests/cluster-viewer.cjs after generating the MIxS gallery.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');

async function examine(name,check){
  let blob,filename;
  const errors=[],vc=new VirtualConsole();
  for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));
  const source=fs.readFileSync(path.join(__dirname,'..','gallery',name+'.html'),'utf8');
  const {window:w}=new JSDOM(source,{
    url:'file:///cluster-test.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:cluster-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    }
  });
  const $=id=>w.document.getElementById(id),all=selector=>[...w.document.querySelectorAll(selector)];
  function click(target){
    const el=typeof target==='string'?$(target):target;
    assert(el&&!el.disabled&&!el.closest('[hidden]'),'Unavailable '+target);
    el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
  }
  function change(id,value){
    $(id).value=value;
    $(id).dispatchEvent(new w.Event($(id).tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  function download(id){
    blob=filename=null;
    click(id);assert.match(filename,id==='classCSV'?/\.csv$/i:/\.svg$/i);
    return new Promise((resolve,reject)=>{
      const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);
    });
  }
  const fields=()=>all('#matrixRows tr[data-field]').map(r=>r.dataset.field);
  const cells=field=>all('#matrixRows tr[data-field="'+field+'"] td[data-state]');
  const classes=()=>cells(fields()[0]).map(c=>c.dataset.class);
  function tree(id,labels){
    const branches=all('#'+id+' g[data-merge]');
    assert.equal(branches.length,labels.length-1,id+' merge count');
    assert.deepEqual(all('#'+id+' [data-leaf]').map(el=>el.dataset.leaf),labels,id+' alignment');
    for(const b of branches){
      const {size,similarity}=b.dataset;
      assert(Number.isInteger(+size)&&size>=2&&size<=labels.length);
      assert(similarity!==''&&similarity>=0&&similarity<=1);
      assert(b.getAttribute('aria-label')||b.querySelector('title')?.textContent);
    }
    return branches;
  }
  try{
    const deadline=Date.now()+30000;
    while(!$('diagram').dataset.ready){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error($('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
    assert($('classComparison').open&&!$('matrixPanel').hidden);
    await check({w,$,all,click,change,download,fields,cells,classes,tree});
    if(errors.length)throw errors[0];
  }finally{w.close()}
}

async function main(){
  let originalFields,originalClasses;
  await examine('mixs-matrix',({$,fields,classes})=>{
    assert(!$('clusterRows').checked&&!$('clusterColumns').checked);
    originalFields=fields();originalClasses=classes();
    assert.equal(originalFields.length,116);assert.equal(originalClasses.length,13);
  });
  await examine('mixs-clustered',async({w,$,all,click,change,download,fields,cells,classes,tree})=>{
    const drawing=$('diagram').innerHTML;
    assert($('clusterRows').checked&&$('clusterColumns').checked);
    assert.equal($('clusterMetric').value,'presence');
    assert($('matrixSort').disabled||$('matrixSort').closest('[hidden]'));
    const clusteredFields=fields(),clusteredClasses=classes();
    assert.deepEqual(new Set(clusteredFields),new Set(originalFields));
    assert.deepEqual(new Set(clusteredClasses),new Set(originalClasses));
    assert.notDeepEqual(clusteredFields,originalFields);assert.notDeepEqual(clusteredClasses,originalClasses);
    function closest(a,b,score,inspectPair=false){
      for(const token of [a,b,(100*score).toFixed(1)+'%'])assert($('closestPair').textContent.includes(token),token);
      const branches=tree('columnDendrogram',classes());
      const pair=branches.find(g=>+g.dataset.size===2&&Math.abs(g.dataset.similarity-score)<1e-6);
      click(pair);assert($('clusterDetails').open);
      if(inspectPair){
        const columns=classes(),rows=fields();
        click($('clusterDetails').querySelector('.clusterCompare'));
        assert($('matrixPanel').hidden);
        assert.deepEqual(new Set([$('classLeft').value,$('classRight').value]),new Set([a,b]));
        click('matrixMode');assert(!$('matrixPanel').hidden);
        assert.deepEqual(classes(),columns);assert.deepEqual(fields(),rows);
      }else click('closeCluster');
      assert(!$('clusterDetails').open);
    }
    closest('MigsBa','MigsEu',57/61);
    assert.match($('matchingGroups').textContent,/15 matching groups/);
    click('matchingGroups');
    const primers=all('.sameFields').find(b=>b.textContent.includes('pcr_primers'));
    assert(primers.textContent.includes('target_gene'));click(primers);
    assert.equal(all('#matrixRows .located').length,6);
    assert.deepEqual(fields(),clusteredFields);
    click(tree('rowDendrogram',fields())[0]);
    assert($('clusterDetails').open);click('closeCluster');
    click('clusterRows');assert.deepEqual(fields(),originalFields);assert.deepEqual(classes(),clusteredClasses);
    click('clusterColumns');assert.deepEqual(classes(),originalClasses);
    change('matrixSort','name');const alpha=fields();assert.notDeepEqual(alpha,originalFields);
    click('clusterRows');assert.deepEqual(classes(),originalClasses);tree('rowDendrogram',fields());
    click('clusterRows');assert.deepEqual(fields(),alpha,'Restore previous field sort');
    click('clusterColumns');click('clusterRows');
    change('clusterMetric','status');closest('MigsOrg','MigsPl',49/54,true);

    // The status filter must follow the class ID through every reordering.
    change('matrixColumn','Mims');click(all('#matrixLegend button[data-state="Recommended"]')[0]);
    assert.equal(fields().length,28);
    const cell=(field,id)=>cells(field).find(c=>c.dataset.class===id);
    for(const field of fields())assert.equal(cell(field,'Mims').dataset.state,'Recommended');
    tree('rowDendrogram',fields());tree('columnDendrogram',classes());
    assert.match($('closestPair').textContent,/100(?:\.0)?%/);
    click(cell('number_contig','MigsBa').querySelector('button'));
    assert($('fieldDialog').open);assert.equal($('fieldTitle').firstChild.textContent,'number_contig');
    assert.equal($('fieldList').querySelector('[aria-selected=true]').dataset.owner,'MigsBa');
    click('closeField');

    const [header,...lines]=(await download('classCSV')).trim().replaceAll('"','').split(/\r?\n/).map(s=>s.split(','));
    assert.deepEqual(header.slice(3),classes());
    assert.deepEqual(lines.map(line=>line[0]),fields());
    for(const line of lines)assert.deepEqual(line.slice(-13),cells(line[0]).map(c=>c.dataset.state));
    const svg=new w.DOMParser().parseFromString(await download('matrixSVG'),'image/svg+xml');
    assert.equal(svg.documentElement.localName,'svg');
    for(const id of ['rowDendrogram','columnDendrogram'])assert(svg.getElementById(id)?.childElementCount);
    assert.match(svg.documentElement.textContent,/number_contig/);
    assert.doesNotMatch(svg.documentElement.textContent,/collection_date/);
    change('matrixSearch','missing_field_xyz');
    assert(!fields().length&&$('classCSV').disabled&&$('matrixSVG').disabled);
    click('matrixClear');assert.equal(fields().length,116);
    click('closeComparison');assert.equal($('diagram').innerHTML,drawing);
  });
  console.log('Cluster controls, tree alignment, closest pairs, branch details, filtering, inspector and exports passed.');
}

main().catch(e=>{console.error(e);process.exitCode=1});
