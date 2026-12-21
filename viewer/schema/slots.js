// One tree and one navigation history for the full browser and the graph dock.
const AtlasSlots=(()=>{
  const {index,filter,ancestors}=AtlasHierarchy;
  function catalog({$,html,button,highlight,graphState,fieldDetails,preferred}){
    const dialog=$('slotsDialog'),query=$('slotSearch'),list=$('slotList'),picker=$('slotPicker');
    const dock=$('treeDock'),details=$('slotDetails'),title=$('slotTitle'),back=$('slotBack');
    const range=$('treeRange'),tabs={classes:$('classTree'),slots:$('slotTree')};
    const scopes={all:$('slotAll'),local:$('slotLocal'),unbound:$('slotUnbound')};
    const actions=$('treeGraphActions'),matches=$('treeGraphMatches'),showGraph=$('treeShowGraph');
    let graph,model,links,state,result,rows,renderDetails;
    let previous,pending,choicesView,choices=[],fromTree=false;
    const screens=new Map(),history=[];
    function setGraph(next){
      if(dialog.open)dialog.close();
      undock();
      graph=next;model=links=state=result=rows=renderDetails=previous=pending=null;
      choicesView=null;choices=[];matches.replaceChildren();$('treeActions').append(actions);
      screens.clear();history.length=0;
      list.replaceChildren();$('slotInformation').replaceChildren();$('dockSummary').replaceChildren();
      query.value=title.textContent='';
      const hidden=!!graph.subgraph;
      $('classesBtn').hidden=hidden||!graph.classes.length;
      $('slotsBtn').hidden=hidden||!(graph.slotVocabulary?.length||graph.classes.some(c=>c.attributes?.length));
      $('treeTools').hidden=$('classesBtn').hidden&&$('slotsBtn').hidden;
    }
    function start(){
      if(model)return;
      model=index(graph);
      links=AtlasHierarchy.connections(graph,model);
      renderDetails=AtlasHierarchyDetails.create({$,html,button,model,fieldDetails,preferred,navigate});
      for(const [tab,el] of Object.entries(tabs)){
        el.querySelector('span').textContent=model[tab].size;
        el.disabled=!model[tab].size;
      }
      const values=[...model.slots.values()];
      scopes.local.hidden=!values.some(e=>e.owner);
      scopes.unbound.hidden=!values.some(e=>e.data.unbound);
      for(const opt of range.options)opt.disabled=!!opt.value&&!values.some(e=>e.kind===opt.value);
    }
    function fresh(tab){
      return {tab,query:'',range:'',scope:'all',expanded:new Set(),current:null,
        field:'',fieldKind:'',required:false,open:null};
    }
    function remember(){
      if(!state)return;
      const snapshot={...state,expanded:new Set(state.expanded),top:list.scrollTop,
        detailTop:dock.hidden?details.scrollTop:state.detailTop};
      screens.set(state.tab,snapshot);
      history.push(snapshot);
      if(history.length>64)history.shift();
    }
    function restore(snapshot){
      state={...snapshot,expanded:new Set(snapshot.expanded)};
      refresh();
      list.scrollTop=snapshot.top;details.scrollTop=snapshot.detailTop||0;
      if(dock.hidden)delete state.detailTop;
    }
    function navigate(entry,open=null){
      if(!entry)return;
      pending=null;
      remember();
      const tab=entry.map===model.classes?'classes':'slots';
      const old=screens.get(tab);
      state=fresh(tab);
      if(old)state.expanded=new Set(old.expanded);
      state.open=open;
      refresh(entry);
      if(dialog.open)focusDetails();
    }
    // Reveal a graph selection without stealing keyboard focus or turning
    // a programmatic tree update into a second graph navigation.
    function reveal({entry,owner}){
      const tab=entry.map===model.classes?'classes':'slots';
      if(entry!==state?.current||(owner&&owner!==state.open))remember();
      const old=state?.tab===tab?state:screens.get(tab);
      if(old?.current===entry&&(!owner||old.open===owner)){
        state={...old,expanded:new Set(old.expanded)};
      }else{
        state=fresh(tab);
        state.open=owner||null;
        if(old){
          state.expanded=new Set(old.expanded);
          if(entry.kind===old.range)state.range=old.range;
          if((old.scope==='local'&&entry.owner)||(old.scope==='unbound'&&entry.data.unbound))state.scope=old.scope;
          if(entry.words.some(w=>w.includes(AtlasHierarchy.compact(old.query))))state.query=old.query;
        }
      }
      refresh(entry);
      if(dialog.open)details.scrollTop=0;
    }
    function follow(selection,node,edge,source){
      if(graph.subgraph)return;
      if(!dock.hidden&&choicesView!==graphState().view)graphActions(state.current);
      if(previous===selection)return;
      previous=selection;
      pending=null;
      if(fromTree||!selection)return;
      // Keep the hierarchy index lazy for people working only in the graph.
      if(dock.hidden){pending={node,edge,source};return}
      const link=links.match(node,edge,source);
      if(link)reveal(link);
    }
    function followField(owner,name){
      if(graph.subgraph)return;
      if(dock.hidden){pending={owner,name};return}
      const link=links.field(owner,name);
      if(link)reveal(link);
    }
    function focusDetails(){
      (details.querySelector('.treeActive .treeField')||title).focus({preventScroll:true});
    }
    function switchTree(tab){
      if(pending){
        const link=pending.owner?links.field(pending.owner,pending.name):
          links.match(pending.node,pending.edge,pending.source);
        if(link?.entry.map===model[tab]){
          pending=null;
          reveal(link);
          query.focus();
          return;
        }
      }
      if(state?.tab===tab){
        if(dialog.open&&state.detailTop!=null)full();
        return;
      }
      remember();
      if(screens.has(tab))restore(screens.get(tab));
      else{
        state=fresh(tab);
        refresh(tab==='classes'?model.classes.get(preferred()):null);
      }
      query.focus();
    }
    function refresh(target=state.current,filtering=false){
      const isClass=state.tab==='classes';
      query.value=state.query;range.value=state.range;
      query.placeholder=isClass?'Find a class or URI':'Find a slot, domain or range';
      query.setAttribute('aria-label',query.placeholder);
      list.setAttribute('aria-label',isClass?'Class hierarchy':'Slot hierarchy');
      $('treeFilters').hidden=isClass;
      for(const [tab,el] of Object.entries(tabs))el.setAttribute('aria-pressed',tab===state.tab);
      for(const [key,el] of Object.entries(scopes))el.setAttribute('aria-pressed',key===state.scope);
      result=filter(model[state.tab],state);
      if(filtering)state.expanded=new Set(result.parents);
      state.current=result.included.has(target)?target:result.first;
      if(state.current)for(const parent of ancestors(state.current))state.expanded.add(parent);
      const count=result.hits.size;
      $('slotMatches').textContent=count+(count===1?' match':' matches')+
        (result.included.size>count?' + parents':'');
      $('treeExpand').hidden=$('treeCollapse').hidden=!result.parents.size;
      draw();
    }
    function applyFilter(){
      const {tab,scope,current}=state;
      state={...fresh(tab),scope,query:query.value,range:range.value};
      const filtering=!!(state.query||state.scope!=='all'||state.range);
      refresh(filtering?null:current,filtering);
    }
    function draw(reveal=true){
      const top=list.scrollTop;
      const fragment=document.createDocumentFragment();
      rows=[];
      function add(entry,level){
        const parent=result.parents.has(entry),expanded=parent&&state.expanded.has(entry);
        const row=html(fragment,'div',null,'treeRow');
        rows.push(entry);
        row.id=entry.id;row.dataset.name=entry.name;
        row.style.setProperty('--depth',Math.min(level-1,10));
        row.setAttribute('role','treeitem');
        row.setAttribute('aria-level',level);
        row.setAttribute('aria-selected',entry===state.current);
        if(parent)row.setAttribute('aria-expanded',expanded);
        if(!result.hits.has(entry))row.classList.add('treeContext');
        const toggle=html(row,'span',parent?(expanded?'⌄':'›'):'','treeToggle');
        toggle.setAttribute('aria-hidden','true');
        if(parent)toggle.title=expanded?'Collapse':'Expand';
        const name=html(row,'span',entry.name,'treeName');
        if(entry.owner)html(name,'small',entry.owner+' · local');
        else if(entry.data.label!==entry.name)html(name,'small',entry.data.label);
        if(entry.kind)html(row,'span',AtlasHierarchyDetails.names[entry.kind],'rangeTag '+entry.kind);
        else if(entry.data.mixin)html(row,'small','Mixin');
        else if(parent)html(row,'small',String(entry.children.length));
        row.onclick=event=>{
          list.focus({preventScroll:true});
          if(parent&&event.target===toggle){branch(entry,!expanded);return}
          choose(entry,true);
          if(!dock.hidden)activate();
        };
        if(expanded)for(const child of entry.children)if(result.included.has(child))add(child,level+1);
      }
      for(const root of result.roots)add(root,1);
      if(!rows.length)html(fragment,'p','No results. Try a shorter search or clear your filters.');
      list.replaceChildren(fragment);
      if(reveal)update();
      else list.scrollTop=top;
    }
    function branch(entry,expand){
      if(expand)state.expanded.add(entry);
      else{
        state.expanded.delete(entry);
        if(ancestors(state.current).includes(entry))choose(entry);
      }
      draw(false);
    }
    function choose(entry,save=false){
      if(!entry||entry===state.current)return;
      if(save)remember();
      $(state.current?.id)?.setAttribute('aria-selected','false');
      Object.assign(state,{current:entry,field:'',fieldKind:'',required:false,open:null});
      if(!dock.hidden)state.detailTop=0;
      update();
    }
    function update(){
      const current=state.current;
      const prev=history.at(-1)?.current;
      back.hidden=!history.length;
      back.title=prev?'Back to '+prev.name:'Back';
      if(current){
        const row=$(current.id);
        row.setAttribute('aria-selected','true');
        list.setAttribute('aria-activedescendant',row.id);
      }else list.removeAttribute('aria-activedescendant');
      const box=$('dockSummary');
      if(dock.hidden){
        $('treeActions').append(actions);
        details.scrollTop=0;
        renderDetails(state);
      }else{
        state.detailTop??=0;
        box.replaceChildren();
        if(current){
          html(box,'strong',current.name);
          if(state.tab==='slots'){
            html(box,'small',(current.range||'Unspecified')+' · '+(current.uses.length?
              current.uses.length+(current.uses.length===1?' class use':' class uses'):'No class uses this slot'));
            button(box,'Slot details →',full,'jump');
          }
        }
        box.append(actions);
      }
      graphActions(current);
      // The summary and match picker can shrink the tree when changing
      // from a class to a slot. Scroll after their final size is known.
      if(current){
        const row=$(current.id);
        row.scrollIntoView?.({block:'nearest'});
        // Include as much of the expanded path as fits above the selection.
        const path=ancestors(current);
        if(path.length){
          const top=$(path[0].id).getBoundingClientRect().top;
          const bottom=row.getBoundingClientRect().bottom;
          const offset=Math.max(top,bottom-list.clientHeight)-list.getBoundingClientRect().top;
          if(offset<0)list.scrollTop+=offset;
        }
      }
    }
    function graphActions(entry){
      const context=graphState();
      choicesView=context.view;
      choices=entry?links.targets(entry,context):[];
      actions.hidden=!choices.length;
      matches.hidden=choices.length<2;
      matches.replaceChildren();
      showGraph.disabled=false;
      if(matches.hidden)return;
      const {selected}=context;
      const option=html(matches,'option','Choose a match ('+choices.length+')');
      option.value='';
      const labels=new Set(),repeated=new Set();
      for(const {label} of choices){
        if(labels.has(label))repeated.add(label);
        labels.add(label);
      }
      for(const [i,t] of choices.entries()){
        const suffix=repeated.has(t.label)?' · '+(t.relation?.sourcePath||t.edge||t.node):'';
        const option=html(matches,'option',t.label+suffix);
        option.value=i;option.title=option.textContent;
      }
      const active=choices.findIndex(t=>t.edge?t.edge===selected?.edge:t.node===selected?.node);
      const owner=(state.tab==='slots'&&state.open)||preferred();
      const owned=choices.filter(t=>t.owner===owner);
      const index=active>=0?active:owned.length===1?choices.indexOf(owned[0]):-1;
      if(index>=0)matches.value=index;
      showGraph.disabled=index<0;
    }
    function send(visibleOnly=false){
      const target=choices.length===1?choices[0]:choices[matches.value];
      if(!target||(visibleOnly&&!target.visible))return;
      if(target.owner&&state.tab==='slots'&&!dock.hidden)state.open=target.owner;
      if(dialog.open)dialog.close();
      pending=null;fromTree=true;
      try{highlight(target)}finally{fromTree=false}
    }
    function full(){
      const top=list.scrollTop;
      undock();
      if(!dialog.open)dialog.showModal();
      update();list.scrollTop=top;details.scrollTop=state.detailTop||0;
      delete state.detailTop;
      query.focus();
    }
    function undock(){
      if(dock.hidden)return;
      dock.hidden=true;
      dialog.insertBefore(picker,details);
    }
    function show(slot,tab='slots'){
      if(graph.subgraph)return;
      start();
      const target=slot&&model.slot(slot.name);
      if(target||!$('results').hidden)$('search').focus({preventScroll:true});
      $('results').hidden=true;
      if(!dock.hidden&&state.tab===tab&&!target){full();return}
      undock();
      if(!dialog.open)dialog.showModal();
      if(target)navigate(target);else switchTree(tab);
      if(choicesView!==graphState().view)graphActions(state.current);
      if(target)title.focus();else query.focus();
    }
    $('classesBtn').onclick=()=>show(null,'classes');
    $('slotsBtn').onclick=()=>show();
    $('closeSlots').onclick=()=>dialog.close();
    showGraph.onclick=()=>send();
    matches.onchange=()=>{
      showGraph.disabled=matches.value==='';
      if(!dock.hidden)send();
    };
    $('dockTree').onclick=()=>{
      const top=list.scrollTop;
      state.detailTop=details.scrollTop;
      dialog.close();
      dock.hidden=false;dock.append(picker);
      update();list.scrollTop=top;list.focus();
    };
    $('fullTree').onclick=full;
    $('closeDock').onclick=()=>{undock();$('classesBtn').focus()};
    window.matchMedia?.('(max-width: 980px)').addEventListener('change',e=>{
      if(e.matches&&!dock.hidden)full();
    });
    back.onclick=()=>{restore(history.pop());focusDetails()};
    query.oninput=range.onchange=applyFilter;
    for(const [tab,el] of Object.entries(tabs))el.onclick=()=>switchTree(tab);
    for(const [key,el] of Object.entries(scopes))el.onclick=()=>{state.scope=key;applyFilter()};
    $('treeExpand').onclick=()=>{state.expanded=new Set(result.parents);draw(false)};
    $('treeCollapse').onclick=()=>{
      state.expanded.clear();
      const root=ancestors(state.current)[0];
      if(root)choose(root);
      draw(false);
    };
    function activate(){
      if(!dock.hidden){
        if(!choices.length)return;
        if(showGraph.disabled)matches.focus();
        else send();
      }else title.focus();
    }
    query.onkeydown=event=>{
      if(!state.current)return;
      if(event.key==='ArrowDown'){event.preventDefault();list.focus()}
      if(event.key==='Enter'){event.preventDefault();activate()}
    };
    list.onkeydown=event=>{
      const item=state.current;
      if(!item)return;
      const i=rows.indexOf(item);
      const actions={
        ArrowDown:()=>choose(rows[i+1]),ArrowUp:()=>choose(rows[i-1]),
        Home:()=>choose(rows[0]),End:()=>choose(rows.at(-1)),
        ArrowLeft:()=>state.expanded.has(item)?branch(item,false):choose(item.parent),
        ArrowRight:()=>{
          if(!result.parents.has(item))return;
          if(state.expanded.has(item))choose(rows[i+1]);else branch(item,true);
        },
        Enter:activate,' ':activate
      };
      if(Object.hasOwn(actions,event.key)){
        event.preventDefault();actions[event.key]();
        if(!dock.hidden&&item!==state.current)send(true);
      }
    };
    return {setGraph,show,follow,followField};
  }
  return {catalog};
})();
