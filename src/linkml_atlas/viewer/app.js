(() => {
'use strict';
const $=id=>document.getElementById(id);
const graphs=JSON.parse($('data').textContent).map(AtlasGraph.unpack);
const {byId,short,value,layout,project,branchGroups,toggleBranch}=AtlasGraph;
const {nodeText,fieldText,fieldLabel}=AtlasSubgraph;
const svg=$('diagram'), surface=$('surface'), info=$('inspector');
const NS='http://www.w3.org/2000/svg';
const svgEl=(tag,attrs,parent)=>{
  const el=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))if(v!=null)el.setAttribute(k,v);
  parent.append(el);return el;
};
const rect=(p,x,y,width,height,rx,fill,stroke='none',more={})=>svgEl('rect',{x,y,width,height,rx,fill,stroke,...more},p);
const text=(p,label,x,y,size,color,weight=500,more={})=>{
  const t=svgEl('text',{x,y,fill:color,'font-size':size,'font-weight':weight,'text-anchor':'middle',...more},p);
  t.textContent=label;return t;
};
function html(p,tag,content,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(content!=null)el.textContent=content;
  p.append(el);return el;
}
function button(p,label,onClick,cls=''){
  const el=html(p,'button',label,cls);
  el.addEventListener('click',onClick);return el;
}
const describe=(p,str)=>svgEl('title',{},p).textContent=str;
const coord=(x,y)=>'translate('+x+' '+y+')';
const palette={added:['#117450','#e2f7ec','+'],removed:['#b63c54','#fff1f3','−'],changed:['#986115','#fff3d8','Δ']};
const ink='#163845',muted='#4b6975',accent='#057e72',copper='#9a591e',blue='#306f9c';
const tones=[['#eaf5f1','#70b5a3','#226955'],['#edf3fa','#88aacf','#345e87'],
  ['#f3effb','#ac9acd','#65518c'],['#fbf3e7','#d0ac72','#885d26']];
