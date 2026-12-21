// One tree and one navigation history for the full browser and the graph dock.
const AtlasSlots=(()=>{
  const {index,filter,ancestors}=AtlasHierarchy;
  function catalog({$,html,button,go,fieldDetails,preferred}){
    const dialog=$('slotsDialog'),query=$('slotSearch'),list=$('slotList'),picker=$('slotPicker');
    const dock=$('treeDock'),details=$('slotDetails'),title=$('slotTitle'),back=$('slotBack');
    const range=$('treeRange'),tabs={classes:$('classTree'),slots:$('slotTree')};
    const scopes={all:$('slotAll'),local:$('slotLocal'),unbound:$('slotUnbound')};
    let graph,model,state,result,rows,renderDetails,lastFocus;
    const screens=new Map(),history=[];
    function setGraph(next){
      if(dialog.open)dialog.close();
      undock();
      graph=next;model=state=result=rows=renderDetails=lastFocus=null;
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
      remember();
      const tab=entry.map===model.classes?'classes':'slots';
      const old=screens.get(tab);
      state=fresh(tab);
      if(old)state.expanded=new Set(old.expanded);
      state.open=open;
      refresh(entry);
      if(dialog.open)focusDetails();
    }
    function focusDetails(){
      (details.querySelector('.treeActive .treeField')||title).focus({preventScroll:true});
    }
    function switchTree(tab){
      if(state?.tab===tab)return;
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
          if(!dock.hidden&&state.tab==='classes')go(entry.name);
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
        row.scrollIntoView?.({block:'nearest'});
      }else list.removeAttribute('aria-activedescendant');
      if(dock.hidden){
        details.scrollTop=0;
        renderDetails(state);
      }else{
        state.detailTop??=0;
        const box=$('dockSummary');box.replaceChildren();
        if(!current)return;
        html(box,'strong',current.name);
        if(state.tab==='slots'){
          html(box,'small',(current.range||'Unspecified')+' · '+current.uses.length+(current.uses.length===1?' class use':' class uses'));
          button(box,'Slot details →',full,'jump');
        }else button(box,'Show in graph →',()=>go(current.name),'jump');
      }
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
      const focus=preferred();
      if(target||!$('results').hidden)$('search').focus({preventScroll:true});
      $('results').hidden=true;
      if(!dock.hidden&&state.tab===tab&&!target){full();return}
      undock();
      if(!dialog.open)dialog.showModal();
      if(target)navigate(target);
      else if(tab==='classes'&&model.classes.has(focus)&&lastFocus!==focus&&state?.current!==model.classes.get(focus)){
        navigate(model.classes.get(focus));
      }else if(state?.tab===tab&&state.detailTop!=null){
        full();
      }else switchTree(tab);
      lastFocus=focus;
      if(target)title.focus();else query.focus();
    }
    $('classesBtn').onclick=()=>show(null,'classes');
    $('slotsBtn').onclick=()=>show();
    $('closeSlots').onclick=()=>dialog.close();
    $('treeShowGraph').onclick=()=>{dialog.close();go(state.current.name)};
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
        if(state.tab==='classes')go(state.current.name);else full();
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
      if(Object.hasOwn(actions,event.key)){event.preventDefault();actions[event.key]()}
    };
    return {setGraph,show};
  }
  return {catalog};
})();
