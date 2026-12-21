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
    const use=(owner,name)=>classes.get(owner)?.uses.find(u=>u.a.name===name);
    return {classes,slots,slot,enums,kind,use};
  }

  // Match definitions, never display labels or the spelling of an edge ID.
  // A record can use a field inherited from the schema relationship's source.
  function connections(graph,model){
    const {classes,use}=model;
    function field(owner,name){
      const entry=use(owner,name)?.declaration;
      return entry&&{entry,owner};
    }
    function match(node,edge,source){
      if(node||edge?.hierarchy){
        const n=node||source;
        const entry=classes.get(n?.classId||n?.id);
        return entry&&{entry};
      }
      if(!edge)return;
      const def=edge.definition||edge;
      if(def.kind==='slot'){
        const base=field(def.source,def.subjectSlot);
        const local=source?.classId&&field(source.classId,def.subjectSlot);
        return local&&local.entry===base?.entry?local:base;
      }
      if(def.kind!=='relationship_class')return;
      if(!edge.record&&edge.role==='OBJECT')return field(def.id,def.objectSlot);
      if(!edge.record&&edge.role==='SUBJECT')return field(def.id,def.subjectSlot);
      if(def.ownerSlot)return field(def.source,def.ownerSlot);
      const entry=classes.get(def.id);
      return entry&&{entry};
    }
    function targets(entry,{view,mode,expand}){
      const nodes=new Map(view.nodes.map(n=>[n.id,n]));
      const isClass=entry.map===classes;
      const targets=[];
      if(isClass){
        for(const n of view.nodes){
          if((n.classId||n.id)===entry.name)targets.push({node:n.id,label:n.label||n.id,visible:true});
        }
        if(targets.length)return targets;
      }
      function addEdge(e,visible){
        if(e.hierarchy)return;
        const from=visible&&nodes.get(e.source);
        const to=visible&&nodes.get(e.target);
        const link=match(null,e,from);
        if(link?.entry!==entry)return;
        const endpoints=[from?.label||e.source,to?.label||e.target];
        // A role or other edge value helps distinguish parallel credits
        // even when both endpoints and the relationship name are identical.
        const value=e.record&&Object.values(e.properties||{}).find(v=>
          (typeof v==='string'&&v.length&&v.length<=60)||typeof v==='number');
        const label=value!=null&&e.record?value+' · '+endpoints.join(' → '):endpoints.join(' → '+e.label+' → ');
        targets.push({edge:e.id,owner:link.owner,label,visible,relation:e});
      }
      for(const e of view.edges)addEdge(e,true);
      if(targets.length)return targets;
      if(isClass)return [{node:entry.name,label:entry.name}];
      if(!entry.uses.length)return [];
      // A filtered-out reference may be elsewhere in the schema. A role
      // slot requires expanding its relationship class to show the link.
      for(const def of graph.relationships){
        if(def.kind==='slot')addEdge(def,false);
        else if(def.kind==='relationship_class'){
          if(def.ownerSlot===entry.name&&!expand)addEdge(def,false);
          else for(const role of AtlasGraph.roleEdges(def))addEdge(role,false);
        }
      }
      if(targets.length)return targets;
      // Scalar fields and collection roots have no independent edge.
      for(const {c} of entry.uses){
        targets.push({node:c.name,owner:c.name,field:entry.name,label:c.name,
          visible:mode!=='instances'&&nodes.has(c.name)});
      }
      const visible=targets.filter(t=>t.visible);
      return visible.length?visible:targets;
    }
    return {field,match,targets};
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
  return {index,filter,ancestors,compact,connections};
})();