const plural=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
// placed always contains the full projection. display may replace an
// expandable group with a temporary card without changing the layout.
let display,showGroups=false;
let g,profile,documents,s,view,placed,selected,activeChange,root,bounds,drag,epoch=0;
let pan={x:0,y:0,k:1};
let restoredSize=null,restoredPins=null;
const memory=new Map();
const documentNode=n=>n&&(n.concept||n.external||n.unresolved);
const inBundle=()=>s.mode==='instances'&&!!g.instances.bundle;
const flowName={both:'Both directions',in:'Incoming',out:'Outgoing'};
const depthName=h=>h===Infinity?'All reachable':h+(h===1?' hop':' hops');
const focusChoice=()=>({anchor:s.anchor,hops:s.hops,direction:s.direction,flow:s.flow,predicates:s.predicates,solo:s.solo});
const hasFilters=()=>s.flow!=='both'||s.predicates!==null;
const keepDepth=()=>hasFilters()&&s.hops?s.hops:1;
function namespace(){
  return 'linkml-atlas-v2/'+JSON.stringify([g.schemaId,g.version,s.mode,s.anchor,s.hops,s.attrs,s.types,s.values,s.expand,s.spacing,s.direction,
    view.nodes.map(n=>n.id),view.edges.map(e=>e.id)]);
}
function pins(){
  const key=namespace();
  if(restoredPins){
    if(!restoredPins.has(key))restoredPins.set(key,new Map());
    return restoredPins.get(key);
  }
  if(!memory.has(key)){
    let pairs=[];
    try{pairs=JSON.parse(localStorage.getItem(key)||'[]').filter(([id,p])=>Number.isFinite(p.x)&&Number.isFinite(p.y))}
    catch{$('storage').textContent='This browser keeps positions until the tab closes.'}
    memory.set(key,new Map(pairs));
  }
  return memory.get(key);
}
function savePositions(clear=false){
  const key=namespace(),p=pins();
  if(clear)p.clear();
  if(restoredPins){
    $('storage').textContent='Save a view again to keep changes to these positions.';
    $('reset').disabled=!p.size;
    return;
  }
  try{if(p.size)localStorage.setItem(key,JSON.stringify([...p]));else localStorage.removeItem(key)}
  catch{$('storage').textContent='Positions are saved for this session only.'}
  $('reset').disabled=!p.size;
}
function enter(index,initial=false,target=null){
  g=graphs[index];
  past.length=future.length=0;
  updateNavigation();
  catalog.setGraph(g);
  fieldDetails.setGraph(g);
  comparison.setGraph(g);
  // Profile labels are data. Render as text, after the clean export
  // template has been captured, so a shared excerpt cannot inherit them.
  profile=g.profile||{};
  documents=profile.documents||{label:'Document',plural:'Documents'};
  $('concepts').textContent=documents.plural;
  $('concepts').title=documents.hint||'Follow only links between documents and external targets.';
  $('inferredLabel').title=profile.inferred?'Include inferred '+profile.inferred.label+' links':'Include inferred links';
  const preset=$('lineage');
  preset.hidden=true;preset.replaceChildren();preset.removeAttribute('title');
  if(profile.trace){
    const {label,predicates,flow,hops}=profile.trace;
    html(preset,'strong',label+' '+({out:'→',in:'←',both:'↔'})[flow]);
    const detail=predicates.join(' + ')+' · '+depthName(hops);
    html(preset,'small',detail);
    preset.title=flowName[flow]+' · '+detail;
  }
  s={mode:'schema',anchor:g.focus||null,hops:g.focus?1:0,attrs:true,types:false,expand:false,values:true,
     concepts:false,inferred:false,direction:'RIGHT',spacing:24,flow:'both',predicates:null};
  if(g.initialRecord||g.allRecords){
    s.schemaChoice=focusChoice();
    s.mode='instances';s.anchor=g.allRecords?null:g.initialRecord;s.hops=g.allRecords?0:1;s.direction='AUTO';
  }
  if(g.initialLayout)s.direction=g.initialLayout;
  if(g.traversal){
    s.flow=g.traversal.flow;s.predicates=g.traversal.predicates;
    s.hops=g.traversal.hops==='reachable'?Infinity:g.traversal.hops;
  }
  s.solo=!!g.startAlone;
  if(g.subgraph)s.mode=g.subgraph.mode;
  closeFilters();
  views.setActive();
  $('dataset').value=String(index);
  $('dataset').hidden=$('modes').hidden=!!g.subgraph;
  $('subgraphBadge').hidden=!g.subgraph;
  $('instances').hidden=!g.instances.nodes.length;
  $('compare').hidden=!g.baseline;
  $('notes').replaceChildren();
  const release=profile.release||g.version;
  html($('notes'),'div',g.schemaName+(release?' · v'+release:''));
  const details=html($('notes'),'details');
  html(details,'summary',g.subgraph?'Exploring this file':'Source and notation');
  if(!g.subgraph)html(details,'p',g.schemaId);
  if(profile.attribution)html(details,'p',profile.attribution);
  if(g.dataNote)html(details,'p',g.dataNote);
  if(g.subgraph)html(details,'p','Open groups marked + to see their shared members. Other group cards show summaries only. All shows every shared node and link. Restore view returns to the original layout. You can share a smaller drawing from Views.');
  html(details,'p','Arrows point to the referenced class. A dashed arrow points to the parent. A star marks a required field. A range of 0..* permits any number of values.');
  html(details,'p','Focus filters apply to every hop. Outgoing follows arrows and Incoming traces them in reverse. More → All reachable follows matching paths until they end. Reset to one hop clears filters.');
  html(details,'p','Node only starts with one node. Select a node to open or fold a branch. Branches can extend beyond the initial focus filters. Select a destination name to visit it without changing the focus.');
  html(details,'p','Find path connects two endpoints using your current relationship filters. Use the arrows beside the view title to go back and forward through this session.');
  if(!g.subgraph)html(details,'p','Select a field for its definition, constraints and class uses. Try a field title, URI or Class.field in search.');
  if(!g.subgraph)html(details,'p','Binary relationships can be expanded into classes. Collection wrappers appear in search. Type links connect records to classes.');
  if(g.instances.bundle&&!g.subgraph){
    html(details,'p',$('concepts').title);
    html(details,'p','The hop limit applies after the layer filter. Select an edge to trace its source.');
  }
  if(g.warnings?.length){
    const w=html($('notes'),'details');html(w,'summary',g.warnings.length+' data warnings');
    for(const note of g.warnings)html(w,'p',note);
  }
  if(initial&&views.embedded){
    try{
      const restored=AtlasViews.hydrate(g,views.embedded);
      // Keep an exported drawing's positions and filters whenever the item
      // is already in it. A link into a folded group reveals just that group.
      const item=target?.selected;
      if(!item||(restored.s.mode===target.mode&&(restored.placed.map.has(item.node)||
          restored.placed.edges.some(e=>e.id===item.edge)))){
        views.setActive(views.embedded.name);restoreView(restored);
        if(item){select(item);if(!$('center').hidden)center()}
        return;
      }
    }catch{
      html($('notes'),'p','The embedded view could not be restored. Showing the default graph.');
    }
  }
  selected=s.anchor?{node:s.anchor}:null;
  if(target){
    const {mode,anchor,types=false,expand=false,inferred=false,predicates=null}=target;
    if(mode!==s.mode)s[s.mode==='schema'?'schemaChoice':'recordChoice']=focusChoice();
    Object.assign(s,{mode,anchor,hops:1,solo:false,flow:'both',predicates,types,expand,inferred,
      direction:mode==='instances'?'AUTO':'RIGHT'});
    selected=target.selected;
  }
  activeChange=s.mode==='compare'?selectedChange(selected):null;
  rebuild();
  if(target?.missing)html(info,'p','This link no longer identifies one edge. Showing its record.','comparisonAlert');
}
function changeMode(mode,fromNode){
  if(g.subgraph||mode===s.mode)return;
  remember();
  const last=fromNode||selected?.node||s.anchor;
  if(s.mode==='schema')s.schemaChoice=focusChoice();
  if(s.mode==='instances')s.recordChoice=focusChoice();
  closeFilters();
  s.mode=mode;activeChange=null;s.review=null;s.changesOnly=false;s.flow='both';s.predicates=null;s.solo=false;
  if(mode==='instances'){
    const prior=g.instances.nodes.find(n=>n.id===s.recordChoice?.anchor&&n.classId===last);
    const linked=prior||g.instances.nodes.find(n=>n.classId===last&&!n.external&&!n.unresolved);
    s.direction=s.recordChoice?.direction||(g.instances.bundle?'AUTO':'DOWN');
    if(s.recordChoice)Object.assign(s,s.recordChoice);
    if(linked){
      s.anchor=linked.id;s.hops=prior?s.recordChoice.hops:keepDepth();
      if(!documentNode(linked))s.concepts=false;
    }else if(!s.recordChoice){s.anchor=null;s.hops=0}
  }else if(mode==='compare'){
    s.anchor=null;s.hops=0;s.direction='RIGHT';s.changesOnly=!!g.changes.length;s.attrs=true;
  }else Object.assign(s,s.schemaChoice||{anchor:g.focus,hops:g.focus?1:0,direction:'RIGHT'});
  selected=s.anchor?{node:s.anchor}:null;rebuild();
}
function go(id,hops=keepDepth(),schema=false){
  if(g.subgraph&&!view.allNodes.some(n=>n.id===id))return;
  remember();
  closeFilters();
  if(s.mode==='instances'){
    const record=g.instances.nodes.find(n=>n.id===id);
    if(schema||!record){
      s.recordChoice=focusChoice();
      s.mode='schema';s.direction=s.schemaChoice?.direction||'RIGHT';s.solo=!!s.schemaChoice?.solo;
      s.flow=s.schemaChoice?.flow||'both';s.predicates=s.schemaChoice?.predicates??null;
      hops=hasFilters()?s.schemaChoice.hops||1:1;
    }else if(!documentNode(record))s.concepts=false;
  }
  s.anchor=id;s.hops=hops;selected={node:id};activeChange=null;s.review=null;s.changesOnly=false;
  rebuild();
}
function foldedAround(item){
  if(!item)return [];
  const ids=item.tag?[item.source,item.target]:[item.id];
  return display.frames.filter(f=>f.collapsed&&f.ids.some(id=>ids.includes(id)));
}
function selectedChange(item){
  return g.changes.find(c=>item.edge?c.kind==='relationship'&&c.id===item.edge:c.owner===item.node||c.id===item.node);
}
function select(item,aggregate=false){
  closeFilters();
  showGroups=false;
  let revealed=false;
  if(!aggregate&&display?.frames.length){
    const original=item?.edge?placed.edges.find(e=>e.id===item.edge):placed.map.get(item?.node);
    for(const f of foldedAround(original)){
      setFold(f,false);revealed=true;
    }
  }
  selected=item;
  activeChange=s.mode==='compare'&&item?selectedChange(item):null;
  paint();inspect();updateCenter();
  if(revealed)svg.dataset.ready=String(++epoch);
}
function focusAnchor(){
  if(s.anchor&&view.allNodes.some(n=>n.id===s.anchor))return s.anchor;
  const previous=s.mode==='instances'?s.lastRecord:s.lastClass;
  const initial=s.mode==='instances'?g.initialRecord:g.focus;
  for(const id of [selected?.node,previous,initial]){
    if(view.allNodes.some(n=>n.id===id))return id;
  }
  return (view.allNodes.find(n=>n.concept)||view.allNodes[0])?.id;
}
function applyFocus(changes){
  const anchor=focusAnchor();
  if(!anchor)return;
  remember();
  Object.assign(s,{anchor,hops:s.hops||1,solo:false,review:null,changesOnly:false},changes);
  selected={node:anchor};activeChange=null;
  rebuild();
}
function clearFilters(){
  startPredicateList(null);
  applyFocus({predicates:null,flow:'both',hops:1});
}
function closeFilters(){
  $('filters').hidden=true;
  $('filterBtn').setAttribute('aria-expanded','false');
}
// Bring the active selection into view on opening. Keep rows still as the
// reader checks and unchecks individual relationships.
let firstPredicates=new Set();
function startPredicateList(names){
  firstPredicates=new Set(names||[]);
  $('findPredicate').value='';
  $('predicateList').scrollTop=0;
}
function toggleFilters(open){
  if(!open){closeFilters();$('filterBtn').focus();return}
  menu(false);$('results').hidden=true;
  $('filters').hidden=false;
  $('filterBtn').setAttribute('aria-expanded','true');
  startPredicateList(s.predicates);
  $('filters').parentElement.scrollTop=0;
  updateFilters();
  $('doneFilters').focus({preventScroll:true});
}
// All relationship choices come from the active layer, including types not
// yet reachable from the current focus. This permits mixed chains.
function predicateCounts(){
  const counts=new Map();
  for(const e of view.allEdges)counts.set(e.label,(counts.get(e.label)||0)+1);
  for(const name of s.predicates||[])if(!counts.has(name))counts.set(name,0);
  return new Map([...counts].sort(([a],[b])=>
    Number(firstPredicates.has(b))-Number(firstPredicates.has(a))||a.localeCompare(b)));
}
// A LinkML slot's name can differ from the title printed on its arrow.
function matchesRelationship(edge,query){
  return matchesText(edge.label,query)||(!g.subgraph&&s.mode==='schema'&&
    !edge.hierarchy&&matchesText(edge.subjectSlot||'',query));
}
function updatePredicates(){
  const counts=predicateCounts(),names=[...counts.keys()];
  const enabled=new Set(s.predicates??names);
  $('checkedCount').textContent=enabled.size+' of '+names.length;
  $('lineage').hidden=!profile.trace?.predicates.every(name=>counts.get(name));
  const query=$('findPredicate').value.trim().toLowerCase();
  const matching=query&&new Set(view.allEdges.filter(e=>matchesRelationship(e,query)).map(e=>e.label));
  const list=$('predicateList');
  const previous=list.scrollTop;
  const focused=list.contains(document.activeElement)?document.activeElement:null;
  const restore=focused?.closest('.predicate')?.dataset.label;
  list.replaceChildren();
  for(const [name,count] of counts){
    if(query&&!matching.has(name)&&!matchesText(name,query))continue;
    const choice=html(list,'div',null,'predicate');
    choice.dataset.label=name;
    const label=html(choice,'label');
    const cb=html(label,'input');cb.type='checkbox';cb.checked=enabled.has(name);
    cb.setAttribute('aria-label',name);
    html(label,'span',name);
    const number=html(label,'small',String(count));number.title='Links of this type in the active layer';
    cb.onchange=()=>{
      if(cb.checked)enabled.add(name);else enabled.delete(name);
      applyFocus({predicates:enabled.size===names.length?null:names.filter(n=>enabled.has(n))});
    };
    const only=button(choice,'Only',()=>applyFocus({predicates:[name]}));
    only.setAttribute('aria-label','Only '+name);
    if(name===restore)(focused.tagName==='INPUT'?cb:only).focus({preventScroll:true});
  }
  if(!list.children.length)html(list,'p','No matching relationship types.');
  list.scrollTop=previous;
}
function updateFilters(){
  const compare=s.mode==='compare', filtered=hasFilters()&&!compare;
  $('filterBtn').hidden=compare;
  $('filterBtn').disabled=!view.allNodes.length;
  $('filterBtn').classList.toggle('active',filtered);
  $('depth').hidden=compare;
  $('depth').disabled=!view.allNodes.length;
  $('depth').value=s.hops>2?String(s.hops):'';
  $('depth').classList.toggle('active',s.hops>2);
  $('depth').classList.toggle('wide',s.hops===Infinity);
  $('all').hidden=filtered&&!g.subgraph;
  const summary=$('filterSummary');
  summary.replaceChildren();summary.hidden=!filtered;
  if(filtered){
    const types=s.predicates;
    const edit=()=>toggleFilters(true);
    button(summary,(view.branched?'Base · ':'')+flowName[s.flow],edit,'jump');
    if(!types)button(summary,'All relationships',edit,'jump');
    else{
      for(const name of types.slice(0,3)){
        const remove=button(summary,name+' ×',()=>applyFocus({predicates:types.filter(x=>x!==name)}),'jump');
        remove.setAttribute('aria-label','Remove '+name);
      }
      if(types.length>3)button(summary,'+'+(types.length-3)+' more',edit,'jump');
    }
    if(!view.branched&&!view.edges.some(e=>e.record||s.mode==='schema')){
      html(summary,'span',types?.length===0?'Select a relationship':'No matching links from this focus','notice');
    }
    button(summary,'Reset',clearFilters,'clear').title='Clear filters and return to one hop';
  }
  if($('filters').hidden)return;
  const anchor=view.allNodes.find(n=>n.id===focusAnchor());
  $('filterAnchor').textContent=(anchor?.label||'')+' · '+depthName(s.hops||1)+(view.branched?' · Changing filters starts a new trace.':'');
  for(const b of $('flowOptions').children)b.setAttribute('aria-pressed',s.flow===b.dataset.flow);
  $('flowHint').textContent={both:'Follow arrows in either direction at each hop.',out:'Follow arrows from source to target at each hop.',in:'Trace arrows from target to source at each hop.'}[s.flow];
  updatePredicates();
}
$('filterBtn').onclick=()=>toggleFilters($('filters').hidden);
$('doneFilters').onclick=()=>toggleFilters(false);
for(const b of $('flowOptions').children)b.onclick=()=>applyFocus({flow:b.dataset.flow});
$('findPredicate').oninput=()=>{$('predicateList').scrollTop=0;updatePredicates()};
$('allPredicates').onclick=()=>applyFocus({predicates:null});
$('noPredicates').onclick=()=>applyFocus({predicates:[]});
$('resetFilters').onclick=clearFilters;
$('lineage').onclick=()=>{
  if(!profile.trace||$('lineage').hidden)return;
  const {predicates,flow,hops}=profile.trace;
  startPredicateList(predicates);
  applyFocus({predicates:[...predicates],flow,hops});
};
$('depth').onchange=()=>applyFocus({hops:Number($('depth').value)});
function sync(){
  const data=s.mode==='instances',diff=s.mode==='compare';
  $('compareClasses').hidden=data||diff||!!g.subgraph||g.classes.length<2;
  updateFilters();
  $('auto').hidden=!data;
  const net=AtlasNetwork.modes[s.direction];
  $('autoNote').hidden=!net&&s.direction!=='AUTO';
  $('autoNote').textContent=net?.[1]||'Auto balances one-hop records around the focus and uses a layered layout for larger networks.';
  if(s.direction==='COMMUNITIES'&&profile.communities){
    const {containers,ignore}=profile.communities;
    if(data&&containers?.length)$('autoNote').textContent+=' Atlas groups '+containers.join(', ')+' separately.';
    if(ignore?.length)$('autoNote').textContent+=' Clustering ignores links labeled '+ignore.join(', ')+'. Those links stay visible.';
  }
  $('layoutBtn').title=net?.[0]||'Layout and spacing';
  $('layoutBtn').dataset.mode={FCOSE:'fCoSE',COSE:'CoSE',COMMUNITIES:'Clusters',TYPES:'Types',RADIAL:'Hubs'}[s.direction]||'';
  $('reset').hidden=!!net;
  $('rearrange').hidden=!net;
  $('layoutSummary').hidden=!net;
  $('layers').hidden=!inBundle()||!!g.subgraph;
  $('bundle').hidden=!inBundle()&&!g.subgraph;
  if(g.subgraph){
    const bundle=$('bundle');bundle.replaceChildren();
    const line=html(bundle,'div',null,'line');
    html(line,'strong',g.subgraph.comparison?'Shared changes':'Shared subgraph');
    if(views.embedded)button(line,'Restore view',views.restore,'jump');
    html(bundle,'span','Only the shared nodes and links are available.','meta');
  }else if(inBundle()){
    const docs=g.instances.nodes.filter(n=>n.concept).length;
    const external=g.instances.nodes.filter(n=>n.external).length;
    const local=g.instances.nodes.filter(n=>!n.external&&!n.unresolved).length;
    $('bundle').replaceChildren();
    html($('bundle'),'strong',g.instances.bundle);
    html($('bundle'),'span',plural(docs,documents.label,documents.plural)+' · '+plural(local-docs,'other record')+' · '+external+' external','meta');
  }
  $('records').setAttribute('aria-pressed',!s.concepts);
  $('concepts').setAttribute('aria-pressed',s.concepts);
  $('inferredLabel').hidden=!data||!g.instances.inferred?.length;
  $('inferred').checked=s.inferred;
  $('affected').hidden=!diff||!g.changes?.length;
  $('affected').setAttribute('aria-pressed',!!s.changesOnly);
  for(const id of ['schema','instances','compare'])$(id).setAttribute('aria-pressed',s.mode===id);
  $('solo').hidden=diff;
  $('solo').disabled=!view.allNodes.length;
  $('solo').setAttribute('aria-pressed',!!s.solo&&!view.branched);
  $('branchTools').hidden=!branchHistory.length;
  $('branchGuide').hidden=true;
  for(const [i,id] of ['all','one','two'].entries()){
    $(id).setAttribute('aria-pressed',!s.solo&&!s.pathEnd&&!s.review&&!s.changesOnly&&s.hops===i);
    $(id).disabled=!!i&&!s.anchor&&!selected?.node&&!view.nodes.length;
  }
  for(const id of ['attrs','expand','types','values']){
    $(id+'Label').hidden=['types','values'].includes(id)?!data:data;
    $(id).checked=s[id];
  }
  if(!data && !g.relationships.some(r=>r.kind==='relationship_class'))$('expandLabel').hidden=true;
  if(data&&!g.instances.edges.some(e=>Object.keys(e.properties||{}).length))$('valuesLabel').hidden=true;
  if(g.subgraph)for(const id of ['attrs','expand','types','values','inferred'])$(id+'Label').hidden=true;
  $('direction').value=s.direction;$('spacing').value=String(s.spacing);
  $('search').placeholder=g.subgraph?'Find a node or link':data?'Find a record or value':'Find a class or field';
  $('search').value='';$('results').hidden=true;
  const current=view.nodes.find(n=>n.id===s.anchor);
  const target=s.pathEnd&&!branchHistory.length&&view.nodes.find(n=>n.id===s.pathEnd);
  $('scope').textContent=diff?'Version '+(g.baseline.version||'A')+' → '+(g.version||'B')+(s.changesOnly?' / Changes':current?' / '+current.label:''):
    current&&target?'Path / '+current.label+' to '+target.label:
    current&&s.hops?(s.solo||view.branched?'Branches / ':'Focus / ')+current.label:g.subgraph?'Shared overview':data?s.concepts?documents.label+' overview':'All instances':'Schema overview';
  $('scope').title=$('scope').textContent;
  $('count').textContent=plural(view.nodes.length,data?'node':'class',data?'nodes':'classes')+' · '+plural(view.edges.length,'link','links');
  if(inBundle()&&!s.types&&s.hops&&!g.subgraph){
    $('count').textContent=view.nodes.length+' of '+view.allNodes.length+' nodes · '+view.edges.length+' of '+view.allEdges.length+' links';
  }
  $('count').dataset.total=$('count').textContent;
  const legend=$('legend');legend.replaceChildren();
  const compareLegend=diff||g.subgraph?.comparison;
  for(const [title,cls] of (compareLegend?[['Added','added'],['Changed','changed'],['Removed','removed']]:
    inBundle()?[[documents.label,'record'],...(!s.concepts?[['Record','other']]:[]),['Reference',''],
      ...(view.nodes.some(n=>n.external)?[['External','outside']]:[]),
      ...(s.inferred||view.edges.some(e=>e.inferred)?[['Inferred','inferred']]:[]),...(s.types||view.nodes.some(n=>n.typeNode)?[['Instance of','inherit']]:[])]:
    data?[['Record','record'],['Reference',''],['Relationship record','qualified'],...(s.types||view.nodes.some(n=>n.typeNode)?[['Instance of','inherit']]:[])]:
    [['Inheritance','inherit'],['Reference',''],['Relationship class','qualified']])) {
    const span=html(legend,'span',null,compareLegend?'tag '+cls:'');
    if(!compareLegend)html(span,'i',null,cls);
    span.append(title);
  }
}
let branchHistory=[],branchCache={},branchFlow,branchNode;
function clearBranches(){
  branchHistory=[];branchCache={};branchFlow=null;branchNode=null;
  s.branches=new Map();s.branchRoot=null;
  delete s.pathEnd;delete s.exposedClass;
}
async function rebuild(keepBranches=false,path=null){
  restoredSize=null;
  const folded=keepBranches&&placed?.groups?.filter(group=>group.collapsed);
  display=null;showGroups=false;$('groupTools').hidden=true;
  if(!keepBranches){
    restoredPins=null;views.setActive();
    $('storage').textContent='Drag nodes to save their positions for this view.';
  }
  branchCache={};
  if(!keepBranches)clearBranches();
  if(path){
    s.branches=new Map(path.steps.map(step=>[step.id,step.flow]));
    s.branchRoot=path.source;s.pathEnd=path.target;
    if(path.exposedClass)s.exposedClass=path.exposedClass;
  }
  const token=++epoch;
  view=project(g,s);
  if(selected&&!view.nodes.some(n=>n.id===selected.node)&&!view.edges.some(e=>e.id===selected.edge))selected=null;
  sync();inspect();
  $('viewsBtn').disabled=$('export').disabled=true;$('loading').hidden=false;$('loading').textContent='Arranging graph…';
  placed=null;svg.replaceChildren();drag=null;
  $('mini').setAttribute('hidden','');$('hovercard').hidden=true;
  try{
    const result=await layout(view,{...s});
    if(token!==epoch)return;
    placed=result;
    if(folded?.length&&placed.groups){
      // Keep a fold through spacing and display changes only when the group
      // still describes exactly the same set of members.
      for(const group of placed.groups)if(folded.some(old=>old.kind===group.kind&&
        old.ids.length===group.ids.length&&group.ids.every(id=>old.ids.includes(id))))group.collapsed=true;
    }
    const p=pins();
    for(const n of placed.nodes)if(p.has(n.id))Object.assign(n,p.get(n.id));
    $('reset').disabled=!p.size;
    paint();fit(true);
    if(display.frames.some(f=>f.collapsed))inspect();
    $('loading').textContent='No visible records';$('loading').hidden=!!placed.nodes.length;
    $('viewsBtn').disabled=$('export').disabled=!placed.nodes.length;
    svg.dataset.ready=String(token);
  }catch(error){
    if(token!==epoch)return;
    $('loading').textContent='Layout failed. '+error.message;
    console.error(error);
  }
}
function interact(el,label,click,dbl){
  el.setAttribute('tabindex','0');el.setAttribute('role','button');el.setAttribute('aria-label',label);
  el.addEventListener('click',ev=>{ev.stopPropagation();if(!moved)(ev.detail===2&&dbl?dbl:click)()});
  el.addEventListener('keydown',ev=>{
    if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(ev.shiftKey&&dbl)dbl();else click()}
  });
}

