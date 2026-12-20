// Fold existing average-linkage trees. No merge, score or cell is recomputed
// from a summary. Each band is a contiguous slice of the arranged leaf order.
const AtlasCuts=(()=>{
  'use strict';
  const {leaves}=AtlasCluster;
  const states=['Required','Recommended','Optional','Absent'];
  const axes=['row','column'];
  const unit=(axis,n)=>n+' '+(axis==='row'?(n===1?'field':'fields'):(n===1?'class':'classes'));
  const caption=band=>band.ids[0]+(band.folded?' +'+(band.ids.length-1):'');
  const fraction=cell=>(cell.total-cell.counts[3])+'/'+cell.total;
  const breakdown=cell=>states.map((s,i)=>cell.counts[i]+' '+s.toLowerCase()).join(' · ');
  function partition(tree,ids,{cut=null,overrides=new Map(),full=false}={}){
    const bands=[],collapsed=new Set();
    let start=0;
    function emit(size,node){
      bands.push({start,ids:ids.slice(start,start+size),folded:node,toggle:node});
      start+=size;
    }
    function visit(node,automatic){
      if(!node.left){emit(1,null);return}
      const forced=overrides.get(node);
      const atCut=automatic&&cut!=null&&1-node.distance+1e-12>=cut/100;
      if(forced??atCut){
        collapsed.add(node);
        emit(node.size,node);
        return;
      }
      // Opening one band reveals its leaves. Explicit choices further down
      // this branch and in sibling branches survive a parent fold/unfold.
      const first=bands.length;
      visit(node.left,automatic&&forced!==false);
      visit(node.right,automatic&&forced!==false);
      if(forced===false&&!bands[first].toggle)bands[first].toggle=node;
    }
    if(tree)visit(tree,!full);
    else for(const id of ids)emit(1,null);
    return {cut:tree?cut:null,bands,collapsed};
  }
  function project(view,settings={}){
    const row=partition(view.rowTree,view.rows.map(r=>r.name),settings.row);
    const column=partition(view.columnTree,view.columns.map(c=>c.id),settings.column);
    const grouped=!!(row.collapsed.size||column.collapsed.size);
    const columns=column.bands.map(band=>({...view.columns[band.start],band}));
    const rows=row.bands.map(band=>{
      const first=view.rows[band.start];
      if(!grouped)return {...first,band};
      const cells=[],uses=[];
      for(const c of column.bands){
        if(!band.folded&&!c.folded){
          cells.push(first.cells[c.start]);uses.push(first.uses[c.start]);
          continue;
        }
        const counts=[0,0,0,0];
        for(let i=band.start;i<band.start+band.ids.length;i++){
          for(let j=c.start;j<c.start+c.ids.length;j++)counts[states.indexOf(view.rows[i].cells[j])]++;
        }
        const total=band.ids.length*c.ids.length;
        cells.push({counts,total,uniform:states[counts.indexOf(total)]});
        uses.push(null);
      }
      return {...first,band,cells,uses};
    });
    return {row,column,rows,columns,grouped};
  }
  function create({$,html,button,palette,refresh}){
    const controls={},dialog=$('clusterDetails'),content=$('clusterContent');
    let view,display;
    for(const axis of axes){
      const range=$(axis+'Cut'),check=$(axis==='row'?'cutRows':'cutColumns');
      const control=controls[axis]={range,check,overrides:new Map()};
      // Moving an inactive slider also enables that cut.
      range.oninput=()=>{
        range.value=Math.round(+range.value);
        check.checked=true;apply(axis);
      };
      check.onchange=()=>apply(axis);
    }
    function clear(axis){
      controls[axis].overrides.clear();controls[axis].full=false;
    }
    function apply(axis){
      clear(axis);refresh();
    }
    function reset(initial){
      for(const axis of axes){
        const {range,check}=controls[axis],value=initial?.[axis+'Cut'];
        range.value=value??range.defaultValue;
        check.checked=value!=null;
        clear(axis);
      }
    }
    function arrange(result,settings){
      view=result;
      $('cutTools').hidden=!settings.byRows&&!settings.byColumns;
      for(const axis of axes){
        const enabled=axis==='row'?settings.byRows:settings.byColumns;
        $(axis+'CutTools').hidden=!enabled;
        const {range,check}=controls[axis];
        check.disabled=range.disabled=!view[axis+'Tree'];
        clear(axis);
      }
    }
    function update(){
      for(const axis of axes){
        const control=controls[axis],{range,check}=control;
        control.cut=check.checked?+range.value:null;
        const label=range.value+'%';
        $(axis+'Percent').textContent=label;
        range.setAttribute('aria-valuetext',label+' similarity');
      }
      display=project(view,controls);
      const {rows,columns,grouped}=display;
      $('cutDimensions').textContent=rows.length+' × '+columns.length;
      $('cutDimensions').title='Visible rows × columns · '+view.rows.length+' fields across '+view.columns.length+' classes';
      $('expandCuts').disabled=!grouped;
      $('resetCuts').disabled=!axes.some(a=>controls[a].overrides.size||controls[a].full);
      $('matrixTable').classList.toggle('hasGroups',grouped);
      return display;
    }
    $('expandCuts').onclick=()=>{
      for(const axis of axes){clear(axis);controls[axis].full=display[axis].cut!=null}
      refresh();
    };
    $('resetCuts').onclick=()=>{axes.forEach(clear);refresh()};
    function toggle(axis,node){
      const folded=display[axis].collapsed.has(node);
      controls[axis].overrides.set(node,!folded);
      if(dialog.open)dialog.close();
      refresh(axis,node);
    }
    function branchAction(node,axis){
      if(node.synthetic)return;
      const folded=display[axis].collapsed.has(node);
      // The closest-pair shortcut can point inside a larger folded band.
      if(!folded&&node.size===2){
        const parent=display[axis].bands.find(b=>b.folded&&b.ids.includes(node.left.id));
        if(parent){
          button(content,'Reveal pair',()=>toggle(axis,parent.folded),'jump foldBranch');
          return;
        }
      }
      button(content,folded?'Expand branch':'Collapse branch',()=>toggle(axis,node),'jump foldBranch');
      if(folded&&node.size>2){
        button(content,'Split one level',()=>{
          for(const child of [node.left,node.right]){
            if(child.left)controls[axis].overrides.set(child,true);
          }
          toggle(axis,node);
        },'jump splitBranch');
      }
    }
    function reveal(names){
      let changed=false;
      for(const b of display.row.bands){
        if(b.folded&&b.ids.some(id=>names.has(id))){
          controls.row.overrides.set(b.folded,false);changed=true;
        }
      }
      if(changed){
        for(const [node,folded] of controls.row.overrides){
          if(folded&&leaves(node).some(id=>names.has(id)))controls.row.overrides.set(node,false);
        }
        refresh();
      }
    }
    function toggleButton(parent,band,axis){
      const {toggle:node,folded}=band;
      if(!node)return;
      const b=button(parent,folded?'+':'−',()=>toggle(axis,node),'cutToggle');
      b.dataset.axis=axis;
      b.setAttribute('aria-expanded',!folded);
      const ids=leaves(node);
      b.title=(folded?'Expand ':'Collapse ')+unit(axis,node.size)+' · '+AtlasTrees.percent(1-node.distance)+' similarity\n'+ids.join(', ');
      b.setAttribute('aria-label',b.title);
      return b;
    }
    function detail(r,c,cell){
      $('clusterTitle').textContent=unit('row',r.ids.length)+' × '+unit('column',c.ids.length);
      content.replaceChildren();
      html(content,'p',fraction(cell)+' field and class combinations are present.');
      const stats=html(content,'div',null,'branchStats cutStats');
      states.forEach((s,i)=>{
        const block=html(stats,'div');
        block.style.background=palette[s][1];block.style.color=palette[s][2];
        html(block,'strong',cell.counts[i]);html(block,'span',s);
      });
      const actions=html(content,'div',null,'cutActions');
      for(const [axis,band] of [['row',r],['column',c]]){
        if(band.folded)button(actions,axis==='row'?'Expand rows':'Expand columns',()=>toggle(axis,band.folded),'jump');
      }
      if(r.folded&&c.folded)button(actions,'Expand both',()=>{
        controls.column.overrides.set(c.folded,false);toggle('row',r.folded);
      },'jump');
      for(const [title,band] of [['Classes',c],['Fields',r]]){
        html(content,'h3',title);html(content,'p',band.ids.join(' · '),'treeShared');
      }
      dialog.showModal();dialog.scrollTop=0;
    }
    function summary(td,r,c,cell){
      const b=button(td,'',()=>detail(r,c,cell),'matrixTile matrixSummary');
      b.dataset.counts=cell.counts.join(',');
      td.title=caption(r)+' × '+caption(c)+' · '+breakdown(cell);
      b.setAttribute('aria-label',td.title);b.setAttribute('aria-haspopup','dialog');b.tabIndex=-1;
      if(cell.uniform){
        const [code,bg,ink]=palette[cell.uniform];
        b.style.setProperty('--tile',bg);b.style.setProperty('--tileInk',ink);
        b.textContent=code;
      }else{
        for(const [i,count] of cell.counts.entries()){
          if(!count)continue;
          const segment=html(b,'i');
          segment.style.background=palette[states[i]][1];segment.style.flexGrow=count;
        }
        html(b,'span',fraction(cell));
      }
    }
    return {reset,arrange,update,branchAction,toggleButton,summary,reveal};
  }
  return {create,project,partition,caption,fraction,breakdown};
})();
