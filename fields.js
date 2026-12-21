// Show the effective definition on a particular class. Grouping by spelling
// keeps a field with hundreds of inherited uses to one search result.
const AtlasFields=(()=>{
  const compact=value=>String(value??'').toLowerCase().replace(/[\s_-]+/g,'');
  function create({$,html,button,focus,canIsolate,isolate}){
    const fields=new Map(),enums=new Map();
    let uses=[],matches=[],chosen;
    const dialog=html(document.body,'dialog');dialog.id='fieldDialog';
    dialog.setAttribute('aria-labelledby','fieldTitle');
    const top=html(dialog,'div',null,'line');
    const title=html(top,'h2');title.id='fieldTitle';
    const close=button(top,'×',()=>dialog.close());close.id='closeField';
    close.setAttribute('aria-label','Close field details');
    const picker=html(dialog,'section');picker.id='fieldPicker';
    const count=html(picker,'strong');count.id='fieldCount';count.setAttribute('role','status');
    const query=html(picker,'input',null,'listFilter');query.id='fieldSearch';
    query.type='search';query.placeholder='Filter by class or range';query.autocomplete='off';
    query.setAttribute('aria-label',query.placeholder);query.setAttribute('aria-controls','fieldList');
    const list=html(picker,'div');list.id='fieldList';list.tabIndex=0;
    list.setAttribute('role','listbox');list.setAttribute('aria-label','Classes with this field name');
    const details=html(dialog,'section');details.id='fieldDetails';
    const head=html(details,'div',null,'line');
    const owner=html(head,'h3');owner.id='fieldOwner';owner.tabIndex=-1;
    const jump=button(head,'Focus class',()=>{
      if(!chosen)return;
      dialog.close();focus(chosen.c.id,chosen.a.name);
    },'primary');jump.id='focusField';
    const only=button(head,'Show only this link',()=>{
      if(!chosen||only.hidden)return;
      dialog.close();isolate(chosen.c.id,chosen.a.name);
    },'jump');only.id='isolateField';
    const info=html(details,'div');info.id='fieldInformation';

    function setGraph(g){
      if(dialog.open)dialog.close();
      list.replaceChildren();info.replaceChildren();
      title.textContent=owner.textContent=query.value=count.textContent='';
      uses=[];matches=[];chosen=null;fields.clear();enums.clear();
      if(!g||g.subgraph)return;
      for(const e of g.enums||[])enums.set(e.name,e);
      for(const c of g.classes||[]){
        const ids=[compact(c.id),compact(c.label)];
        for(const a of c.attributes||[]){
          if(!fields.has(a.name))fields.set(a.name,{entries:[],variants:new Map()});
          const {entries,variants}=fields.get(a.name);
          // Packed schemas share identical induced fields across classes.
          // Match their metadata once, even when there are many owners.
          if(!variants.has(a)){
            const aliases=[a.name,a.label,a.uri];
            for(const m of a.mappings||[])aliases.push(m,m.split(' · ').at(-1));
            variants.set(a,{keys:aliases.map(compact).filter(Boolean),range:compact(a.range)});
          }
          entries.push({c,a,ids,variant:variants.get(a)});
        }
      }
    }
    function search(q,preferredId){
      const key=compact(q),hits=[];
      if(!key)return hits;
      const dot=key.lastIndexOf('.'),prefix=key.slice(0,dot),suffix=key.slice(dot+1);
      for(const [name,{entries,variants}] of fields){
        let best=0,choice=0,owner;
        for(const v of variants.values()){
          const {keys,range}=v;
          v.score=keys.includes(key)?6:range===key?5:keys.some(k=>k.startsWith(key))?3:
            keys.some(k=>k.includes(key))?2:range.includes(key)?1:0;
        }
        for(const {c,a,ids,variant} of entries){
          let score=variant.score;
          if(dot>0&&ids.includes(prefix)){
            if(variant.keys.includes(suffix))score=7;
            else if(variant.keys.some(k=>k.includes(suffix)))score=Math.max(score,4);
          }
          if(!score)continue;
          const priority=c.id===preferredId?2:a.declared?1:0;
          if(score>best||score===best&&priority>choice){
            best=score;choice=priority;owner=c.id;
          }
        }
        if(owner)hits.push({name,owner,count:entries.length,exact:best>=5,best,choice});
      }
      return hits.sort((a,b)=>b.best-a.best||b.choice-a.choice||a.name.localeCompare(b.name))
        .map(({name,owner,count,exact})=>({name,owner,count,exact}));
    }

    function renderEnum(info,e){
      const values=e.values||[];
      const heading=html(info,'h4','Permissible values','section-title');
      html(heading,'span',String(values.length));
      html(info,'strong',e.name);
      if(e.description)html(info,'p',e.description);
      if(e.dynamic)html(info,'p','Only explicit values are shown. Other rules can change this set.','fieldNote');
      else if(!values.length)html(info,'p','No values are explicitly listed.','fieldNote');
      if(!values.length)return;
      const filter=values.length>10?html(info,'input',null,'listFilter'):null;
      const items=html(info,'ul',null,'fieldValues');
      function draw(){
        const key=compact(filter?.value);
        const found=key?values.filter(v=>[v.text,v.meaning,v.description].some(x=>compact(x).includes(key))):values;
        heading.lastChild.textContent=key?found.length+' of '+values.length:String(values.length);
        const fragment=document.createDocumentFragment();
        for(const v of found){
          const item=html(fragment,'li');
          html(item,'strong',v.text);
          if(v.meaning)html(item,'code',v.meaning).title='Meaning';
          if(v.description)html(item,'p',v.description);
        }
        if(!found.length)html(fragment,'li','No matching values.');
        items.replaceChildren(fragment);
      }
      if(filter){
        filter.type='search';filter.placeholder='Filter values or meanings';
        filter.setAttribute('aria-label',filter.placeholder);filter.oninput=draw;
        heading.lastChild.setAttribute('role','status');
      }
      draw();
    }
    function render({c,a}){
      title.textContent=a.name;
      if(a.label&&a.label!==a.name)html(title,'small',a.label);
      owner.textContent=c.label||c.id;
      only.hidden=!canIsolate?.(c.id,a.name);
      if(c.label&&c.id!==c.label)html(owner,'small',c.id);
      info.replaceChildren();details.scrollTop=0;
      const source=html(info,'div',null,'fieldSource');
      if(a.declared)source.textContent='Declared on this class';
      else{
        source.textContent='Inherited from ';
        const origin=uses.find(u=>u.c.id===a.declaredOn);
        if(!origin)html(source,'strong',a.declaredOn);
        else button(source,a.declaredOn,()=>{
          query.value='';filter(origin);owner.focus();
        },'jump');
      }
      const facts=html(info,'dl',null,'fieldFacts');
      function fact(key,value){
        const item=html(facts,'div');
        html(item,'dt',key);html(item,'dd',value);
      }
      fact('Effective range',a.range);
      fact('Cardinality',a.cardinality);
      fact('Presence',a.required?'Required':a.recommended?'Recommended':'Optional');
      if(a.description)html(info,'p',a.description);
      const rows=html(info,'dl',null,'fieldMetadata');
      function row(key,value){
        if(value==null||value==='')return;
        html(rows,'dt',key);
        html(html(rows,'dd'),'code',String(value));
      }
      const flags=[a.identifier&&'Identifier',a.key&&'Key',a.inlined&&'Inlined',
        a.designatesType&&'Type designator',a.role].filter(Boolean);
      row('Role',flags.join(' · '));row('Slot URI',a.uri);row('Pattern',a.pattern);
      row('Minimum value',a.minimumValue);row('Maximum value',a.maximumValue);
      for(const example of a.examples||[])row('Example',example);
      for(const mapping of a.mappings||[])row('Mapping',mapping);
      const alternatives=a.rangeExpression?.any_of||a.rangeExpression?.exactly_one_of||[];
      for(const name of new Set([a.range,...alternatives.map(x=>x.range)])){
        if(enums.has(name))renderEnum(info,enums.get(name));
      }
    }
    function select(use){
      chosen?.row.setAttribute('aria-selected','false');
      chosen=use;
      details.hidden=!use;
      if(!use){list.removeAttribute('aria-activedescendant');return}
      use.row.setAttribute('aria-selected','true');
      list.setAttribute('aria-activedescendant',use.row.id);
      use.row.scrollIntoView?.({block:'nearest'});
      render(use);
    }
    function filter(preferred){
      const key=compact(query.value);
      matches=key?uses.filter(u=>u.keys.some(k=>k.includes(key))):uses;
      const number=key?matches.length+' of '+uses.length:uses.length;
      count.textContent=number+(uses.length===1?' class':' classes')+' with this field name';
      list.replaceChildren(...matches.map(u=>u.row));
      if(!matches.length)html(list,'p','No matching classes. Try another name or range.');
      const exact=key&&matches.find(u=>compact(u.c.id)===key);
      select(exact||(matches.includes(preferred)?preferred:matches[0]));
    }
    function show(ownerId,name,owners){
      const entries=fields.get(name)?.entries.filter(e=>!owners||owners.has(e.c.id));
      if(!entries?.length)return false;
      const first=entries.find(e=>e.c.id===ownerId);
      if(!first)return false;
      const rank=e=>e===first?0:e.a.declared?1:2;
      const sorted=[...entries].sort((a,b)=>rank(a)-rank(b)||a.c.id.localeCompare(b.c.id));
      uses=sorted.map(({c,a},i)=>{
        const row=document.createElement('div');row.id='fieldUse'+i;row.dataset.owner=c.id;
        row.setAttribute('role','option');row.setAttribute('aria-selected','false');
        html(row,'strong',c.id);
        const status=a.declared?'Declared':'Inherited';
        html(row,'small',status+' · '+a.range+' ['+a.cardinality+']');
        const use={c,a,row,keys:[c.id,c.label,a.range,status].map(compact)};
        row.onclick=()=>{list.focus({preventScroll:true});select(use)};
        return use;
      });
      const results=$('results');
      if(results){
        if(!results.hidden)$('search')?.focus({preventScroll:true});
        results.hidden=true;
      }
      query.value='';filter(uses[0]);
      if(!dialog.open)dialog.showModal();
      list.scrollTop=0;owner.focus({preventScroll:true});
      return true;
    }
    query.oninput=()=>filter(chosen);
    query.onkeydown=event=>{
      if(!chosen)return;
      if(event.key==='ArrowDown'){event.preventDefault();list.focus()}
      if(event.key==='Enter'){event.preventDefault();owner.focus()}
    };
    list.onkeydown=event=>{
      if(!chosen)return;
      const i=matches.indexOf(chosen),last=matches.length-1;
      const move={ArrowDown:Math.min(i+1,last),ArrowUp:Math.max(i-1,0),Home:0,End:last};
      if(Object.hasOwn(move,event.key)){event.preventDefault();select(matches[move[event.key]])}
      if(event.key==='Enter'||event.key===' '){event.preventDefault();owner.focus()}
    };
    return {setGraph,show,search,renderEnum};
  }
  return {create};
})();