function setFold(f,closed){
  const group=placed.groups[f.index];
  // A partially visible group can also have detached members in the branch
  // cache. Update both copies, including after a collapse and undo.
  const cached=branchCache.groups?.find(other=>other.ids.includes(f.ids[0]));
  for(const item of [group,cached])if(item){
    if(closed)item.collapsed=true;
    else delete item.collapsed;
  }
}
function foldGroups(items,closed,focusKey){
  if(!display)return;
  closeFilters();menu(false);
  const top=info.parentElement.scrollTop;
  for(const f of items)setFold(f,closed);
  if(!selected)showGroups=closed||placed.groups.some(g=>g.collapsed);
  paint();inspect();updateCenter();
  if(focusKey){
    info.parentElement.scrollTop=top;
    document.querySelector(focusKey)?.focus({preventScroll:true});
  }
  svg.dataset.ready=String(++epoch);
}
$('collapseGroups').onclick=()=>foldGroups(display.frames,true);
$('expandGroups').onclick=()=>foldGroups(display.frames,false);
$('groupIndex').onclick=()=>{
  closeFilters();showGroups=!showGroups;
  inspect();
};
function toggleCaption(f){
  return (f.collapsed?'Expand ':'Collapse ')+f.label+' · '+plural(f.count,'node')+' · '+
    AtlasNetwork.linkCount(f.incoming)+' incoming · '+AtlasNetwork.linkCount(f.outgoing)+' outgoing';
}
function groupControl(el,f){
  const label=toggleCaption(f);
  el.setAttribute('aria-expanded',!f.collapsed);
  el.dataset.groupToggle=f.index;
  interact(el,label,()=>foldGroups([f],!f.collapsed,'#map [data-group-toggle="'+f.index+'"]'));
  describe(el,(f.collapsed?'Expand ':'Collapse ')+f.label);
}
function foldIcon(parent,x,y,color,closed){
  const icon=svgEl('g',{transform:coord(x,y),'data-fold-icon':'', 'aria-hidden':true},parent);
  rect(icon,-11,-11,22,22,6,color,'none',{class:'foldIcon'});
  svgEl('path',{d:'M-5 0H5'+(closed?' M0 -5V5':''),fill:'none',stroke:'white',
    'stroke-width':2,'stroke-linecap':'round'},icon);
}
function drawGroupCard(n,f){
  const item=f?AtlasSubgraph.summaryCard(f):n;
  const [wash,stroke,color]=tones[item.tone]||tones[0];
  const block=f?svgEl('g',{'data-layout-group':f.index},root):root;
  const group=svgEl('g',{'data-node':n.id,'data-group-card':f?.index,transform:coord(n.x,n.y)},block);
  if(f)groupControl(group,f);
  else interact(group,n.label+' · Summary only',()=>select({node:n.id}));
  const x=-n.w/2,y=-n.h/2;
  const picked=f?f.ids.includes(selected?.node):selected?.node===n.id;
  rect(group,x,y,n.w,n.h,12,wash,picked?color:stroke,{class:'shape','stroke-width':picked?3:2});
  if(f)foldIcon(group,x+20,0,color,true);
  const {names,subtitle}=nodeText(item);
  const left=x+(f?39:12),room=n.w-(f?48:24);
  const write=(line,at,size,weight)=>{
    const extra=line.length*size*.56>room?{textLength:room,lengthAdjust:'spacingAndGlyphs'}:{};
    text(group,line,left,at,size,color,weight,{'text-anchor':'start',...extra});
  };
  const large=n.h>=88,step=large?22:18;
  const start=(subtitle?-6:4)-(names.length-1)*step/2;
  names.forEach((name,i)=>write(name,start+i*step,large?19:15.5,670));
  if(subtitle)write(subtitle,start+names.length*step+2,large?15:12.5,510);
}
function classLines(name){
  // Balance up to three lines without changing the text used by the review.
  let rest=name;
  const lines=[];
  while(rest.length>19){
    const count=Math.ceil(rest.length/19),mid=rest.length/count;
    const breaks=[...rest.matchAll(/[ _\-…]/g)].map(m=>m.index+1)
      .filter(i=>i>=rest.length-(count-1)*19&&i<=19&&i>4);
    const end=breaks.sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))[0]||Math.ceil(mid);
    lines.push(rest.slice(0,end));rest=rest.slice(end);
  }
  return [...lines,rest];
}
function drawNode(n){
  if(n.groupIndex!=null||n.summary){drawGroupCard(n,display.frames[n.groupIndex]);return}
  const caption=nodeText(n);
  const picked=selected?.node===n.id,anchor=n.id===s.anchor&&s.hops;
  const family=palette[n.change];
  const auxiliary=inBundle()&&n.record&&!documentNode(n);
  const stroke=family?.[0]||(n.unresolved?'#ad3442':n.external?copper:auxiliary?'#597487':n.record?accent:n.rel?copper:n.mixin?'#76629d':blue);
  const fill=family?.[1]||(n.external?'#fff4e3':auxiliary?'#f2f7fb':n.record?'#edfbf6':n.rel?'#fff1d9':n.mixin?'#f1eefa':n.abstract?'#f2f8fd':'#dfedf9');
  const node=svgEl('g',{'data-node':n.id,transform:coord(n.x,n.y)},root);
  const cy=-n.h/2+n.r;
  const title=n.record&&n.subtitle?n.label+' · '+n.subtitle:n.label;
  describe(node,title);
  interact(node,title,()=>select({node:n.id}),()=>g.subgraph?go(n.id):go(n.typeNode?n.classId:n.id,keepDepth(),n.typeNode));
  if(n.record){
    const strong=inBundle()&&anchor;
    rect(node,-n.w/2,-n.h/2,n.w,n.h,12,strong?'#145a55':fill,strong?accent:stroke,
      {class:'shape','stroke-width':picked?2.7:1.6,'stroke-dasharray':n.external?'5 3':null});
    const lines=caption.names;
    lines.forEach((label,i)=>{
      const constrain=label.length*8.7>n.w-16?{textLength:n.w-20,lengthAdjust:'spacingAndGlyphs'}:{};
      text(node,label,0,(lines.length>1?-13:-3)+i*17,15.5,strong?'#fff':ink,650,constrain);
    });
    if(caption.subtitle)text(node,caption.subtitle,0,lines.length>1?23:16,12,strong?'#bff2e3':stroke,550);
  }else{
    svgEl('circle',{cx:0,cy,r:n.r,fill,stroke:anchor?accent:stroke,'stroke-width':picked?2.8:1.7,
      'stroke-dasharray':n.abstract?'6 4':null,class:'shape'},node);
    const sub=n.mixin?'Mixin':n.abstract?'Abstract':n.rel?'Relationship':n.typeNode?'Class':'';
    const name=caption.label;
    const lines=classLines(name);
    const titleY=cy+(sub?-2:5.5)-(lines.length-1)*8.5;
    const nameText=text(node,'',0,titleY,name.length>12?14:16,ink,650);
    lines.forEach((line,i)=>{
      const style=line.trim().length>15?{textLength:n.r*1.76,lengthAdjust:'spacingAndGlyphs'}:{};
      svgEl('tspan',{x:0,y:titleY+i*17,...style},nameText).textContent=line;
    });
    if(sub)text(node,sub,0,titleY+(lines.length-1)*17+19,11.5,stroke,550);
    if(n.lines.length){
      const top=cy+n.r+13;
      svgEl('path',{d:'M0 '+(top-13)+'v13',stroke:'#b6ac81',fill:'none'},node);
      rect(node,-n.w/2,top,n.w,n.h/2-top,8,'#fffbeb','#d8c997');
      n.lines.forEach((a,i)=>{
        const display=fieldText(n,a);
        if(n.changes){
          const y=top+18+i*57,mark=palette[a.change];
          const show=(label,offset,color,size,weight)=>{
            const t=text(node,label,-n.w/2+12,y+offset,size,color,weight,{'text-anchor':'start'});
            describe(t,label);
          };
          show(mark[2]+' '+display.name,0,mark[0],13,630);
          show('Before · '+display.delta.before,17,muted,11.8,460);
          show('After · '+display.delta.after,33,ink,11.8,560);
          return;
        }
        const y=top+20+i*20;
        function fieldClick(el,show){
          if(g.subgraph||s.mode!=='schema')return;
          el.classList.add('inspectField');
          el.addEventListener('click',event=>{
            event.stopPropagation();
            if(!moved)show();
          });
        }
        if(a.more){
          fieldClick(text(node,'+'+a.more+' more',0,y,11,muted),()=>{
            select({node:n.id});$('showAttributes')?.click();
          });
          return;
        }
        const mark=palette[a.change];
        const label=(mark?mark[2]+' ':'')+display.name;
        const row=text(node,label,-n.w/2+10,y,12.5,mark?.[0]||'#674d1c',600,{'text-anchor':'start'});
        describe(row,fieldLabel(a)+' · '+a.range+(g.subgraph?'':' ['+a.cardinality+']'));
        const range=text(node,display.range,n.w/2-10,y,11.5,'#795f32',450,{'text-anchor':'end'});
        for(const part of [row,range])fieldClick(part,()=>inspectField(n.id,a.name));
      });
      if(n.changes>n.lines.length)text(node,'+'+(n.changes-n.lines.length)+' more',0,n.h/2-12,11,muted);
    }
    if(family||n.fieldChange){
      const [c,f,mark]=family||palette.changed;
      svgEl('circle',{cx:n.r*.72,cy:cy-n.r*.72,r:13,fill:f,stroke:c},node);
      text(node,mark,n.r*.72,cy-n.r*.72+5,15,c,650);
    }
  }
}

