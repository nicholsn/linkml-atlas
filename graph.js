// Projection and geometry are independent of the browser's selection and gestures.
const AtlasGraph = (() => {
  const byId = entries => new Map(entries.map(x=>[x.id,x]));
  const value = v => typeof v === 'object' ? JSON.stringify(v) : String(v);
  const short = (s,max) => s.length > max ? s.slice(0,max-1)+'…' : s;
  const allClasses = g=>byId(g.classes);
  // HTML can store repeated induced attributes once. Reconstruct the same
  // graph as the generator's public JSON before computing view signatures.
  function unpack(g){
    if(g.attributeTable){
      for(const c of g.classes)c.attributes=c.attributes.map(i=>g.attributeTable[i]);
      delete g.attributeTable;
    }
    return g;
  }
  const engine = new ELK();
  const delta = (g,k,id)=>g.changes?.find(c=>c.kind===k && c.id===id)?.status;
  function union(a,b) {
    const rows = byId(a);
    for(const item of b) if(!rows.has(item.id)) rows.set(item.id,item);
    return [...rows.values()];
  }

  // A branch is local to one endpoint. Keep individual edge identities so a
  // partial group, inverse pair or parallel relationship can be edited safely.
  function branchGroups(view,id){
    const shown=new Set(view.edges.map(e=>e.id)), groups=[];
    for(const flow of ['out','in']){
      const byLabel=new Map();
      for(const e of view.allEdges){
        if((flow==='out'?e.source:e.target)!==id)continue;
        if(!byLabel.has(e.label))byLabel.set(e.label,{flow,label:e.label,edges:[],visible:0});
        const group=byLabel.get(e.label);
        group.edges.push(e);
        if(shown.has(e.id))group.visible++;
      }
      groups.push(...[...byLabel.values()].sort((a,b)=>a.label.localeCompare(b.label)));
    }
    return groups;
  }
  function toggleBranch(view,s,group){
    const show=group.visible<group.edges.length;
    const shown=new Set(view.edges.map(e=>e.id));
    const baseFlow=s.hops&&s.anchor&&s.flow||'both';
    if(!s.branches)s.branches=new Map();
    for(const e of group.edges){
      // Expanding a partial group must preserve the direction of the links
      // that were already visible through another branch.
      if(show&&shown.has(e.id))continue;
      const base=view.baseIds.has(e.id);
      if(!show&&base)s.branches.set(e.id,false);
      else if(show&&(!base||(baseFlow!=='both'&&baseFlow!==group.flow)))s.branches.set(e.id,group.flow);
      else s.branches.delete(e.id);
    }
  }

  // Traverse each manual edge from the end that expanded it. Shared leaves
  // stay reachable without pulling back their collapsed parents. Detached
  // cycles retain their edits for a later re-expansion.
  function branchProjection(nodes,edges,s,focused,baseIds){
    function neighbors(links,directions){
      const map=new Map(nodes.map(n=>[n.id,[]]));
      for(const e of links){
        const flow=directions?.get(e.id);
        if(flow!=='in')map.get(e.source).push(e.target);
        if(flow!=='out')map.get(e.target).push(e.source);
      }
      return map;
    }
    function visit(root,adjacent,dist){
      const queue=[root];
      dist.set(root,0);
      for(let i=0;i<queue.length;i++){
        const from=queue[i];
        for(const to of adjacent.get(from)){
          if(dist.has(to))continue;
          dist.set(to,dist.get(from)+1);
          queue.push(to);
        }
      }
    }
    const roots=[];
    if(focused)roots.push(s.anchor);
    else{
      // Preserve a root per original overview component, including isolates.
      const all=neighbors(edges), seen=new Map();
      for(const id of [s.branchRoot,...all.keys()]){
        if(!all.has(id)||seen.has(id))continue;
        roots.push(id);
        visit(id,all,seen);
      }
    }
    const directions=new Map(), baseFlow=focused&&s.flow||'both';
    for(const e of edges){
      const manual=s.branches.get(e.id);
      if(manual===false)continue;
      if(baseIds.has(e.id)){
        // The user may have reopened a base link from its far end.
        directions.set(e.id,manual&&manual!==baseFlow?'both':baseFlow);
      }else if(manual)directions.set(e.id,manual);
    }
    const enabled=edges.filter(e=>directions.has(e.id));
    const adjacent=neighbors(enabled,directions), dist=new Map(), depth=new Map();
    for(const id of roots)visit(id,adjacent,dist);
    const links=enabled.filter(e=>dist.has(e.source)&&dist.has(e.target));
    for(const e of links){
      const flow=directions.get(e.id),a=dist.get(e.source),b=dist.get(e.target);
      depth.set(e.id,1+(flow==='out'?a:flow==='in'?b:Math.min(a,b)));
    }
    return {visible:nodes.filter(n=>dist.has(n.id)),links,depth};
  }
  function project(g,s) {
    const compare = s.mode==='compare', records = s.mode==='instances';
    // Clustering preferences affect placement only. Never apply them to
    // traversal, save them as view state or pass them on to a shared graph.
    const communities=g.profile?.communities;
    const classes = compare ? union(g.classes,g.baseline.classes) : g.classes;
    const cls = byId(classes);
    const relations = compare ? union(g.relationships,g.baseline.relationships) : g.relationships;
    const binary = new Set(relations.filter(r=>r.kind==='relationship_class').map(r=>r.id));
    // A path may start on a neighbor of the one expanded relationship
    // class. Keep its two role edges available when re-rooting the path.
    const expanded = id=>s.expand || s.anchor===id || s.exposedClass===id;
    const nodes=[], edges=[];
    if(g.subgraph){
      // Shared drawings already contain their exact set of rendered links,
      // including type links and expanded roles. Never infer extra links.
      nodes.push(...(records?g.instances.nodes:g.classes));
      edges.push(...(records?g.instances.edges:g.relationships));
    }else if(records) {
      for(const n of g.instances.nodes) {
        if(s.concepts&&g.instances.bundle&&!n.concept&&!n.external&&!n.unresolved)continue;
        nodes.push({...n,record:true,rel:cls.get(n.classId)?.relationshipClass});
      }
      const links=s.inferred?g.instances.edges.concat(g.instances.inferred||[]):g.instances.edges;
      for(const e of links) {
        const def=relations.find(r=>r.id===e.relationshipId);
        edges.push({...e,record:true,qualified:def?.kind==='relationship_class',definition:def});
      }
    } else {
      for(const c of classes) {
        const changedOwner=compare && g.changes.some(item=>item.owner===c.id);
        if((c.container && c.id!==s.anchor&&!changedOwner) || (binary.has(c.id)&&!expanded(c.id)))continue;
        const change=compare ? delta(g,'class',c.id) : null;
        let attrs=c.attributes;
        if(compare) {
          const before=g.baseline.classes.find(b=>b.id===c.id);
          attrs=attrs.concat((before?.attributes||[]).filter(a=>!attrs.some(b=>b.name===a.name)));
        }
        const fields=attrs.filter(a=>(a.declared || (compare&&delta(g,'attribute',c.id+'.'+a.name))) && !cls.has(a.range) && !a.role)
          .map(a=>{
            const change=compare&&g.changes.find(d=>d.kind==='attribute'&&d.id===c.id+'.'+a.name);
            return {...a,change:change?.status,delta:change};
          });
        if(compare) fields.sort((a,b)=>Number(!!b.change)-Number(!!a.change));
        nodes.push({...c,rel:c.relationshipClass,fields,change,fieldChange:fields.some(a=>a.change)});
      }
      for(const n of nodes) {
        for(const [kind,target] of [['is a',n.isA],...n.mixins.map(x=>['mixin',x])]) {
          if(target)edges.push({id:JSON.stringify([kind,n.id,target]),source:n.id,target,label:kind,hierarchy:true});
        }
      }
      for(const r of relations) {
        const qualified=r.kind==='relationship_class';
        const base={...r,qualified,change:compare?delta(g,'relationship',r.id):null};
        if(qualified && expanded(r.id)) {
          const subject=r.subjectSlot;
          edges.push({...base,id:JSON.stringify([r.id,'source']),source:subject?r.id:r.source,target:subject?r.source:r.id,
            label:subject||r.ownerSlot||'owner',role:subject?'SUBJECT':'owner',properties:[],cardinality:'',definition:r});
          edges.push({...base,id:JSON.stringify([r.id,'target']),source:r.id,target:r.target,label:r.objectSlot||'object',
            role:'OBJECT',properties:[],cardinality:'',definition:r});
        } else edges.push(base);
      }
    }
    // Build the layer and its filter vocabulary before following any links.
    const index=byId(nodes);
    if(compare&&s.review){
      const item=g.changes.find(c=>c.kind===s.review.kind&&c.id===s.review.id);
      if(item){
        const changedLink=item.kind==='relationship';
        const subset=edges.filter(e=>changedLink ? e.id===item.id : e.source===item.owner||e.target===item.owner)
          .filter(e=>index.has(e.source)&&index.has(e.target));
        const keep=changedLink?subset:subset.filter(e=>e.hierarchy||e.change).slice(0,4);
        const nearby=keep.length||changedLink?keep:subset.slice(0,2);
        const ids=new Set([item.owner,...nearby.flatMap(e=>[e.source,e.target])]);
        return {nodes:nodes.filter(n=>ids.has(n.id)),edges:nearby,allNodes:nodes,allEdges:edges,cls,communities};
      }
    }
    const valid=edges.filter(e=>index.has(e.source)&&index.has(e.target));
    if(compare && s.changesOnly && g.changes.length){
      const ids=new Set(g.changes.map(item=>item.owner));
      for(const link of valid)if(link.change){ids.add(link.source);ids.add(link.target)}
      const changed=valid.filter(e=>e.change||(e.hierarchy&&ids.has(e.source)&&ids.has(e.target)));
      return {nodes:nodes.filter(n=>ids.has(n.id)),edges:changed,allNodes:nodes,allEdges:valid,cls,communities};
    }
    const focused=!!s.hops&&index.has(s.anchor);
    const flow=focused&&!compare?s.flow||'both':'both';
    const labels=focused&&!compare&&s.predicates!=null?new Set(s.predicates):null;
    const restricted=!!labels||flow!=='both';
    const dist=new Map(), followed=new Set();
    if(focused&&(s.solo||s.pathEnd)&&!compare){
      // Start with just the root, keeping the focus filters available for
      // when the user returns to the automatic neighborhood. Path queries
      // use their own temporary base so Node only does not leak into search.
      dist.set(s.anchor,0);
    }else if(focused){
      // Filter BEFORE the breadth-first search. A suppressed edge must never
      // provide a shortcut or make an otherwise unrelated branch reachable.
      const adjacent=new Map();
      function add(from,to,edge){
        if(!adjacent.has(from))adjacent.set(from,[]);
        adjacent.get(from).push({to,edge});
      }
      for(const e of valid){
        if(labels&&!labels.has(e.label))continue;
        if(flow!=='in')add(e.source,e.target,e);
        if(flow==='in'||(flow==='both'&&e.source!==e.target))add(e.target,e.source,e);
      }
      const queue=[s.anchor];
      dist.set(s.anchor,0);
      for(let i=0;i<queue.length;i++){
        const from=queue[i], depth=dist.get(from);
        if(depth>=s.hops)break;
        for(const {to,edge} of adjacent.get(from)||[]){
          // Keep parallel edges and alternate paths, but expand each node once.
          followed.add(edge);
          if(!dist.has(to)){dist.set(to,depth+1);queue.push(to)}
        }
      }
    }
    // Unrestricted schema views show both roles of an expanded relationship.
    // In a filtered view each role must itself match the traversal rules.
    const through=new Set();
    if(!records&&!restricted)for(const e of followed)if(e.definition)through.add(e.definition.id);
    let links=valid.filter(e=>!focused||followed.has(e)||through.has(e.definition?.id));
    const baseIds=new Set(links.map(e=>e.id)),branched=!compare&&!!s.branches?.size;
    let visible,branchDepth=new Map();
    if(branched){
      ({visible,links,depth:branchDepth}=branchProjection(nodes,valid,s,focused,baseIds));
    }else{
      const ends=new Set(links.flatMap(e=>[e.source,e.target]));
      visible=nodes.filter(n=>!dist.size || dist.has(n.id)||ends.has(n.id));
    }
    if(records && s.types && !g.subgraph) {
      const ids=new Set();
      for(const n of [...visible]) {
        let key='type:'+n.classId;
        while(index.has(key))key='@'+key;
        if(!ids.has(key)) {visible.push({...cls.get(n.classId),id:key,fields:[],typeNode:true,classId:n.classId});ids.add(key)}
        links.push({id:JSON.stringify(['type',n.id]),source:n.id,target:key,label:'instance of',hierarchy:true});
      }
    }
    return {nodes:visible,edges:links,allNodes:nodes,allEdges:valid,cls,dist,restricted,baseIds,branched,branchDepth,communities};
  }

  function dimensions(n,s) {
    if(n.sharedShape)return n.sharedShape;
    if(n.record) {
      const subtitle=n.external?'External reference':n.unresolved?'Unresolved reference':
        n.classId+(n.detail?' · '+n.detail:'');
      if(!['RIGHT','DOWN'].includes(s.direction)){
        let names=[n.label];
        if(n.label.length>20 && n.label.includes(' ')){
          // Break at the space nearest the middle, preserving the entire title.
          const breaks=[...n.label.matchAll(/ /g)].map(m=>m.index);
          const middle=n.label.length/2;
          const split=breaks.sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle))[0];
          names=[n.label.slice(0,split),n.label.slice(split+1)];
        }
        const w=Math.max(140,Math.min(254,Math.max(...names.map(line=>line.length*8),subtitle.length*6.35)+26));
        return {w,h:names.length>1?70:56,lines:[],r:0,subtitle,names};
      }
      const w=Math.max(148,Math.min(300,Math.max(n.label.length*8.5,subtitle.length*7)+34));
      return {w,h:68,lines:[],r:0,subtitle};
    }
    const fields=s.attrs && n.fields?.length ? n.fields.filter(a=>!s.changesOnly||a.change) : [];
    const edits=fields.filter(a=>a.change&&(!s.review||s.review.kind!=='attribute'||s.review.id===n.id+'.'+a.name));
    if(edits.length&&(s.changesOnly||s.review?.kind==='attribute')){
      const r=Math.max(53,Math.min(81,18+n.label.length*4.2));
      const lines=edits.slice(0,3);
      const longest=Math.max(...lines.flatMap(f=>[f.name.length,f.delta.before.length,f.delta.after.length]));
      const w=Math.max(192,Math.min(312,96+longest*7.5));
      return {w,h:2*r+25+lines.length*57+(edits.length>lines.length?20:0),r,lines,changes:edits.length};
    }
    const lines=fields.slice(0,3);
    if(fields.length>3)lines.push({more:fields.length-3});
    const r=Math.max(53,Math.min(81,18+Math.min(16,n.label.length)*4.2));
    const w=lines.length?Math.max(166,...lines.map(a=>a.more?0:Math.min(248,42+Math.min(16,a.name.length)*7+Math.min(12,a.range.length)*6.6))):r*2;
    return {w,h:r*2+(lines.length?25+lines.length*20:0),r,lines};
  }
  function tag(e,s) {
    if(e.sharedTag)return e.sharedTag;
    let top=e.label,sub='',extra='';
    if(e.hierarchy)return {top,sub,w:Math.max(47,top.length*7+16),h:23};
    if(e.record&&s.values) {
      const props=Object.entries(e.properties || {});
      props.sort(([a],[b])=>Number(b==='role')-Number(a==='role'));
      if(props.length)sub=props[0][0]+' · '+value(props[0][1]);
      if(props.length>1)extra=short(props[1][0]+' · '+value(props[1][1]),32);
      if(props.length>2)extra+='   +'+(props.length-2);
    } else if(!e.record) {
      if(e.cardinality)top+='  '+e.cardinality;
      if(e.qualified&&s.attrs)sub=(e.properties||[]).map(p=>p.name).join(' · ');
      if(e.role)sub=e.role.toLowerCase().replaceAll('_',' ');
    }
    top=short(top,30);sub=short(sub,40);
    if(e.record&&!['RIGHT','DOWN'].includes(s.direction)&&!sub)return {top,sub,extra,w:Math.max(56,top.length*7.6+20),h:26};
    return {top,sub,extra,w:Math.max(68,top.length*7.9+23,Math.max(sub.length,extra.length)*6.7+24),h:extra?65:sub?46:29};
  }

  // A single-hop record projection is a star, even with parallel or inverse
  // links. Place each neighbor once and allocate a track for every edge.
  function neighborhood(nodes,edges,map,s,gap){
    const focus=map.get(s.anchor);
    if(!focus||!edges.length||s.hops!==1||s.types)return;
    const groups=new Map();
    for(const e of edges){
      if((e.source===focus.id)===(e.target===focus.id))return;
      const id=e.source===focus.id?e.target:e.source;
      if(!groups.has(id))groups.set(id,{node:map.get(id),links:[]});
      groups.get(id).links.push(e);
    }
    if(groups.size!==nodes.length-1)return;
    const rowGap=Math.ceil(gap*.55);
    const columns=[{rows:[],height:0,sign:-1},{rows:[],height:0,sign:1}];
    const rows=[...groups.values()];
    for(const row of rows){
      row.h=row.links.reduce((t,e)=>t+e.tag.h+6,-6);
      row.node.h=Math.max(row.node.h,row.h+12);
    }
    const add=(col,row)=>{col.rows.push(row);col.height+=row.node.h+rowGap};
    // Bundle views can separate connected documents from the owning
    // document's nested records. Keep siblings such as table fields together.
    const children=rows.filter(r=>!r.node.concept&&!r.node.external&&r.links[0].source===focus.id);
    if(focus.concept&&children.length>=2&&children.length<rows.length){
      const peers=rows.filter(r=>!children.includes(r));
      const midpoint=Math.ceil(rows.length/2);
      const frequency=new Map();
      for(const r of children)frequency.set(r.node.classId,(frequency.get(r.node.classId)||0)+1);
      const ordered=children.slice().sort((a,b)=>frequency.get(a.node.classId)-frequency.get(b.node.classId));
      for(const [i,r] of [...peers,...ordered].entries())add(columns[i<midpoint?0:1],r);
    }else{
      // Otherwise balance heights and prefer incoming links on the left.
      rows.sort((a,b)=>b.node.h-a.node.h);
      for(const row of rows){
        const prefer=row.links[0].source===focus.id?1:0;
        const col=columns[prefer].height<=columns[1-prefer].height+rowGap?columns[prefer]:columns[1-prefer];
        add(col,row);
      }
    }
    const tracks=col=>col.rows.flatMap(row=>row.links);
    focus.h=Math.max(focus.h,...columns.map(col=>tracks(col).length*11+16));
    focus.x=focus.x0=focus.y=focus.y0=0;
    for(const col of columns){
      const links=tracks(col), count=links.length;
      if(!count)continue;
      const labelWidth=Math.max(...links.map(e=>e.tag.w));
      const sign=col.sign, start=focus.w/2;
      const elbow=start+18+Math.ceil(count/2)*7;
      const label=elbow+gap*.5+labelWidth/2;
      const end=label+labelWidth/2+gap*.5+8;
      let y=-(col.height-rowGap)/2,index=0;
      for(const {node,links,h} of col.rows){
        node.x=node.x0=sign*(end+node.w/2);
        node.y=node.y0=y+node.h/2;
        y+=node.h+rowGap;
        let port=node.y-h/2;
        for(const e of links){
          const targetY=port+e.tag.h/2;
          const focusY=(index-(count-1)/2)*Math.min(15,(focus.h-18)/Math.max(1,count-1));
          const bend=sign*(start+18+Math.min(index,count-index-1)*7);
          e.points=[{x:sign*start,y:focusY},{x:bend,y:focusY},{x:bend,y:targetY},{x:sign*end,y:targetY}];
          if(e.target===focus.id)e.points.reverse();
          e.lx=sign*label;e.ly=targetY;
          port+=e.tag.h+6;index++;
        }
      }
    }
    return {nodes,edges,map};
  }

  // ELK stacks the badges of nested self-loops outside their turns. Widen
  // outer loops past the inner badges, retaining both original node ports.
  function separateLoops(edges){
    const bundles=new Map();
    for(const e of edges){
      if(e.source!==e.target||e.points.length!==4)continue;
      const [a,b]=e.points;
      const u=a.x===b.x?'x':'y',v=u==='x'?'y':'x',sign=Math.sign(b[v]-a[v]);
      const key=JSON.stringify([e.source,u,sign]);
      if(!bundles.has(key))bundles.set(key,[]);
      bundles.get(key).push({e,u,v,sign,d:Math.abs(b[v]-a[v])});
    }
    for(const loops of bundles.values()){
      if(loops.length<2)continue;
      let left=Infinity,right=-Infinity;
      for(const [i,{e,u,v,sign}] of loops.sort((a,b)=>a.d-b.d).entries()){
        const [a,b,c,z]=e.points;
        if(a[v]!==z[v]||b[v]!==c[v]||a[u]!==b[u]||z[u]!==c[u])continue;
        const side=p=>p[u]<((a[u]+z[u])/2)?Math.min(left-5,p[u]):Math.max(right+5,p[u]);
        if(i&&(side(a)!==a[u]||side(z)!==z[u])){
          const end=a[v]+sign*(6+18*(loops.length-i)/loops.length);
          const leg=p=>[{[u]:p[u],[v]:end},{[u]:side(p),[v]:end},{[u]:side(p),[v]:b[v]}];
          e.points=[a,...leg(a),...leg(z).reverse(),z];
        }
        const mid=u==='x'?e.lx:e.ly,r=(u==='x'?e.tag.w:e.tag.h)/2;
        left=Math.min(left,mid-r,b[u],c[u]);right=Math.max(right,mid+r,b[u],c[u]);
        if(i){left-=5;right+=5}
      }
    }
  }

  // Use only generated IDs at the ELK boundary. Domain IDs can contain punctuation.
  async function layout(view,s) {
    const nodes=view.nodes.map((n,i)=>({...n,...dimensions(n,s),key:'n'+i}));
    const map=byId(nodes);
    const edges=view.edges.map((e,i)=>({...e,key:'e'+i,tag:tag(e,s)}));
    const gap=Number(s.spacing);
    if(!['AUTO','RIGHT','DOWN'].includes(s.direction))return AtlasNetwork.layout({nodes,edges,map},s,view.communities);
    const auto=s.direction==='AUTO'&&s.mode==='instances';
    if(auto){
      const star=neighborhood(nodes,edges,map,s,gap);
      if(star)return star;
    }
    const graph={id:'root',layoutOptions:{
      'elk.algorithm':'layered','elk.direction':auto?'RIGHT':s.direction,'elk.edgeRouting':'ORTHOGONAL',
      'elk.spacing.nodeNode':String(gap),'elk.layered.spacing.nodeNodeBetweenLayers':String(gap+14),
      'elk.spacing.edgeNode':'21','elk.spacing.nodeSelfLoop':'46','elk.spacing.edgeEdge':'17','elk.layered.spacing.edgeEdgeBetweenLayers':'22',
      'elk.layered.spacing.edgeNodeBetweenLayers':'24','elk.edgeLabels.inline':'true',
      'elk.randomSeed':'37','elk.separateConnectedComponents':'true','elk.layered.mergeEdges':'false',
      'elk.aspectRatio':s.changesOnly?'1.4':'1.6'
    },children:nodes.map(n=>({id:n.key,width:n.w,height:n.h})),
      edges:edges.map(e=>{
        // Place the superclass first but keep the arrow pointing toward it.
        const a=map.get(e.source).key,b=map.get(e.target).key;
        return {id:e.key,sources:[e.hierarchy?b:a],targets:[e.hierarchy?a:b],
          labels:[{id:'l'+e.key,text:e.tag.top,width:e.tag.w,height:e.tag.h,layoutOptions:{'elk.edgeLabels.placement':'CENTER','elk.edgeLabels.inline':'true'}}]};
      })};
    if(!nodes.length)return {nodes,edges,map};
    const result=await engine.layout(graph);
    const children=byId(result.children),routes=byId(result.edges);
    for(const n of nodes){
      const p=children.get(n.key);
      n.x=n.x0=p.x+n.w/2;n.y=n.y0=p.y+n.h/2;
    }
    for(const e of edges){
      const route=routes.get(e.key),sec=route.sections?.[0];
      if(!sec)throw Error('Missing route for '+e.label);
      e.points=[sec.startPoint,...(sec.bendPoints||[]),sec.endPoint];
      if(e.hierarchy)e.points.reverse();
      const l=route.labels[0];
      e.lx=l.x+e.tag.w/2;e.ly=l.y+e.tag.h/2;
    }
    separateLoops(edges);
    return {nodes,edges,map};
  }
  function rawRoute(placed,e){
    const a=placed.map.get(e.source),b=placed.map.get(e.target);
    const dx=a.x-a.x0,dy=a.y-a.y0,tx=b.x-b.x0,ty=b.y-b.y0;
    const points=e.points.map((p,i)=>{
      const t=i/(e.points.length-1);
      return {x:p.x+dx*(1-t)+tx*t,y:p.y+dy*(1-t)+ty*t};
    });
    let lx=e.lx+(dx+tx)/2,ly=e.ly+(dy+ty)/2;
    if(dx||dy||tx||ty){
      // Reproject the label into the corresponding segment of the moved route.
      let best=Infinity;
      for(let j=0;j<e.points.length-1;j++){
        const p=e.points[j],q=e.points[j+1],u=q.x-p.x,v=q.y-p.y;
        const f=Math.max(0,Math.min(1,((e.lx-p.x)*u+(e.ly-p.y)*v)/(u*u+v*v||1)));
        const d=Math.hypot(e.lx-p.x-u*f,e.ly-p.y-v*f);
        if(d<best){best=d;const k=(j+f)/(e.points.length-1);lx=e.lx+dx*(1-k)+tx*k;ly=e.ly+dy*(1-k)+ty*k}
      }
    }
    return {points,lx,ly};
  }
  return {project,branchGroups,toggleBranch,layout,dimensions,tag,short,byId,value,allClasses,rawRoute,unpack};
})();
