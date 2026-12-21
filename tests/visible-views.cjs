// Run after generating demo.html, dependencies.html and acme-lineage.html.
// node tests/visible-views.cjs [standalone-output.html]
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const title='Weekly Active Users · Lineage';
const errors=[],windows=[],vc=new VirtualConsole();
for(const name of ['jsdomError','error'])vc.on(name,e=>errors.push(e));
function fixture(name,update){
  return read(name).replace(/(<script type="application\/json" id="data">)([\s\S]*?)(<\/script>)/,
    (_,start,json,end)=>{
      const data=JSON.parse(json);
      update(data[0]);
      return start+JSON.stringify(data).replaceAll('<','\\u003c')+end;
    });
}

async function boot(source,fragment=''){
  let blob,filename;
  const dom=new JSDOM(source,{
    url:'file:///standalone.html'+fragment,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){
      for(const [key,size] of [['clientWidth',940],['clientHeight',570]])
        Object.defineProperty(w.HTMLElement.prototype,key,{get(){return this.id==='surface'?size:0}});
      w.HTMLDialogElement.prototype.showModal??=function(){this.open=true};
      w.HTMLDialogElement.prototype.close??=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
      w.SVGElement.prototype.setPointerCapture=()=>{};
      w.URL.createObjectURL=file=>{blob=file;return 'blob:visible-test'};
      w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    }
  });
  const w=dom.window,d=w.document;
  windows.push(w);
  const $=id=>d.getElementById(id);
  const all=selector=>[...d.querySelectorAll(selector)];
  const available=el=>el&&!el.disabled&&!el.closest('[hidden]');
  function click(el){
    const name=typeof el==='string'?el:el?.getAttribute('aria-label');
    if(typeof el==='string')el=$(el);
    assert(available(el),'Missing or disabled control '+name);
    el.click();
  }
  async function ready(fn){
    const last=fn?$('diagram').dataset.ready:undefined;
    fn?.();
    const deadline=Date.now()+10000;
    while($('diagram').dataset.ready===last){
      if(errors.length)throw errors[0];
      if(Date.now()>deadline)throw Error('Missing graph. '+$('loading').textContent);
      await new Promise(done=>setTimeout(done,10));
    }
    assert(!$('export').disabled);
  }
  // Ignore domain IDs and accessibility titles, both of which should be
  // redacted. Compare every visible text run, node, badge and routed line.
  function snapshot(){
    const boxes=selector=>all('#map '+selector).map(g=>JSON.stringify([
      g.getAttribute('transform'),[...g.querySelectorAll('text')].map(t=>t.firstChild.textContent),
    ])).sort();
    return {
      camera:$('map').getAttribute('transform'),
      nodes:boxes('[data-node]'),
      badges:boxes('[data-edge][transform]'),
      routes:all('#map [data-edge]:not([transform]) path:first-child').map(p=>p.getAttribute('d')).sort(),
    };
  }
  function search(query){
    $('search').value=query;
    $('search').dispatchEvent(new w.Event('input'));
    return all('#results button').map(item=>item.textContent);
  }
  function select(label){
    const el=all('#map [data-node]').find(n=>[...n.querySelectorAll('text')].some(t=>t.textContent===label));
    assert(el,'Missing node '+label);
    el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
    assert.equal(d.querySelector('#inspector h1').textContent,label);
  }
  async function toggle(label){
    click(d.querySelector('[data-branch-flow="out"]'));
    await ready(()=>click(all('[data-branch-label]').find(b=>b.dataset.branchLabel===label)));
  }
  async function share(name){
    blob=filename=undefined;
    click('viewsBtn');
    $('viewName').value=name;$('viewName').dispatchEvent(new w.Event('input'));
    click('downloadVisible');
    assert($('sharePreview').open&&!blob);
    $('previewFrame').dispatchEvent(new w.Event('load'));
    click('previewDownload');
    assert(blob,'No visible-only download. '+$('viewStatus').textContent);
    assert.match(filename,/\.html$/i);
    assert.match(blob.type,/^text\/html/);
    click('closeViews');
    return new Promise((resolve,reject)=>{
      const r=new w.FileReader();
      r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);
    });
  }
  await ready();
  return {$,all,available,click,ready,snapshot,select,search,toggle,share,
    script:id=>JSON.parse($(id).textContent)};
}