// ELK routes to a rectangle. Continue each port to its actual circle or attribute panel.
function attach(n,point){
  if(n.record)return point;
  const cy=n.y-n.h/2+n.r;
  if(n.lines.length&&point.y>=cy+n.r+13)return point;
  const dx=point.x-n.x,dy=point.y-cy;
  const k=n.r/Math.max(1,Math.hypot(dx,dy));
  return {x:n.x+k*dx,y:cy+k*dy};
}
let rawRoute;
function route(e){
  const path=e.members?{points:e.points.slice(),lx:e.lx,ly:e.ly}:rawRoute(e),points=path.points;
  const start=attach(display.map.get(e.source),points[0]),end=attach(display.map.get(e.target),points.at(-1));
  if(start!==points[0]&&Math.hypot(start.x-points[0].x,start.y-points[0].y)>.3)points.unshift(start);
  if(end!==points.at(-1)&&Math.hypot(end.x-points.at(-1).x,end.y-points.at(-1).y)>.3)points.push(end);
  return path;
}
// A sandboxed preview can show the sender temporary review marks. Only
// positions in this file's own drawing are received, never excluded text.
let reviewMarks=null;
function highlightMatches(){
  if(!reviewMarks||!root||!display)return;
  const {marks,jump,title}=reviewMarks;
  // Folded cards and arrows stand in for marked items. Their own labels
  // have different text positions, so only highlight the outline.
  const proxies=new Set();
  let target=jump;
  function markProxy(id,proxy){
    if(marks.has(id))proxies.add(proxy);
    if(id===jump)target=proxy;
  }
  for(const f of display.frames)if(f.collapsed){
    for(const id of f.ids)markProxy(id,f.card.id);
    for(const e of f.internal)markProxy(e.id,f.card.id);
  }
  for(const e of display.edges)if(e.members){
    for(const member of e.members)markProxy(member.id,e.id);
  }
  $('activeView').classList.toggle('previewMatch',title);
  for(const el of root.querySelectorAll('[data-caption-node]')){
    const indices=marks.get(el.dataset.captionNode);
    el.classList.toggle('previewMatch',!!indices?.has(Number(el.dataset.captionIndex)));
  }
  for(const item of root.querySelectorAll('[data-node],[data-edge][transform]')){
    const id=item.dataset.node||item.dataset.edge,indices=marks.get(id);
    item.classList.toggle('previewMatch',!!indices||proxies.has(id));
    item.classList.toggle('previewTarget',id===target);
    item.querySelectorAll('text').forEach((el,i)=>el.classList.toggle('previewMatch',!!indices?.has(i)));
  }
}
if(window.parent!==window&&location.href==='about:srcdoc')window.addEventListener('message',event=>{
  const msg=event.data;
  if(event.source!==window.parent||!g?.subgraph||msg?.type!=='atlas-preview'||!Array.isArray(msg.marks))return;
  const marks=new Map();
  for(const pair of msg.marks){
    if(!Array.isArray(pair)||!Array.isArray(pair[1]))return;
    const [id,indices]=pair;
    if(!marks.has(id))marks.set(id,new Set());
    for(const index of indices)marks.get(id).add(index);
  }
  const jump=marks.has(msg.jump)?msg.jump:null;
  reviewMarks={marks,jump,title:!!msg.title};
  if(jump){
    const locate=()=>placed?.map.get(jump)||placed?.edges.find(e=>e.id===jump);
    if(!locate())views.restore();
    const item=locate();
    if(item){
      const closed=foldedAround(item);
      if(closed.length)foldGroups(closed,false);
      const position=item.tag?route(item):item,k=Math.max(1,pan.k);
      pan={x:surface.clientWidth/2-(position.x??position.lx)*k,
        y:surface.clientHeight/2-(position.y??position.ly)*k,k};
      apply();updateCenter();
    }
  }
  highlightMatches();
});
function paint(){
  if(!placed)return;
  $('hovercard').hidden=true;
  svg.replaceChildren();
  const desc=svgEl('title',{},svg);desc.textContent=g.schemaName+' · '+$('scope').textContent;
  if(view.restricted||view.branched)desc.textContent+=' · '+filterTitle();
  const defs=svgEl('defs',{},svg);
  root=svgEl('g',{id:'map','font-family':'-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif'},svg);
  let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
  function include(x,y,w=0,h=0){
    x1=Math.min(x1,x-w/2);y1=Math.min(y1,y-h/2);x2=Math.max(x2,x+w/2);y2=Math.max(y2,y+h/2);
  }
  rawRoute=AtlasNetwork.routes(placed);
  display=AtlasNetwork.fold(placed,rawRoute);
  const {frames}=display;
  const closed=frames.filter(f=>f.collapsed).length;
  $('groupTools').hidden=!frames.length;
  $('collapseGroups').disabled=closed===frames.length;
  $('expandGroups').disabled=!closed;
  const total=$('count').dataset.total;
  $('count').textContent=closed?plural(display.nodes.length,closed===display.nodes.length?'group':'item')+' · '+plural(display.edges.length,'arrow'):total;
  $('count').title=closed?plural(closed,'collapsed group')+' · '+total:'';
  const frozen=g.subgraph?placed.nodes.filter(n=>n.summary).length:0;
  const ungrouped=placed.nodes.length-frozen-frames.reduce((sum,f)=>sum+f.count,0);
  const summary=frames.length?[plural(frames.length,'group')]:
    [plural(placed.nodes.length,'node'),plural(placed.edges.length,'link')];
  if(s.direction==='COMMUNITIES'&&frames.length){
    const count=frames.filter(f=>f.kind==='community').length;
    summary.push(plural(count,'community','communities'));
  }
  if(frozen)summary.push(plural(frozen,'summary','summaries'));
  if(frames.length&&ungrouped)summary.push('Rearrange to group '+plural(ungrouped,'new node')+'.');
  $('layoutSummary').textContent=summary.join(' · ');
  for(const [i,f] of frames.entries()){
    if(f.collapsed)continue;
    include(f.x,f.y,f.w,f.h);
    const block=svgEl('g',{'data-layout-group':i,transform:coord(f.x,f.y)},root);
    const [wash,stroke,color]=tones[f.tone];
    const x=-f.w/2,y=-f.h/2;
    rect(block,x,y,f.w,f.h,18,wash,stroke,{'fill-opacity':.65,'stroke-width':1.5,'stroke-dasharray':'6 4','pointer-events':'none'});
    const head=svgEl('g',{},block);
    groupControl(head,f);
    rect(head,x+6,y+1,f.header.w,32,7,'transparent');
    foldIcon(head,x+22,y+17,color,false);
    const title=short(f.label,Math.floor((f.header.w-56)/8));
    const caption=text(head,title,x+40,y+22,14.5,color,670,{'text-anchor':'start'});
    text(head,String(f.count),x+f.header.w,y+22,13,color,600,{'text-anchor':'end'});
    if(f.captionNode){
      caption.dataset.captionNode=f.captionNode.id;
      caption.dataset.captionIndex=f.kind==='types'?nodeText(f.captionNode).names.length:0;
    }
  }
  const labels=[];
  // Draw focus rings under the routes so they never obscure the arrowheads.
  for(const n of display.nodes){
    const anchor=n.id===s.anchor&&s.hops;
    if(n.record){
      if(anchor)rect(root,n.x-n.w/2-5,n.y-n.h/2-5,n.w+10,n.h+10,17,'none','#99d8c6',{'stroke-width':2});
    }else if(anchor||selected?.node===n.id){
      svgEl('circle',{cx:n.x,cy:n.y-n.h/2+n.r,r:n.r+6,fill:'none',stroke:anchor?'#9fd6c9':'#a6c6d8','stroke-width':3},root);
    }
  }
  for(const [i,e] of display.edges.entries()){
    const picked=selected?.edge===e.id||e.members?.some(m=>m.id===selected?.edge);
    const aggregate=e.members&&AtlasNetwork.linkCount(e.members);
    const bundled=aggregate||e.aggregate;
    const inspectEdge=()=>aggregate?select({edge:e.members[0].id},true):select({edge:e.id});
    const diff=palette[e.change];
    const color=diff?.[0]||(bundled?'#246978':e.inferred?'#7753a5':e.hierarchy?'#617888':e.qualified?copper:blue);
    const {points,lx,ly}=route(e);
    const endpoint=id=>g.subgraph||bundled?display.map.get(id).label:id;
    const name=[e.inferred?'Inferred':null,e.label,endpoint(e.source)+' → '+endpoint(e.target),
      aggregate?plural(aggregate,'link'):e.tag.sub,e.tag.extra].filter(Boolean).join(' · ');
    const edge=svgEl('g',{'data-edge':e.id,'data-aggregate':aggregate},root);
    const marker=svgEl('marker',{id:'a'+i,markerWidth:11,markerHeight:12,viewBox:'0 0 11 12',refX:10,refY:6,orient:'auto',markerUnits:'userSpaceOnUse'},defs);
    svgEl('path',{d:'M1 1 L10 6 L1 11 Z',stroke:color,fill:e.hierarchy?'white':color},marker);
    const d=points.map(({x,y},i)=>{include(x,y);return (i?'L':'M')+x+' '+y}).join(' ');
    svgEl('path',{d,fill:'none',stroke:color,'stroke-width':picked?4:bundled?2.8:e.hierarchy?1.6:2,
      'stroke-dasharray':e.inferred?'5 4':e.hierarchy?'6 5':e.change==='removed'?'3 4':null,'stroke-linejoin':'round','marker-end':'url(#a'+i+')'},edge);
    svgEl('path',{d,fill:'none',stroke:'transparent','stroke-width':14},edge);
    describe(edge,name);edge.addEventListener('click',ev=>{ev.stopPropagation();inspectEdge()});
    labels.push(()=>{
      const badge=svgEl('g',{'data-edge':e.id,'data-aggregate':aggregate,transform:coord(lx,ly)},root);
      interact(badge,name,inspectEdge);describe(badge,name);
      const {w,h,top,sub,extra}=e.tag;
      include(lx,ly,w,h);
      rect(badge,-w/2,-h/2,w,h,7,diff?.[1]||(e.inferred?'#f7f1ff':e.qualified?'#fff6e8':e.hierarchy?'#f8faf9':'#fff'),
        picked?accent:diff?.[0]||(e.inferred?'#ac97cd':e.hierarchy?'none':e.qualified?'#d5a168':'#a7c4da'),{class:'edgebox','stroke-width':picked?2.7:1.2});
      text(badge,top,0,extra?-13:sub?-3:bundled?5.5:4.5,bundled?16.5:e.hierarchy?12:13.5,color,620);
      if(sub)text(badge,sub,0,extra?5:bundled?16:14,bundled?15:12.2,e.qualified?'#754912':muted,500);
      if(extra)text(badge,extra,0,21,11.6,muted,460);
    });
  }
  for(const draw of labels)draw();
  for(const n of display.nodes){include(n.x,n.y,n.w,n.h);drawNode(n)}
  bounds=placed.nodes.length?{x:x1-14,y:y1-14,w:x2-x1+28,h:y2-y1+28}:{x:0,y:0,w:1,h:1};
  highlightMatches();
  drawMini();
  apply();
}
// Keep a spatial reference while panning a dense projection. Use separate
// SVGs so the overview and temporary highlights stay out of the export.
const mini=$('mini');
let frame;
function drawMini(){
  mini.replaceChildren();frame=null;
  mini.setAttribute('hidden','');
  mini.style.removeProperty('inset');
  if(!view.branched&&(!inBundle()||placed.nodes.length<8))return;
  if(view.branched){
    const w=surface.clientWidth,h=surface.clientHeight;
    const mw=Math.min(175,.21*w),mh=Math.min(h*.3,mw*bounds.h/bounds.w);
    const content=[...display.nodes,...display.edges.map(e=>{
      const {lx,ly}=route(e);return {x:lx,y:ly,w:e.tag.w,h:e.tag.h};
    })];
    // Keep the navigation inset off the records that just appeared.
    let best=Infinity;
    for(const right of [true,false])for(const bottom of [true,false]){
      const x=right?w-mw/2-12:mw/2+12,y=bottom?h-mh/2-4:mh/2+4;
      const count=content.filter(b=>Math.abs(b.x*pan.k+pan.x-x)<(b.w*pan.k+mw)/2+4&&
        Math.abs(b.y*pan.k+pan.y-y)<(b.h*pan.k+mh)/2+4).length;
      if(count<best){
        best=count;
        mini.style.inset=(bottom?'auto':'4px')+' '+(right?'12px':'auto')+' '+(bottom?'4px':'auto')+' '+(right?'auto':'12px');
      }
    }
  }
  mini.setAttribute('viewBox',[bounds.x,bounds.y,bounds.w,bounds.h].join(' '));
  mini.style.aspectRatio=String(bounds.w/bounds.h);
  for(const e of display.edges){
    svgEl('polyline',{points:route(e).points.map(p=>p.x+','+p.y).join(' '),
      fill:'none',stroke:'#b3c5c9','stroke-width':bounds.w/400},mini);
  }
  for(const n of display.nodes){
    const color=n.id===s.anchor?'#063e35':n.concept?'#45a999':n.external?'#ae7a30':'#94a8b6';
    rect(mini,n.x-n.w/2,n.y-n.h/2,n.w,n.h,7,color);
  }
  frame=rect(mini,0,0,1,1,0,'#267db31c','#28669a',{'stroke-width':bounds.w/120});
}
function apply(){
  if(!root)return;
  root.setAttribute('transform',coord(pan.x,pan.y)+' scale('+pan.k+')');
  if(s.solo&&placed?.nodes.length===1){
    const n=placed.nodes[0],guide=$('branchGuide');
    const narrow=surface.clientWidth<=740;
    const room=narrow?pan.y+(n.y+n.h/2)*pan.k<surface.clientHeight*.65:
      pan.x+(n.x+n.w/2)*pan.k<surface.clientWidth*.53;
    guide.hidden=!room||!guide.childElementCount||!!drag||!display.map.has(n.id);
  }
  if(!frame)return;
  const w=surface.clientWidth/pan.k,h=surface.clientHeight/pan.k;
  const show=view.branched?(bounds.x+12< -pan.x/pan.k||bounds.y+12< -pan.y/pan.k||
    bounds.x+bounds.w-12>(surface.clientWidth-pan.x)/pan.k||bounds.y+bounds.h-12>(surface.clientHeight-pan.y)/pan.k):
    bounds.w>1.25*w||bounds.h>1.25*h;
  mini.toggleAttribute('hidden',!show);
  if(show)for(const [key,val] of Object.entries({x:-pan.x/pan.k,y:-pan.y/pan.k,width:w,height:h}))
    frame.setAttribute(key,val);
}
function visitMini(e){
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(mini.getScreenCTM().inverse());
  pan.x=surface.clientWidth/2-point.x*pan.k;pan.y=surface.clientHeight/2-point.y*pan.k;apply();
}
mini.onpointerdown=e=>{mini.setPointerCapture(e.pointerId);visitMini(e)};
mini.onpointermove=e=>{if(mini.hasPointerCapture(e.pointerId))visitMini(e)};
mini.onkeydown=e=>{
  const move={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
  if(move){e.preventDefault();pan.x+=move[0]*150;pan.y+=move[1]*120;apply()}
};
function trace(el){
  if(!root)return;
  const card=$('hovercard');
  card.hidden=true;
  root.querySelectorAll('.faded').forEach(item=>item.classList.remove('faded'));
  if(!el||!placed||(!inBundle()&&!display.frames.length)||drag)return;
  const node=display.map.get(el.dataset.node);
  const around=display.edges.filter(e=>node?e.source===node.id||e.target===node.id:e.id===el.dataset.edge);
  const ids=new Set(around.flatMap(e=>[e.source,e.target])),links=new Set(around.map(e=>e.id));
  if(node)ids.add(node.id);
  for(const item of root.querySelectorAll('[data-node],[data-edge]')){
    if(!(ids.has(item.dataset.node)||links.has(item.dataset.edge)))item.classList.add('faded');
  }
  if(pan.k<.73){
    const e=around[0];
    card.textContent=node?node.label+' · '+(node.groupIndex!=null?'Click to expand':node.summary?'Summary only':node.subtitle||'Class'):
      [display.map.get(e.source).label,e.label,display.map.get(e.target).label].join(' → ');
    card.hidden=false;
  }
}
let traced;
svg.addEventListener('pointermove',e=>{
  if(!inBundle()&&!display?.frames.length||drag)return;
  const group=e.target.closest('[data-node],[data-edge]');
  if(group!==traced){traced=group;trace(group)}
});
svg.addEventListener('pointerleave',()=>{traced=null;trace(null)});
svg.addEventListener('focusin',e=>trace(e.target.closest('[data-node],[data-edge]')));
svg.addEventListener('focusout',()=>trace(null));
function updateCenter(){
  $('center').hidden=!placed||!(selected||s.anchor)||Math.min(surface.clientWidth/bounds.w,surface.clientHeight/bounds.h)>.68;
}
function center(){
  if(!placed)return;
  const summary=id=>display.frames.find(f=>f.collapsed&&f.ids.includes(id))?.card;
  const n=display.map.get(selected?.node)||summary(selected?.node)||
    display.edges.find(e=>e.id===selected?.edge||e.members?.some(m=>m.id===selected?.edge))||
    summary(placed.edges.find(e=>e.id===selected?.edge)?.source)||display.map.get(s.anchor)||summary(s.anchor);
  if(!n)return;
  const pos=n.tag?route(n):n;
  pan={x:surface.clientWidth/2-(pos.x??pos.lx),y:surface.clientHeight/2-(pos.y??pos.ly),k:1};apply();
}
$('center').onclick=center;
function fit(auto=false){
  if(!placed)return;
  const w=surface.clientWidth||1050,h=surface.clientHeight||650;
  if(auto===true&&s.solo&&placed.nodes.length===1){
    const n=placed.nodes[0],k=Math.max(.64,Math.min(1,w/1000,h/350));
    const forward=view.allEdges.some(e=>e.source===n.id);
    const room=Math.min(w/2,Math.max(w*.2,n.w*k/2+16));
    pan={x:(s.direction==='DOWN'?w/2:forward?room:w-room)-n.x*k,
      y:(s.direction==='DOWN'&&forward?h*.27:h/2)-n.y*k,k};
    apply();updateCenter();return;
  }
  const k=Math.min(1.35,(w-20)/bounds.w,(h-20)/bounds.h);
  pan={x:w/2-(bounds.x+bounds.w/2)*k,y:h/2-(bounds.y+bounds.h/2)*k,k};apply();updateCenter();
  if(auto===true&&k<(inBundle() ? .56 : .42)&&s.anchor)center();
}
function zoom(f,x=surface.clientWidth/2,y=surface.clientHeight/2){
  const k=Math.min(4,Math.max(.025,pan.k*f));
  pan.x=x-(x-pan.x)*k/pan.k;pan.y=y-(y-pan.y)*k/pan.k;pan.k=k;apply();
}
function filterTitle(){
  if(s.pathEnd&&!branchHistory.length)return $('scope').textContent;
  if(view.branched)return 'Selected branches · '+($('scope').textContent.split(' / ').slice(1).join(' / ')||g.schemaName);
  const labels=s.predicates===null?'All relationships':s.predicates.join(', ')||'No relationships';
  return [flowName[s.flow],depthName(s.hops),labels].join(' · ');
}
function figure(){
  const out=svg.cloneNode(true);
  out.querySelectorAll('[data-fold-icon]').forEach(item=>item.remove());
  for(const button of out.querySelectorAll('[data-group-toggle]')){
    button.removeAttribute('aria-expanded');button.removeAttribute('aria-label');
    button.querySelector('title')?.remove();
  }
  for(const el of out.querySelectorAll('[data-caption-node]')){
    el.removeAttribute('data-caption-node');el.removeAttribute('data-caption-index');
  }
  out.querySelectorAll('.faded').forEach(item=>item.classList.remove('faded'));
  out.querySelectorAll('.inspectField').forEach(item=>item.removeAttribute('class'));
  out.querySelectorAll('.previewMatch,.previewTarget').forEach(item=>item.classList.remove('previewMatch','previewTarget'));
  out.removeAttribute('id');out.removeAttribute('data-ready');
  out.setAttribute('role','img');out.setAttribute('aria-label',out.querySelector('title').textContent);
  const box={...bounds};
  if(s.mode==='compare'||view.restricted||view.branched){
    const label=short(profile.shortName||g.schemaName,32);
    const heading=view.restricted||view.branched?short(filterTitle(),85):label+'   ·   '+(g.baseline.version||'A')+' → '+(g.version||'B');
    const w=Math.max(box.w,heading.length*10+30);
    box.x-=(w-box.w)/2;box.w=w;box.y-=48;box.h+=48;
    const band=svgEl('g',{'font-family':'-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif'},out);
    rect(band,box.x+3,box.y+3,box.w-6,38,8,'#163f47');
    text(band,heading,box.x+box.w/2,box.y+27,15,'#fff',600);
  }
  out.setAttribute('width',Math.ceil(box.w));out.setAttribute('height',Math.ceil(box.h));
  out.setAttribute('viewBox',[box.x,box.y,box.w,box.h].join(' '));
  out.querySelector('#map').removeAttribute('transform');
  for(const el of out.querySelectorAll('[tabindex]')){el.removeAttribute('tabindex');el.removeAttribute('role')}
  return new XMLSerializer().serializeToString(out);
}
$('export').onclick=()=>{
  if(!placed)return;
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([figure()],{type:'image/svg+xml;charset=utf-8'}));
  a.href=url;a.download=[g.schemaName,s.mode,s.anchor||'all'].join('-').replace(/[^a-z0-9_-]/gi,'-')+'.svg';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
let moved=false;
svg.addEventListener('pointerdown',ev=>{
  if(ev.button!==0||!placed||ev.target.closest('[data-group-toggle]'))return;
  trace(null);
  const group=ev.target.closest('[data-node]');
  const n=group?placed.map.get(group.dataset.node):null;
  if(!n&&ev.target.closest('[data-edge]'))return;
  drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,n,x0:n?n.x:pan.x,y0:n?n.y:pan.y};
  moved=false;
});
svg.addEventListener('pointermove',ev=>{
  if(!drag||drag.id!==ev.pointerId)return;
  const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
  if(!moved&&Math.hypot(dx,dy)<4)return;
  if(!moved)svg.setPointerCapture(ev.pointerId);
  moved=true;
  if(drag.n){
    drag.n.x=drag.x0+dx/pan.k;drag.n.y=drag.y0+dy/pan.k;paint();
  }else{pan.x=drag.x0+dx;pan.y=drag.y0+dy;apply()}
});
function finish(ev){
  if(!drag||drag.id!==ev.pointerId)return;
  if(drag.n&&moved){
    const n=drag.n;
    pins().set(n.id,{x:n.x,y:n.y});savePositions();
  }
  drag=null;setTimeout(()=>{moved=false},0);
}
svg.addEventListener('pointerup',finish);svg.addEventListener('pointercancel',finish);
svg.addEventListener('pointerleave',ev=>{if(!moved)finish(ev)});
svg.addEventListener('wheel',ev=>{
  ev.preventDefault();const box=svg.getBoundingClientRect();
  zoom(ev.deltaY<0?1.12:1/1.12,ev.clientX-box.left,ev.clientY-box.top);
},{passive:false});
$('in').onclick=()=>zoom(1.25);$('out').onclick=()=>zoom(.8);$('fit').onclick=()=>fit();
const surfaceSize=()=>({w:surface.clientWidth,h:surface.clientHeight});
function adjustCamera(){
  const next=surfaceSize();
  if(!next.w||!next.h)return;
  // Keep the same world point at the center without changing the zoom.
  pan.x+=(next.w-restoredSize.w)/2;pan.y+=(next.h-restoredSize.h)/2;
  restoredSize=next;
}
function onResize(){
  if(restoredSize)adjustCamera();
  if(restoredSize||branchHistory.length){apply();updateCenter()}else fit(true);
}
if(window.ResizeObserver)new ResizeObserver(onResize).observe(surface);else window.addEventListener('resize',onResize);

