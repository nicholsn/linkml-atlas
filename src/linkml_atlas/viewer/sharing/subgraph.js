// Sharing is a fresh projection of the drawing. Never copy raw records, the
// original schema, a comparison baseline, or the sender's exploration state.
const AtlasSubgraph=(()=>{
  const {short,project}=AtlasGraph;
  const status=v=>['added','removed','changed'].includes(v)?v:undefined;
  const fieldLabel=a=>(a.identifier?'# ':'')+a.name+(a.required?'*':'');
  // The renderer and the exporter use the same clipping rules. This also
  // ensures that a shortened badge cannot disclose the tail of a value.
  function nodeText(n){
    // Preserve distinguishing suffixes in long checklist and class names.
    if(!n.record)return {label:n.label.length>54?n.label.slice(0,26)+'…'+n.label.slice(-27):n.label};
    const names=(n.names||[short(n.label,31)]).map(name=>short(name,35));
    return {label:names.join(' '),names,subtitle:short(n.subtitle,32)};
  }
  function fieldText(n,a){
    if(a.more)return {more:a.more};
    const change=status(a.change),max=n.changes?Math.floor((n.w-24)/7.5):17;
    const name=short(fieldLabel(a),max-(change?2:0));
    if(!n.changes)return {name,range:short(a.range,12),change};
    return {name,change,delta:{before:short(a.delta.before||'—',max-'Before · '.length),
      after:short(a.delta.after||'—',max-'After · '.length)}};
  }
  function displayNode(n,id){
    const {label,names,subtitle}=nodeText(n);
    const lines=n.lines.map(a=>fieldText(n,a));
    const sharedShape={w:n.w,h:n.h,r:n.r,lines,names,subtitle,changes:n.changes,withoutType:n.withoutType,
      summary:n.summary||undefined,tone:n.summary?n.tone:undefined};
    return {id,label,sharedShape,record:!!n.record,rel:!!n.rel,external:!!n.external,
      unresolved:!!n.unresolved,concept:!!n.concept,abstract:!!n.abstract,mixin:!!n.mixin,
      typeNode:!!n.typeNode,classId:subtitle,change:status(n.change),fieldChange:!!n.fieldChange,
      attributes:lines.filter(a=>!a.more),properties:{}};
  }
  function displayEdge(e,id,nodeIds){
    const {top,sub,extra,w,h,counts,total}=e.tag;
    const label=!e.members&&top.startsWith(e.label)?e.label:top;
    return {id,source:nodeIds.get(e.source),target:nodeIds.get(e.target),label,
      aggregate:e.members||e.aggregate?true:undefined,
      record:!!e.record,qualified:!!e.qualified,hierarchy:!!e.hierarchy,
      inferred:!!e.inferred,change:status(e.change),properties:{},sharedTag:{top,sub,extra,w,h,counts,total}};
  }
  // Use precisely the text printed on the card in both the SVG and the
  // reviewed excerpt. The recipient cannot expand a summary into its sources.
  function summaryCard(f){
    const {id,x,y,w,h}=f.card;
    const max=Math.max(7,Math.floor((w-48)/(w>240?10:8)));
    const names=f.kind==='community'&&h>=72?f.label.split(/ · (.*)/s).slice(0,2):[f.label];
    const clipped=names.map(name=>short(name,max));
    const count=f.count+(f.count===1?' node':' nodes');
    const subtitle=w>=166?count+' · '+f.internal.length+' internal':count;
    return {id,x,y,x0:x,y0:y,w,h,names:clipped,label:clipped.join(' '),subtitle,
      r:0,lines:[],record:true,summary:true,tone:f.tone,withoutType:true};
  }
  function visible(placed,expandable){
    const retain=(g,i)=>!g.collapsed||expandable.has(i);
    if((!placed.groups||placed.groups.every(retain))&&
        placed.nodes.every(n=>n.x===n.x0&&n.y===n.y0))return placed;
    // Temporarily unfold the permitted groups to compute the boundary
    // links. Preserve their real, closed memberships in the opening view.
    const groups=placed.groups?.map((g,i)=>g.collapsed&&expandable.has(i)?{...g,collapsed:false}:g);
    const route=AtlasNetwork.routes(placed);
    const {nodes,edges,frames}=AtlasNetwork.fold({...placed,groups},route);
    // Freeze dragged attachment points too. Aggregates are already routed at
    // the final positions, so the shared file must not apply the drag twice.
    return {
      groups:placed.groups?.filter(retain),
      nodes:nodes.map(n=>n.groupIndex==null?{...n,x0:n.x,y0:n.y}:summaryCard(frames[n.groupIndex])),
      edges:edges.map(e=>e.members?e:{...e,...route(e)})
    };
  }
  // Keep temporary IDs stable across edits to the group selection. Only the
  // sender holds these maps. The final pass assigns new, consecutive IDs.
  function reviewKeys(placed){
    const nodes=new Map(),edges=new Map(),links=new Map();
    function key(map,prefix,id){
      if(!map.has(id))map.set(id,prefix+(map.size+1));
      return map.get(id);
    }
    const node=id=>key(nodes,'n',id),edge=id=>key(edges,'e',id);
    const choices=[];
    for(const f of AtlasNetwork.fold(placed).frames)if(f.collapsed){
      choices.push({id:f.index,label:f.label,summary:node(f.card.id),members:f.ids.map(node),
        internal:f.internal.length,caption:f.captionNode&&node(f.captionNode.id),kind:f.kind});
    }
    function link(e){
      const id=edge(e.id);
      links.set(id,(e.members||[e]).map(m=>({id:edge(m.id),from:node(m.source),to:node(m.target)})));
      return id;
    }
    return {node,link,choices,links};
  }
  function prepare(source,model,expandable=new Set(),review){
    const {s,selected,camera,branchFlow,branchNode}=model;
    // null is the final pass over an already reduced, reviewed drawing.
    const placed=expandable===null?model.placed:visible(model.placed,expandable);
    const records=s.mode==='instances';
    const nodeIds=new Map(placed.nodes.map((n,i)=>[n.id,review?review.node(n.id):'n'+(i+1)]));
    const edgeIds=new Map(placed.edges.map((e,i)=>[e.id,review?review.link(e):'e'+(i+1)]));
    const nodes=placed.nodes.map(n=>displayNode(n,nodeIds.get(n.id)));
    // A filtered-out parallel edge must stay out, even with both ends present.
    const edges=placed.edges.map(e=>displayEdge(e,edgeIds.get(e.id),nodeIds));
    const graph={
      schemaName:'Shared subgraph',schemaId:'urn:linkml-atlas:subgraph',
      subgraph:{mode:records?'instances':'schema',comparison:s.mode==='compare'||!!source.subgraph?.comparison},
      classes:records?[]:nodes,relationships:records?[]:edges,
      instances:{nodes:records?nodes:[],edges:records?edges:[]}
    };
    if(records&&source.instances.bundle)graph.instances.bundle='Shared subgraph';
    const anchor=nodeIds.get(s.anchor)||null,branches=new Map();
    for(const e of placed.edges){
      const flow=s.branches.get(e.id);
      if(flow==='in'||flow==='out')branches.set(edgeIds.get(e.id),flow);
      if(records&&e.hierarchy&&s.types)branches.set(edgeIds.get(e.id),'out');
    }
    const labels=new Set(edges.map(e=>e.label));
    const state={
      mode:graph.subgraph.mode,anchor,hops:anchor?s.hops:0,solo:!!s.solo,
      flow:s.flow,predicates:s.predicates?.filter(label=>labels.has(label))??null,
      direction:s.direction,spacing:s.spacing,branches,branchRoot:nodeIds.get(s.branchRoot)||null,
      attrs:true,values:true,types:false,expand:false,inferred:false,concepts:false
    };
    // Treat an unchanged path as an explicit branch selection. Only its
    // remapped endpoint may travel with the excerpt, never the original ID.
    if(s.pathEnd&&anchor&&nodeIds.has(s.pathEnd)&&!model.branchHistory?.length&&
       branches.size===s.branches.size&&edges.length===branches.size){
      state.pathEnd=nodeIds.get(s.pathEnd);
    }else if(s.pathEnd)state.solo=true;
    // Keep the starting filters when their traversal still covers the entire
    // drawing. An expanded role or a comparison may need the shared overview.
    const initial=project(graph,state);
    if(!anchor&&s.anchor||initial.nodes.length!==nodes.length||initial.edges.length!==edges.length){
      delete state.pathEnd;
      Object.assign(state,{anchor:null,hops:0,solo:false,flow:'both',predicates:null,branches:new Map(),branchRoot:null});
    }
    const drawing={
      groups:placed.groups&&AtlasNetwork.subset(placed.groups,nodeIds),
      nodes:placed.nodes.map(({id,x,y,x0,y0,w,h})=>({id:nodeIds.get(id),x,y,x0,y0,w,h})),
      edges:placed.edges.map(({id,points,lx,ly})=>({id:edgeIds.get(id),lx,ly,points:points.map(({x,y})=>({x,y}))}))
    };
    const pick=nodeIds.has(selected?.node)?{node:nodeIds.get(selected.node)}:
      edgeIds.has(selected?.edge)?{edge:edgeIds.get(selected.edge)}:null;
    const {x,y,k,w,h}=camera;
    return {graph,model:{s:state,placed:drawing,pan:{x,y,k},size:{w,h},selected:pick,
      branchFlow,branchNode:nodeIds.get(branchNode)||null,branchCache:{},branchHistory:[],pins:[]}};
  }
  return {prepare,reviewKeys,nodeText,fieldText,fieldLabel,summaryCard};
})();
