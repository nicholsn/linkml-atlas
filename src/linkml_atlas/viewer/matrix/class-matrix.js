// Effective field presence across an ordered selection of classes in one schema.
const AtlasClassMatrix=(()=>{
  'use strict';
  const {presence,compact,formatCSV,download}=AtlasClassCompare;
  const palette={
    Required:['Req','#08685e','#ffffff'],
    Recommended:['Rec','#aed8f4','#174568'],
    Optional:['Opt','#ffe5ac','#744410'],
    Absent:['—','#eef2f4','#7a9098'],
  };
  const states=Object.keys(palette);
  const scopes={
    all:['All','At least one selected class includes the field',()=>true],
    shared:['Shared by all','Every class includes the field',r=>!r.counts.Absent],
    universal:['Required by all','Every class requires the field',r=>r.counts.Required===r.cells.length],
    unique:['Unique','Exactly one class includes the field',r=>r.coverage===1],
    variable:['Varies','Two or more statuses, including absence',r=>r.diversity>1],
    mixed:['Mixed status','Among classes that include it, the field has different statuses',
      r=>r.diversity-(r.counts.Absent?1:0)>1],
  };
  const emptyCounts=()=>({Required:0,Recommended:0,Optional:0,Absent:0});
  const label=c=>c.label&&c.label!==c.id?c.id+' · '+c.label:c.id;

  function build(columns){
    const fields=new Map();
    columns.forEach((c,index)=>{
      for(const s of c.attributes){
        if(!fields.has(s.name))fields.set(s.name,Array(columns.length).fill(null));
        fields.get(s.name)[index]=s;
      }
    });
    return [...fields].map(([name,uses])=>{
      const present=uses.filter(Boolean);
      const values=k=>[...new Set(present.map(s=>s[k]).filter(Boolean))].join(' | ');
      const cells=uses.map(s=>s?presence(s):'Absent');
      const counts=emptyCounts();
      for(const state of cells)counts[state]++;
      const title=values('label'),uri=values('uri');
      const keys=[name,title,uri,values('range')].map(compact);
      return {name,uses,title,uri,keys,cells,counts,coverage:present.length,
        diversity:new Set(cells).size,pattern:cells.map(s=>states.indexOf(s)).join('')};
    });
  }
  function sorted(rows,order='variation'){
    const alpha=(a,b)=>a.name.localeCompare(b.name,'en');
    const coverage=(a,b)=>b.coverage-a.coverage||b.counts.Required-a.counts.Required||alpha(a,b);
    const required=(a,b)=>b.counts.Required-a.counts.Required||coverage(a,b);
    const by={name:alpha,coverage,required,variation:(a,b)=>b.diversity-a.diversity||required(a,b),
      pattern:(a,b)=>a.pattern.localeCompare(b.pattern)||alpha(a,b)};
    return [...rows].sort(by[order]);
  }
  function csv(columns,rows){
    return formatCSV([['field','label','uri',...columns.map(c=>c.id)],
      ...rows.map(r=>[r.name,r.title,r.uri,...r.cells])]);
  }

  // Vector output covers all filtered rows, including rows outside the viewport.
  function svg(columns,rows,schema,heading='Field status',trees={},maxRows=rows.length){
    const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const clip=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
    const {rowTree,columnTree,metric,projection:p}=trees;
    const grouped=p?.grouped;
    const name=c=>c.band?AtlasCuts.caption(c.band):c.id;
    const left=rowTree?170:0,top=columnTree?132:0;
    const fieldWidth=266+left,cellWidth=Math.max(grouped?106:80,Math.min(200,Math.max(...columns.map(c=>name(c).length))*7+12));
    const width=Math.max(790,fieldWidth+columns.length*cellWidth+26);
    const preview=maxRows<rows.length,shown=rows.slice(0,maxRows);
    const cuts=['row','column'].filter(a=>p?.[a].cut!=null).map(a=>a+' cut '+p[a].cut+'%');
    const extra=grouped||cuts.length?26:0;
    const rowH=grouped?28:23,block=32,height=(preview?104:148)+extra+top+rowH*shown.length+36*Math.ceil(shown.length/block);
    const title=schema+' · '+heading;
    const parts=['<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" style="max-width:100%;height:auto" viewBox="0 0 '+width+' '+height+'" role="img">',
      '<title>'+escape(title)+'</title>','<rect width="100%" height="100%" fill="white"/>',
      '<g font-family="Helvetica, Arial, sans-serif">'];
    function text(x,y,s,size=12,fill='#183c44',weight=500,center=false){
      parts.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+
        '" text-anchor="'+(center?'middle':'start')+'">'+escape(s)+'</text>');
    }
    function box(x,y,w,h,color){
      parts.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="'+color+'"/>');
    }
    text(26,34,clip(title,Math.floor(width/15)),23,'#143c47',700);
    const method=rowTree||columnTree?'  ·  '+AtlasTrees.description(metric)+' · Average linkage':'';
    const count=(preview?'First '+shown.length+' of ':'')+rows.length+(rows.length===1?' field':' fields');
    const size=grouped?trees.columns.length+' classes  ·  '+trees.rows.length+' fields  ·  '+rows.length+' × '+columns.length+' displayed':
      columns.length+' classes  ·  '+count+'  ·  Including inherited fields';
    text(26,57,size+method,13,'#516b74');
    states.forEach((s,i)=>{
      const [code,bg,ink]=palette[s],x=26+i*167;
      box(x,73,38,20,bg);text(x+19,87,code,11,ink,650,true);text(x+46,87,s);
    });
    let y=104;
    if(extra){
      text(26,y+10,[...cuts,grouped?'Triangles mark groups. Mixed cells show present / total.':'All members shown.'].join('  ·  '),12,'#87501d',600);
      y+=extra;
    }
    if(columnTree){
      const tree=AtlasTrees.draw(columnTree,'column',top-4,i=>fieldWidth+(i+.5)*cellWidth-1,false,
        {...p?.column,start:fieldWidth,end:fieldWidth+cellWidth*columns.length});
      parts.push('<g id="columnDendrogram" transform="translate(0 '+y+')">'+tree.markup+'</g>');
      text(26,y+39,'Class similarity',14,'#143c47',700);
      text(26,y+62,AtlasTrees.percent(1-columnTree.distance)+' at widest join',12,'#516b74');
      text(26,y+81,'100% nearest the class labels',12,'#516b74');
      y+=top;
    }
    if(rowTree){
      const tree=AtlasTrees.draw(rowTree,'row',left-10,i=>y+(1+Math.floor(i/block))*36+(i+.5)*rowH-1,false,
        {...p?.row,start:y+36,end:y+shown.length*rowH+36*Math.ceil(shown.length/block)});
      parts.push('<g id="rowDendrogram" transform="translate(20 0)">'+tree.markup+'</g>');
      text(26,y+21,AtlasTrees.percent(Math.min(1-rowTree.distance,(p?.row.cut??100)/100))+'  →  100%',12,'#316570',650);
    }
    shown.forEach((row,index)=>{
      if(index%block===0){
        box(21+left,y,width-42-left,32,'#e4ecee');
        text(30+left,y+20,'Field',12,'#234451',700);
        columns.forEach((c,i)=>{
          parts.push('<g><title>'+escape(c.band?.folded?c.band.ids.join(', '):label(c))+'</title>');
          text(fieldWidth+(i+.5)*cellWidth,y+20,clip(name(c),Math.floor((cellWidth-5)/7)),11,'#234451',700,true);
          parts.push('</g>');
        });
        y+=36;
      }
      parts.push('<g><title>'+escape(row.band?.folded?row.band.ids.join(', '):row.name+' · '+row.title)+'</title>');
      if(index%2===1)box(21+left,y,fieldWidth-left-25,rowH-2,'#f6f9fa');
      const rowName=row.band?.folded?row.band.ids.length+' fields  ·  '+row.name:row.name;
      text(30+left,y+rowH/2+3.5,clip(rowName,32),12,'#264650',550);
      row.cells.forEach((s,i)=>{
        const x=fieldWidth+i*cellWidth,mid=x+cellWidth/2-1;
        const aggregate=typeof s!=='string';
        if(aggregate)parts.push('<g data-counts="'+s.counts.join(',')+'"><title>'+AtlasCuts.breakdown(s)+'</title>');
        if(aggregate&&!s.uniform){
          let offset=x;
          s.counts.forEach((n,k)=>{
            if(!n)return;
            const w=(cellWidth-2)*n/s.total;
            parts.push('<rect x="'+offset+'" y="'+y+'" width="'+w+'" height="'+(rowH-2)+'" fill="'+palette[states[k]][1]+'"/>');
            offset+=w;
          });
          const value=AtlasCuts.fraction(s),w=value.length*6.5+10;
          box(mid-w/2,y+5,w,16,'#ffffff');
          text(mid,y+17,value,11,'#234451',650,true);
        }else{
          const [code,bg,ink]=palette[aggregate?s.uniform:s];
          box(x,y,cellWidth-2,rowH-2,bg);
          text(mid,y+rowH/2+2.5,code,11,ink,600,true);
        }
        if(aggregate)parts.push('</g>');
      });
      parts.push('</g>');
      y+=rowH;
    });
    if(!preview)text(26,y+25,'LinkML Atlas  ·  Matched by exact field name  ·  Required takes precedence over recommended',11,'#516b74');
    return parts.join('')+'</g></svg>';
  }

  function create({$,html,button,fieldDetails,pair,comparePair}){
    const head=$('matrixHeader'),body=$('matrixRows'),scroll=$('matrixScroll');
    const search=$('matrixSearch'),column=$('matrixColumn'),sort=$('matrixSort'),picker=$('matrixPicker');
    const query=$('matrixClassSearch'),selectedOnly=$('matrixSelected'),choices=$('matrixChoices');
    const scopeButtons=new Map(),legend=new Map(),hint=$('matrixHint');
    const cuts=AtlasCuts.create({$,html,button,palette,refresh});
    const trees=AtlasTrees.create({$,html,button,filter,comparePair,locate,cuts});
    let arranged,projection,displayColumns=[];
    let classes,presets,columns=[],rows=[],visible=[],scope,state,selection,followingPair=false,page=0;
    const ids=()=>columns.map(c=>c.id);
    const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const perPage=()=>Math.max(1,Math.floor(6000/displayColumns.length));
    const option=(el,id,name)=>{html(el,'option',name).value=id};
    const statusCode=(el,s)=>{
      const [code,bg,ink]=palette[s];
      el.style.setProperty('--tile',bg);el.style.setProperty('--tileInk',ink);
      el.textContent=code;
    };
    for(const [key,[title,info]] of Object.entries(scopes)){
      const b=button($('matrixScopes'),title,()=>{scope=key;filter()});
      b.title=info;b.dataset.scope=key;
      scopeButtons.set(key,html(b,'span','','total'));
    }
    for(const s of states){
      const b=button($('matrixLegend'),'',()=>{state=state===s?'':s;filter()});
      b.dataset.state=s;
      statusCode(html(b,'span',null,'matrixKey'),s);
      html(b,'span',s);legend.set(s,html(b,'strong'));
    }

    function reset(map,examples,initialCluster){
      trees.reset(initialCluster);cuts.reset(initialCluster);arranged=projection=null;displayColumns=[];
      classes=map;presets=examples;
      rows=[];columns=[];visible=[];followingPair=false;selection=null;
      if(picker.open)picker.close();
      for(const el of [head,body,column,choices,$('matrixPresets')])el.replaceChildren();
    }
    function show(launch){
      if(launch||!columns.length||followingPair&&!same(ids(),pair())){
        followingPair=!launch&&!presets.length;
        select(launch||presets[0]?.classes||pair());
      }else enableDownloads();
    }
    function select(names){
      columns=names.map(id=>classes.get(id));
      rows=build(columns);
      const preset=presets.find(p=>same(p.classes,names));
      const title=preset?.label||names.length+' classes';
      $('chooseMatrix').textContent=title;
      $('chooseMatrix').setAttribute('aria-label','Choose classes · '+title);
      column.replaceChildren();option(column,'','Any class');
      for(const c of columns)option(column,c.id,label(c));
      scroll.scrollLeft=0;
      sort.value='variation';clear();
    }
    function clear(){
      search.value=column.value=state='';scope='all';filter();
    }
    function enableDownloads(){
      $('classCSV').disabled=$('matrixSVG').disabled=!visible.length;
    }
    function filter(){
      const term=compact(search.value),index=column.selectedIndex-1;
      const matching=rows.filter(r=>!term||r.keys.some(k=>k.includes(term)));
      const inState=(r,s)=>index<0?r.counts[s]>0:r.cells[index]===s;
      const subset=state?matching.filter(r=>inState(r,state)):matching;
      for(const [key,total] of scopeButtons){
        total.textContent=subset.filter(scopes[key][2]).length;
        total.parentElement.setAttribute('aria-pressed',scope===key);
      }
      const scoped=matching.filter(scopes[scope][2]);
      for(const [s,total] of legend){
        total.textContent=scoped.filter(r=>inState(r,s)).length;
        const b=total.parentElement;
        b.setAttribute('aria-pressed',s===state);
        b.title=total.textContent+' fields '+s.toLowerCase()+' in '+(column.value||'at least one class');
      }
      const settings=trees.configure();
      arranged=AtlasTrees.arrange(columns,subset.filter(scopes[scope][2]),settings);
      if(!settings.byRows)arranged.rows=sorted(arranged.rows,sort.value);
      cuts.arrange(arranged,settings);
      $('matrixClear').hidden=!search.value&&!column.value&&!state&&scope==='all';
      $('matrixEmpty').hidden=!!arranged.rows.length;
      $('matrixEmpty').textContent=rows.length?'No matching fields. Try clearing the filters.':'These classes have no fields.';
      page=0;scroll.scrollTop=0;refresh();
    }
    // A cut or branch toggle only changes the projection of the filtered trees.
    function refresh(axis,node){
      const top=scroll.scrollTop,left=scroll.scrollLeft;
      const anchor=visible[page*perPage()]?.band?.start;
      projection=cuts.update();
      displayColumns=projection.columns;visible=projection.rows;
      const member=node&&AtlasCluster.leaves(node)[0];
      const index=axis==='row'?visible.findIndex(r=>r.name===member):
        visible.findIndex(r=>r.band.start+r.band.ids.length>anchor);
      page=Math.floor(Math.max(0,index)/perPage());
      enableDownloads();
      renderHeader();trees.header(arranged,projection);renderRows();
      scroll.scrollTop=top;scroll.scrollLeft=left;
      if(node){
        const target=axis==='row'?body.rows[index%perPage()]?.cells[0]:
          head.cells[displayColumns.findIndex(c=>c.id===member)+1];
        const trigger=target?.querySelector('.cutToggle');
        trigger?.focus({preventScroll:true});
        trigger?.scrollIntoView?.({block:'nearest',inline:'nearest'});
      }
    }
    function renderHeader(){
      head.replaceChildren();
      const first=html(head,'th');first.scope='col';
      html(first,'strong',projection.row.collapsed.size?'Field group':'Field');
      html(first,'small',projection.grouped?'Present / total':'In classes');
      displayColumns.forEach(c=>{
        const th=html(head,'th');th.scope='col';
        const counts=emptyCounts();
        const {band}=c;
        for(const row of arranged.rows){
          for(let i=band.start;i<band.start+band.ids.length;i++)counts[row.cells[i]]++;
        }
        const toggle=cuts.toggleButton(th,band,'column');
        const b=band.folded?toggle:button(th,'',()=>{column.value=c.id===column.value?'':c.id;filter()});
        if(band.folded){
          b.textContent='';b.classList.add('columnGroup');
          if(band.ids.includes(column.value))b.classList.add('includesTarget');
        }else{
          b.setAttribute('aria-pressed',c.id===column.value);
          b.title=label(c)+'\n'+states.map(s=>counts[s]+' '+s.toLowerCase()).join(' · ')+'\nSelect to target the status filter';
          b.setAttribute('aria-label',b.title);
        }
        const name=html(b,'span',null,'matrixName');
        const parts=AtlasCuts.caption(band).split(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
        for(const [j,part] of parts.entries()){
          if(j)html(name,'wbr');
          name.append(part);
        }
        const bar=html(b,'span',null,'matrixBar');
        for(const s of states){
          const part=html(bar,'i');part.style.background=palette[s][1];part.style.flexGrow=counts[s];
        }
        const present=arranged.rows.length-counts.Absent;
        html(b,'span',band.folded?'+ Expand '+band.ids.length:present+(present===1?' field':' fields'),'matrixUseCount');
      });
    }
    function renderRows(){
      const start=page*perPage(),end=Math.min(visible.length,start+perPage());
      const count=$('matrixCount');
      count.textContent=arranged.rows.length+' of '+rows.length+' fields';
      if(visible.length>perPage()){
        button(count,'‹',()=>{page--;renderRows()}).disabled=!page;
        html(count,'span',(start+1)+'–'+end);
        button(count,'›',()=>{page++;renderRows()}).disabled=end>=visible.length;
      }
      const fragment=document.createDocumentFragment();
      for(const row of visible.slice(start,end)){
        const tr=html(fragment,'tr');tr.dataset.field=row.name;
        const th=html(tr,'th');th.scope='row';th.title=[row.name,row.title,row.uri].filter(Boolean).join(' · ');
        const toggle=cuts.toggleButton(th,row.band,'row');
        if(row.band.folded){
          th.title=toggle.title;
          html(toggle,'span',row.band.ids.length+' fields');
          html(toggle,'span',row.name,'cutExample');
        }else{
          html(th,'strong',row.name);html(th,'small',row.coverage+'/'+columns.length);
        }
        row.cells.forEach((s,i)=>{
          const td=html(tr,'td'),c=displayColumns[i],use=row.uses[i];
          td.dataset.class=c.id;
          if(c.band.ids.includes(column.value))td.className='matrixTarget';
          if(typeof s!=='string'){
            td.dataset.state=s.uniform||'Mixed';
            cuts.summary(td,row.band,c.band,s);
            return;
          }
          td.dataset.state=s;
          const info=[label(c),row.name,s,use?.range,use?.cardinality].filter(Boolean).join(' · ');
          td.title=info;
          const el=html(td,use?'button':'span',null,'matrixTile');
          statusCode(el,s);el.setAttribute('aria-label',info);
          if(use){el.setAttribute('aria-haspopup','dialog');el.tabIndex=-1}
        });
      }
      body.replaceChildren(fragment);
      const first=body.querySelector('td button');if(first)first.tabIndex=0;
      scroll.scrollTop=0;trees.page(start);
    }
    function locate(names){
      const members=new Set(names);
      cuts.reveal(members);
      page=Math.floor(visible.findIndex(r=>members.has(r.name))/perPage());
      renderRows();
      const matches=[...body.rows].filter(tr=>members.has(tr.dataset.field));
      for(const tr of matches)tr.classList.add('located');
      matches[0].scrollIntoView?.({block:'start',inline:'nearest'});
      scroll.focus({preventScroll:true});
      hint.textContent=matches.length+' of '+names.length+' selected fields on this page. Select a cell to inspect it.';
    }
    // One tab stop inside the matrix. Arrow keys visit the next populated cell.
    body.onclick=e=>{
      const b=e.target.closest('td button:not(.matrixSummary)');
      if(b)fieldDetails.show(b.parentElement.dataset.class,b.closest('tr').dataset.field);
    };
    function highlight(e){
      const td=e.target.closest('td');
      if(!td)return;
      hint.textContent=td.querySelector('.matrixSummary')?td.title:
        td.title+'  ·  '+td.parentElement.cells[0].title.split(' · ').slice(1).join(' · ');
      if(e.type==='focusin'&&e.target.matches('button')){
        const old=body.querySelector('td button[tabindex="0"]');
        if(old)old.tabIndex=-1;
        e.target.tabIndex=0;
      }
    }
    body.onmouseover=body.onfocusin=highlight;
    body.onmouseleave=body.onfocusout=trees.restoreHint;
    body.onkeydown=e=>{
      const move={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!move||!e.target.closest('td button'))return;
      e.preventDefault();
      const cell=e.target.parentElement;
      let x=cell.cellIndex,y=cell.parentElement.sectionRowIndex;
      while(true){
        x+=move[0];y+=move[1];
        const next=body.rows[y]?.cells[x];if(!next||!x)break;
        const b=next.querySelector('button');
        if(b){b.focus({preventScroll:true});b.scrollIntoView?.({block:'nearest',inline:'nearest'});break}
      }
    };

    function matches(){
      const q=compact(query.value);
      return [...classes.values()].filter(c=>(!selectedOnly.checked||selection.has(c.id))&&
        (!q||compact(c.id).includes(q)||compact(c.label).includes(q)));
    }
    function selectionCount(){
      $('matrixSelectedCount').textContent=selection.size+' selected'+(selection.size<2?' · Choose at least two':'');
      $('matrixApply').disabled=selection.size<2;
    }
    function list(){
      const items=matches().sort((a,b)=>a.id.localeCompare(b.id));
      const fragment=document.createDocumentFragment();
      for(const c of items){
        const line=html(fragment,'label'),input=html(line,'input');
        input.type='checkbox';input.value=c.id;input.checked=selection.has(c.id);
        html(line,'span',label(c));
        input.onchange=()=>{
          if(input.checked)selection.add(c.id);else selection.delete(c.id);
          if(selectedOnly.checked)line.remove();
          selectionCount();
        };
      }
      if(!items.length)html(fragment,'p','No matching classes.');
      choices.replaceChildren(fragment);choices.scrollTop=0;
      selectionCount();
    }
    function draft(names){
      selection=new Set(names);query.value='';selectedOnly.checked=false;list();
    }
    $('chooseMatrix').onclick=()=>{
      const examples=$('matrixPresets');examples.replaceChildren();
      for(const p of presets)button(examples,p.label,()=>draft(p.classes),'jump');
      button(examples,'Current pair',()=>draft(pair()),'jump');
      draft(ids());picker.showModal();query.focus();
    };
    query.oninput=selectedOnly.onchange=list;
    $('matrixAdd').onclick=()=>{for(const c of matches())selection.add(c.id);list()};
    $('matrixNone').onclick=()=>draft([]);
    $('matrixCancel').onclick=()=>picker.close();
    $('matrixApply').onclick=()=>{
      picker.close();
      if(same([...selection],ids()))return;
      followingPair=same([...selection],pair());
      select([...selection]);
    };
    search.oninput=column.onchange=sort.onchange=filter;
    $('matrixClear').onclick=clear;
    const exportCSV=()=>download('class-matrix.csv',csv(arranged.columns,arranged.rows));
    $('matrixSVG').onclick=()=>download('class-matrix.svg',svg(displayColumns,visible,$('pairSchema').textContent,'Field status',{...arranged,projection}),'image/svg+xml');
    return {reset,show,exportCSV};
  }
  return {build,sorted,csv,svg,scopes,create};
})();
