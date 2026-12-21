// Run with node tests/path-viewer.cjs after generating acme.html and demo.html.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const errors=[],windows=[],vc=new VirtualConsole();
for(const event of ['jsdomError','error'])vc.on(event,e=>errors.push(e));

// Check distances independently with Floyd–Warshall, including unreachable
// destinations and cyclic routes when inferred links are enabled.
function distances({nodes,edges,inferred}){
  const {shortest}=vm.compileFunction(read('src/linkml_atlas/viewer/graph/paths.js')+'\nreturn AtlasPaths;')();
  const links=edges.concat(inferred),ids=nodes.map(n=>n.id);
  let checked=0;
  for(const predicates of [null,['dependsOn','derivedFrom'],['relatedTo','fields','about','derivedFrom'],[]]){
    for(const flow of ['both','out','in']){
      const dist=ids.map((a,i)=>ids.map((b,j)=>i===j?0:Infinity));
      for(const e of links){
        if(e.source===e.target||predicates&&!predicates.includes(e.label))continue;
        const i=ids.indexOf(e.source),j=ids.indexOf(e.target);
        if(flow!=='in')dist[i][j]=1;
        if(flow!=='out')dist[j][i]=1;
      }
      for(let k=0;k<ids.length;k++)for(let i=0;i<ids.length;i++)for(let j=0;j<ids.length;j++){
        dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
      }
      for(const [i,a] of ids.entries())for(const [j,b] of ids.entries()){
        const route=shortest(links,a,b,flow,predicates);
        assert.equal(route?.length??Infinity,dist[i][j]);
        checked++;
      }
    }
  }
  console.log(checked+' shortest-path distances independently verified.');
}

