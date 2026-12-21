// Network layouts run on the same projected nodes and edges as the layered
// views. Cytoscape supplies positions and cluster membership only.
const AtlasNetwork=(()=>{
  const modes={
    FCOSE:['Connected neighborhoods','fCoSE starts with spectral placement, then pulls linked nodes together.'],
    COSE:['Spread connections','Classic CoSE balances springs and repulsion across the visible network.'],
    RADIAL:['Connection hubs','Concentric rings put nodes with the most visible links near the center.'],
    TYPES:['Group by type','Group records by LinkML class and schema classes by their visible parent or role.'],
    COMMUNITIES:['Community clusters','Markov clustering groups nodes that are densely connected.']
  };
  const kinds=['types','classes','mixins','relations','subtypes','community','isolates','containers'];
  const overlaps=(a,b,x=0,y=x)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+x&&Math.abs(a.y-b.y)<(a.h+b.h)/2+y;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const bounds=nodes=>{
    const left=Math.min(...nodes.map(n=>n.x-n.w/2)),right=Math.max(...nodes.map(n=>n.x+n.w/2));
    const top=Math.min(...nodes.map(n=>n.y-n.h/2)),bottom=Math.max(...nodes.map(n=>n.y+n.h/2));
    return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top};
  };

  // Fix collisions between measured rectangles, including non-square record
  // labels and whole group frames. The final pass cannot move earlier seats.
  function separate(nodes,gx,gy){
    for(let pass=0;pass<65;pass++){
      let changed=false;
      for(let i=1;i<nodes.length;i++)for(let j=0;j<i;j++){
        const a=nodes[i],b=nodes[j],dx=a.x-b.x,dy=a.y-b.y;
        const x=(a.w+b.w)/2+gx-Math.abs(dx),y=(a.h+b.h)/2+gy-Math.abs(dy);
        if(x<=0||y<=0)continue;
        changed=true;
        const horizontal=x<y*1.35;
        const axis=horizontal?'x':'y',shift=(Math.sign(horizontal?dx:dy)||1)*((horizontal?x:y)/2+.2);
        a[axis]+=shift;b[axis]-=shift;
      }
      if(!changed)return;
    }
    const fixed=[];
    for(const a of nodes){
      while(true){
        const b=fixed.find(b=>overlaps(a,b,gx-.5,gy-.5));
        if(!b)break;
        a.y=b.y+(a.h+b.h)/2+gy;
      }
      fixed.push(a);
    }
  }
  function grid(nodes,gx,gy){
    if(!nodes.length)return;
    const w=Math.max(...nodes.map(n=>n.w))+gx,h=Math.max(...nodes.map(n=>n.h))+gy;
    const cols=Math.max(1,Math.round(Math.sqrt(nodes.length*h*1.5/w)));
    nodes.forEach((n,i)=>{
      const row=Math.floor(i/cols),count=Math.min(cols,nodes.length-row*cols);
      n.x=(i%cols-(count-1)/2)*w;n.y=row*h;
    });
  }
  function force(nodes,edges,mode,gap,frames=false){
    if(!nodes.length)return;
    if(nodes.length===1){nodes[0].x=nodes[0].y=0;return}
    if(!edges.some(e=>e.source!==e.target)){grid(nodes,58+gap,34+gap);return}
    const positions=AtlasForce.place(nodes,edges,mode,gap);
    nodes.forEach((n,i)=>{
      n.x=positions[i].x;n.y=positions[i].y;
      if(!Number.isFinite(n.x+n.y))throw Error('Invalid network position');
    });
    const span=bounds(nodes);
    if(span.h>span.w*1.12)for(const n of nodes)[n.x,n.y]=[n.y,-n.x];
    // Leave more space for wide labels and use a landscape canvas. Scale
    // centers before separation so card sizes and spacing remain constraints.
    if(span.w<span.h*1.75)for(const n of nodes){
      n.x*=1.2;n.y*=frames ? .70 : .78;
    }
    separate(nodes,gap+(frames?78:87),gap+(frames?36:42));
  }

  function radial(nodes,edges,gap){
    const adj=new Map(nodes.map(n=>[n.id,[]]));
    for(const {source:a,target:b} of edges){
      adj.get(a).push(b);
      if(a!==b)adj.get(b).push(a);
    }
    const degree=n=>adj.get(n.id).length;
    const sorted=nodes.slice().sort((a,b)=>degree(b)-degree(a));
    const band=Math.max(1,Math.ceil(degree(sorted[0])/5)),seated=[],angle=new Map();
    let radius=0;
    for(let i=0;i<sorted.length;){
      const level=degree(sorted[i]),ring=[];
      // Split the long tail of larger networks into finer degree bands.
      const width=nodes.length>18?Math.min(band,Math.max(1,Math.ceil(level/3))):band;
      while(i<sorted.length&&level-degree(sorted[i])<width)ring.push(sorted[i++]);
      // Keep neighbors of an inner hub in the same angular sector.
      const sector=n=>adj.get(n.id).map(id=>angle.get(id)).find(v=>v!=null)??7;
      ring.sort((a,b)=>sector(a)-sector(b));
      if(!seated.length&&ring.length===1){
        ring[0].x=ring[0].y=0;seated.push(...ring);continue;
      }
      radius+=85+gap;
      const start=seated.length>1?Math.PI/ring.length:0;
      for(let j=0;j<ring.length;j++)angle.set(ring[j].id,start+2*Math.PI*j/ring.length);
      const place=()=>{
        for(const n of ring){
          const a=angle.get(n.id);
          n.x=radius*2*Math.cos(a);n.y=radius*Math.sin(a);
        }
        return ring.every((n,j)=>!seated.some(b=>overlaps(n,b,32+gap,16+gap))&&
          !ring.some((b,k)=>k<j&&overlaps(n,b,32+gap,16+gap)));
      };
      while(!place())radius+=Math.max(8,radius*.04);
      seated.push(...ring);
    }
  }

  const type=n=>n.record&&!n.withoutType?(n.subtitle||'').split(' · ')[0]:'';
  const parents=edges=>new Map(edges.filter(e=>e.hierarchy&&e.label==='is a').map(e=>[e.source,e.target]));
  function types(nodes,edges){
    const parent=parents(edges),groups=new Map();
    for(const n of nodes){
      const kind=n.record?'types':n.rel?'relations':n.mixin?'mixins':parent.has(n.id)?'subtypes':'classes';
      const key=JSON.stringify([kind,n.record?type(n):parent.get(n.id)]);
      if(!groups.has(key))groups.set(key,{kind,ids:[]});
      groups.get(key).ids.push(n.id);
    }
    return [...groups.values()];
  }
  function communities(nodes,edges,options={}){
    const groups=[],singles=[],containers=[],classes=[],ids=new Set();
    const separate=new Set(options.containers);
    for(const n of nodes){
      if(n.typeNode)classes.push(n.id);
      else if(n.record&&separate.has(n.classId))containers.push(n.id);
      else ids.add(n.id);
    }
    const skip=new Set(options.ignore);
    const links=edges.filter(e=>!skip.has(e.label)&&ids.has(e.source)&&ids.has(e.target)&&e.source!==e.target);
    const candidates=nodes.filter(n=>ids.has(n.id));
    const raw=links.length?AtlasForce.communities(candidates,links):[];
    // Finite MCL can return overlapping clusters. Smaller sets claim their
    // members first. Unassigned nodes remain in the picture.
    for(const cluster of raw.sort((a,b)=>a.length-b.length)){
      const members=cluster.filter(id=>ids.delete(id));
      if(members.length>1)groups.push({kind:'community',ids:members});
      else singles.push(...members);
    }
    singles.push(...ids);
    if(singles.length)groups.push({kind:'isolates',ids:singles});
    if(containers.length)groups.push({kind:'containers',ids:containers});
    if(classes.length)groups.push({kind:'classes',ids:classes});
    return groups;
  }

  // Store only memberships, never a source label. A reviewed excerpt derives
  // every caption from the retained display values, including after masking.
  function subset(groups,index){
    return groups?.map(({kind,ids,collapsed,ordinal,tone})=>({kind,ordinal,tone,ids:ids.filter(id=>index.has(id)).map(id=>index.get(id)),
      ...(collapsed===true?{collapsed:true}:{})}))
      .filter(group=>group.ids.length);
  }
  function frame(members){
    const b=bounds(members);
    return {x:b.x,y:b.y-13,w:Math.max(152,b.w+36),h:b.h+62};
  }
  function frames(drawing){
    if(!drawing.groups)return [];
    const parent=parents(drawing.edges);
    let community=0;
    return drawing.groups.map(({kind,ids,ordinal,tone},i)=>{
      const members=ids.map(id=>drawing.map.get(id));
      const labels={isolates:'Unclustered',containers:'Containers',classes:'Classes',mixins:'Mixins',relations:'Relationships'};
      let label=labels[kind],captionNode;
      if(kind==='community'){
        // Name the community after its most connected retained member.
        const degree=new Map(ids.map(id=>[id,0]));
        for(const {source:a,target:b} of drawing.edges)if(degree.has(a)&&degree.has(b)){
          degree.set(a,degree.get(a)+1);degree.set(b,degree.get(b)+1);
        }
        captionNode=members.reduce((a,b)=>degree.get(a.id)>=degree.get(b.id)?a:b);
        community=ordinal??community+1;
        label='Community '+community+' · '+captionNode.label;
      }
      if(kind==='types'||kind==='subtypes'){
        const names=members.map(n=>kind==='types'?type(n):drawing.map.get(parent.get(n.id))?.label);
        if(names[0]&&names.every(name=>name===names[0])){
          captionNode=kind==='types'?members[0]:drawing.map.get(parent.get(ids[0]));
          label=names[0]+(kind==='types'?'':' subtypes');
        }else label='Group '+(i+1);
      }
      const box=frame(members);
      const w=Math.min(box.w-14,kind==='community'?365:220);
      const header={x:box.x-box.w/2+7+w/2,y:box.y-box.h/2+16,w,h:24};
      return {...box,label,header,captionNode,kind,tone:tone??i%4,count:ids.length};
    });
  }
  function grouped(drawing,mode,gap,options){
    const {nodes,edges,map}=drawing;
    const candidates=nodes.filter(n=>!n.summary);
    const groups=mode==='TYPES'?types(candidates,edges):communities(candidates,edges,options);
    const owner=new Map();
    let community=0;
    const blocks=groups.map((group,i)=>{
      // Keep titles and frame colors stable when another group is omitted
      // by branch exploration or replaced by a summary in a shared excerpt.
      group.tone=i%4;
      if(group.kind==='community')group.ordinal=++community;
      const members=group.ids.map(id=>map.get(id)),ids=new Set(group.ids);
      const inside=edges.filter(e=>ids.has(e.source)&&ids.has(e.target));
      if(group.kind==='community'&&inside.length)force(members,inside,'FCOSE',gap);
      else grid(members,inside.length?92+gap:gap+24,inside.length?48+gap:gap+14);
      const box=frame(members),id='group'+i;
      for(const n of members)owner.set(n.id,id);
      return {id,w:box.w,h:box.h,box,members};
    });
    // Summary-only cards have no shared members. Give each its own space
    // in the layout without wrapping it in a new expandable group.
    for(const n of nodes)if(n.summary){
      const id='summary'+blocks.length;
      owner.set(n.id,id);
      n.x=n.y=0;
      blocks.push({id,w:n.w,h:n.h,box:{x:0,y:0},members:[n]});
    }
    const links=edges.map(e=>({source:owner.get(e.source),target:owner.get(e.target)}))
      .filter(e=>e.source!==e.target);
    force(blocks,links,'FCOSE',gap,true);
    for(const block of blocks)for(const n of block.members){
      n.x+=block.x-block.box.x;n.y+=block.y-block.box.y;
    }
    drawing.groups=groups;
  }

  // Intersect a segment with the horizontal and vertical spans of a box.
  function crosses(a,b,box,pad=3){
    const halfX=box.w/2+pad,halfY=box.h/2+pad,x=box.x-a.x,y=box.y-a.y;
    const dx=b.x-a.x,dy=b.y-a.y;
    if(!dx&&Math.abs(x)>halfX||!dy&&Math.abs(y)>halfY)return false;
    const u=dx?(x-halfX)/dx:-Infinity,v=dx?(x+halfX)/dx:Infinity;
    const p=dy?(y-halfY)/dy:-Infinity,q=dy?(y+halfY)/dy:Infinity;
    return Math.max(0,Math.min(u,v),Math.min(p,q))<=Math.min(1,Math.max(u,v),Math.max(p,q));
  }
  function port(n,p){
    const dx=p.x-n.x,dy=p.y-n.y,k=Math.max(Math.abs(dx)*2/n.w,Math.abs(dy)*2/n.h);
    if(!k)return {x:n.x,y:n.y};
    return {x:n.x+dx/k,y:n.y+dy/k};
  }

  // Aim at the next bend from the visible shape. Unlike fixed ELK ports,
  // these intersections slide continuously as the bearing changes.
  function perimeter(n,p){
    let box=n;
    if(!n.record){
      const cy=n.y-n.h/2+n.r,top=cy+n.r+13;
      if(!n.lines.length||port(n,p).y<top){
        const dx=p.x-n.x,dy=p.y-cy,k=n.r/(Math.hypot(dx,dy)||1);
        return {x:n.x+dx*k,y:cy+dy*k};
      }
      const h=n.y+n.h/2-top;
      box={x:n.x,y:top+h/2,w:n.w,h};
    }
    // A ray aimed at a rounded corner meets its quarter-circle before
    // reaching the rectangular layout box.
    const hit=port(box,p),radius=n.record?12:8;
    const dx=hit.x-box.x,dy=hit.y-box.y;
    const x=box.w/2-radius,y=box.h/2-radius;
    if(Math.abs(dx)<=x||Math.abs(dy)<=y)return hit;
    const len=Math.hypot(dx,dy),u=Math.abs(dx)/len,v=Math.abs(dy)/len;
    const distance=x*u+y*v+Math.sqrt(Math.max(0,radius*radius-(x*v-y*u)**2));
    return {x:box.x+dx*distance/len,y:box.y+dy*distance/len};
  }

  // Large overviews have thousands of obstacle corners. Explore just the
  // corners of the first box on each blocked sight line. A detour can itself
  // hit a neighboring box, so queue that obstacle for the same search step.
  function detour(n,target,boxes){
    function blocker(a,b){
      const dx=b.x-a.x,dy=b.y-a.y;
      const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x);
      const y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
      let best=Infinity,hit=null;
      for(const box of boxes){
        if(box===n)continue;
        const w=box.w/2+2,h=box.h/2+2;
        if(box.x+w<x0||box.x-w>x1||box.y+h<y0||box.y-h>y1)continue;
        const tx=dx?(box.x-a.x)/dx:0,ty=dy?(box.y-a.y)/dy:0;
        const u=dx?w/Math.abs(dx):Infinity,v=dy?h/Math.abs(dy):Infinity;
        const near=Math.max(0,tx-u,ty-v);
        if(near<best&&near<=Math.min(1,tx+u,ty+v)){best=near;hit=box}
      }
      return hit;
    }
    const pending=[{p:n,cost:0}],seen=new Map();
    while(pending.length){
      let next=0;
      for(let i=1;i<pending.length;i++)if(pending[i].rank<pending[next].rank)next=i;
      const [at]=pending.splice(next,1);
      const first=blocker(at.p,target);
      if(!first){
        const path=[target];
        for(let v=at;v.prev;v=v.prev)path.push(v.p);
        path.push(port(n,path.at(-1)));
        return path.reverse();
      }
      const blocked=new Set([first]);
      for(const box of blocked){
        let mask=seen.get(box)||0;
        for(let i=0;i<4;i++){
          if(mask&(1<<i))continue;
          const p={x:box.x+(i&1?1:-1)*(box.w/2+5),y:box.y+(i&2?1:-1)*(box.h/2+5)};
          const hit=blocker(at.p,p);
          if(hit){blocked.add(hit);continue}
          mask|=1<<i;
          const cost=at.cost+dist(p,at.p)+8;
          pending.push({p,cost,rank:cost+dist(p,target)*1.2,prev:at});
        }
        seen.set(box,mask);
      }
    }
    return [port(n,target),target];
  }

  // Only blocked segments need a visibility graph. A* considers padded
  // corners, paying a small cost for each extra bend.
  function pathTo(n,target,boxes){
    const clear=(a,b)=>!boxes.some(box=>box!==n&&crosses(a,b,box));
    if(clear(n,target))return [port(n,target),target];
    const corners=[];
    for(const b of boxes)if(b!==n){
      for(const i of [-1,1])for(const j of [-1,1]){
        const p={x:b.x+i*(b.w/2+5),y:b.y+j*(b.h/2+5)};
        corners.push({p,cost:Infinity,estimate:dist(p,target)});
      }
    }
    let at={p:n,cost:0};
    while(at){
      at.closed=true;
      if(clear(at.p,target)){
        const path=[target];
        for(let v=at;v.prev;v=v.prev)path.push(v.p);
        path.push(port(n,path.at(-1)));
        return path.reverse();
      }
      let next,best=Infinity;
      for(const v of corners){
        if(v.closed)continue;
        const cost=at.cost+dist(v.p,at.p)+8;
        if(cost<v.cost&&clear(at.p,v.p)){v.cost=cost;v.prev=at}
        if(v.cost+v.estimate<best){best=v.cost+v.estimate;next=v}
      }
      at=next;
    }
    return [port(n,target),target];
  }

  function reserve(boxes,tracks,tag,{points,lx,ly}){
    boxes.push({x:lx,y:ly,w:tag.w,h:tag.h});
    for(let i=1;i<points.length;i++)tracks.push([points[i-1],points[i]]);
  }
  function connect(e,a,b,boxes,path){
    const {lx:x,ly:y,tag:{w,h}}=e;
    if(a===b){
      const horizontal=Math.abs(a.x-x)>Math.abs(a.y-y);
      const u=Math.min(a.w/4,w/2+6),v=Math.min(a.h/4,h/2+6);
      const p=horizontal?{x,y:y-v}:{x:x-u,y};
      const q=horizontal?{x,y:y+v}:{x:x+u,y};
      e.points=[...path(a,p,boxes),{x,y},...path(a,q,boxes).reverse()];
    }else{
      const middle={x,y};
      e.points=[...path(a,middle,boxes),...path(b,middle,boxes).reverse().slice(1)];
    }
  }
  function routeAll(drawing,boxes=[...drawing.nodes,...frames(drawing).map(f=>f.header)],tracks=[],moving=false){
    const {edges,map}=drawing;
    const dense=edges.length+boxes.length>120;
    const length=e=>dist(map.get(e.source),map.get(e.target));
    const ordered=edges.slice().sort((a,b)=>length(a)-length(b));
    for(const e of ordered){
      const a=map.get(e.source),b=map.get(e.target),{w,h}=e.tag;
      const loop=a===b;
      const start=loop?a:port(a,b),end=loop?b:port(b,a);
      const dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
      let badge,score=Infinity;
      function tryLabel(x,y,cost){
        const box={x,y,w,h};
        if(cost>=score||boxes.some(item=>overlaps(box,item,moving&&item!==a&&item!==b?5:12)))return;
        // In dense graphs, place all badges first and route around them.
        for(const [p,q] of tracks)if(crosses(p,q,box))return;
        if(dense){badge=box;score=cost;return}
        for(const obstacle of boxes){
          if(obstacle!==a&&crosses(a,box,obstacle))cost+=80;
          if(!loop&&obstacle!==b&&crosses(b,box,obstacle))cost+=80;
          if(cost>=score)return;
        }
        badge=box;score=cost;
      }
      // Keep the moving label on its old track while there is room.
      if(moving)tryLabel(e.lx,e.ly,0);
      // Search near the midpoint first. A parallel or inverse edge reserves
      // its own space, without duplicating either endpoint.
      for(let step=0;step<score;step+=22){
        if(loop){
          for(const side of [-1,1]){
            tryLabel(a.x,a.y+side*((a.h+h)/2+36+step),step);
            tryLabel(a.x+side*((a.w+w)/2+38+step),a.y,step+18);
          }
        }else for(const offset of step?[step,-step]:[0]){
          for(const t of [.5,.35,.65,.2,.8,.08,.92]){
            tryLabel(start.x+dx*t-(len?dy*offset/len:0),start.y+dy*t+(len?dx*offset/len:offset),
              step+Math.abs(.5-t)*len*.66);
          }
        }
        if(step>220&&badge)break;
        if(dense&&step>220&&!badge){
          // Hundreds of slots may share one pair of endpoints. Spread
          // badges in rings instead of continuing a single long column.
          const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
          for(let ring=1;!badge;ring++){
            const steps=ring*8;
            for(let i=0;i<steps&&!badge;i++){
              const theta=i*2*Math.PI/steps;
              tryLabel(mx+ring*90*Math.cos(theta),my+ring*52*Math.sin(theta),ring);
            }
          }
          break;
        }
      }
      const {x,y}=badge;
      e.lx=x;e.ly=y;
      if(dense){boxes.push(badge);continue}
      connect(e,a,b,boxes,moving?detour:pathTo);
      reserve(boxes,tracks,e.tag,e);
    }
    if(dense){
      const start=boxes.length-edges.length;
      for(const [i,e] of ordered.entries()){
        const a=map.get(e.source),b=map.get(e.target),badge=boxes[start+i];
        const obstacles=boxes.filter(box=>box!==badge);
        connect(e,a,b,obstacles,detour);
      }
    }
  }

  // Only routes with a changed relative bearing or length need new bends.
  // Reserve stationary labels and lines without moving any neighboring node.
  // Use a single routing pass per frame for the main view, minimap and export.
  function routes(drawing){
    const paths=new Map(),moving=[];
    for(const e of drawing.edges){
      const a=drawing.map.get(e.source),b=drawing.map.get(e.target);
      const dx=a.x-a.x0,dy=a.y-a.y0,tx=b.x-b.x0,ty=b.y-b.y0;
      if(dx!==tx||dy!==ty){
        const copy={...e,points:null,lx:e.lx+(dx+tx)/2,ly:e.ly+(dy+ty)/2};
        paths.set(e,copy);moving.push(copy);
      }else if(dx||dy){
        // Translate self-loops and pairs moved as a unit without distortion.
        paths.set(e,{points:e.points.map(p=>({x:p.x+dx,y:p.y+dy})),lx:e.lx+dx,ly:e.ly+dy});
      }
    }
    if(moving.length){
      const boxes=[...drawing.nodes,...frames(drawing).map(f=>f.header)],tracks=[];
      for(const e of drawing.edges){
        const fixed=paths.get(e)||e;
        if(fixed.points)reserve(boxes,tracks,e.tag,fixed);
      }
      routeAll({edges:moving,map:drawing.map},boxes,tracks,true);
      for(const e of moving){
        const points=e.points;
        points[0]=perimeter(drawing.map.get(e.source),points[1]);
        points[points.length-1]=perimeter(drawing.map.get(e.target),points.at(-2));
      }
    }
    return e=>{
      const {points,lx,ly}=paths.get(e)||e;
      return {points:points.slice(),lx,ly};
    };
  }

  // Search the original footprint, independent of which other groups are
  // open. A member's previous seat is also a safe fallback in a dense view.
  function cardBox(f,drawing,panels,owner,paths){
    const members=f.ids.map(id=>drawing.map.get(id));
    const boxes=drawing.nodes.filter(n=>owner.get(n.id)!==f),tracks=[];
    for(const other of panels)if(other!==f)boxes.push(other.header);
    for(const e of drawing.edges){
      if(owner.get(e.source)!==f&&owner.get(e.target)!==f)reserve(boxes,tracks,e.tag,paths.get(e));
    }
    const w=Math.min(f.w-12,f.kind==='community'?330:232),h=Math.min(f.h-12,96);
    const clamp=(d,limit)=>Math.max(-limit,Math.min(limit,d));
    let best,score=Infinity;
    for(const seat of [f,...members]){
      for(const scale of [1,.85,.7,0]){
        const width=Math.max(w*scale,Math.min(w,seat.w,140));
        const height=Math.max(h*scale,Math.min(h,seat.h,56));
        const b={x:f.x+clamp(seat.x-f.x,(f.w-width)/2),y:f.y+clamp(seat.y-f.y,(f.h-height)/2),
          w:width,h:height};
        const cost=dist(b,f)+w-width+2*(h-height);
        if(cost>=score||boxes.some(box=>overlaps(b,box,4))||tracks.some(([a,z])=>crosses(a,z,b,2)))continue;
        if(!cost)return b;
        best=b;score=cost;
        break;
      }
    }
    // Manual dragging can leave no unobstructed space.
    return best||{x:f.x,y:f.y,w,h};
  }

  function linkCount(edges){
    return edges.reduce((sum,e)=>sum+(e.tag.total||e.tag.counts?.reduce((a,b)=>a+b,0)||1),0);
  }
  function summarize(e){
    const predicates=new Map();
    let total=0,partial=false;
    function add(name,count=1){
      predicates.set(name,(predicates.get(name)||0)+count);
      total+=count;
    }
    // A link to a frozen summary can itself represent several links. Use
    // only its printed lines and counts. Never recover omitted predicates
    // or mistake a literal predicate name ending in "× 2" for a count.
    for(const edge of e.members){
      if(!edge.aggregate){add(edge.label);continue}
      const {top,sub,counts,total:bundled}=edge.tag;
      if(e.members.length===1){
        e.label=[top,sub].filter(Boolean).join(' · ');
        e.tag={...edge.tag};
        return;
      }
      if(bundled){total+=bundled;partial=true;continue}
      [top,sub].forEach((line,i)=>{
        if(!line)return;
        const count=counts?.[i]||1;
        add(count>1?line.slice(0,-(' × '+count).length):line,count);
      });
    }
    const lines=[...predicates].map(([name,count])=>name+(count>1?' × '+count:''));
    e.label=partial?total+' links':lines.join(' · ');
    const printed=[...predicates].map(([name,count])=>{
      const suffix=count>1?' × '+count:'',limit=27-suffix.length;
      return (name.length>limit?name.slice(0,limit-1)+'…':name)+suffix;
    });
    const many=lines.length>2||partial;
    const top=partial?e.label:many?total+' links · '+lines.length+' types':printed[0];
    const sub=partial?'':many?printed[0]+' +'+(lines.length-1):printed[1]||'';
    e.tag={top,sub,extra:'',w:Math.max(72,top.length*9.8+22,sub.length*9+22),h:sub?52:34};
    if(many)e.tag.total=total;
    else e.tag.counts=[...predicates.values()];
  }

  function routeFits(e,map,boxes,tracks){
    const {lx,ly,points,tag}=e,badge={x:lx,y:ly,w:tag.w,h:tag.h};
    if(boxes.some(b=>overlaps(b,badge,5))||tracks.some(([a,b])=>crosses(a,b,badge)))return false;
    const from=map.get(e.source),to=map.get(e.target);
    return !points.slice(1).some((p,i)=>boxes.some(b=>b!==from&&b!==to&&crosses(points[i],p,b)));
  }

  // Folding is a projection of the placed drawing. The renderer can retain
  // the original camera, positions and routes, even after a series of folds.
  function fold(drawing,rawRoute=e=>e){
    const owner=new Map();
    const panels=frames(drawing).map((box,index)=>{
      const {ids,collapsed}=drawing.groups[index];
      const f={...box,index,ids,collapsed:collapsed===true,internal:[],incoming:[],outgoing:[]};
      for(const id of ids)owner.set(id,f);
      return f;
    });
    for(const e of drawing.edges){
      const from=owner.get(e.source),to=owner.get(e.target);
      if(from===to)from?.internal.push(e);
      else{from?.outgoing.push(e);to?.incoming.push(e)}
    }
    const closed=panels.filter(f=>f.collapsed);
    if(!closed.length)return {...drawing,frames:panels};
    const used=new Set([...drawing.map.keys(),...drawing.edges.map(e=>e.id)]);
    const local=id=>{while(used.has(id))id='@'+id;used.add(id);return id};
    const paths=new Map(drawing.edges.map(e=>[e,rawRoute(e)]));
    const ordinal=new Map(drawing.nodes.map((n,i)=>[n.id,i]));
    const nodes=drawing.nodes.filter(n=>!owner.get(n.id)?.collapsed);
    for(const f of closed){
      const box=cardBox(f,drawing,panels,owner,paths);
      f.card={id:local('@g'+f.index),label:f.label,record:true,groupIndex:f.index,
        ...box,x0:box.x,y0:box.y};
      nodes.push(f.card);
      ordinal.set(f.card.id,drawing.nodes.length+f.index);
    }
    const map=new Map(nodes.map(n=>[n.id,n])),edges=[],aggregates=new Map();
    const boxes=[...nodes,...panels.filter(f=>!f.collapsed).map(f=>f.header)],tracks=[];
    for(const e of drawing.edges){
      const a=owner.get(e.source)?.card,b=owner.get(e.target)?.card;
      if(!a&&!b){
        edges.push(e);
        reserve(boxes,tracks,e.tag,paths.get(e));
        continue;
      }
      if(a===b)continue;
      const source=a?.id??e.source,target=b?.id??e.target;
      // Ordered pairs keep opposite arrows distinct. Use local ordinals so
      // arbitrary LinkML IDs cannot collide or escape into synthetic IDs.
      const key='@a'+ordinal.get(source)+'-'+ordinal.get(target);
      if(!aggregates.has(key)){
        const edge={id:local(key),source,target,members:[]};
        aggregates.set(key,edge);
        edges.push(edge);
      }
      aggregates.get(key).members.push(e);
    }
    const links=[...aggregates.values()];
    for(const e of links)summarize(e);
    // Reuse unobstructed overview routes in mixed views. This one extra
    // projection always closes every group and needs no interaction history,
    // so save and restore reproduce the same paths in any drill-down order.
    if(closed.length<panels.length&&links.some(e=>!owner.has(e.source)&&!owner.has(e.target))){
      const groups=drawing.groups.map(g=>({...g,collapsed:true}));
      const overview=fold({...drawing,groups},e=>paths.get(e));
      const prior=new Map(overview.edges.map(e=>[e.id,e]));
      for(const e of links){
        const path=prior.get(e.id);
        if(path&&routeFits(path,map,boxes,tracks)){
          const {points,lx,ly}=path;
          Object.assign(e,{points,lx,ly});
          reserve(boxes,tracks,e.tag,e);
        }
      }
    }
    routeAll({nodes,edges:links.filter(e=>!e.points),map},boxes,tracks);
    return {nodes,edges,map,frames:panels};
  }

  function layout(drawing,state,options){
    const {nodes,edges}=drawing,mode=state.direction,gap=Number(state.spacing);
    if(!nodes.length)return drawing;
    if(mode==='RADIAL')radial(nodes,edges,gap);
    else if(mode==='TYPES'||mode==='COMMUNITIES')grouped(drawing,mode,gap,options);
    else force(nodes,edges,mode,gap);
    for(const n of nodes){n.x0=n.x;n.y0=n.y}
    routeAll(drawing);
    return drawing;
  }
  return {modes,kinds,layout,frames,subset,fold,linkCount,routes};
})();
