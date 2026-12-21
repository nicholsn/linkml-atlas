// Extend a drawing in place. Retained boxes and routes are hard constraints,
// including the user's edits. Only an explicit layout command moves them.
function growLayout(view,s,prior,cache,viewport,currentRoute){
  const {dimensions,tag,byId}=AtlasGraph;
  const gap=Number(s.spacing), boxes=[], tracks=[], fixed=new Set(), routed=new Set();
  const nodes=view.nodes.map(n=>({...n,...dimensions(n,s)})), map=byId(nodes);
  const edges=view.edges.map(e=>({...e,tag:tag(e,s)}));
  const badge=e=>({x:e.lx,y:e.ly,w:e.tag.w,h:e.tag.h});
  function hits(a,b,pad=0){
    const x=a.x-b.x,y=a.y-b.y;
    if(Math.abs(x)>=(a.w+b.w)/2+pad||Math.abs(y)>=(a.h+b.h)/2+pad)return false;
    // For a diagonal, also test the segment normal. A near miss must not
    // force a cached member out of its original seat on branch undo.
    if(a.dx&&a.dy)return Math.abs(x*a.dy-y*a.dx)<(b.w/2+pad)*a.h+(b.h/2+pad)*a.w;
    return true;
  }
  const clear=(a,pad)=>!boxes.some(b=>hits(a,b,pad));
  function segments(points){
    return points.slice(1).map((p,i)=>{
      const q=points[i],dx=p.x-q.x,dy=p.y-q.y;
      return {x:(q.x+p.x)/2,y:(q.y+p.y)/2,w:Math.abs(dx),h:Math.abs(dy),dx,dy};
    });
  }
  function fix(n,pos){
    n.x=n.x0=pos.x;n.y=n.y0=pos.y;n.w=pos.w;n.h=pos.h;
    fixed.add(n.id);boxes.push(n);
  }
  function wire(e,path){
    e.points=path.points;e.lx=path.lx;e.ly=path.ly;
    boxes.push(badge(e));tracks.push(...segments(e.points));routed.add(e.id);
  }
  // Store absolute positions on collapse. Reuse them when reopening unless
  // the space has since been occupied or an endpoint has been dragged.
  cache.nodes??=new Map();cache.edges??=new Map();
  for(const n of prior.nodes)cache.nodes.set(n.id,{x:n.x,y:n.y,w:n.w,h:n.h});
  const ends=(e,index)=>[e.source,e.target].flatMap(id=>[index.get(id).x,index.get(id).y]);
  for(const e of prior.edges)cache.edges.set(e.id,{...currentRoute(e),ends:ends(e,prior.map)});
  const retained=byId(prior.edges);
  for(const n of nodes)if(prior.map.has(n.id))fix(n,prior.map.get(n.id));
  for(const e of edges)if(retained.has(e.id))wire(e,cache.edges.get(e.id));
  for(const n of nodes)if(!fixed.has(n.id)){
    const old=cache.nodes.get(n.id);
    if(old&&clear(old,1)&&!tracks.some(t=>hits(t,old,1)))fix(n,old);
  }
  // Keep existing group membership stable while exploring. New nodes join
  // on explicit rearrangement so no existing branch needs to move.
  cache.groups??=prior.groups;
  const groups=cache.groups&&AtlasNetwork.subset(cache.groups,new Map([...fixed].map(id=>[id,id])));
  if(groups)boxes.push(...AtlasNetwork.frames({groups,map,edges}).map(f=>f.header));
  for(const e of edges)if(!routed.has(e.id)&&fixed.has(e.source)&&fixed.has(e.target)){
    const path=cache.edges.get(e.id);
    if(path&&ends(e,map).every((v,i)=>v===path.ends[i])&&
       clear({x:path.lx,y:path.ly,...e.tag},1)&&
       !segments(path.points).some(t=>boxes.some(b=>b.id!==e.source&&b.id!==e.target&&hits(t,b))))
      wire(e,path);
  }

  // Score empty slots around the selected node. Prefer the direction of
  // the edge, empty space on screen and a short unobstructed connection.
  function seat(n,a,e,index,count){
    const sign=e.source===a.id?1:-1, down=s.direction==='DOWN';
    const dx=(a.w+n.w)/2+e.tag.w+gap+36,dy=(a.h+n.h)/2+e.tag.h+gap+22;
    const row=(n.h+Math.max(22,gap*.8)),col=(n.w+Math.max(24,gap*.8));
    const offset=index-(count-1)/2;
    let best=Infinity, place;
    function tryAt(x,y,cost){
      const b={x,y,w:n.w,h:n.h};
      if(cost>=best||!clear(b,14))return;
      if(tracks.some(t=>hits(t,b,5)))return;
      const overflow=Math.max(0,viewport.left-x+n.w/2,x+n.w/2-viewport.right)+
        Math.max(0,viewport.top-y+n.h/2,y+n.h/2-viewport.bottom);
      const corridor={x:(x+a.x)/2,y:(y+a.y)/2,w:Math.abs(x-a.x),h:Math.abs(y-a.y)};
      cost+=Math.min(520,overflow*3)+boxes.filter(t=>t!==a&&hits(t,corridor,2)).length*55;
      if(cost<best){best=cost;place=b}
    }
    for(let j=0;j<=Math.max(4,count+1);j++){
      for(const shift of j?[j,-j]:[0]){
        for(const side of [1,-1]){
          const penalty=side===1?0:155;
          tryAt(a.x+sign*side*dx,a.y+(offset+shift)*row,penalty+(down?105:0)+j*45);
          tryAt(a.x+(offset+shift)*col,a.y+sign*side*dy,penalty+(down?0:105)+j*45);
        }
      }
    }
    if(!place){
      const x=Math.max(...boxes.map(b=>b.x+b.w/2),...tracks.map(t=>t.x+t.w/2))+n.w/2+e.tag.w+gap+32;
      place={x,y:a.y,w:n.w,h:n.h};
    }
    fix(n,place);
  }

  // Try horizontal and vertical doglegs and outside lanes. Evaluate the
  // route and badge together so each new label has its own clear space.
  function connect(e){
    const a=map.get(e.source),b=map.get(e.target),{w,h}=e.tag;
    let result,best=Infinity;
    function consider(input){
      const points=input.filter((p,i)=>!i||p.x!==input[i-1].x||p.y!==input[i-1].y);
      const lines=segments(points);
      if(!lines.length)return;
      let cost=lines.length*10;
      for(const line of lines){
        cost+=line.w+line.h;
        if(cost>=best)return;
        for(const box of boxes){
          if(hits(line,box,-.01))cost+=box.id?100000:2200;
        }
        for(const t of tracks)if(hits(t,line,2))cost+=(!!line.w===!!t.w)?140:14;
      }
      if(cost>=best)return;
      for(const line of lines){
        const space=line.w?line.w-w:line.h-h;
        const label={x:line.x,y:line.y,w,h};
        const score=cost+(line.w?0:25)+Math.max(0,16-space)*2;
        if(score>=best||!clear(label,6)||tracks.some(t=>hits(t,label,3)))continue;
        best=score;result={points,lx:line.x,ly:line.y};
      }
    }
    // Swapping axes reuses the same search for both orientations.
    function search(vertical,detour){
      const p=(x,y)=>vertical?{x:y,y:x}:{x,y};
      const shape=n=>vertical?{x:n.y,y:n.x,w:n.h,h:n.w}:n;
      const u=shape(a),v=shape(b),d=v.x>=u.x?1:-1;
      if(detour){
        // A straight or three-segment route is blocked. Try leaving
        // each side of both endpoints and following a free horizontal
        // or vertical lane beside the intervening boxes.
        const lanes=new Set();
        for(const box of boxes)if(box.id){
          const k=shape(box);
          lanes.add(k.y-k.h/2-9);lanes.add(k.y+k.h/2+9);
        }
        const pad=(vertical?w:h)+30;
        lanes.add(Math.min(...lanes)-pad);lanes.add(Math.max(...lanes)+pad);
        for(const start of [-1,1])for(const end of [-1,1]){
          if(a===b&&start===end)continue;
          const x1=u.x+start*u.w/2,x2=v.x+end*v.w/2;
          const margin=detour===2?5:9;
          const x=x1+start*margin,z=x2+end*margin;
          for(const y of lanes)consider([p(x1,u.y),p(x,u.y),p(x,y),p(z,y),p(z,v.y),p(x2,v.y)]);
          if(detour===2){
            // Turn within the gap on the far side of a crowded node.
            const above=v.y+end*(v.h/2+6);
            for(const y of lanes){
              for(const back of [-1,1]){
                const far=v.x+back*(v.w/2+6);
                consider([p(x1,u.y),p(x,u.y),p(x,y),p(far,y),p(far,above),p(v.x,above),p(v.x,above-end*6)]);
              }
            }
          }
        }
        return;
      }
      const pad=(vertical?h:w)/2+22;
      const x1=u.x+d*u.w/2,x2=v.x-d*v.w/2;
      const left=Math.min(u.x-u.w/2,v.x-v.w/2),right=Math.max(u.x+u.w/2,v.x+v.w/2);
      const farLeft=Math.min(...boxes.map(n=>shape(n).x-shape(n).w/2),...tracks.map(n=>shape(n).x-shape(n).w/2));
      const farRight=Math.max(...boxes.map(n=>shape(n).x+shape(n).w/2),...tracks.map(n=>shape(n).x+shape(n).w/2));
      for(const shift of [0,-1,1]){
        const y1=u.y+shift*Math.min(14,u.h/2-10),y2=v.y+shift*Math.min(14,v.h/2-10);
        if((x2-x1)*d>=12){
          if(y1===y2)consider([p(x1,y1),p(x2,y2)]);
          else for(const x of [(x1+x2)/2,x1+18*d,x2-18*d])
            consider([p(x1,y1),p(x,y1),p(x,y2),p(x2,y2)]);
        }
        for(const x of [left-pad,right+pad,left-pad*2,right+pad*2,farLeft-pad,farRight+pad]){
          const side=x<left?-1:1;
          const from=y1===y2?y1-10:y1,to=y1===y2?y2+10:y2;
          consider([p(u.x+side*u.w/2,from),p(x,from),p(x,to),p(v.x+side*v.w/2,to)]);
        }
      }
    }
    for(const vertical of [false,true])search(vertical,false);
    if(best>=2200)for(const vertical of [false,true])search(vertical,1);
    if(best>=100000)for(const vertical of [false,true])search(vertical,2);
    wire(e,result);
  }
  function linkKnown(){
    for(const e of edges)if(!routed.has(e.id)&&fixed.has(e.source)&&fixed.has(e.target))connect(e);
  }
  linkKnown();
  while(fixed.size<nodes.length){
    const queue=new Map(),next=new Set();
    for(const e of edges){
      const [a,b]=fixed.has(e.source)?[e.source,e.target]:[e.target,e.source];
      if(!fixed.has(a)||fixed.has(b)||next.has(b))continue;
      if(!queue.has(a))queue.set(a,[]);
      next.add(b);queue.get(a).push({n:map.get(b),e});
    }
    if(!next.size){
      // Restoring an isolated component of an overview.
      const n=nodes.find(n=>!fixed.has(n.id));
      fix(n,{...n,x:Math.max(0,...boxes.map(b=>b.x+b.w/2))+n.w/2+gap,y:0});
    }
    for(const [id,entries] of queue)entries.forEach(({n,e},i)=>seat(n,map.get(id),e,i,entries.length));
    linkKnown();
  }
  return {nodes,edges,map,groups};
}
