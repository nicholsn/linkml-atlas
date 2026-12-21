// A declaration and a field on a class are different things. Index the uses
// once, on demand, without adding synthetic vertices to the network.
const AtlasHierarchy=(()=>{
  const compact=value=>String(value??'').toLowerCase().replace(/[\s_-]+/g,'');
  const compare=(a,b)=>a.name.localeCompare(b.name)||String(a.owner||'').localeCompare(b.owner||'');
  function index(graph){
    const {locals={},localOwners={},anyClasses=[],types=[]}=graph.hierarchy||{};
    // Minimal schemas can use the default string range without importing types.
    const any=new Set(anyClasses),scalars=new Set([...types,'string','integer','boolean','float','double',
      'decimal','date','time','datetime','date_or_datetime','uri','uriorcurie','curie','ncname','nodeidentifier',
      'objectidentifier','jsonpointer','jsonpath','sparqlpath']);
    const enums=new Map(graph.enums.map(e=>[e.name,e]));
    const classes=new Map(),slots=new Map();
    const slotKey=(name,owner=null)=>JSON.stringify([owner,name]);
    const slot=(name,owner)=>slots.get(slotKey(name,owner));
    function kind(range,expression){
      if(expression)return 'literal';
      if(any.has(range))return 'other';
      if(classes.has(range))return 'object';
      if(enums.has(range))return 'enum';
      return scalars.has(range)?'literal':'other';
    }
    let serial=0;
    function add(map,key,data,owner){
      const name=data.id||data.name;
      const entry={name,data,owner,map,key,id:'modelItem'+serial++,children:[],mixins:[],users:[],members:[],uses:[]};
      entry.names=[name,data.label,owner&&owner+'.'+name,data.uri].filter(Boolean).map(compact);
      entry.words=[...entry.names,...[owner,data.domain,data.effectiveDomain,data.range,data.effectiveRange,
        data.slotGroup,...(data.mappings||[])].filter(Boolean).map(compact)];
      map.set(key,entry);
      return entry;
    }
    for(const c of graph.classes)add(classes,c.id,c);
    for(const s of graph.slotVocabulary||[])add(slots,slotKey(s.name),s);
    for(const [owner,fields] of Object.entries(locals)){
      for(const a of Object.values(fields))add(slots,slotKey(a.name,owner),a,owner);
    }
    for(const c of classes.values()){
      const local=Object.hasOwn(localOwners,c.name)?localOwners[c.name]:{};
      for(const a of c.data.attributes){
        const owner=Object.hasOwn(local,a.name)?local[a.name]:null;
        const declaration=slot(a.name,owner);
        const use={c,a,declaration};
        c.uses.push(use);
        declaration?.uses.push(use);
      }
    }
    for(const entry of slots.values()){
      const data=entry.data;
      entry.range=data.effectiveRange||data.range;
      entry.kind=kind(entry.range,data.rangeExpression);
    }
    // The tree represents is_a only. Multiple mixins are navigable in the
    // detail pane and never treated as extra parents or duplicate rows.
    for(const map of [classes,slots]){
      for(const entry of [...map.values()].sort(compare)){
        const lookup=name=>map===classes?map.get(name):slot(name,entry.owner)||slot(name);
        const parent=lookup(entry.data.isA);
        if(parent&&parent!==entry&&!ancestors(parent).includes(entry)){
          entry.parent=parent;
          parent.children.push(entry);
        }
        for(const name of entry.data.mixins||[]){
          const mixin=lookup(name);
          if(mixin){entry.mixins.push(mixin);mixin.users.push(entry)}
        }
        if(map===slots&&entry.data.slotGroup){
          const group=lookup(entry.data.slotGroup);
          if(group&&group!==entry){entry.group=group;group.members.push(entry)}
        }
      }
    }
    return {classes,slots,slot,enums,kind};
  }
  function ancestors(item){
    const path=[];
    for(let next=item.parent;next;next=next.parent)path.push(next);
    return path.reverse();
  }
  // Filter declarations, then retain the paths to every hit. A literal or
  // object filter can have ancestors of a different kind.
  function filter(map,state){
    const key=compact(state.query);
    const matches=[],included=new Set(),parents=new Set();
    let best,score=0;
    for(const entry of map.values()){
      if(state.scope==='local'&&!entry.owner||state.scope==='unbound'&&!entry.data.unbound)continue;
      if(state.range&&entry.kind!==state.range)continue;
      if(key&&!entry.words.some(s=>s.includes(key)))continue;
      matches.push(entry);included.add(entry);
      for(const parent of ancestors(entry)){included.add(parent);parents.add(parent)}
      const rank=entry.names.includes(key)?(entry.owner?4:5):entry.names.some(s=>s.startsWith(key))?3:1;
      if(rank>score){best=entry;score=rank}
    }
    const roots=[...included].filter(e=>!e.parent).sort(compare);
    return {roots,included,parents,hits:new Set(matches),first:key?best:matches.includes(roots[0])?roots[0]:matches[0]};
  }
  return {index,filter,ancestors,compact};
})();
