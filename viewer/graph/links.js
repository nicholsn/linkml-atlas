// Public links address model items. Layout, history and saved drawings still
// use the original projection IDs, which can include array offsets.
const AtlasLinks=(()=>{
  const token=(keys,id)=>keys&&Object.hasOwn(keys,id)?keys[id]:null;
  // Build each reverse lookup once, even on large instance bundles. A null
  // entry means that no single item can be selected safely by this key.
  const indexes=new WeakMap();
  function byKey(keys,key){
    if(!keys)return null;
    if(!indexes.has(keys)){
      const index=new Map();
      for(const [id,value] of Object.entries(keys))index.set(value,index.has(value)?null:id);
      indexes.set(keys,index);
    }
    return indexes.get(keys).get(key)??null;
  }

  function fragment(g,s,view,node,edge){
    const p=new URLSearchParams();
    // A cropped file owns its anonymized IDs. Never reconstruct a link to the
    // source dataset, even if the excerpt includes expandable groups.
    if(g.subgraph){
      if(node)p.set('viewNode',node.id);else p.set('viewEdge',edge.id);
      return p;
    }
    if(s.mode!=='instances'){
      if(s.mode==='compare')p.set('versions','1');
      p.set('class',node?.id||edge.source);
      if(edge){
        p.set('edge',edge.id);
        if(s.expand||edge.definition)p.set('expand','1');
      }
      return p;
    }
    const keys=g.linkKeys;
    function address(name,id,index){
      const key=token(index,id);
      if(key&&byKey(index,key)!==id)return false;
      p.set(key?name+'Key':name,key||id);
      return true;
    }
    let record;
    if(node?.typeNode){
      record=view.edges.find(e=>e.hierarchy&&e.target===node.id)?.source;
      p.set('type','node');
    }else if(node)record=node.id;
    else if(edge.hierarchy){
      record=edge.source;
      p.set('type','edge');
    }else{
      record=s.anchor===edge.target?edge.target:edge.source;
      // Prefer the opposite endpoint when this one has no unique identity.
      const key=token(keys?.nodes,record);
      if(key&&byKey(keys.nodes,key)!==record)record=record===edge.source?edge.target:edge.source;
    }
    if(!record||!address('record',record,keys?.nodes))return null;
    if(edge&&!edge.hierarchy&&!address('edge',edge.id,keys?.edges))return null;
    return p;
  }

  function resolve(g,p){
    if(g.subgraph){
      const mode=g.subgraph.mode;
      const nodes=mode==='instances'?g.instances.nodes:g.classes;
      const edges=mode==='instances'?g.instances.edges:g.relationships;
      const node=nodes.find(n=>n.id===p.get('viewNode'));
      const edge=edges.find(e=>e.id===p.get('viewEdge'));
      if(!node&&!edge)return null;
      return {mode,anchor:node?.id||edge.source,selected:node?{node:node.id}:{edge:edge.id}};
    }
    const owner=p.get('class');
    const versions=p.get('versions')==='1'&&!!g.baseline;
    const hasClass=graph=>graph.classes.some(c=>c.id===owner);
    if(owner&&!p.has('field')&&(hasClass(g)||versions&&hasClass(g.baseline))){
      const edge=p.get('edge');
      return {mode:versions?'compare':'schema',anchor:owner,expand:p.get('expand')==='1',
        selected:edge?{edge}:{node:owner}};
    }
    const keys=g.linkKeys;
    const record=p.has('recordKey')?byKey(keys?.nodes,p.get('recordKey')):p.get('record');
    const node=g.instances.nodes.find(n=>n.id===record);
    if(!node)return null;
    const target={mode:'instances',anchor:record,selected:{node:record}};
    if(p.get('type')==='node'||p.get('type')==='edge'){
      target.types=true;
      let id='type:'+node.classId;
      while(g.instances.nodes.some(n=>n.id===id))id='@'+id;
      target.selected=p.get('type')==='node'?{node:id}:{edge:JSON.stringify(['type',record])};
      return target;
    }
    if(!p.has('edgeKey')&&!p.has('edge'))return target;
    const key=p.get('edgeKey')??token(keys?.legacy,p.get('edge'));
    const id=key===null?p.get('edge'):byKey(keys?.edges,key);
    const incident=e=>e.id===id&&(e.source===record||e.target===record);
    const edge=g.instances.edges.find(incident)||g.instances.inferred?.find(incident);
    // Never guess at another parallel relationship when a key no longer
    // matches, or when indistinguishable duplicates have been added.
    if(edge){
      target.selected={edge:edge.id};
      target.predicates=[edge.label];
      target.inferred=!!edge.inferred;
    }else target.missing=true;
    return target;
  }
  return {fragment,resolve};
})();
