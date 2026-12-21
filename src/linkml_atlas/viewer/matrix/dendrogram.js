// The graph and picker keep canonical order. This projection exists only for
// the matrix, its currently filtered rows, and the corresponding downloads.
const AtlasTrees=(()=>{
  'use strict';
  const {cluster,leaves}=AtlasCluster;
  const percent=similarity=>(100*similarity).toFixed(1)+'%';
  const description=metric=>metric==='status'?'Exact status':'Shared presence';
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&apos;");

  function arrange(columns,rows,{byRows,byColumns,metric}){
    const rowTree=byRows&&rows.length>1?cluster(rows.map(r=>r.name),rows.map(r=>r.cells),metric):null;
    const columnTree=byColumns&&rows.length?cluster(columns.map(c=>c.id),
      columns.map((c,i)=>rows.map(r=>r.cells[i])),metric):null;
    if(rowTree){
      const fields=new Map(rows.map(r=>[r.name,r]));
      rows=leaves(rowTree).map(name=>fields.get(name));
    }
    if(columnTree){
      const source=new Map(columns.map((c,i)=>[c.id,i]));
      const order=leaves(columnTree).map(id=>source.get(id));
      columns=order.map(i=>columns[i]);
      rows=rows.map(r=>({...r,cells:order.map(i=>r.cells[i]),uses:order.map(i=>r.uses[i]),
        pattern:order.map(i=>r.pattern[i]).join('')}));
    }
    return {columns,rows,rowTree,columnTree,metric};
  }

  // A shared layout for the live SVGs and the standalone figure. The position
  // of a join represents its distance, including exact ties at distance zero.
  // Each axis spans its own highest merge. A short terminal stub keeps tied
  // joins visible. Off-page branches are clipped, never reclustered by page.
  function draw(tree,axis,depth,center,interactive=false,fold){
    const vertical=axis==='column',tip=depth-4;
    const cut=fold?.cut==null?null:1-fold.cut/100;
    const height=distance=>tip-11-(depth-23)*distance/(Math.max(tree.distance,cut)||1);
    const fmt=n=>+n.toFixed(2);
    const xy=(a,b)=>vertical?[fmt(a),fmt(b)]:[fmt(b),fmt(a)];
    const nodes=[],paths=[],ends=[];
    let i=0;
    function visit(node,color){
      if(fold?.collapsed?.has(node)){
        const mid=center(i++),level=height(node.distance),half=vertical?14:8;
        const index=nodes.push(node)-1,ids=leaves(node);
        const text=percent(1-node.distance)+' similarity · '+node.size+(vertical?' classes':' fields')+' · '+ids.join(', ');
        const action=interactive?' role="button" aria-haspopup="dialog" tabindex="'+(node===tree?0:-1)+'"':'';
        const d='M'+xy(mid,level)+' L'+xy(mid-half,tip)+' L'+xy(mid+half,tip)+' Z';
        ends.push('<g data-fold="'+index+'" data-leaf="'+escape(ids[0])+'" data-size="'+node.size+'"'+action+
          ' aria-label="'+escape(text)+'"><title>'+escape(text)+'</title><path d="'+d+'" fill="'+color+
          '" fill-opacity=".25" stroke="'+color+'" stroke-width="1.3"/></g>');
        return {mid,level};
      }
      if(!node.left){
        const mid=center(i++),[x,y]=xy(mid,tip);
        ends.push('<circle data-leaf="'+escape(node.id)+'" cx="'+x+'" cy="'+y+'" r="2" fill="'+color+'"/>');
        return {mid,level:tip};
      }
      const a=visit(node.left,node===tree?'#136f66':color);
      const b=visit(node.right,node===tree?'#5268a2':color);
      const mid=(a.mid+b.mid)/2,level=height(node.distance),[x,y]=xy(mid,level);
      const d='M'+xy(a.mid,a.level)+' L'+xy(a.mid,level)+' L'+xy(b.mid,level)+' L'+xy(b.mid,b.level);
      const index=nodes.push(node)-1;
      const sim=1-node.distance;
      const text=percent(sim)+' similarity · '+(node.size===2?node.left.id+' + '+node.right.id:
        node.size+(vertical?' classes':' fields'));
      const action=interactive?' role="button" aria-haspopup="dialog" tabindex="'+(node===tree?0:-1)+'"':'';
      paths.push('<g data-merge="'+index+'" data-size="'+node.size+'" data-similarity="'+sim+'"'+action+
        ' aria-label="'+escape(text)+'" stroke="'+color+'"><title>'+escape(text)+'</title>'+
        '<path d="'+d+'" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/>'+
        (interactive?'<path class="treeHit" d="'+d+'" stroke="transparent" stroke-width="8" fill="none"/>':'')+
        '<circle class="treeJoint" cx="'+x+'" cy="'+y+'" r="2.6" fill="white" stroke-width="1.5"/></g>');
      return {mid,level};
    }
    visit(tree,'#3c5760');
    let guide='';
    if(cut!=null){
      const level=height(cut);
      guide='<path class="cutGuide" d="M'+xy(fold.start,level)+' L'+xy(fold.end,level)+
        '" stroke="#b76414" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" pointer-events="none">'+
        '<title>'+escape(fold.cut)+'% similarity cut</title></path>';
    }
    // Paint children last so a parent connector cannot intercept a click on
    // the smaller join at its endpoint.
    return {markup:guide+paths.reverse().join('')+ends.join(''),nodes};
  }

  function identicalGroups(tree){
    const groups=[];
    function collect(node){
      if(!node?.left)return;
      if(node.distance===0)groups.push(leaves(node));
      else{collect(node.left);collect(node.right)}
    }
    collect(tree);
    return groups.sort((a,b)=>b.length-a.length);
  }

  function create({$,html,button,filter,comparePair,locate,cuts}){
    const rowCheck=$('clusterRows'),columnCheck=$('clusterColumns'),metric=$('clusterMetric');
    const table=$('matrixTable'),head=$('matrixHeader'),body=$('matrixRows'),dialog=$('clusterDetails');
    const content=$('clusterContent'),hint=$('matrixHint'),closest=$('closestPair');
    const area=$('columnTreeArea');
    const settings=()=>({byRows:rowCheck.checked,byColumns:columnCheck.checked,metric:metric.value});
    const originalHint=hint.textContent;
    let view=null,display,firstIndex=0,baseHint=originalHint,highlighted=[];
    function reset(initial){
      view=null;
      rowCheck.checked=['rows','both'].includes(initial?.axes);
      columnCheck.checked=['columns','both'].includes(initial?.axes);
      metric.value=initial?.metric||'presence';
      area.replaceChildren();content.replaceChildren();closest.replaceChildren();
      if(dialog.open)dialog.close();
    }
    function configure(){
      const {byRows,byColumns,metric:key}=settings();
      $('matrixSort').hidden=byRows;
      metric.disabled=!byRows&&!byColumns;
      $('clusterExplanation').textContent=metric.disabled?'Group similar fields and classes with dendrograms.':
        (key==='status'?'Only identical non-absent statuses match.':'Any two present values match.')+
        ' Joint absences are ignored.';
      return settings();
    }
    rowCheck.onchange=columnCheck.onchange=metric.onchange=filter;
    $('closeCluster').onclick=()=>dialog.close();
    function show(title){
      $('clusterTitle').textContent=title;content.replaceChildren();
      dialog.showModal();dialog.scrollTop=0;
    }
    function showGroups(groups){
      show('Matching field groups');
      html(content,'p',view.metric==='presence'?
        'These fields occur in exactly the same classes. Select a group to locate it in the matrix.':
        'These fields have the same status in every selected class. Select a group to locate it in the matrix.');
      const fields=new Map(view.rows.map(r=>[r.name,r]));
      for(const ids of groups){
        const b=button(content,'',()=>{dialog.close();locate(ids)},'sameFields');
        const states=fields.get(ids[0]).cells;
        const labels=view.columns.flatMap((c,i)=>states[i]==='Absent'?[]:[c.id]);
        html(b,'strong',ids.length+' fields · '+labels.length+(labels.length===1?' class':' classes')+'  →');
        html(b,'span',ids.join(' · '));
        html(b,'small',labels.length===states.length?'All selected classes':labels.join(' · '));
      }
    }
    $('clusterHelp').onclick=()=>{
      show('Reading the dendrograms');
      for(const [title,text] of [
        ['What gets clustered','Rows compare fields across the selected classes. Columns compare classes across all filtered fields, including other pages. Every filter change recalculates both enabled trees.'],
        ['Shared presence','Jaccard similarity divides the number of shared entries by the number present on either side. Required, recommended and optional all count as present.'],
        ['Exact status','Use the same denominator and count only shared entries with identical status. Absence on both sides never increases the match count. Two completely empty profiles are grouped together and excluded from the closest pair.'],
        ['Reading a branch','Joins near the labels indicate greater similarity. Each tree spans its own distance range. A join uses average linkage, the mean of every cross-group pair similarity. Equal heights indicate ties. Select a join to see its members and exact score.'],
        ['Cut by similarity','The dashed line marks the cut. A triangle represents a collapsed branch. Atlas groups the largest branches whose join meets or exceeds the threshold. Some pairs inside them can be less similar. At 100%, identical profiles still group together.'],
        ['Drill into groups','Use + to expand a group and − beside its first member to fold it again. Select a triangle and choose Split one level to show the two child branches. Select a join to collapse its branch. Reset to cuts removes manual changes. Moving one slider resets only that axis. Changing filters, classes or the metric rebuilds the trees.'],
        ['Summary cells','Color widths show the four status counts. Mixed cells show the number present out of all field and class combinations. Select a summary for exact counts and members. SVG keeps the displayed groups. CSV includes every filtered field and class individually.'],
        ['Keyboard','Tab to a tree, move among the joins with the arrow keys and press Enter to inspect a branch. Uncheck an axis to restore the original order.'],
      ]){html(content,'h3',title);html(content,'p',text)}
    };

    function details(node,axis){
      const fields=axis==='row',members=leaves(node),names=new Set(members);
      const items=fields?view.rows.filter(r=>names.has(r.name)).map(r=>({name:r.name,title:r.title,cells:r.cells})):
        view.columns.flatMap((c,i)=>names.has(c.id)?[{name:c.id,title:c.label,cells:view.rows.map(r=>r.cells[i])}]:[]);
      const dimensions=fields?view.columns.map(c=>c.id):view.rows.map(r=>r.name);
      const union=[],shared=[],exact=[];
      dimensions.forEach((id,i)=>{
        const values=items.map(item=>item.cells[i]);
        if(values.every(s=>s==='Absent'))return;
        union.push(id);
        if(!values.includes('Absent')){
          shared.push(id);
          if(values.every(s=>s===values[0]))exact.push(id);
        }
      });
      show(node.size+(fields?' fields':' classes')+' · '+percent(1-node.distance));
      const method=description(view.metric);
      const unit=fields?'classes':'fields';
      let explanation='Average similarity between the two branches · '+method+'.';
      if(!union.length)explanation='All these classes have empty profiles in the filtered matrix.';
      else if(node.size===2){
        const count=view.metric==='status'?exact.length:shared.length;
        explanation=method+' · '+count+' of '+union.length+' '+unit+' match.';
      }
      html(content,'p',explanation);
      cuts.branchAction(node,axis);
      html(content,'h3',fields?'Class coverage':'Field coverage');
      const stats=html(content,'div',null,'branchStats');
      for(const [n,title] of [[union.length,'In any'],[shared.length,'In all'],[exact.length,'Same status in all']]){
        const div=html(stats,'div');html(div,'strong',n);html(div,'span',title);
      }
      html(content,'h3',fields?'Fields by branch':'Classes by branch');
      const halves=html(content,'div',null,'treeMembers');
      const byId=new Map(items.map(t=>[t.name,t]));
      for(const child of [node.left,node.right]){
        const ul=html(halves,'ul');
        for(const id of leaves(child)){
          const item=byId.get(id),li=html(ul,'li');
          html(li,'strong',id);
          if(item.title&&item.title!==id)html(li,'small',item.title);
        }
      }
      if(shared.length){
        html(content,'h3',fields?'Classes containing every field':'Fields in every class');
        html(content,'p',shared.join('  ·  '),'treeShared');
      }
      if(!fields&&members.length===2){
        button(content,'Compare these classes side by side',()=>{
          dialog.close();comparePair(...members);
        },'jump clusterCompare');
      }
      if(fields)button(content,'Locate these fields',()=>{dialog.close();locate(members)},'jump clusterCompare');
    }
    function clearHighlight(){
      for(const el of highlighted)el.classList.remove('treeActive');
      highlighted=[];hint.textContent=baseHint;
    }
    function highlight(node,axis){
      clearHighlight();
      const names=new Set(leaves(node)),fields=axis==='row';
      highlighted=fields?[...body.rows].filter(r=>names.has(r.dataset.field)).map(r=>r.cells[0]):
        [...head.cells].slice(1).filter((th,i)=>names.has(display.columns[i].id));
      for(const el of highlighted)el.classList.add('treeActive');
      hint.textContent=percent(1-node.distance)+' similarity · '+node.size+(fields?' fields':' classes')+
        ' · '+[...names].slice(0,5).join(', ')+(names.size>5?' …':'')+' · Click for details';
    }
    function mount(parent,tree,axis,width,height,center){
      const {markup,nodes}=draw(tree,axis,axis==='row'?width:height,center,true,
        {...display[axis],start:0,end:axis==='row'?height:width});
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.id=axis+'Dendrogram';svg.setAttribute('viewBox','0 0 '+width+' '+height);
      svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('role','group');
      svg.setAttribute('aria-label',axis==='row'?'Field dendrogram':'Class dendrogram');
      svg.innerHTML=markup;
      const selector='g[data-merge],g[data-fold]';
      const branch=e=>e.target.closest(selector);
      const node=g=>nodes[g.dataset.merge??g.dataset.fold];
      svg.onmouseover=svg.onfocusin=e=>{
        const g=branch(e);if(g)highlight(node(g),axis);
      };
      svg.onmouseleave=svg.onfocusout=clearHighlight;
      svg.onclick=e=>{
        const g=branch(e);if(g)details(node(g),axis);
      };
      svg.onkeydown=e=>{
        const g=branch(e);if(!g)return;
        if(e.key==='Enter'||e.key===' '){e.preventDefault();details(node(g),axis);return}
        const dx={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];
        if(!dx)return;
        e.preventDefault();
        const items=Array.from(svg.querySelectorAll(selector));
        const next=items[(items.indexOf(g)+dx+items.length)%items.length];
        next.focus();
      };
      parent.append(svg);return svg;
    }
    function closestNode(){
      // A closest pair occurs at a two-leaf join. Ignore columns with no data.
      const populated=new Set(view.columns.filter((c,i)=>view.rows.some(r=>r.cells[i]!=='Absent')).map(c=>c.id));
      let best=null;
      function visit(n){
        if(!n.left)return;
        if(n.size===2&&populated.has(n.left.id)&&populated.has(n.right.id)&&(!best||n.distance<best.distance))best=n;
        visit(n.left);visit(n.right);
      }
      visit(view.columnTree);
      // With only zero scores an empty profile can break the tie before
      // two populated classes are joined. Any populated pair is valid then.
      if(!best&&populated.size>=2){
        const [left,right]=[...populated].slice(0,2).map(id=>({id,size:1,distance:0}));
        best={left,right,distance:1,size:2,synthetic:true};
      }
      return best;
    }
    function header(result,projection){
      view=result;display=projection;
      const {rowTree,columnTree}=view,{columns}=display;
      const hasTree=!!(rowTree||columnTree);
      const groups=identicalGroups(rowTree),jump=$('matchingGroups');
      jump.hidden=!groups.length;
      jump.textContent=groups.length+(groups.length===1?' matching group':' matching groups');
      jump.title='Fields with identical '+(view.metric==='presence'?'presence':'status')+' across classes';
      jump.onclick=()=>showGroups(groups);
      clearHighlight();
      baseHint=display.grouped?'Mixed cells show present / total. Select a cell for counts or a triangle for members. Use + to expand and − to collapse.':
        hasTree?'Select a branch to see its members and average similarity. Select a filled cell for its definition. Trees use all filtered fields.':originalHint;
      table.classList.toggle('hasRowTree',!!rowTree);
      table.classList.toggle('hasColumnTree',!!columnTree);
      table.style.minWidth='calc(var(--fieldWidth) + '+columns.length*65+'px)';
      $('matrixColumnTree').hidden=!columnTree;
      area.replaceChildren();
      if(columnTree){
        area.colSpan=columns.length;
        mount(area,columnTree,'column',columns.length*80,92,i=>(i+.5)*80);
        const best=closestNode();
        closest.replaceChildren();closest.disabled=!best;
        if(best){
          html(closest,'strong',percent(1-best.distance));
          html(closest,'span',best.left.id+' + '+best.right.id);
          closest.title='Inspect '+best.left.id+' and '+best.right.id;
          closest.onclick=()=>details(best,'column');
        }else{closest.textContent='Too few populated classes';closest.onclick=null}
      }
      if(rowTree){
        const scale=html(head.cells[0],'span',null,'treeScale');
        html(scale,'span',percent(Math.min(1-rowTree.distance,(display.row.cut??100)/100)));html(scale,'span','100%');
        scale.title='Similarity scale from left to right';
      }
    }
    function drawRows(){
      if(!view?.rowTree||!body.rows.length)return;
      const first=body.rows[0].cells[0];
      const top=first.getBoundingClientRect().top;
      const centers=Array.from(body.rows,(row,i)=>{
        const r=row.getBoundingClientRect();
        return r.height?r.top-top+r.height/2:(i+.5)*29;
      });
      const height=body.getBoundingClientRect().height||body.rows.length*29;
      const center=i=>i<firstIndex?(i-firstIndex+.5)*29:
        centers[i-firstIndex]??height+(i-firstIndex-centers.length+.5)*29;
      const existing=$('rowDendrogram');
      const key=[height,...centers].join(',');
      if(existing?.dataset.bounds===key)return;
      existing?.remove();
      const svg=mount(first,view.rowTree,'row',136,height,center);
      svg.dataset.bounds=key;svg.style.height=height+'px';
    }
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(drawRows).observe(body);
    function page(start){
      firstIndex=start;drawRows();hint.textContent=baseHint;
    }
    return {reset,configure,header,page,restoreHint:()=>{hint.textContent=baseHint}};
  }
  return {arrange,draw,create,description,percent,identicalGroups};
})();
