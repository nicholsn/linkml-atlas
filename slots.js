// Global declarations are independent of induced class attributes. Keep
// them out of the graph traversal, layouts and shared subgraph exports.
const AtlasSlots=(()=>{
  function catalog({$,html,button,go,showUses,preferred}){
    const opener=$('slotsBtn'),dialog=$('slotsDialog'),query=$('slotSearch'),list=$('slotList');
    const info=$('slotInformation'),title=$('slotTitle'),back=$('slotBack');
    const unbound=$('slotUnbound'),all=$('slotAll');
    const slots=new Map(),history=[],owners=new Map();
    const compact=text=>String(text??'').toLowerCase().replace(/[\s_-]+/g,'');
    let classes,entries=[],matches=[],current,onlyUnbound;

    function setGraph(graph){
      if(dialog.open)dialog.close();
      list.replaceChildren();info.replaceChildren();title.textContent='';
      slots.clear();history.length=0;current=null;matches=[];
      classes=new Set(graph.classes.map(c=>c.id));
      const declarations=graph.subgraph?[]:graph.slotVocabulary||[];
      owners.clear();
      if(declarations.length)for(const c of graph.classes)for(const a of c.attributes){
        if(!owners.has(a.name))owners.set(a.name,[]);
        owners.get(a.name).push(c.id);
      }
      opener.hidden=!declarations.length;
      entries=declarations.map((slot,i)=>{
        const entry={slot,id:'slotOption'+i,children:[],users:[],
          text:[slot.name,slot.label,slot.domain,slot.range].map(compact).join(' ')};
        slots.set(slot.name,entry);
        return entry;
      }).sort((a,b)=>a.slot.name.localeCompare(b.slot.name));
      for(const {slot} of entries){
        slots.get(slot.isA)?.children.push(slot.name);
        for(const name of slot.mixins||[])slots.get(name)?.users.push(slot.name);
      }
      const n=entries.filter(e=>e.slot.unbound).length;
      unbound.querySelector('span').textContent=n;
      unbound.disabled=!n;onlyUnbound=!!n;
      all.querySelector('span').textContent=entries.length;
      opener.title='Browse global slot declarations and their hierarchy';
      query.value='';
    }

    function endpoint(parent,label,name){
      const box=html(parent,'div');
      html(box,'small',label);
      if(classes.has(name)){
        const link=button(box,name,()=>{dialog.close();go(name)},'jump');
        link.title='Focus class '+name;
      }else html(box,'span',name||'Unspecified');
    }
    function relation(label,names){
      if(!names.length)return;
      const section=html(info,'section');
      html(section,'h4',label,'section-title');
      for(const name of names){
        const target=slots.get(name);
        if(!target){html(section,'span',name);continue}
        button(section,name,()=>{
          history.push({entry:current,query:query.value,onlyUnbound});
          if(!matches.includes(target)){
            query.value='';
            if(!target.slot.unbound)onlyUnbound=false;
          }
          filter(target);title.focus();
        },'jump');
      }
    }
    function choose(entry){
      current?.row.setAttribute('aria-selected','false');
      current=entry;
      info.replaceChildren();$('slotDetails').scrollTop=0;
      back.hidden=!history.length;
      if(!entry){
        list.removeAttribute('aria-activedescendant');
        $('slotStatus').textContent='';
        title.textContent='No matching slots';
        html(info,'p','Try a shorter search or switch to All slots.');
        return;
      }
      const {slot,row,id,children,users}=entry;
      row.setAttribute('aria-selected','true');
      list.setAttribute('aria-activedescendant',id);
      row.scrollIntoView?.({block:'nearest'});
      $('slotStatus').textContent=slot.unbound?'Unbound slot':'Class slot';
      title.textContent=slot.label||slot.name;
      if(title.textContent!==slot.name)html(info,'code',slot.name);
      if(slot.unbound)html(info,'p','No class in this schema uses this slot, even through inheritance.','slotNote');
      if(slot.description)html(info,'p',slot.description);
      const ends=html(info,'div',null,'slotEnds');
      endpoint(ends,'Declared domain',slot.domain);
      endpoint(ends,'Declared range',slot.range);
      const uses=owners.get(slot.name);
      if(uses?.length){
        button(info,'View field on '+uses.length+(uses.length===1?' class':' classes'),()=>{
          const active=preferred();
          dialog.close();showUses(slot.name,uses.includes(active)?active:uses[0]);
        },'jump').id='slotUses';
      }
      relation('Parent slot',slot.isA?[slot.isA]:[]);
      relation('Mixins',slot.mixins||[]);
      relation('Child slots',children);
      relation('Used as a mixin by',users);
    }
    function filter(preferred){
      const q=query.value.trim().toLowerCase(),key=compact(q);
      unbound.setAttribute('aria-pressed',onlyUnbound);
      all.setAttribute('aria-pressed',!onlyUnbound);
      matches=entries.filter(e=>(!onlyUnbound||e.slot.unbound)&&e.text.includes(key));
      const fragment=document.createDocumentFragment();
      for(const e of matches){
        if(!e.row){
          e.row=html(fragment,'div',e.slot.name);
          e.row.id=e.id;e.row.setAttribute('role','option');e.row.setAttribute('aria-selected','false');
          if(e.slot.label&&e.slot.label!==e.slot.name)html(e.row,'small',e.slot.label);
          e.row.onclick=()=>{list.focus();choose(e)};
        }else fragment.append(e.row);
      }
      list.replaceChildren(fragment);
      $('slotMatches').textContent=matches.length+(matches.length===1?' result':' results');
      choose(matches.includes(preferred)?preferred:matches.find(e=>e.slot.name.toLowerCase()===q)||
        matches.find(e=>compact(e.slot.name)===key)||matches[0]);
    }
    function show(slot){
      if(!entries.length)return;
      const target=slots.get(typeof slot==='string'?slot:slot?.name);
      if(target){
        history.length=0;query.value='';onlyUnbound=!!target.slot.unbound;
      }
      $('results').hidden=true;
      if(!dialog.open){
        // The main search result that launched us is hidden now. Return
        // focus to its search field when the native dialog closes.
        if(target)$('search').focus({preventScroll:true});
        dialog.showModal();
      }
      filter(target||current);
      if(target)title.focus();else query.focus();
    }
    opener.onclick=()=>show();
    $('closeSlots').onclick=()=>dialog.close();
    back.onclick=()=>{
      const previous=history.pop();
      onlyUnbound=previous.onlyUnbound;query.value=previous.query;
      filter(previous.entry);title.focus();
    };
    query.oninput=()=>{history.length=0;filter()};
    for(const toggle of [unbound,all])toggle.onclick=()=>{
      onlyUnbound=toggle===unbound;history.length=0;filter(current);
    };
    query.onkeydown=event=>{
      if(!current)return;
      if(event.key==='ArrowDown'){event.preventDefault();list.focus()}
      if(event.key==='Enter'){event.preventDefault();title.focus()}
    };
    list.onkeydown=event=>{
      if(!current)return;
      const i=matches.indexOf(current),last=matches.length-1;
      const move={ArrowDown:Math.min(i+1,last),ArrowUp:Math.max(i-1,0),Home:0,End:last};
      if(Object.hasOwn(move,event.key)){event.preventDefault();choose(matches[move[event.key]])}
      if(event.key==='Enter'||event.key===' '){event.preventDefault();title.focus()}
    };
    return {setGraph,show};
  }
  return {catalog};
})();