// Look in the entire file, not only the data script. A stale title, saved
// branch cache, serialized tooltip or untouched prior snapshot is also a leak.
const forbidden=[
  'Analytics API','Jordan Smith','Run on BigQuery','metric-defs','run-on-bq',
  'process:metrics-nightly','/datasets/events.md','$.concepts','acme.example',
  'sql_equality.py','COUNT(DISTINCT','@week_end','acme.events.user_events',
  'WAU Look','KnowledgeBundle.license','Concept.dependsOn','jsmith',
];
async function checkCopy(source,original,labels,otherSecrets=[],query='User Events'){
  const copy=await boot(source);
  const data=copy.script('data'),snapshot=copy.script('savedView');
  const payload=JSON.stringify([data,snapshot]);
  for(const secret of [...forbidden,...otherSecrets]){
    assert(!source.includes(secret)&&!payload.includes(secret),'Leaked '+secret);
  }
  assert.equal(data.length,1);
  const [graph]=data;
  assert(!graph.baseline&&!graph.changes?.length,'Comparison data present');
  const {nodes,edges}=graph.instances;
  assert.equal(nodes.length,original.nodes.length);
  assert.equal(edges.length,original.badges.length);
  assert.deepEqual(edges.map(e=>e.label).sort(),[...labels].sort());
  assert(!payload.includes('measures'),'Hidden parallel edge between visible endpoints');
  const ids=new Set(nodes.map(n=>n.id));
  assert.equal(ids.size,nodes.length);
  for(const e of edges)assert(ids.has(e.source)&&ids.has(e.target),'Dangling link '+e.id);
  assert(!snapshot.branchHistory?.length&&!snapshot.cache?.nodes?.length&&!snapshot.cache?.edges?.length);
  assert(!copy.available(copy.$('undoBranch')),'A recipient can undo pre-export edits');
  assert(!copy.available(copy.$('schema'))&&!copy.available(copy.$('compare')));
  assert.equal(copy.all('script[src],link[href],iframe,img[src]').length,0);
  assert.deepEqual(copy.snapshot(),original,'Visible geometry or labels changed');
  assert.equal(copy.search('Analytics API').length,0);
  assert.equal(copy.search('Run on BigQuery').length,0);
  assert(copy.search(query).length);
  copy.search('');
  return copy;
}

async function checkDecorations(base){
  // The inferred arrows and their visible labels may be shared, but not
  // hidden evidence, provenance or the class definitions behind type nodes.
  const canary='HIDDEN_INFERENCE_EVIDENCE_8201';
  const src=fixture('dependencies.html',graph=>{
    for(const edge of graph.instances.inferred)edge.evidence.secret=canary;
  });
  const deps=await boot(src);
  await deps.ready(()=>deps.click('types'));
  await deps.ready(()=>deps.click('inferred'));
  await deps.toggle('relatedTo');
  const drawing=deps.snapshot();
  assert.equal(drawing.nodes.length,8);
  assert.equal(drawing.badges.length,11);
  const copy=await checkCopy(await deps.share('Typed lineage'),drawing,
    [...base,...Array(4).fill('instance of'),...Array(3).fill('relatedTo')],
    [canary,'/metrics/weekly-active-users.md','/glossary/active-user.md','/tables/user-events.md']);
  const {nodes,edges}=copy.script('data')[0].instances;
  assert.equal(nodes.filter(n=>n.typeNode).length,4);
  assert.equal(edges.filter(e=>e.inferred).length,3);
  assert(!edges.some(e=>e.evidence));
  copy.select('Weekly Active Users');
  copy.click(copy.all('#inspector .listitem').find(el=>el.textContent.includes('relatedTo')));
  assert.match(copy.$('inspector').textContent,/Inferred link/);
}

async function checkParallelEdges(){
  const secret='PRIVATE_CREDIT_2055',tail='PRIVATE_SUFFIX_1901';
  const source=fixture('demo.html',graph=>{
    const credit=graph.instances.edges.find(e=>e.properties.role==='The Cartographer');
    credit.properties.role+=' extension'.repeat(7)+tail;
    credit.properties.privateNote=secret;
  });
  const movie=await boot(source);
  await movie.ready(()=>movie.click('instances'));
  const labels=['ActedIn','ActedIn','ActedIn','studio','filmed_in','movie'];
  const excluded=[secret,tail,'$.credits','person:mara','movie:after-rain'];
  const visible=await checkCopy(await movie.share('Film credits'),movie.snapshot(),labels,excluded,'Mara Chen');
  const {nodes,edges}=visible.script('data')[0].instances;
  const mara=nodes.find(n=>n.label==='Mara Chen'),film=nodes.find(n=>n.label==='After Rain');
  const credits=edges.filter(e=>e.source===mara.id&&e.target===film.id);
  assert.equal(credits.length,2);
  assert.notEqual(credits[0].id,credits[1].id);
  assert(visible.$('map').textContent.includes('The Cartographer'));
  assert(visible.$('map').textContent.includes('Narrator'));
  await movie.ready(()=>movie.click('values'));
  await checkCopy(await movie.share('Credits without roles'),movie.snapshot(),labels,
    [...excluded,'The Cartographer','Narrator','The Musician','Riverfront scenes','billing_order'],'Mara Chen');
}

