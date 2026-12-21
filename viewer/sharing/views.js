// A saved view describes a drawing, never a second copy of the dataset.
// Reconnect IDs to the graph before rendering so every control stays live.
const AtlasViews=(()=>{
  const signatures=new WeakMap();
  const format=1;
  // Browser indexes and inherited slot hints are derived from the schema.
  // Keep existing saved drawings addressable across this viewer upgrade.
  function drawingContent(graph){
    const {hierarchy,...content}=graph;
    if(content.baseline)content.baseline=drawingContent(content.baseline);
    if(hierarchy&&content.slotVocabulary){
      if(!content.slotVocabulary.some(s=>s.unbound))delete content.slotVocabulary;
      else content.slotVocabulary=content.slotVocabulary.map(
        ({effectiveRange,effectiveDomain,mixin,abstract,slotGroup,isGroupingSlot,rangeExpression,...original})=>original);
    }
    return content;
  }
  function signature(graph){
    if(signatures.has(graph))return signatures.get(graph);
    // Ignore launch choices so different presets can share the same library.
    const {focus,initialRecord,initialLayout,initialComparison,initialMatrix,initialCluster,allRecords,startAlone,traversal,linkKeys,...content}=graph;
    if(content.profile?.comparisons||content.profile?.matrices){
      const {comparisons,matrices,...preferences}=content.profile;
      if(Object.keys(preferences).length)content.profile=preferences;else delete content.profile;
    }
    const str=JSON.stringify(drawingContent(content));
    let a=2166136261,b=5381;
    for(let i=0;i<str.length;i++){
      a=Math.imul(a^str.charCodeAt(i),16777619);
      b=(Math.imul(b,33)^str.charCodeAt(i))>>>0;
    }
    const key=[str.length,a>>>0,b].join('-');
    signatures.set(graph,key);return key;
  }
  const changeKey=item=>item?{kind:item.kind,id:item.id}:null;
  function capture(graph,name,model){
    const {s,placed,pan,size,selected,activeChange,branchHistory,branchCache,branchFlow,branchNode,pins}=model;
    const edges=new Set(placed.edges.map(e=>e.id));
    const state={
      format,dataset:signature(graph),name,
      state:{...s,review:changeKey(s.review)},selected,activeChange:changeKey(activeChange),
      branchFlow,branchNode,branchHistory,
      // Detached branches can be restored later, including their own geometry.
      cache:{
        nodes:[...(branchCache.nodes||[])].filter(([id])=>!placed.map.has(id)),
        edges:[...(branchCache.edges||[])].filter(([id])=>!edges.has(id)),
        groups:branchCache.groups?.some(group=>group.ids.some(id=>!placed.map.has(id)))?branchCache.groups:undefined,
      },
      camera:{...pan,...size},pins:[...pins],groups:placed.groups,
      nodes:placed.nodes.map(({id,x,y,x0,y0,w,h})=>({id,x,y,x0,y0,w,h})),
      edges:placed.edges.map(({id,points,lx,ly})=>({id,points,lx,ly})),
    };
    // Freeze a value copy even when the session continues to edit its Maps.
    return JSON.parse(JSON.stringify(state,(key,v)=>v instanceof Map?[...v]:
      key==='hops'&&v===Infinity?'reachable':v));
  }
  function hydrate(graph,snapshot){
    function check(ok){
      if(!ok)throw Error('This view is incomplete or belongs to a different version of the data.');
    }
    check(snapshot?.format===format&&signature(graph)===snapshot.dataset);
    const {project,dimensions,tag,byId}=AtlasGraph;
    const {state:s,selected,branchFlow,branchNode,branchHistory,cache,camera,pins,nodes,edges,groups,activeChange}=
      JSON.parse(JSON.stringify(snapshot),(key,v)=>key==='hops'&&v==='reachable'?Infinity:v);
    const change=item=>item&&graph.changes?.find(c=>c.kind===item.kind&&c.id===item.id);
    const finite=(...values)=>values.every(Number.isFinite);
    const point=p=>finite(p.x,p.y);
    const route=e=>finite(e.lx,e.ly)&&e.points.length>=2&&e.points.every(point);
    const box=n=>point(n)&&finite(n.w,n.h)&&n.w>0&&n.h>0;
    check(['schema','instances','compare'].includes(s.mode)&&['both','in','out'].includes(s.flow));
    check((['AUTO','DOWN','RIGHT'].includes(s.direction)||Object.hasOwn(AtlasNetwork.modes,s.direction))&&[24,48,80].includes(s.spacing));
    check(s.hops===Infinity||(Number.isInteger(s.hops)&&s.hops>=0&&s.hops<=10));
    check(s.predicates===null||Array.isArray(s.predicates)&&s.predicates.every(label=>typeof label==='string'));
    check(point(camera)&&finite(camera.k,camera.w,camera.h)&&camera.k>0&&camera.w>=0&&camera.h>=0);
    check(!s.review||change(s.review));
    s.review=change(s.review);
    function unpack(item){
      check(Array.isArray(item.branches)&&item.branches.every(([id,flow])=>
        typeof id==='string'&&['out','in',false].includes(flow)));
      item.branches=new Map(item.branches);
    }
    unpack(s);branchHistory.forEach(unpack);
    check(cache.nodes.every(([,n])=>box(n))&&cache.edges.every(([,e])=>route(e)&&e.ends.every(Number.isFinite)));
    check(pins.every(([,p])=>point(p)));
    const view=project(graph,s);
    const nodeMap=byId(nodes),edgeMap=byId(edges);
    check(view.nodes.length===nodeMap.size&&view.edges.length===edgeMap.size);
    // Use fresh labels, roles, attributes and evidence from the data. x0/y0
    // retain the original attachment points for routes adjusted by dragging.
    const drawing={
      nodes:view.nodes.map(n=>{
        const pos=nodeMap.get(n.id);
        check(pos&&box(pos)&&finite(pos.x0,pos.y0));
        const {x,y,x0,y0,w,h}=pos;
        return {...n,...dimensions(n,s),x,y,x0,y0,w,h};
      }),
      edges:view.edges.map(e=>{
        const path=edgeMap.get(e.id);
        check(path&&route(path));
        const {lx,ly,points}=path;
        return {...e,tag:tag(e,s),lx,ly,points};
      })
    };
    drawing.map=byId(drawing.nodes);
    function memberships(groups,allowed){
      if(!groups)return;
      check(Array.isArray(groups)&&['TYPES','COMMUNITIES'].includes(s.direction));
      const used=new Set();
      return groups.map(({kind,ids,collapsed,ordinal,tone})=>{
        check(AtlasNetwork.kinds.includes(kind)&&Array.isArray(ids)&&ids.length);
        check(collapsed===undefined||typeof collapsed==='boolean');
        check(ordinal===undefined||Number.isSafeInteger(ordinal)&&ordinal>0);
        check(tone===undefined||Number.isInteger(tone)&&tone>=0&&tone<4);
        for(const id of ids){check(allowed.has(id)&&!used.has(id));used.add(id)}
        return {kind,ids,collapsed,ordinal,tone};
      });
    }
    drawing.groups=memberships(groups,drawing.map);
    const cachedGroups=memberships(cache.groups,new Set([...drawing.map.keys(),...cache.nodes.map(([id])=>id)]));
    check(!selected||drawing.map.has(selected.node)||edgeMap.has(selected.edge));
    return {s,view,placed:drawing,selected,activeChange:change(activeChange),camera,
      pins:new Map(pins),branchFlow,branchNode,branchHistory,
      branchCache:{nodes:new Map(cache.nodes),edges:new Map(cache.edges),groups:cachedGroups}};
  }

  function library({$,html,button,current,drawing,save,load}){
    // Capture the clean document once, before populating controls or drawing
    // anything. Do not serialize the open dialog, search results or library.
    const clean=document.documentElement.cloneNode(true);
    clean.querySelectorAll('[data-atlas-site]').forEach(element=>element.remove());
    for(const id of ['data','savedView'])clean.querySelector('#'+id).textContent='';
    const dialog=$('viewsDialog'),input=$('viewName'),status=$('viewStatus');
    let embedded=null;
    try{embedded=JSON.parse($('savedView').textContent)}
    catch{embedded={invalid:true}} // Startup falls back to the default projection.
    let active='',pending=null;
    function setActive(name=''){
      active=name;
      $('activeView').textContent=name;
      $('activeView').hidden=!name;
      $('viewsBtn').title=name?'Saved views · '+name:'Save or open a view';
      document.title=(name||current().instances.bundle||current().schemaName)+' · LinkML Atlas';
    }
    function message(text,error=false){
      status.textContent=text;status.dataset.error=String(error);
    }
    const prefix=()=>'linkml-atlas/views/'+format+'/'+signature(current())+'/';
    function standalone(graph,item){
      const page=clean.cloneNode(true);
      const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c');
      page.querySelector('#data').textContent=encode([graph]);
      page.querySelector('#savedView').textContent=encode(item);
      page.querySelector('title').textContent=item.name+' · LinkML Atlas';
      return {body:'<!doctype html>\n'+page.outerHTML,name:item.name,visible:!!graph.subgraph};
    }
    function saveFile({body,name,visible}){
      const url=URL.createObjectURL(new Blob([body],{type:'text/html;charset=utf-8'}));
      const link=document.createElement('a');
      link.download=(name.replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^[-.]+|[-.]+$/g,'').slice(0,96)||'atlas-view')+
        (visible?'-subgraph':'')+'.html';
      link.href=url;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      message((visible?'Visible subgraph':'Full dataset')+' · '+name+' · HTML download requested.');
    }
    const preview=AtlasPreview.editor({$,html,download:saveFile});
    function download(item,visibleOnly){
      try{
        const source=current();
        if(!visibleOnly&&!source.subgraph){saveFile(standalone(source,item));return}
        // Project from the saved drawing, never the current canvas or a
        // previously shared file's source. Only the sender sees this index.
        const original=hydrate(source,item);
        const review=original.placed.groups?.some(g=>g.collapsed)?AtlasSubgraph.reviewKeys(original.placed):null;
        function select(enabled){
          const first=AtlasSubgraph.prepare(source,original,enabled,review);
          const initial=hydrate(first.graph,capture(first.graph,item.name,first.model));
          function render(filtered,title){
            const {graph,model}=AtlasSubgraph.prepare(first.graph,filtered,null);
            const checked=capture(graph,title,model);
            const recipient=hydrate(graph,checked);
            return {...standalone(graph,checked),recipient};
          }
          return {initial,render};
        }
        preview(item.name,select,review);
      }
      catch{message('Could not create this HTML file. No alternative dataset was exported.',true)}
    }
    function open(item){
      try{
        const restored=hydrate(current(),item);
        dialog.close();
        load(restored);setActive(item.name);
      }catch{
        message('This view could not be opened. Check the dataset and viewer version.',true);
      }
    }
    function entry(parent,item,key){
      const row=html(parent,'div',null,'viewEntry');
      const desc=html(row,'div');
      html(desc,'strong',item.name);
      const {mode}=item.state;
      html(desc,'small',mode[0].toUpperCase()+mode.slice(1)+' · '+item.nodes.length+
        (item.nodes.length===1?' node':' nodes')+' · '+item.edges.length+(item.edges.length===1?' link':' links'));
      const controls=html(row,'div',null,'viewControls');
      const openBtn=button(controls,'Open',()=>open(item),'jump');
      openBtn.setAttribute('aria-label','Open '+item.name);
      if(!key){openBtn.id='restoreEmbedded';return}
      openBtn.dataset.openView=item.name;
      const share=button(controls,'Preview HTML',()=>download(item,true));
      share.title='Review nodes, links and values before downloading this saved view';
      share.setAttribute('aria-label','Preview visible subgraph for '+item.name);
      if(!current().subgraph){
        const full=button(controls,'Full HTML',()=>download(item,false));
        full.title='Includes the entire active dataset and hidden records';
        full.setAttribute('aria-label','Download full dataset for '+item.name);
      }
      const remove=button(controls,'Delete',()=>{
        controls.replaceChildren();
        button(controls,'Cancel',refresh);
        button(controls,'Confirm delete',()=>{
          try{
            localStorage.removeItem(key);
            if(active===item.name)setActive();
            resetAction();refresh();message('Removed “'+item.name+'” from this browser.');
          }catch{message('The browser did not allow deleting this view.',true)}
        },'remove');
      },'remove');
      remove.setAttribute('aria-label','Delete '+item.name);
    }
    function refresh(){
      const list=$('savedList');
      list.replaceChildren();$('embeddedList').replaceChildren();
      const included=embedded?.dataset===signature(current())&&embedded.format===format&&
        typeof embedded.name==='string'&&!!embedded.state?.mode&&Array.isArray(embedded.nodes)&&Array.isArray(embedded.edges);
      $('embeddedSection').hidden=!included;
      if(included)entry($('embeddedList'),embedded);
      $('saveView').disabled=false;
      try{
        const base=prefix(),items=[];
        let broken=0;
        for(let i=0;i<localStorage.length;i++){
          const key=localStorage.key(i);
          if(!key?.startsWith(base))continue;
          try{
            const item=JSON.parse(localStorage.getItem(key));
            if(item?.dataset!==signature(current())||item.format!==format||typeof item.name!=='string'||
               !item.state?.mode||!Array.isArray(item.nodes)||!Array.isArray(item.edges))throw Error();
            items.push({item,key});
          }catch{broken++}
        }
        for(const {item,key} of items.sort((a,b)=>a.item.name.localeCompare(b.item.name)))entry(list,item,key);
        if(broken)html(list,'p','Some saved entries could not be read.');
        if(!list.childElementCount)html(list,'p','No views saved for this dataset yet.');
      }catch{
        $('saveView').disabled=true;
        html(list,'p','Browser storage is unavailable. Download HTML to keep and reopen your view.');
      }
    }
    function resetAction(){
      pending=null;$('saveView').textContent='Save view';message('');
    }
    function name(){
      const name=input.value.trim();
      if(!name){message('Enter a name for this view.',true);input.focus()}
      return name;
    }
    $('viewsBtn').onclick=()=>{
      $('layoutPanel').hidden=true;$('layoutBtn').setAttribute('aria-expanded','false');
      $('results').hidden=true;
      const {nodes,edges,frames}=drawing();
      const folded=frames.some(f=>f.collapsed);
      input.value=(active||(folded?'Group overview':$('scope').textContent.split(' / ').at(-1))).slice(0,100);
      $('viewDescription').textContent='Save the current groups, filters, branches, positions and zoom in this browser.';
      $('visibleCount').textContent=nodes.length+(nodes.length===1?' node':' nodes')+
        ' · '+edges.length+(edges.length===1?' link':' links');
      $('downloadHtml').hidden=!!current().subgraph;
      const {classes,instances,baseline}=current();
      const count=(n,unit,many=unit+'s')=>n+' '+(n===1?unit:many);
      $('fullCount').textContent=[count(classes.length,'class','classes'),
        ...(instances.nodes.length?[count(instances.nodes.length,'record')]:[])].join(' · ');
      const included=[...(instances.nodes.length?[count(instances.edges.length,'record link')]:[]),
        ...(instances.inferred?.length?[count(instances.inferred.length,'inferred link')]:[]),
        ...(baseline?['the previous schema']:[])];
      $('shareHint').textContent=(folded?
        'Preview lets you choose which collapsed groups recipients can expand. By default, only their summary cards and connecting arrows are included.':
        'Preview the visible subgraph to choose which nodes, links and values to share. This includes off-screen nodes. Source records and edit history are omitted.')+
        (current().subgraph?'':' Full dataset includes hidden data.'+
          (included.length?' It also contains '+new Intl.ListFormat('en').format(included)+'.':'')+
          (folded?' All groups can be expanded.':''));
      resetAction();refresh();
      dialog.showModal();input.focus();input.select();
    };
    $('closeViews').onclick=()=>dialog.close();
    input.oninput=resetAction;
    input.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();$('saveView').click()}};
    $('saveView').onclick=()=>{
      const title=name();
      if(!title)return;
      const key=prefix()+title;
      try{
        const prior=localStorage.getItem(key);
        if(prior!==null&&(pending?.key!==key||pending.prior!==prior)){
          pending={key,prior};$('saveView').textContent='Replace view';
          message('“'+title+'” already exists. Replace it or choose another name.');
          return;
        }
        localStorage.setItem(key,JSON.stringify(save(title)));
        setActive(title);resetAction();refresh();message('Saved “'+title+'” in this browser.');
      }catch{
        resetAction();message('The browser could not save this view. Download HTML to keep a copy.',true);
      }
    };
    function exportCurrent(visibleOnly){
      const title=name();
      if(!title)return;
      resetAction();
      download(save(title),visibleOnly);
    }
    $('downloadHtml').onclick=()=>exportCurrent(false);
    $('downloadVisible').onclick=()=>exportCurrent(true);
    return {setActive,embedded,restore:()=>open(embedded)};
  }
  return {library,capture,hydrate};
})();