function heading(title,count){
  const el=html(info,'div',title,'section-title');
  if(count!=null)html(el,'span',String(count));
  return el;
}
function row(title,detail){
  const el=html(info,'div',null,'row');html(el,'strong',title);html(el,'small',detail);
}
function link(title,detail,fn){
  const b=button(info,'',fn,'listitem');html(b,'span',title);html(b,'small',detail);return b;
}
function props(record){
  for(const [k,v] of Object.entries(record.properties||{})){
    if(k===documents.bodySlot&&inBundle()){
      const details=html(info,'details');
      html(details,'summary',documents.bodyLabel||k);html(details,'pre',value(v));
    }else row(k,value(v));
  }
}
function setLayer(concepts){
  if(s.concepts===concepts)return;
  remember();
  s.concepts=concepts;
  if(concepts&&s.anchor&&!documentNode(g.instances.nodes.find(n=>n.id===s.anchor))){
    // A nested field or event can jump to its owner. The bundle itself
    // contains every document, so its natural counterpart is the overview.
    const owner=g.instances.edges.find(e=>e.target===s.anchor&&g.instances.nodes.some(n=>n.id===e.source&&n.concept));
    s.anchor=owner?.source||(hasFilters()?g.instances.nodes.find(n=>n.concept)?.id:null);
    if(!s.anchor)s.hops=0;
  }
  selected=s.anchor?{node:s.anchor}:null;
  rebuild();
}
function showDelta(change){
  remember();
  activeChange=change;
  s.expand=false;
  const rel=change.kind==='relationship';
  const def=rel&&[...g.relationships,...g.baseline.relationships].find(e=>e.id===change.id);
  s.anchor=def?.source||change.owner;s.hops=1;s.review=change;s.changesOnly=false;
  selected=rel&&def?{edge:def.id}:{node:change.owner};
  if(change.kind==='attribute')s.attrs=true;
  rebuild();
}
function diffPanel(){
  html(info,'div','Schema comparison','eyebrow');
  html(info,'h1',g.changes.length+' changes');
  const stats=html(info,'div',null,'line');
  const words=['changed','added','removed'];
  for(const key of words)html(stats,'span',g.changes.filter(c=>c.status===key).length+' '+key,'tag '+key);
  if(g.baseline.schemaId!==g.schemaId)html(info,'p','The schema IDs differ. Check that this is the intended baseline.','comparisonAlert');
  html(info,'p','Covers structure, field patterns, numeric bounds and explicit enum choices on displayed fields. Rules, mappings and data compatibility require separate review.','compareScope');
  if(!g.changes.length)html(info,'p','No changes detected within this scope.');
  const order=[...g.changes].sort((a,b)=>words.indexOf(a.status)-words.indexOf(b.status));
  for(const c of order){
    const b=button(info,'',()=>showDelta(c),'change');
    b.dataset.change=c.id;
    b.setAttribute('aria-pressed',activeChange===c);
    html(b,'span',c.status+' '+c.kind,'tag '+c.status);
    html(b,'strong',c.label);
    if(c.before)html(b,'small','Before · '+c.before);
    if(c.after)html(b,'small','After · '+c.after);
  }
}
function viewport(){
  const {x,y,k}=pan;
  return {left:(14-x)/k,top:(14-y)/k,right:(surface.clientWidth-x-14)/k,bottom:(surface.clientHeight-y-14)/k};
}
function visitBranch(id){
  const n=placed?.map.get(id);
  if(!n)return;
  select({node:id});
  // A deliberate visit may pan to an off-screen node, never zoom.
  const v=viewport();
  if(n.x-n.w/2<v.left||n.x+n.w/2>v.right||n.y-n.h/2<v.top||n.y+n.h/2>v.bottom){
    pan.x=surface.clientWidth/2-n.x*pan.k;
    pan.y=surface.clientHeight/2-n.y*pan.k;
    apply();
  }
}
function editBranch(group,action){
  if(!placed||s.mode==='compare')return;
  const list=$('branchList'),top=list?.scrollTop||0,outer=info.parentElement.scrollTop;
  const original=selected?.node;
  const prev={branches:new Map(s.branches),branchRoot:s.branchRoot,node:original,flow:branchFlow};
  if(group){
    branchHistory.push(prev);
    if(!s.branchRoot)s.branchRoot=original;
    toggleBranch(view,s,group);
  }else if(action!=='refresh'){
    const before=action==='undo'?branchHistory.pop():branchHistory.splice(0)[0];
    if(!before)return;
    s.branches=before.branches;s.branchRoot=before.branchRoot;
    selected={node:before.node};branchNode=before.node;branchFlow=before.flow;
  }
  const next=project(g,s);
  const result=growLayout(next,s,placed,branchCache,viewport(),rawRoute);
  if(!result.map.has(selected?.node)&&!result.edges.some(e=>e.id===selected?.edge)){
    const near=group?.edges.flatMap(e=>[e.source,e.target]).find(id=>result.map.has(id));
    selected={node:near||s.anchor||s.branchRoot||next.nodes[0]?.id};
  }
  view=next;placed=result;drag=null;
  sync();paint();inspect();updateCenter();
  $('reset').disabled=!pins().size;
  if(selected?.node===original&&$('branchList')){
    $('branchList').scrollTop=top;
    info.parentElement.scrollTop=outer;
    if(group){
      const nextButton=[...$('branchList').querySelectorAll('[data-branch-label]')].find(b=>b.dataset.branchLabel===group.label);
      nextButton?.focus({preventScroll:true});
    }
  }
  svg.dataset.ready=String(++epoch);
}
$('undoBranch').onclick=()=>editBranch(null,'undo');
$('resetBranches').onclick=()=>editBranch(null,'reset');
function branches(n){
  const groups=branchGroups(view,n.id);
  if(!groups.length)return;
  const names=byId(view.allNodes),shown=new Set(view.edges.map(e=>e.id));
  const priority=group=>s.predicates?.includes(group.label)?0:
    profile.trace?.predicates.includes(group.label)?1:2;
  if(s.solo&&view.nodes.length===1&&s.anchor===n.id){
    const guide=$('branchGuide');
    guide.replaceChildren();
    const flow=profile.trace?.flow==='in'?'in':'out';
    const quick=groups.filter(g=>!g.visible&&g.flow===flow).sort((a,b)=>priority(a)-priority(b)).slice(0,2);
    if(quick.length){
      html(guide,'strong','Open a branch');
      html(guide,'p','Try an '+flowName[flow].toLowerCase()+' link here, or choose a direction and relationship in the inspector.');
      for(const group of quick)button(guide,'+ '+group.label,()=>{
        branchFlow=flow;editBranch(group);
      },'jump');
    }
  }
  const section=html(info,'section');section.id='branchPanel';
  const title=html(section,'div','Branches','section-title');
  html(title,'small','+ Expand   − Collapse');
  const tabs=html(section,'div',null,'segment');
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Branch direction');
  const filter=groups.length>15?listFilter(section,'Filter branches'):null;
  const list=html(section,'div');list.id='branchList';
  const local=flow=>groups.filter(g=>g.flow===flow);
  if(branchNode!==n.id||!local(branchFlow).length){
    branchNode=n.id;
    branchFlow=(s.flow==='in'&&local('in').length)||!local('out').length?'in':'out';
  }
  for(const flow of ['out','in']){
    const count=local(flow).length;
    const tab=button(tabs,flowName[flow]+' · '+count,()=>{branchFlow=flow;draw();list.scrollTop=0});
    tab.dataset.branchFlow=flow;tab.disabled=!count;
    tab.title=count+' '+flowName[flow].toLowerCase()+' relationship types';
  }
  function draw(){
    for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.branchFlow===branchFlow);
    list.replaceChildren();
    for(const group of local(branchFlow).sort((a,b)=>priority(a)-priority(b))){
      if(filter?.value&&!group.edges.some(e=>matchesRelationship(e,filter.value.trim().toLowerCase())))continue;
      const row=html(list,'div',null,'branchRow');
      const open=group.visible===group.edges.length;
      const targets=new Map();
      for(const e of group.edges){
        const id=group.flow==='out'?e.target:e.source;
        targets.set(id,shown.has(e.id)||targets.get(id)||false);
      }
      const label=(open?'Collapse ':'Expand ')+flowName[branchFlow].toLowerCase()+' '+group.label;
      const toggle=button(row,'',()=>editBranch(group),'branchToggle');
      toggle.dataset.branchLabel=group.label;
      toggle.setAttribute('aria-expanded',open);
      toggle.setAttribute('aria-label',label);
      toggle.title=label+' · '+group.visible+' of '+group.edges.length+' links visible';
      html(toggle,'b',open?'−':'+');
      html(toggle,'span',group.label);
      html(toggle,'small',group.visible+' / '+group.edges.length);
      for(const [id,visible] of targets)if(visible){
        const jump=button(row,names.get(id).label,()=>visitBranch(id),'branchTarget');
        jump.title='Select '+names.get(id).label+' and keep this graph';
        jump.setAttribute('aria-label','Visit '+names.get(id).label);
      }
    }
    if(!list.children.length)html(list,'p','No matching branches in this direction.');
  }
  if(filter)filter.oninput=draw;
  draw();
}
function listFilter(parent,label){
  const input=html(parent,'input',null,'listFilter');
  input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);
  return input;
}
function steps(){
  const groups=new Map(), labels=byId(view.nodes);
  for(const e of view.edges){
    if(!e.record&&s.mode==='instances')continue;
    const a=view.dist.get(e.source),b=view.dist.get(e.target);
    const step=view.branchDepth.get(e.id)??(1+(s.flow==='out'?a:s.flow==='in'?b:Math.min(a,b)));
    if(!groups.has(step))groups.set(step,[]);
    groups.get(step).push(e);
  }
  heading('Links by hop');
  if(!groups.size){
    html(info,'p',view.branched?'Open a branch to show its links.':'No links match these filters. Try another direction or select more relationships.');
    return;
  }
  for(const [hop,edges] of [...groups].sort(([a],[b])=>a-b)){
    const group=html(info,'div',null,'pathstep');
    html(group,'div','Hop '+hop+' · '+edges.length+(edges.length===1?' link':' links'),'eyebrow');
    for(const e of edges){
      const row=button(group,e.label+(e.inferred?' · inferred':''),()=>{
        select({edge:e.id});
        if(!$('center').hidden)center();
      });
      html(row,'small',labels.get(e.source).label+' → '+labels.get(e.target).label);
    }
  }
}
// Cropped files have display labels and geometry only. Their inspector and
// navigation stay inside those primitives, even for a type or inferred edge.
function inspectShared(n,e){
  if(e){
    html(info,'div',e.aggregate?'Group connection':e.inferred?'Inferred link':e.hierarchy?(s.mode==='instances'?'Type link':'Inheritance'):'Relationship','eyebrow');
    const {top,sub,extra}=e.sharedTag;
    html(info,'h1',top);
    for(const line of [sub,extra])if(line)html(info,'p',line);
    for(const [side,id] of [['From',e.source],['To',e.target]])
      link(side,view.nodes.find(v=>v.id===id).label,()=>visitBranch(id));
    if(s.anchor)button(info,'Back to focus',()=>visitBranch(s.anchor),'jump');
    return;
  }
  html(info,'div',n.sharedShape?.summary?'Group summary':n.classId||(n.record?'Record':n.rel?'Relationship class':n.mixin?'Mixin':'Class'),'eyebrow');
  html(info,'h1',n.label);
  if(n.sharedShape?.summary)html(info,'p','This excerpt includes the group summary only. Its members cannot be expanded.');
  const choices=html(info,'div',null,'line');
  if(n.id!==s.anchor||!s.hops)button(choices,'Focus here',()=>go(n.id),'primary');
  else button(choices,'Edit filters',()=>toggleFilters(true),'jump');
  pathButton(choices,n.id);
  branches(n);
  if((view.restricted||view.branched)&&s.anchor===n.id)steps();
  if(n.attributes.length){
    heading('Displayed attributes',n.attributes.length);
    for(const a of n.attributes)row(a.name,a.delta?a.delta.before+' → '+a.delta.after:a.range);
  }
  const links=view.edges.filter(edge=>edge.source===n.id||edge.target===n.id);
  if(links.length){
    heading('Visible links',links.length);
    for(const edge of links){
      const out=edge.source===n.id;
      const other=view.nodes.find(v=>v.id===(out?edge.target:edge.source));
      link(edge.label,(out?'→ ':'← ')+other.label,()=>select({edge:edge.id}));
    }
  }
}
function groupList(){
  const {frames}=display,closed=frames.filter(f=>f.collapsed).length;
  html(info,'div',s.direction==='TYPES'?'Group by type':'Community clusters','eyebrow');
  html(info,'h1','Groups');
  html(info,'p',g.subgraph?'Open a group marked + to see its shared members. Other group cards show summaries only.':
    'Open a group to see its members. Select an arrow to inspect the links it represents.');
  heading('Expanded',(frames.length-closed)+' of '+frames.length);
  for(const f of frames){
    const row=button(info,'',()=>foldGroups([f],!f.collapsed,'[data-group-row="'+f.index+'"]'),'groupEntry');
    row.dataset.groupRow=f.index;
    row.setAttribute('aria-expanded',!f.collapsed);
    row.setAttribute('aria-label',toggleCaption(f));
    const icon=html(row,'b',f.collapsed?'+':'−');
    const [wash,,color]=tones[f.tone];
    icon.style.background=f.collapsed?color:wash;
    icon.style.color=f.collapsed?'white':color;
    const body=html(row,'span',f.label);
    html(body,'small',plural(f.count,'node')+' · '+AtlasNetwork.linkCount(f.incoming)+' in · '+AtlasNetwork.linkCount(f.outgoing)+' out');
    row.title=toggleCaption(f);
  }
}
function inspectAggregate(edge){
  const from=display.map.get(edge.source),to=display.map.get(edge.target);
  html(info,'div','Group connection','eyebrow');
  html(info,'h1',plural(AtlasNetwork.linkCount(edge.members),'relationship'));
  html(info,'p',from.label+' → '+to.label);
  const choices=html(info,'div',null,'groupActions');
  for(const [item,side] of [[from,'source'],[to,'target']]){
    if(item.groupIndex==null)continue;
    const f=display.frames[item.groupIndex];
    const b=button(choices,'Expand '+side,()=>foldGroups([f],false));
    b.title=f.label;b.dataset.expandEndpoint=side;
  }
  heading('Reveal a link',edge.members.length);
  html(info,'p',g.subgraph?'Choose a link to inspect it. Only groups marked + can open.':
    'Choose a link to open its endpoints and inspect the original relationship.');
  for(const e of edge.members){
    const row=button(info,'',()=>select({edge:e.id}),'groupEdge');
    row.dataset.revealEdge=e.id;
    html(row,'strong',e.label);
    html(row,'span',placed.map.get(e.source).label+' → '+placed.map.get(e.target).label);
    const details=[e.inferred?'Inferred':null,e.tag.sub,e.tag.extra].filter(Boolean);
    if(details.length)html(row,'small',details.join(' · '));
  }
}
function copyLinkControl(n,e){
  const params=AtlasLinks.fragment(g,s,view,n,e);
  if(!params){
    html(info,'p','Identical records need distinct identifiers before they can be linked individually.','meta');
    return;
  }
  if(graphs.length>1)params.set('dataset',g.schemaId);
  if(views.embedded)params.set('inspect','1');
  const url=new URL(location.href);
  url.hash=params.toString();
  const hosted=['https:','http:'].includes(url.protocol);
  // A local file path may contain a username. A generated iframe has no
  // address of its own. Copy a portable fragment for either of these cases.
  const text=hosted?url.href:url.hash;
  let reset;
  const copy=button(info,'Copy link',async()=>{
    clearTimeout(reset);
    copy.textContent='Copy link';
    status.replaceChildren();
    try{
      await navigator.clipboard.writeText(text);
      copy.textContent='Copied ✓';
      reset=setTimeout(()=>{copy.textContent='Copy link'},2000);
      if(!hosted)status.textContent='Link fragment copied.';
    }catch{
      status.append('Select and copy this '+(hosted?'link':'fragment')+'.');
      const input=html(status,'input');
      input.readOnly=true;input.value=text;input.setAttribute('aria-label','Link to selection');
      input.focus();input.select();
    }
    if(!hosted)status.append(' Append it to the address of this standalone HTML file.');
  },'jump');
  copy.id='copyLink';
  copy.setAttribute('aria-live','polite');
  copy.title=hosted?'Copy link to this '+(e?'edge':'node'):'Copy a link fragment for the standalone HTML file';
  const status=html(info,'div',null,'copyStatus');
  status.setAttribute('role','status');
}
function inspect(){
  info.replaceChildren();
  const aggregate=selected?.edge&&display?.edges.find(e=>e.members?.some(m=>m.id===selected.edge));
  const hidden=display&&selected&&!aggregate&&
    (selected.node&&!display.map.has(selected.node)||selected.edge&&!display.edges.some(e=>e.id===selected.edge));
  const index=!!(display?.frames.length&&(showGroups||hidden));
  $('groupIndex').setAttribute('aria-pressed',index);
  if(index||aggregate){
    info.parentElement.scrollTop=0;
    if(index)groupList();else inspectAggregate(aggregate);
    return;
  }
  const n=view.nodes.find(n=>n.id===selected?.node);
  const e=view.edges.find(e=>e.id===selected?.edge);
  catalog.follow(selected,n,e,e&&view.nodes.find(x=>x.id===e.source));
  if(n||e)copyLinkControl(n,e);
  if(s.mode==='compare'){
    diffPanel();
    if(activeChange)info.querySelector('[aria-pressed=true]')?.scrollIntoView?.({block:'nearest'});
    return;
  }
  info.parentElement.scrollTop=0;
  if(!n&&!e){
    html(info,'div',s.mode==='instances'?'Record index':'Class index','eyebrow');
    html(info,'h1',s.mode==='instances'?inBundle()&&s.concepts?documents.plural:'Instances':'Explore classes');
    html(info,'p','Choose a starting point to follow its links. Click a node to inspect it, or use Shift + Enter on a node to focus.');
    pathButton(info);
    const entries=inBundle()?[...view.allNodes].sort((a,b)=>Number(!!b.concept)-Number(!!a.concept)||a.label.localeCompare(b.label)):view.allNodes;
    for(const x of entries){
      const b=link(x.label,x.external?'External':x.classId||'Focus →',()=>go(x.id));
      if(inBundle())b.classList.add('indexrow');
    }
    return;
  }
  if(g.subgraph){inspectShared(n,e);return}
  if(e){
    html(info,'div',e.inferred?'Inferred link':e.hierarchy?'Type link':e.record?'Instance edge':e.qualified?'Relationship class':'Reference','eyebrow');
    html(info,'h1',e.label);
    const def=e.definition||e;
    if(e.inferred){
      const message=profile.inferred?.descriptions?.[e.evidence?.origin];
      if(typeof message==='string')html(info,'p',message);
    }else if(def.description)html(info,'p',def.description);
    for(const [side,id] of [['From',e.source],['To',e.target]]){
      const end=view.nodes.find(n=>n.id===id);
      link(side,end?.label||id,()=>go(end?.typeNode?end.classId:id,keepDepth(),end?.typeNode));
    }
    if(e.cardinality)row('Cardinality',e.cardinality);
    if(def.kind==='slot'&&def.subjectSlot){
      row('Field',def.subjectSlot);
      button(info,'Field details',()=>fieldDetails.show(def.source,def.subjectSlot),'jump');
    }
    if(e.role)row('Participant role',e.role);
    if(def.ownerSlot)row('Inlined through',def.source+'.'+def.ownerSlot);
    if(def.predicateSlot)row('Predicate',e.predicate||def.predicateSlot);
    if(e.inferred){
      heading('Link source');
      props({properties:e.evidence});
    }else if(e.record){
      if(Object.keys(e.properties).length){heading('Edge values');props(e)}
      heading('Record');html(info,'span',e.id,'meta');
      if(e.sourcePath&&e.id!==e.sourcePath)html(info,'span',e.sourcePath,'meta');
    }else if(def.properties?.length){
      heading('Edge attributes',def.properties.length);
      for(const p of def.properties)row(p.name,p.range+' ['+p.cardinality+']');
    }
    if(e.qualified)button(info,'View relationship class',()=>go(def.id,1,true),'jump');
    if(view.restricted||view.branched)button(info,'Back to focus',()=>select({node:s.anchor||s.branchRoot}),'jump');
    return;
  }
  const record=n.record;
  html(info,'div',n.unresolved?'Unresolved reference':n.external?'External reference':record?(inBundle()?n.classId:'Instance'):n.rel?'Relationship class':n.mixin?'Mixin':n.abstract?'Abstract class':'Class','eyebrow');
  html(info,'h1',n.label);
  if(n.unresolved)html(info,'p','No matching '+n.classId+' record was found. This placeholder keeps the incoming link visible.','comparisonAlert');
  if(n.description)html(info,'p',n.description);
  if(inBundle()&&n.concept&&documents.descriptionSlot&&Object.hasOwn(n.properties,documents.descriptionSlot)){
    html(info,'p',value(n.properties[documents.descriptionSlot]));
  }
  if(n.typeNode){
    button(info,'View schema',()=>go(n.classId,1,true),'jump');return;
  }
  const choices=html(info,'div',null,'line');
  if(n.id!==s.anchor||!s.hops)button(choices,'Focus here',()=>go(n.id),'primary');
  else if(s.solo||s.pathEnd)button(choices,'Focus filters',()=>toggleFilters(true),'jump');
  else if(view.restricted)button(choices,'Edit filters',()=>toggleFilters(true),'jump');
  else button(choices,'Show all',()=>$('all').click(),'jump');
  pathButton(choices,n.id);
  branches(n);
  const showSteps=(view.restricted||view.branched)&&s.anchor===n.id;
  if(showSteps)steps();
  if(record){
    if(!n.external)button(choices,'View '+n.classId,()=>go(n.classId,1,true),'jump');
    if(!inBundle()&&!n.unresolved){heading('Record values');props(n);html(info,'span',n.sourcePath||n.id,'meta')}
  }else{
    const count=g.instances.nodes.filter(i=>i.classId===n.id&&!i.external&&!i.unresolved).length;
    if(count)button(choices,count+' instance'+(count===1?'':'s')+' →',()=>changeMode('instances',n.id),'jump');
    const parents=[n.isA,...n.mixins].filter(Boolean);
    if(parents.length){
      heading('Inheritance');
      for(const id of parents)link(id,id===n.isA?'Parent ↗':'Mixin ↗',()=>go(id));
    }
    const attrs=n.attributes.filter(a=>!view.cls.has(a.range));
    const title=heading('Attributes',attrs.length);
    if(attrs.length){
      const jump=button(choices,'Attributes · '+attrs.length,()=>{
        const target=filter||info.querySelector('.fieldRow');
        title.scrollIntoView?.({block:'start'});target.focus({preventScroll:true});
      },'jump');
      jump.id='showAttributes';
    }
    const filter=attrs.length>12?listFilter(info,'Filter '+attrs.length+' attributes'):null;
    const required=attrs.filter(a=>a.required).length;
    const tools=attrs.length?html(info,'div',null,'fieldTools'):null;
    let check;
    if(tools){
      const label=html(tools,'label');
      check=html(label,'input');check.type='checkbox';check.id='requiredOnly';
      label.append('Required only · '+required);
    }
    const fields=[];
    for(const a of attrs){
      const line=button(info,'',()=>inspectField(n.id,a.name),'row fieldRow');
      line.dataset.field=a.name;
      line.setAttribute('aria-haspopup','dialog');
      const left=html(line,'span');
      html(left,'strong',fieldLabel(a));
      if(!a.declared)html(left,'span','From '+a.declaredOn,'meta');
      if(a.role)html(left,'span',a.role,'meta');
      html(line,'small',a.range+'  ['+a.cardinality+']');
      if(a.description)line.title=a.description;
      fields.push([line,a,[a.name,a.label,a.range,a.declaredOn,a.uri,...(a.mappings||[]),
        a.required?'required':a.recommended?'recommended':'optional']]);
    }
    if(tools){
      const result=html(tools,'span','','meta');result.setAttribute('role','status');
      const update=()=>{
        const q=filter?.value.trim().toLowerCase()||'';
        let count=0;
        for(const [line,a,keys] of fields){
          line.hidden=(check.checked&&!a.required)||!keys.some(k=>matchesText(k,q));
          if(!line.hidden)count++;
        }
        result.textContent=q||check.checked?count+' of '+fields.length:'';
      };
      if(filter)filter.oninput=update;
      check.onchange=update;
    }
    if(!attrs.length)html(info,'span','No scalar fields','meta');
    if(n.container){
      heading('Collections');
      for(const a of n.attributes)link(a.name,a.range+' ↗',()=>go(a.range));
    }
    const inherited=n.attributes.filter(a=>view.cls.has(a.range)&&!a.declared);
    if(inherited.length){
      const section=html(info,'details');html(section,'summary',inherited.length+' inherited references');
      for(const a of inherited)button(section,a.name+' · '+a.declaredOn,()=>fieldDetails.show(n.id,a.name),'listitem');
    }
  }
  const links=(view.restricted||view.branched||s.solo||s.pathEnd?view.edges:view.allEdges).filter(e=>!e.hierarchy&&(e.source===n.id||e.target===n.id));
  function relationship(r){
    const other=r.source===n.id?r.target:r.source;
    const target=view.allNodes.find(x=>x.id===other);
    const title=r.label+(r.properties?.role?' · '+r.properties.role:'');
    const b=link(title,(r.source===n.id?'→ ':'← ')+(target?.label||other),()=>{
      if(view.edges.some(x=>x.id===r.id)){
        select({edge:r.id});
        if(inBundle()&&!$('center').hidden)center();
      }
      else {remember();s.anchor=n.id;s.hops=1;selected={edge:r.id};rebuild()}
    });
    if(r.inferred){b.classList.add('inferred');b.title=r.evidence?.document?'Inferred from '+r.evidence.document:'Inferred link'}
  }
  if(record&&inBundle()){
    const concepts=links.filter(e=>documentNode(n)&&documentNode(view.allNodes.find(x=>x.id===(e.source===n.id?e.target:e.source))));
    if(!showSteps&&concepts.length){
      heading(documents.label+' links',concepts.length);
      concepts.forEach(relationship);
    }
    const resources=links.filter(e=>!concepts.includes(e));
    if(!showSteps&&resources.length){heading('Record links',resources.length);resources.forEach(relationship)}
    const available=g.instances.edges.filter(e=>e.source===n.id||e.target===n.id).length-links.filter(e=>!e.inferred).length;
    if(!view.restricted&&!view.branched&&!s.solo&&available>0)button(info,'Show '+available+' record link'+(available===1?'':'s'),()=>setLayer(false),'jump more');
    const inferred=g.instances.inferred?.filter(e=>e.source===n.id||e.target===n.id).length;
    if(!view.restricted&&!view.branched&&!s.solo&&!s.inferred&&inferred)button(info,'Show '+inferred+' inferred link'+(inferred===1?'':'s'),()=>$('inferred').click(),'jump more');
    if(!n.unresolved){heading('Record values');props(n)}
    if(n.sourcePath)html(info,'span',n.sourcePath,'meta');
  }else if(!showSteps){
    heading('Relationships',links.length);
    links.forEach(relationship);
  }
  if(!record){
    const details=html(info,'details');html(details,'summary','Class identifiers');
    html(details,'p',n.uri||n.id);html(details,'p',n.fromSchema);
  }
}