async function main(){
  const hosted=read('acme-lineage.html')
    .replace('</head>','<link data-atlas-site rel="stylesheet" href="chrome.css"></head>')
    .replace('<body>','<body><div data-atlas-site><a href="../">Atlas home</a></div>');
  const first=await boot(hosted);
  assert.equal(first.all('[data-atlas-site]').length,2);
  const drawing=first.snapshot();
  assert.equal(drawing.nodes.length,8);assert.equal(drawing.routes.length,8);
  const base=['dependsOn','dependsOn','derivedFrom','derivedFrom'];
  const fullData=first.script('data')[0].instances;
  assert(fullData.nodes.length>8&&fullData.edges.some(e=>e.label==='measures'));
  const share=await first.share(title);
  assert.deepEqual(first.snapshot(),drawing,'Sharing changed the sender’s drawing');
  assert(first.search('Analytics API').length,'Original data was lost on export');
  const copy=await checkCopy(share,drawing,[...base,...Array(4).fill('fields')]);
  assert.equal(copy.all('[data-atlas-site]').length,0,'Standalone export kept site navigation or CSS');
  assert.equal(copy.script('savedView').name,title);
  assert.equal(copy.search('fields').length,4,'A manually expanded branch should be searchable');
  copy.click(copy.all('#results button')[0]);
  assert.equal(copy.all('#inspector h1')[0].textContent,'fields');
  assert.equal(copy.snapshot().nodes.length,8);
  assert(!copy.script('data')[0].linkKeys);
  copy.click('copyLink');
  const fragment=copy.all('.copyStatus input')[0].value;
  assert.match(fragment,/^#viewEdge=[^&]+&inspect=1$/);
  const reopened=await boot(share,fragment);
  assert.equal(reopened.all('#inspector h1')[0].textContent,'fields');
  assert.deepEqual(reopened.snapshot().routes,drawing.routes);
  copy.search('');
  // The source data and snapshot use stable local IDs, never source paths.
  const originalIds=new Set([...fullData.nodes,...fullData.edges].map(n=>n.id));
  for(const name of ['data','savedView']){
    const ids=[];
    JSON.parse(copy.$(name).textContent,(key,value)=>{
      if(['id','node','edge','anchor','source','target'].includes(key))ids.push(value);
      return value;
    });
    assert(!ids.some(id=>originalIds.has(id)),'An original ID survived in '+name);
  }
  copy.click('in');
  assert.notEqual(copy.snapshot().camera,drawing.camera);
  copy.select('User Events');
  await copy.toggle('fields');
  const reduced=copy.snapshot();
  assert.equal(reduced.nodes.length,4);
  const smaller=await checkCopy(await copy.share('Dependencies'),reduced,base,
    [title,'event_name','event_id','user_id','occurred_at']);
  smaller.select('User Events');
  assert(!smaller.all('[data-branch-label]').some(b=>b.dataset.branchLabel==='fields'));
  assert.equal(smaller.search('event_id').length,0);
  await copy.toggle('fields');
  assert.deepEqual(copy.snapshot().nodes,drawing.nodes,'Reopening a visible branch moved the nodes');

  // A collapsed branch can remain in the sender's cache. Neither it nor
  // the excluded links between retained nodes may be in the attachment.
  const sentinel='PRIVATE_ATTRIBUTE_44219';
  const source=fixture('dependencies.html',graph=>{
    graph.instances.nodes.find(n=>n.id===graph.initialRecord).properties.comment=sentinel;
    graph.warnings=[sentinel];
  });
  assert(source.includes(sentinel));
  const deps=await boot(source);
  await deps.toggle('dependsOn');
  const pair=deps.snapshot();
  assert.equal(pair.nodes.length,2);assert.equal(pair.routes.length,1);
  const tiny=await checkCopy(await deps.share('Direct lineage'),pair,['derivedFrom'],
    [sentinel,'GlossaryTerm','AttestedComputation','Weekly Active Users count','event_name','occurred_at']);
  assert.equal(tiny.search('Weekly Active Users count').length,0);
  assert.equal(tiny.search('GlossaryTerm').length,0);
  assert(!tiny.all('[data-branch-label]').some(b=>b.dataset.branchLabel==='dependsOn'));
  if(tiny.available(tiny.$('all'))){
    await tiny.ready(()=>tiny.click('all'));
    assert.equal(tiny.snapshot().nodes.length,2);
    assert.equal(tiny.snapshot().badges.length,1);
  }
  await checkDecorations(base);
  await checkParallelEdges();
  assert.equal(errors.length,0,errors.join('\n'));
  if(process.argv[2])fs.writeFileSync(process.argv[2],share);
  console.log('Visible HTML round trips passed for Acme lineage, type links, inferred links and parallel film credits with exact geometry and source redaction.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>windows.forEach(w=>w.close()));
