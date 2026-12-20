// Run node tests/cut-viewer.cjs after generating the MIxS gallery.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const states=['Required','Recommended','Optional','Absent'];

async function examine(name,check){
  let blob,filename;
  const errors=[],vc=new VirtualConsole();
  for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));
  const source=fs.readFileSync(path.join(__dirname,'..','gallery',name+'.html'),'utf8');
  const {window:w}=new JSDOM(source,{
    url:'file:///cuts.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:cut-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    }
  });
  const $=id=>w.document.getElementById(id),all=selector=>[...w.document.querySelectorAll(selector)];
  function click(target){
    const el=typeof target==='string'?$(target):target;
    assert(el&&!el.disabled&&!el.closest('[hidden]'),'Unavailable '+target);
    if(el instanceof w.SVGElement)el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
    else el.click();
  }
  function change(id,value){
    $(id).value=value;
    $(id).dispatchEvent(new w.Event($(id).tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  function download(id){
    blob=filename=null;click(id);
    assert.match(filename,id==='classCSV'?/\.csv$/i:/\.svg$/i);
    return new Promise((resolve,reject)=>{
      const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);
    });
  }
  const fields=()=>all('#matrixRows tr[data-field]').map(r=>r.dataset.field);
  const width=()=>all('#matrixHeader th').length-1;
  function checkGrid(rows,columns,expected=[189,338,203,778]){
    assert.deepEqual([fields().length,width()],[rows,columns]);
    // Every original cell must contribute once, under all combinations of cuts.
    const totals=states.map(()=>0);
    const cells=all('#matrixRows tr[data-field] td');
    assert.equal(cells.length,rows*columns);
    for(const cell of cells){
      const summary=cell.querySelector('.matrixSummary');
      const counts=summary?summary.dataset.counts.split(',').map(Number):
        states.map(s=>Number(s===cell.dataset.state));
      assert.equal(counts.length,4);
      assert(counts.every(n=>Number.isInteger(n)&&n>=0));
      counts.forEach((n,i)=>totals[i]+=n);
    }
    assert.deepEqual(totals,expected);
  }
  try{
    const deadline=Date.now()+30000;
    while(!$('diagram').dataset.ready){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error($('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
    assert($('classComparison').open&&!$('matrixPanel').hidden);
    await check({w,$,all,click,change,download,fields,width,checkGrid});
    if(errors.length)throw errors[0];
  }finally{w.close()}
}

async function main(){
  let leafCSV,leafFields;
  await examine('mixs-clustered',async({$,all,fields,checkGrid,download})=>{
    assert(!$('cutRows').checked&&!$('cutColumns').checked);
    checkGrid(116,13);assert.equal(all('#matrixRows .matrixSummary').length,0);
    leafFields=fields();leafCSV=await download('classCSV');
    assert.equal(leafCSV.trim().split(/\r?\n/).length,117);
  });
  await examine('mixs-overview',async({w,$,all,click,change,download,fields,width,checkGrid})=>{
    const drawing=$('diagram').innerHTML;
    assert($('cutRows').checked&&$('cutColumns').checked);
    assert.equal($('rowCut').value,'50');assert.equal($('columnCut').value,'70');
    checkGrid(11,6);
    const overview=fields();
    assert.equal(await download('classCSV'),leafCSV,'Cut changed the underlying CSV');
    const svg=new w.DOMParser().parseFromString(await download('matrixSVG'),'image/svg+xml');
    assert.equal(svg.documentElement.localName,'svg');
    assert.equal(svg.querySelectorAll('#rowDendrogram [data-leaf]').length,11);
    assert.equal(svg.querySelectorAll('#columnDendrogram [data-leaf]').length,6);
    click(all('#matrixRows .matrixSummary')[0]);assert($('clusterDetails').open);
    click('closeCluster');assert(!$('clusterDetails').open);

    // Drill into the intersection of two folded groups without opening siblings.
    const row=all('#matrixRows .cutToggle[data-axis=row]')[0].closest('tr');
    const column=all('#matrixHeader .cutToggle[data-axis=column]')[0].closest('th');
    const summary=row.cells[column.cellIndex].querySelector('.matrixSummary');
    click(summary);
    assert.deepEqual(all('#clusterDetails .cutStats strong').map(el=>el.textContent),summary.dataset.counts.split(','));
    click(all('#clusterDetails .cutActions button').find(b=>b.textContent==='Expand both'));
    assert(!$('clusterDetails').open&&fields().length>11&&width()>6);
    checkGrid(fields().length,width());click('resetCuts');checkGrid(11,6);

    // Collapse the root join, then open its triangle through the branch inspector.
    const branch=selector=>{
      click(all('#rowDendrogram '+selector)[0]);assert($('clusterDetails').open);
      click(all('#clusterDetails .foldBranch')[0]);assert(!$('clusterDetails').open);
    };
    branch('g[data-merge][data-size="116"]');checkGrid(1,6);
    branch('g[data-fold][data-size="116"]');checkGrid(116,6);
    assert.deepEqual(fields(),leafFields);click('resetCuts');checkGrid(11,6);
    for(const [axis,size,n,m] of [['row',46,12,6],['column',5,11,7]]){
      click(all('#'+axis+'Dendrogram g[data-fold][data-size="'+size+'"]')[0]);
      click(all('#clusterDetails .splitBranch')[0]);
      checkGrid(n,m);
      click('resetCuts');checkGrid(11,6);
    }

    const toggle=(axis,open)=>click(all('.cutToggle[data-axis="'+axis+'"][aria-expanded="'+open+'"]')[0]);
    toggle('row',false);
    const opened=fields();assert(opened.length>11);checkGrid(opened.length,6);
    toggle('column',false);
    const wide=width();assert(wide>6);checkGrid(opened.length,wide);assert.deepEqual(fields(),opened);
    toggle('row',true);checkGrid(11,wide);assert.deepEqual(fields(),overview);
    toggle('column',true);checkGrid(11,6);
    click('expandCuts');checkGrid(116,13);assert.deepEqual(fields(),leafFields);
    click('resetCuts');checkGrid(11,6);
    click('cutRows');checkGrid(116,6);click('cutRows');
    click('cutColumns');checkGrid(11,13);click('cutColumns');

    change('rowCut',0);change('columnCut',0);checkGrid(1,1);
    change('rowCut',100);change('columnCut',100);checkGrid(25,13);
    change('clusterMetric','status');checkGrid(51,13);
    change('clusterMetric','presence');
    change('rowCut',50);change('columnCut',70);checkGrid(11,6);
    change('matrixColumn','Mims');click(all('#matrixLegend button[data-state="Recommended"]')[0]);
    checkGrid(fields().length,width(),[16,246,69,33]);
    assert.equal((await download('classCSV')).trim().split(/\r?\n/).length,29);
    change('matrixSearch','number_contig');checkGrid(1,width(),[3,2,5,3]);
    change('matrixSearch','missing_field_xyz');
    assert(!fields().length&&$('classCSV').disabled&&$('matrixSVG').disabled);
    click('matrixClear');checkGrid(11,6);
    click('closeComparison');assert.equal($('diagram').innerHTML,drawing);
  });
  console.log('Matrix cuts, independent expansion, aggregate counts, filters and CSV/SVG exports passed.');
}

main().catch(e=>{console.error(e);process.exitCode=1});