// Accept common LinkML identifier spellings, including generated class names.
const compactName=text=>String(text??'').toLowerCase().replace(/[\s_-]+/g,'');
function matchesText(text,q){
  const key=compactName(q);
  return String(text??'').toLowerCase().includes(q)||!!key&&compactName(text).includes(key);
}
function search(){
  const q=$('search').value.toLowerCase().trim(),results=$('results');
  results.replaceChildren();results.hidden=!q;
  if(!q)return;
  const data=s.mode==='instances';
  const items=data?g.instances.nodes:s.mode==='compare'?[...byId([...g.baseline.classes,...g.classes]).values()]:g.classes;
  const match=x=>String(x??'').toLowerCase().includes(q);
  const query=compactName(q);
  const schemaMatch=x=>matchesText(x,q);
  const hits=[];
  const direct=new Set();
  if(s.mode==='compare')for(const change of g.changes){
    if(schemaMatch(change.id)||schemaMatch(change.label)){
      hits.push([change.id,change.status+' '+change.kind,()=>showDelta(change)]);
    }
  }
  for(const n of items){
    if((!g.subgraph&&(data?match(n.id):schemaMatch(n.id)||schemaMatch(n.uri)))||
       (data?match(n.label):schemaMatch(n.label))||(data&&match(n.classId))){
      const suffix=n.external?'External':n.classId||(n.record?'Record':'Class');
      hits.push([n.label,suffix,()=>go(n.id)]);direct.add(n.id);
    }
  }
  if(!data&&!g.subgraph)for(const slot of g.slotVocabulary||[]){
    if(slot.unbound&&(schemaMatch(slot.name)||schemaMatch(slot.label))){
      hits.push([slot.name,'Global slot',()=>{$('results').hidden=true;catalog.show(slot)}]);
    }
  }
  if(!data&&!g.subgraph&&s.mode==='schema'){
    for(const f of fieldDetails.search(q,selected?.node||s.anchor)){
      hits.push([f.name,'Field · '+plural(f.count,'class','classes'),()=>fieldDetails.show(f.owner,f.name),f]);
    }
  }
  const rank=([label,,,field])=>label.toLowerCase()===q?3:query&&compactName(label)===query?2:field?.exact?1:0;
  hits.sort((a,b)=>rank(b)-rank(a));
  const labels=byId(view.allNodes);
  const sharedLinks=g.subgraph?new Set(view.edges.map(e=>e.id)):null;
  for(const e of view.allEdges){
    if(view.restricted&&s.predicates&&!s.predicates.includes(e.label)&&!sharedLinks?.has(e.id))continue;
    if(g.subgraph){
      if(![e.sharedTag.top,e.sharedTag.sub,e.sharedTag.extra].some(match))continue;
    }else if(e.hierarchy||!(match(e.label)||(!inBundle()&&match(e.id))||(data&&match(value(e.properties)))))continue;
    hits.push([e.label,(labels.get(e.source)?.label||e.source)+' → '+(labels.get(e.target)?.label||e.target),()=>{
      if(sharedLinks?.has(e.id)){
        $('results').hidden=true;select({edge:e.id});
        if(!$('center').hidden)center();
        return;
      }
      remember();closeFilters();
      s.review=null;activeChange=null;s.changesOnly=false;s.solo=false;s.anchor=s.flow==='in'?e.target:e.source;s.hops=keepDepth();selected={edge:e.id};rebuild();
    }]);
  }
  if(data||g.subgraph||s.mode==='compare')for(const n of items){
    if(direct.has(n.id))continue;
    const field=data?Object.entries(n.properties||{}).find(([k,v])=>match(k)||match(v))?.[0]:
      n.attributes.find(a=>schemaMatch(a.name)||schemaMatch(a.range))?.name;
    if(field)hits.push([n.label,field,()=>go(n.id)]);
  }
  function append(offset){
    for(const [label,sub,fn,field] of hits.slice(offset,offset+35)){
      const b=button(results,label,fn);html(b,'span',sub);
      if(field){b.dataset.field=field.name;b.setAttribute('aria-haspopup','dialog')}
    }
    if(hits.length>offset+35){
      const more=button(results,'Show more · '+(hits.length-offset-35)+' remaining',()=>{
        more.remove();append(offset+35);results.children[offset+35]?.focus();
      },'jump');
    }
  }
  append(0);
  if(!hits.length)html(results,'div','No matches','meta');
}
$('search').oninput=search;
$('search').onkeydown=ev=>{
  if(ev.key==='Enter'&&!$('results').hidden)$('results').querySelector('button')?.click();
  if(ev.key==='ArrowDown'&&!$('results').hidden){ev.preventDefault();$('results').querySelector('button')?.focus()}
};
$('results').onkeydown=ev=>{
  if(ev.key==='ArrowDown'){ev.preventDefault();ev.target.nextElementSibling?.focus()}
  if(ev.key==='ArrowUp'){ev.preventDefault();(ev.target.previousElementSibling||$('search')).focus()}
  if(ev.key==='Escape')$('search').focus();
};
function menu(open){
  $('layoutPanel').hidden=!open;$('layoutBtn').setAttribute('aria-expanded',open);
}
$('layoutBtn').onclick=()=>menu($('layoutPanel').hidden);
document.addEventListener('click',ev=>{
  if(!ev.target.closest('.layouts'))menu(false);
  if(!ev.target.closest('#finder'))$('results').hidden=true;
});
document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'){menu(false);$('results').hidden=true;if(!$('filters').hidden)toggleFilters(false)}
});
$('concepts').onclick=()=>setLayer(true);
$('records').onclick=()=>setLayer(false);
for(const key of ['attrs','values','types','inferred','expand','direction','spacing']){
  $(key).onchange=()=>{
    const el=$(key);
    if(['expand','inferred'].includes(key))remember();
    s[key]=el.type==='checkbox'?el.checked:key==='spacing'?Number(el.value):el.value;
    if(key==='inferred'&&selected?.edge&&!s.inferred)selected=s.anchor?{node:s.anchor}:null;
    if(placed&&(branchHistory.length||s.solo||s.pathEnd)&&['types','inferred'].includes(key)){
      editBranch(null,'refresh');return;
    }
    if(key==='expand')s.review=null;
    if(key==='expand'&&!s.expand&&g.relationships.some(r=>r.id===s.anchor&&r.kind==='relationship_class')){
      s.anchor=g.relationships.find(r=>r.id===s.anchor).source;selected={node:s.anchor};
    }
    rebuild(!['expand','inferred'].includes(key));
  };
}
$('reset').onclick=$('rearrange').onclick=()=>{savePositions(true);menu(false);rebuild(true)};
$('affected').onclick=()=>{
  remember();
  s.hops=0;s.anchor=null;selected=null;activeChange=null;s.review=null;s.changesOnly=true;s.attrs=true;rebuild();
};
for(const mode of ['schema','instances','compare'])$(mode).onclick=()=>changeMode(mode);
$('solo').onclick=()=>{
  closeFilters();
  const anchor=view.allNodes.some(n=>n.id===selected?.node)?selected.node:focusAnchor();
  applyFocus({anchor,hops:1,solo:true,flow:'both',predicates:null});
};
for(const [i,key] of ['all','one','two'].entries())$(key).onclick=()=>{
  if(!i){
    remember();
    if(s.anchor)s[s.mode==='instances'?'lastRecord':'lastClass']=s.anchor;
    if(g.subgraph){s.predicates=null;s.flow='both'}
    closeFilters();s.solo=false;s.hops=0;s.anchor=null;selected=null;activeChange=null;s.review=null;s.changesOnly=false;rebuild();return;
  }
  applyFocus({hops:i});
};
function saveView(name){
  return AtlasViews.capture(g,name,{s,placed,pan,size:surfaceSize(),selected,activeChange,
    branchHistory,branchCache,branchFlow,branchNode,pins:pins()});
}
function restoreView(snapshot){
  // The graph and drawing were validated before replacing the live session.
  // Discard a pending automatic layout instead of letting it move this view.
  ++epoch;
  closeFilters();menu(false);drag=null;moved=false;traced=null;
  ({s,view,placed,selected,activeChange,branchHistory,branchCache,branchFlow,branchNode}=snapshot);
  const {x,y,k,w,h}=snapshot.camera;
  pan={x,y,k};restoredSize={w,h};
  restoredPins=new Map([[namespace(),snapshot.pins]]);
  $('reset').disabled=!snapshot.pins.size;
  $('storage').textContent='Save a view again to keep changes to these positions.';
  $('viewsBtn').disabled=$('export').disabled=false;
  $('loading').hidden=true;
  showGroups=!selected&&!!placed.groups?.some(group=>group.collapsed);
  sync();adjustCamera();paint();inspect();updateCenter();
  svg.dataset.ready=String(epoch);
}
// Keep a bounded history of drawings in this tab. The same validated snapshot
// format as saved views preserves manual geometry, folds, filters and camera.
// History is never part of state or a recipient's HTML.
const past=[],future=[];
function checkpoint(){
  return {snapshot:saveView($('activeView').textContent),label:$('scope').textContent,
    scroll:info.parentElement.scrollTop,groups:showGroups};
}
function updateNavigation(){
  for(const [id,stack,label] of [['back',past,'Back'],['forward',future,'Forward']]){
    $(id).disabled=!stack.length;
    $(id).title=stack.length?label+' to '+stack.at(-1).label:label;
  }
}
function remember(){
  if(!placed)return;
  past.push(checkpoint());
  if(past.length>20)past.shift();
  future.length=0;
  updateNavigation();
}
function navigate(from,to){
  if(!from.length)return;
  const target=from.at(-1);
  const restored=AtlasViews.hydrate(g,target.snapshot);
  if(placed)to.push(checkpoint());
  from.pop();
  views.setActive(target.snapshot.name);
  restoreView(restored);
  if(target.groups!==showGroups){showGroups=target.groups;inspect()}
  info.parentElement.scrollTop=target.scroll;
  updateNavigation();
}
$('back').onclick=()=>navigate(past,future);
$('forward').onclick=()=>navigate(future,past);
function pathButton(parent,fromId){
  if(view.allNodes.length<2)return;
  const b=button(parent,'Find path',()=>pathFinder.open(view,s,fromId),'jump');
  b.id='findPath';b.setAttribute('aria-haspopup','dialog');
  b.title='Connect two nodes using the current relationship filters';
}
function applyPath(path){
  remember();closeFilters();
  const exposedClass=s.mode==='schema'&&!s.expand&&(s.exposedClass||s.anchor);
  Object.assign(s,{anchor:path.source,hops:1,flow:path.flow,solo:false,types:false,review:null,changesOnly:false});
  selected={node:path.source};activeChange=null;
  rebuild(false,{...path,exposedClass});
}
function focusClass(id,field){
  if($('classComparison').open)$('classComparison').close();
  if(s.mode==='compare')changeMode('schema');
  go(id,1,true);
  if(field)markField(id,field,true);
}
function inspectField(id,field){
  catalog.followField(id,field);
  fieldDetails.show(id,field);
}
function markField(id,field,focus=false){
  const row=[...info.querySelectorAll('.fieldRow')].find(el=>el.dataset.field===field);
  const target=row||button(info,'Inspect '+field,()=>fieldDetails.show(id,field),'jump fieldReference');
  if(!row)info.querySelector('.line')?.append(target);
  target.classList.add('fieldMatch');
  if(focus)target.focus({preventScroll:true});
  target.scrollIntoView?.({block:'nearest'});
}
function fieldLink(id,name){
  return g.relationships.find(r=>r.kind==='slot'&&r.source===id&&r.subjectSlot===name);
}
function isolate(id,name){
  const edge=fieldLink(id,name);
  if(!edge)return;
  if($('classComparison').open)$('classComparison').close();
  focusRelation(edge);
}
function focusRelation(edge){
  // The chosen link is an explicit new focus, outside any previous filters.
  remember();closeFilters();
  if(s.mode==='instances'){
    s.recordChoice=focusChoice();
    s.direction=s.schemaChoice?.direction||'RIGHT';
  }
  Object.assign(s,{mode:'schema',anchor:edge.source,hops:1,flow:'both',predicates:null,solo:false,review:null,changesOnly:false});
  selected={edge:edge.id};activeChange=null;
  rebuild(false,{source:edge.source,target:edge.target,steps:[{id:edge.id,flow:'out'}],exposedClass:edge.definition?.id});
}
function highlightTreeTarget({node,edge,relation,field,visible}){
  if(!visible){
    if(relation)focusRelation(relation);
    else{
      focusClass(node);
      if(field)markField(node,field);
    }
    return;
  }
  // Use a normal selection (including unfolding just the affected groups).
  // Keep the camera in place unless the selection is outside the viewport.
  select(edge?{edge}:{node});
  if(field)markField(node,field);
  if(!display)return;
  const item=edge?display.edges.find(e=>e.id===edge):display.map.get(node);
  if(!item)return;
  const pos=edge?route(item):item;
  const x=(pos.x??pos.lx)*pan.k+pan.x,y=(pos.y??pos.ly)*pan.k+pan.y;
  const w=surface.clientWidth,h=surface.clientHeight;
  if(x<0||x>w||y<0||y>h){
    pan.x+=w/2-x;pan.y+=h/2-y;apply();
  }
}
const views=AtlasViews.library({$,html,button,current:()=>g,drawing:()=>display,save:saveView,
  load:snapshot=>{remember();restoreView(snapshot)}});