async function boot(source,fragment=''){
  const {window:w}=new JSDOM(source,{
    url:'https://atlas.invalid/'+fragment,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [name,size] of [['clientWidth',940],['clientHeight',570]]){
        Object.defineProperty(w.HTMLElement.prototype,name,{get(){return this.id==='surface'?size:0}});
      }
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
    }
  });
  windows.push(w);
  const d=w.document,$=id=>d.getElementById(id);
  const all=css=>[...d.querySelectorAll(css)],first=css=>d.querySelector(css);
  function click(target){
    const el=typeof target==='string'?$(target):target;
    assert(el&&!el.disabled&&!el.closest('[hidden]'),'Missing or unavailable control '+target);
    el.click();
  }
  async function draw(target){
    const previous=target?$('diagram').dataset.ready:undefined;
    if(target)click(target);
    const end=Date.now()+10000;
    while($('diagram').dataset.ready===previous){
      if(errors.length)throw errors[0];
      if(Date.now()>end)throw Error('No render after '+target+' · '+$('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
  }
  function type(id,text){
    const el=$(id);el.focus();el.value=text;
    el.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  function key(id,key){
    $(id).dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  }
  function endpoint(id,text){
    type(id,text);
    assert(first('#pathOptions [aria-selected=true]'),'No match for '+text);
    key(id,'Enter');
    assert.equal($(id).getAttribute('aria-expanded'),'false');
  }
  const from=text=>endpoint('pathFrom',text),to=text=>endpoint('pathTo',text);
  const direction=flow=>click(first('[data-path-flow="'+flow+'"]'));
  const nodes=()=>all('#map [data-node]').map(n=>n.dataset.node);
  const links=()=>all('#map [data-edge][transform]').map(n=>n.dataset.edge);
  const position=()=>all('#map [transform]').map(n=>n.getAttribute('transform'));
  const close=()=>click(first('#pathDialog [aria-label="Close path finder"]'));
  await draw();
  return {w,$,all,first,click,draw,type,key,from,to,direction,nodes,links,position,close};
}

async function lineage(){
  const p=await boot(read('acme.html'));
  const {$,click,draw,type,all,key,first,direction}=p;
  const {instances}=JSON.parse($('data').textContent)[0];
  distances(instances);
  const node=label=>instances.nodes.find(n=>n.label===label).id;
  const origin=node('Weekly Active Users count'),table=node('User Events'),field=node('user_id');
  await draw('solo');
  const previous=p.position();
  click('findPath');
  assert($('pathDialog').open);
  assert.equal($('pathFrom').value,'Weekly Active Users');
  type('pathTo','human:jsmith');
  assert.equal(all('#pathOptions [role=option]').length,2);
  assert.match($('pathOptions').textContent,/Verification/);
  assert.match($('pathOptions').textContent,/Generation/);
  key('pathTo','ArrowDown');
  assert.equal($('pathTo').getAttribute('aria-activedescendant'),'pathOption1');
  key('pathTo','Escape');
  assert($('pathOptions').hidden);
  p.from('Weekly Active Users count');
  type('pathTo','user id');
  click(first('#pathOptions [role=option]'));
  direction('out');
  assert.match($('pathStatus').textContent,/2 hops/);
  assert.match($('pathSteps').textContent,/→ derivedFrom.*→ fields/);
  direction('in');
  assert($('showPath').disabled);
  assert.match($('pathStatus').textContent,/No incoming path/);
  click('pathSwap');
  assert.match($('pathSteps').textContent,/← fields.*← derivedFrom/);
  click('pathSwap');direction('out');
  assert.deepEqual(p.position(),previous,'Preview moved the working diagram');
  await draw('showPath');
  assert(!$('pathDialog').open);
  assert.equal($('solo').getAttribute('aria-pressed'),'false');
  assert.equal($('one').getAttribute('aria-pressed'),'false');
  assert.deepEqual(new Set(p.nodes()),new Set([origin,table,field]));
  const route=instances.edges.filter(e=>p.links().includes(e.id));
  assert.deepEqual(route.map(e=>[e.source,e.label,e.target]),
    [[origin,'derivedFrom',table],[table,'fields',field]]);
  const positions=p.position();
  await draw('back');assert.deepEqual(p.position(),previous);
  await draw('forward');assert.deepEqual(p.position(),positions);
  type('search','User Events');await draw(first('#results button'));
  assert.equal(p.links().length,5);
  await draw('back');assert.deepEqual(p.position(),positions);
  await draw('schema');await draw('instances');
  assert(p.links().length>0,'The path left Node only enabled after a mode change');
  await draw('back');await draw('back');
  assert.deepEqual(p.position(),positions);
  click('viewsBtn');type('viewName','Field lineage');click('saveView');click('closeViews');
  await draw('one');
  click('viewsBtn');await draw(first('[data-open-view="Field lineage"]'));
  assert.deepEqual(p.position(),positions);
  assert.deepEqual(new Set(p.nodes()),new Set([origin,table,field]));
  click('viewsBtn');
  assert.equal($('visibleCount').textContent,'3 nodes · 2 links');
  assert.equal($('fullCount').textContent,'34 classes · 32 records');
  assert.match($('shareHint').textContent,/43 record links.*10 inferred links.*previous schema/);
  click('downloadVisible');
  const source=$('previewFrame').srcdoc;
  for(const hidden of ['event_id','event_name','occurred_at','acme.example','Analytics API','SELECT COUNT(DISTINCT']){
    assert(!source.includes(hidden),'Unexpected content in path excerpt '+hidden);
  }
  const copy=await boot(source);
  assert.equal(copy.nodes().length,3);assert.equal(copy.links().length,2);
  assert.match(copy.$('scope').textContent,/^Path .* to user_id/);
  assert(copy.$('back').disabled&&copy.$('forward').disabled);
  if(process.argv[2])fs.writeFileSync(process.argv[2],source);
  copy.click('findPath');copy.type('pathTo','event_name');
  assert.match(copy.$('pathStatus').textContent,/No matching nodes/);
  assert(copy.$('showPath').disabled);
  copy.from('user_id');copy.to('Weekly Active Users count');copy.direction('in');
  await copy.draw('showPath');
  assert.equal(copy.nodes().length,3);assert.equal(copy.links().length,2);
}

async function filters(){
  const p=await boot(read('acme.html'));
  const {$,click,draw,first,from,to,direction,close}=p;
  click('filterBtn');await draw('lineage');click('doneFilters');
  click('findPath');
  assert.equal(first('[data-path-flow=out]').getAttribute('aria-pressed'),'true');
  assert.match($('pathRules').textContent,/dependsOn.*derivedFrom/);
  to('user_id');
  assert($('showPath').disabled);
  assert.match($('pathStatus').textContent,/Focus filters/);
  to('Weekly Active Users');
  assert.match($('pathStatus').textContent,/same node/);
  close();
  click('filterBtn');await draw('noPredicates');click('doneFilters');
  click('findPath');to('User Events');
  assert($('showPath').disabled);
  assert.match($('pathStatus').textContent,/No relationships/);
  close();
  // The direct 'about' link is outside the filter. Follow the two-hop
  // relatedTo → dependsOn route despite a cycle back to the computation.
  click('filterBtn');
  for(const name of ['relatedTo','dependsOn'])await draw(first('[data-label="'+name+'"] input'));
  click('doneFilters');
  click('findPath');from('Weekly Active Users count');to('Active User');
  assert.match($('pathSteps').textContent,/→ relatedTo.*→ dependsOn/);
  await draw('showPath');
  assert.equal(p.links().length,2);
  click('filterBtn');await draw('resetFilters');click('doneFilters');
  await draw('concepts');
  click('findPath');p.type('pathTo','user_id');
  assert.match($('pathStatus').textContent,/No matching nodes/);
  from('Weekly Active Users count');to('Run on BigQuery');direction('out');
  assert($('showPath').disabled);
  close();await draw('inferred');
  click('findPath');from('Weekly Active Users count');to('Run on BigQuery');direction('out');
  assert.match($('pathSteps').textContent,/relatedTo · inferred/);
  await draw('showPath');assert.equal(p.links().length,1);
}

async function film(){
  const p=await boot(read('demo.html'));
  const {$,w,click,draw,first,from,to,direction}=p;
  click('findPath');from('Movie');to('Named');direction('out');
  assert.match($('pathSteps').textContent,/→ is a.*→ is a.*→ mixin/);
  await draw('showPath');
  assert.deepEqual(new Set(p.nodes()),new Set(['Movie','CreativeWork','Entity','Named']));
  // The expanded relationship must survive re-rooting on its participant.
  await draw('back');p.type('search','ActedIn');await draw(first('#results button'));
  click('findPath');from('Person');to('ActedIn');direction('both');
  await draw('showPath');
  assert.deepEqual(new Set(p.nodes()),new Set(['Person','ActedIn']));
  assert.equal(p.links().length,1);
  await draw('instances');
  await draw('all');
  click('findPath');assert.equal($('pathFrom').value,'');
  from('Mara Chen');to('Noah Ortiz');direction('both');
  assert.match($('pathSteps').textContent,/→ works_for.*← works_for/);
  await draw('showPath');
  assert.deepEqual(new Set(p.nodes()),new Set(['person:mara','org:atlas','person:noah']));
  click('findPath');from('Mara Chen');to('After Rain');direction('out');
  const roles=first('#pathSteps select');
  assert.equal(roles.options.length,2);
  assert.match(roles.options[0].textContent,/The Cartographer/);
  assert.match(roles.options[1].textContent,/Narrator/);
  roles.selectedIndex=1;roles.dispatchEvent(new w.Event('change'));
  await draw('showPath');
  assert.deepEqual(p.links(),['$.credits[1]']);
  assert.match($('map').textContent,/Narrator/);
}

async function filmLinks(){
  const demo=read('demo.html');
  const link=(record,index)=>'#'+new URLSearchParams({record,edge:'$.credits['+index+']'});
  for(const [index,role,billing] of [[0,'The Cartographer','1'],[1,'Narrator','4']]){
    const p=await boot(demo,link('person:mara',index));
    assert.equal(p.$('instances').getAttribute('aria-pressed'),'true');
    assert.deepEqual(p.nodes().sort(),['movie:after-rain','person:mara']);
    assert.deepEqual(p.links().sort(),['$.credits[0]','$.credits[1]']);
    const inspector=p.$('inspector').textContent;
    assert.match(inspector,/Instance edgeActedIn/);
    assert(inspector.includes('role'+role));
    assert(inspector.includes('billing_order'+billing));
    await p.draw('schema');
    assert(p.nodes().includes('Movie'));
  }
  const movie=await boot(demo,link('movie:after-rain',2));
  assert.match(movie.$('inspector').textContent,/The Musician/);
  const unrelated=await boot(demo,link('person:mara',2));
  assert.match(unrelated.$('inspector').textContent,/Mara Chen/);
  assert.doesNotMatch(unrelated.$('inspector').textContent,/Instance edge/);
  const missing=await boot(demo,link('person:unknown',0));
  assert.equal(missing.$('schema').getAttribute('aria-pressed'),'true');
  const schema=await boot(demo,'#class=ActedIn');
  assert.match(schema.$('inspector').textContent,/ActedIn/);
}

async function copyLinks(){
  const demo=read('demo.html');
  const p=await boot(demo,'#record=person%3Amara');
  let copied;
  const clipboard={writeText:async url=>{copied=new URL(url)}};
  Object.defineProperty(p.w.navigator,'clipboard',{value:clipboard});
  p.click('copyLink');
  assert.equal(new URLSearchParams(copied.hash.slice(1)).get('record'),'person:mara');
  p.first('[data-edge="$.credits[1]"]').dispatchEvent(new p.w.MouseEvent('click'));
  p.click('copyLink');
  const params=new URLSearchParams(copied.hash.slice(1));
  assert(params.has('edgeKey')&&!params.has('edge'));
  assert.equal(params.get('dataset'),'https://example.org/film/archive');
  assert.match((await boot(demo,copied.hash)).$('inspector').textContent,/roleNarrator/);
  const acme=JSON.parse(p.$('data').textContent)[1];
  const [recordKey]=Object.values(acme.linkKeys.nodes);
  const other=await boot(demo,'#'+new URLSearchParams({dataset:acme.schemaId,recordKey}));
  assert.equal(other.$('dataset').value,'1');
  assert.equal(other.$('instances').getAttribute('aria-pressed'),'true');
  // No Clipboard API in this window. Expose a selectable manual copy field.
  other.click('copyLink');
  const manual=other.first('.copyStatus input');
  assert(manual.readOnly&&manual.selectionEnd===manual.value.length);
  assert.equal(new URLSearchParams(new URL(manual.value).hash.slice(1)).get('recordKey'),recordKey);
}

(async()=>{
  await lineage();await filters();await film();await filmLinks();await copyLinks();
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Path preview, direction, filtered cycles, layers, parallel roles, saved and shared paths passed.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>windows.forEach(w=>w.close()));
