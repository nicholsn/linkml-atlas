// Run after generating demo.html. Simulate the same graph in two datasets,
// with and without custom document, clustering and traversal preferences.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const demo=fs.readFileSync(path.join(__dirname,'..','demo.html'),'utf8');
const profile={
  shortName:'Reading list',attribution:'Example <em>profile</em> credit',
  documents:{label:'Paper',plural:'Papers',hint:'Review the papers.',bodySlot:'notes',
    descriptionSlot:'abstract',bodyLabel:'Publisher notes'},
  inferred:{label:'cites',descriptions:{citation:'From bibliography'}},
  trace:{label:'Find contributors',flow:'in',predicates:['hasPart'],hops:2},
  communities:{containers:['Person'],ignore:['indexes']}
};
function graph(profile){
  const nodes=['Issue','Article','Person','Catalog'].map((classId,i)=>({
    id:'n'+i,classId,label:'Record '+i,concept:!!profile&&i<2,
    properties:{notes:'Text '+i,abstract:'Opening '+i}
  }));
  const edges=[[0,1,'hasPart'],[0,2,'dependsOn'],[1,2,'derivedFrom'],[3,1,'indexes']]
    .map(([a,b,label],i)=>({id:'e'+i,label,source:'n'+a,target:'n'+b,properties:{}}));
  const instances={nodes,edges};
  if(!profile){
    nodes[3].unresolved=true;
    nodes[3].properties={status:'unresolved reference'};
  }
  if(profile){
    instances.bundle='Papers collection';
    instances.inferred=[{id:'extra',source:'n1',target:'n0',label:'cites',inferred:true,
      evidence:{origin:'citation'},properties:{}}];
  }
  return {schemaName:'Journal',schemaId:'urn:journal',classes:[],relationships:[],instances,
    profile,allRecords:true,initialLayout:'COMMUNITIES'};
}
const source=demo.replace(/(<script type="application\/json" id="data">)([\s\S]*?)(<\/script>)/,
  (_,start,json,end)=>{
    const acme=JSON.parse(json).find(g=>g.instances.bundle);
    assert.equal(acme.profile.shortName,'LOKF');
    return start+JSON.stringify([graph(profile),graph()]).replaceAll('<','\\u003c')+end;
  });
const errors=[],vc=new VirtualConsole();
for(const event of ['error','jsdomError'])vc.on(event,e=>errors.push(e));
const {window:w}=new JSDOM(source,{
  runScripts:'dangerously',url:'https://atlas.invalid/',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){
    for(const [key,size] of [['clientWidth',940],['clientHeight',570]])
      Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
    w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
    w.HTMLDialogElement.prototype.close??=function(){this.open=false};
  }
});
const $=id=>w.document.getElementById(id);
const first=selector=>w.document.querySelector(selector);
const select=selector=>first(selector).dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}));
async function draw(action){
  const before=action&&$('diagram').dataset.ready,deadline=Date.now()+10000;
  action?.();
  while($('diagram').dataset.ready===before){
    if(errors.length)throw errors[0];
    if(Date.now()>deadline)throw Error($('loading').textContent);
    await new Promise(done=>setTimeout(done,10));
  }
}
async function main(){
  await draw();
  assert.equal($('dataset').selectedOptions[0].textContent,'Reading list');
  assert($('notes').textContent.includes(profile.attribution)&&!first('#notes em'));
  assert.equal($('concepts').textContent,'Papers');
  assert.match($('legend').textContent,/Paper/);
  assert.equal($('count').textContent,'4 nodes · 4 links');
  // Containers and ignored predicates alter clustering, never the graph.
  assert.match($('map').textContent,/Containers/);
  assert.match($('map').textContent,/Unclustered/);
  assert.match($('map').textContent,/Community 1/);
  select('[data-node="n1"]');
  assert.equal(first('#inspector p').textContent,'Opening 1');
  assert.equal(first('#inspector details summary').textContent,'Publisher notes');
  await draw(()=>$('concepts').click());
  assert.equal($('count').textContent,'2 nodes · 1 link');
  await draw(()=>$('inferred').click());
  select('[data-edge="extra"][transform]');
  assert.match($('inspector').textContent,/From bibliography/);
  select('[data-node="n1"]');
  $('filterBtn').click();
  assert.match($('lineage').textContent,/Find contributors ←/);
  await draw(()=>$('lineage').click());
  assert.match($('filterSummary').textContent,/Incoming.*hasPart/);
  assert.equal($('count').textContent,'2 of 2 nodes · 1 of 2 links');
  $('doneFilters').click();
  $('viewsBtn').click();$('viewName').value='Shared';$('downloadVisible').click();
  const shared=$('previewFrame').srcdoc;
  assert(!/Reading list|Publisher notes|From bibliography|Find contributors|LOKF/.test(shared),
    'Shared HTML contains a private profile string');
  assert.equal(JSON.parse(shared.split('id="data">')[1].split('</script>')[0])[0].profile,undefined);
  $('previewBack').click();$('closeViews').click();
  await draw(()=>{$('dataset').value='1';$('dataset').dispatchEvent(new w.Event('change'))});
  assert.equal($('dataset').selectedOptions[0].textContent,'Journal');
  assert($('back').disabled&&$('forward').disabled);
  assert($('layers').hidden&&$('inferredLabel').hidden);
  assert.doesNotMatch($('map').textContent,/Containers/);
  select('[data-node="n3"]');
  assert.equal(first('#inspector .eyebrow').textContent,'Unresolved reference');
  assert.match($('inspector').textContent,/No matching Catalog record/);
  assert.doesNotMatch($('inspector').textContent,/Record values/);
  $('filterBtn').click();
  assert($('lineage').hidden&&!$('lineage').textContent);
  assert.deepEqual(errors,[]);
  console.log('Profile labels, grouping, trace, document details, sharing and dataset isolation passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