const pathFinder=AtlasPaths.create({$,html,button,apply:applyPath});
const fieldDetails=AtlasFields.create({$,html,button,focus:focusClass,
  canIsolate:(id,name)=>!!fieldLink(id,name),isolate});
const comparison=AtlasClassCompare.create({$,html,button,fieldDetails});
$('compareClasses').onclick=()=>{
  closeFilters();menu(false);$('results').hidden=true;
  comparison.open(selected?.node||s.anchor);
};
const catalog=AtlasSlots.catalog({$,html,button,highlight:highlightTreeTarget,fieldDetails,
  graphState:()=>({view,mode:s.mode,expand:s.expand,selected}),
  preferred:()=>{
    const id=selected?.node||s.anchor;
    return s.mode==='instances'?view?.nodes.find(n=>n.id===id)?.classId:id;
  }});
for(const [key,[title]] of Object.entries(AtlasNetwork.modes))html($('networkOptions'),'option',title).value=key;
graphs.forEach((graph,i)=>{
  const version=graph.profile?.release||graph.version;
  const label=(graph.profile?.shortName||graph.schemaName)+(version?'  ·  '+version:'');
  html($('dataset'),'option',label).value=i;
});
$('dataset').onchange=()=>enter(Number($('dataset').value));
function openLink(){
  const params=new URLSearchParams(location.hash.slice(1));
  const index=params.has('dataset')?graphs.findIndex(g=>g.schemaId===params.get('dataset')):0;
  // Only an explicit inspector link can override an embedded selection.
  const target=index<0||views.embedded&&params.get('inspect')!=='1'?null:AtlasLinks.resolve(graphs[index],params);
  enter(Math.max(0,index),true,target);
  if(index<0||!target&&params.has('recordKey')){
    html(info,'p','This link no longer identifies a unique record or dataset.','comparisonAlert');
    return;
  }
  if(target||g.subgraph||views.embedded||s.mode!=='schema'||graphs.length!==1)return;
  const owner=params.get('class'),name=params.get('field');
  const anchor=selected?.node||s.anchor;
  if(params.has('matrix'))comparison.openMatrix(params.getAll('matrix'),anchor);
  else if(params.has('left')&&params.has('right'))comparison.open(params.get('left'),params.get('right'),anchor);
  else if(owner&&name)fieldDetails.show(owner,name);
  else if(g.initialMatrix)comparison.openMatrix(g.initialMatrix,anchor);
  else if(g.initialComparison)comparison.open(g.initialComparison.left,g.initialComparison.right,anchor);
}
openLink();
window.addEventListener('hashchange',openLink);
})();
