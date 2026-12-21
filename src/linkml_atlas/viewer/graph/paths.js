// The active layer already excludes unavailable classes, records and inferred
// links. Search its edges before neighborhood clipping or manual branch edits.
const AtlasPaths=(()=>{
  function shortest(edges,source,target,flow,predicates){
    const allowed=predicates&&new Set(predicates),adjacent=new Map();
    function add(from,to,edge,flow){
      if(!adjacent.has(from))adjacent.set(from,[]);
      adjacent.get(from).push({from,to,edge,flow});
    }
    // Preserve graph order to break ties. Keep the exact edge and the end
    // used for traversal so a reverse step never reverses an authored arrow.
    for(const e of edges){
      if(e.source===e.target||allowed&&!allowed.has(e.label))continue;
      if(flow!=='in')add(e.source,e.target,e,'out');
      if(flow!=='out')add(e.target,e.source,e,'in');
    }
    const queue=[source],prev=new Map([[source,null]]);
    for(let i=0;i<queue.length&&!prev.has(target);i++){
      for(const step of adjacent.get(queue[i])||[]){
        if(prev.has(step.to))continue;
        prev.set(step.to,step);queue.push(step.to);
      }
    }
    if(!prev.has(target))return null;
    // Let the reader choose an alternate link between consecutive nodes.
    // Every option has already passed the direction and predicate filters.
    const route=[];
    for(let id=target;id!==source;){
      const {from}=prev.get(id);
      route.push(adjacent.get(from).filter(step=>step.to===id));
      id=from;
    }
    return route.reverse();
  }

  const key=text=>String(text??'').toLowerCase().replace(/[\s_-]+/g,'');
  const directions={both:'Both',out:'Outgoing',in:'Incoming'};
  function create({html,button,apply}){
    const dialog=html(document.body,'dialog');
    dialog.id='pathDialog';dialog.setAttribute('aria-labelledby','pathHeading');
    dialog.setAttribute('aria-describedby','pathScope');
    const top=html(dialog,'div',null,'pathBar');
    html(top,'h2','Find path').id='pathHeading';
    const exit=()=>dialog.close();
    button(top,'×',exit).setAttribute('aria-label','Close path finder');
    const scope=html(dialog,'p');scope.id='pathScope';
    const endpoints=html(dialog,'div',null,'pathEnds');
    let nodes,entries,edges,predicates,flow,active,options,cursor,steps;

    function endpoint(id,title){
      const box=html(endpoints,'div');
      html(box,'label',title).htmlFor=id;
      const input=html(box,'input');
      input.type='search';input.id=id;input.autocomplete='off';
      input.setAttribute('role','combobox');
      input.setAttribute('aria-autocomplete','list');
      input.setAttribute('aria-controls','pathOptions');
      input.setAttribute('aria-expanded','false');
      const detail=html(box,'small');detail.id=id+'Detail';
      input.setAttribute('aria-describedby',detail.id);
      const field={input,detail};
      function set(node){
        field.node=node;
        input.value=node?.label||'';
        input.title=node?.detail||'';
        detail.textContent=node?.detail||'';
      }
      field.set=set;
      input.onfocus=()=>input.select();
      input.onclick=()=>showOptions(field);
      input.oninput=()=>{
        field.node=null;detail.textContent='';input.title='';
        showOptions(field);
      };
      input.onkeydown=event=>{
        if(event.isComposing)return;
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          event.preventDefault();
          if(active!==field)showOptions(field);
          else highlight(cursor+(event.key==='ArrowDown'?1:-1));
        }else if(active===field&&event.key==='Enter'){
          event.preventDefault();
          if(options[cursor])choose(options[cursor]);
        }else if(active===field&&event.key==='Escape'){
          event.preventDefault();hideOptions();preview();
        }else if(event.key==='Enter'&&steps?.length){
          event.preventDefault();submit.click();
        }
      };
      input.onblur=()=>{
        if(active!==field)return;
        const exact=options.filter(n=>key(n.label)===key(input.value));
        if(!field.node&&exact.length===1)set(exact[0]);
        hideOptions();preview();
      };
      return field;
    }
    const start=endpoint('pathFrom','From');
    const swap=button(endpoints,'⇄',()=>{
      const a=start.node;
      start.set(end.node);end.set(a);preview();
    });
    swap.id='pathSwap';swap.title='Swap start and destination';
    swap.setAttribute('aria-label',swap.title);
    const end=endpoint('pathTo','To');

    const list=html(dialog,'div');list.id='pathOptions';list.hidden=true;
    list.setAttribute('role','listbox');
    const filter=html(dialog,'div',null,'pathBar');
    html(filter,'strong','Follow arrows');
    const direction=html(filter,'div',null,'segment');
    direction.setAttribute('role','group');direction.setAttribute('aria-label','Path direction');
    for(const [value,label] of Object.entries(directions)){
      button(direction,label,()=>{flow=value;preview()}).dataset.pathFlow=value;
    }
    const rules=html(dialog,'p');rules.id='pathRules';
    const status=html(dialog,'div');status.id='pathStatus';status.setAttribute('role','status');
    const hops=html(dialog,'ol');hops.id='pathSteps';hops.setAttribute('aria-label','Path preview');
    const actions=html(dialog,'div',null,'pathActions');
    button(actions,'Cancel',exit);
    const submit=button(actions,'Show path',()=>{
      if(!steps?.length)return;
      const result={source:start.node.id,target:end.node.id,flow,
        steps:steps.map(({edge,flow})=>({id:edge.id,flow}))};
      exit();apply(result);
    },'primary');
    submit.id='showPath';

    function hideOptions(){
      if(!active)return;
      active.input.setAttribute('aria-expanded','false');
      active.input.removeAttribute('aria-activedescendant');
      list.hidden=true;list.replaceChildren();active=null;options=[];
    }
    function highlight(index){
      if(index<0||index>=options.length)return;
      list.children[cursor]?.setAttribute('aria-selected','false');
      const row=list.children[index];cursor=index;
      row.setAttribute('aria-selected','true');
      active.input.setAttribute('aria-activedescendant',row.id);
      row.scrollIntoView?.({block:'nearest'});
    }
    function choose(node){
      const field=active;
      field.set(node);hideOptions();preview();
      if(!end.node)end.input.focus();
      else if(!start.node)start.input.focus();
      else field.input.focus();
    }
    function showOptions(field){
      hideOptions();active=field;
      const q=field.node?'':key(field.input.value);
      const score=n=>n.name===q?0:n.name.startsWith(q)?1:n.name.includes(q)?2:3;
      options=q?entries.filter(n=>n.search.includes(q)).sort((a,b)=>score(a)-score(b)):entries;
      const rows=document.createDocumentFragment();
      for(const [i,n] of options.entries()){
        const row=html(rows,'div',n.label);row.id='pathOption'+i;
        row.setAttribute('role','option');row.setAttribute('aria-selected','false');
        if(n.detail)html(row,'small',n.detail);
        // Keep the combobox focused while choosing a mouse suggestion.
        row.onmousedown=event=>event.preventDefault();
        row.onclick=()=>choose(n);
      }
      list.replaceChildren(rows);list.hidden=!options.length;
      list.setAttribute('aria-label',field===start?'Start nodes':'Destinations');
      field.input.setAttribute('aria-expanded',!list.hidden);
      cursor=-1;highlight(Math.max(0,options.indexOf(field.node)));
      preview();
    }
    function linkName({edge,flow}){
      const tag=edge.sharedTag;
      const values=tag?[tag.sub,tag.extra]:Object.entries(edge.record?edge.properties||{}:{})
        .map(([k,v])=>k+' '+(typeof v==='object'?JSON.stringify(v):v));
      const slot=edge.kind==='slot'&&edge.subjectSlot!==edge.label?edge.subjectSlot:'';
      return (flow==='out'?'→ ':'← ')+[tag?.top||edge.label,slot,edge.inferred?'inferred':'',...values]
        .filter(Boolean).join(' · ');
    }
    function preview(){
      for(const b of direction.children)b.setAttribute('aria-pressed',b.dataset.pathFlow===flow);
      steps=null;submit.disabled=true;swap.disabled=!start.node||!end.node;
      hops.replaceChildren();hops.hidden=true;
      const message=text=>{status.textContent=text};
      if(active){
        if(!options.length)return message('No matching nodes in this layer. Try a different name.');
        return message(options.length+(options.length===1?' match':' matches')+' · Choose a node or press Enter.');
      }
      if(entries.length<2)return message('This layer needs at least two nodes to find a path.');
      if(predicates?.length===0)return message('No relationships selected. Choose at least one in Focus filters.');
      if(!start.node||!end.node)return message('Choose a '+(!start.node?'start':'destination')+' to preview the shortest path.');
      const a=start.node.id,b=end.node.id;
      if(a===b)return message('These are the same node. Choose a different destination.');
      const route=shortest(edges,a,b,flow,predicates);
      if(!route){
        if(flow!=='both'&&shortest(edges,a,b,'both',predicates)){
          return message('No '+directions[flow].toLowerCase()+' path. Choose Both to follow arrows in either direction.');
        }
        if(predicates&&shortest(edges,a,b,flow,null)){
          return message('No path with the selected relationships. Broaden the selection in Focus filters.');
        }
        return message('No path between these nodes with the current layer and filters.');
      }
      steps=route.map(choices=>choices[0]);submit.disabled=false;hops.hidden=false;
      message('Shortest path · '+steps.length+(steps.length===1?' hop':' hops'));
      for(const [i,choices] of route.entries()){
        const {from,to}=choices[0];
        const line=html(hops,'li');
        html(line,'span',nodes.get(from).label);
        if(choices.length===1)html(line,'strong',linkName(choices[0]));
        else{
          const select=html(line,'select');
          select.setAttribute('aria-label','Relationship for hop '+(i+1));
          choices.forEach((step,j)=>html(select,'option',(j+1)+' · '+linkName(step)).value=j);
          select.onchange=()=>{steps[i]=choices[select.selectedIndex];select.title=linkName(steps[i])};
          select.title=linkName(choices[0]);
        }
        html(line,'span',nodes.get(to).label);
      }
    }
    function open(view,s,fromId){
      edges=view.allEdges;predicates=s.predicates;flow=s.flow||'both';
      const counts=new Map();
      for(const n of view.allNodes)counts.set(n.label,1+(counts.get(n.label)||0));
      entries=view.allNodes.map((n,i)=>{
        const label=n.label||('Node '+(i+1)),shared=!!n.sharedShape;
        const type=n.classId||(n.mixin?'Mixin':n.rel?'Relationship class':n.record?'Record':'Class');
        const detail=[type,n.detail,counts.get(n.label)>1?(shared?'Item '+(i+1):n.id):''].filter(Boolean).join(' · ');
        const name=key(label),search=[name,key(detail),shared?'':key(n.id)].join(' ');
        return {id:n.id,label,name,detail,search};
      }).sort((a,b)=>a.label.localeCompare(b.label));
      nodes=new Map(entries.map(n=>[n.id,n]));
      const shared=view.allNodes.some(n=>n.sharedShape);
      scope.textContent='Search all '+entries.length+' nodes in '+(shared?'this shared file':'the current layer')+
        ', beyond the current hop limit.';
      const names=predicates?.join(' · ');
      rules.textContent=predicates===null?'All relationships':('Focus filters · '+(names||'None'));
      rules.title=rules.textContent;
      start.input.placeholder=end.input.placeholder=s.mode==='instances'?'Find a record':'Find a class';
      hideOptions();start.set(nodes.get(fromId));end.set(null);preview();
      dialog.showModal();
      (start.node?end:start).input.focus();
    }
    return {open};
  }
  return {create,shortest};
})();
