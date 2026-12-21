// Compare effective uses in one schema, independent of the drawing and its filters.
const AtlasClassCompare=(()=>{
  'use strict';
  const scopes={all:'All',shared:'Shared',left:'A only',right:'B only',
    constraint:'Constraints',guidance:'Guidance only',same:'Same rules'};
  const order=['constraint','guidance','left','right','same'];
  const flags={identifier:'Identifier',key:'Key',multivalued:'Multivalued',
    inlined:'Inlined',designatesType:'Type designator'};
  const facets={range:'Range',cardinality:'Cardinality',pattern:'Pattern',
    minimumValue:'Minimum',maximumValue:'Maximum',role:'Role',...flags};
  const presence=a=>a.required?'Required':a.recommended?'Recommended':'Optional';
  const compact=s=>String(s??'').toLowerCase().replace(/[\s_-]+/g,'');
  // The projection stores a human-readable label for simple range unions.
  // Match the actual alternatives, including their operator, in any order.
  function rangeKey(a){
    const expr=a.rangeExpression;
    if(!expr)return JSON.stringify(a.range);
    const op=expr.any_of?'any_of':'exactly_one_of';
    return JSON.stringify([expr.range,op,expr[op].map(x=>x.range).sort()]);
  }
  function compare(left,right){
    const fields=c=>new Map(c.attributes.map(a=>[a.name,a]));
    const x=fields(left),y=fields(right),rows=[];
    for(const name of new Set([...x.keys(),...y.keys()])){
      const a=x.get(name),b=y.get(name),changes=[];
      let kind=a?'left':'right';
      if(a&&b){
        if(!!a.required!==!!b.required)changes.push('Presence');
        for(const [key,label] of Object.entries(facets)){
          const value=s=>key==='range'?rangeKey(s):Object.hasOwn(flags,key)?!!s[key]:s[key]??null;
          if(value(a)!==value(b))changes.push(label);
        }
        kind=changes.length?'constraint':'same';
        if(!changes.includes('Presence')&&presence(a)!==presence(b)){
          changes.push('Recommendation');
          if(kind==='same')kind='guidance';
        }
      }
      rows.push({name,a,b,kind,changes});
    }
    return rows.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||a.name.localeCompare(b.name));
  }

  function declarations(classes,c,field){
    // A single declaredOn cannot explain fields supplied by multiple mixins.
    const found=[],seen=new Set();
    function walk(cls){
      if(!cls||seen.has(cls.id))return;
      seen.add(cls.id);
      const use=cls.attributes.find(x=>x.name===field.name&&x.declared);
      if(use)found.push(cls.id+' ('+presence(use).toLowerCase()+')');
      for(const id of [cls.isA,...cls.mixins])walk(classes.get(id));
    }
    walk(c);
    return found.join(' · ')||field.declaredOn;
  }

  function csv(classes,left,right,rows){
    const keys=['label','uri','presence',...Object.keys(facets),'declarations'];
    const header=['field','comparison','differences',...['A','B'].flatMap(side=>
      [side+'_class',...keys.map(k=>side+'_'+k)])];
    const values=(c,s)=>{
      const record=s?{...s,presence:presence(s),declarations:declarations(classes,c,s)}:{};
      return [c.id,...keys.map(k=>record[k])];
    };
    return formatCSV([header,...rows.map(r=>[r.name,scopes[r.kind],r.changes.join(' | '),
      ...values(left,r.a),...values(right,r.b)])]);
  }

  function formatCSV(records){
    const quote=v=>{
      let s=String(v??'');
      if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    return records.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  function download(name,data,type='text/csv'){
    const file=new Blob([type==='text/csv'?'\uFEFF':'',data],{type:type+';charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download=name.replace(/[^\w.-]/g,'_');
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }

  function create({$,html,button,fieldDetails}){
    const dialog=$('classComparison'),aSelect=$('classLeft'),bSelect=$('classRight');
    const presets=$('comparePreset'),search=$('classFieldSearch'),required=$('classRequired');
    const type=$('classFieldKind'),body=$('classRows'),scopeButtons=new Map();
    let classes,pairs,left,right,previousAnchor,scope,rows=[],visible=[];
    const matrix=AtlasClassMatrix.create({$,html,button,fieldDetails,pair:()=>[left.id,right.id],
      comparePair:(a,b)=>{choose(a,b);showMode(false);$('pairMode').focus()}});
    const label=c=>c.label&&c.label!==c.id?c.id+' · '+c.label:c.id;
    const option=(select,value,text)=>{html(select,'option',text).value=value};
    for(const [key,title] of Object.entries(scopes)){
      const b=button($('pairScopes'),title,()=>{scope=key;filter()});
      b.dataset.scope=key;
      scopeButtons.set(key,html(b,'span','','total'));
    }

    function setGraph(graph){
      if(dialog.open)dialog.close();
      left=right=previousAnchor=null;rows=[];visible=[];
      for(const el of [aSelect,bSelect,presets,body])el.replaceChildren();
      classes=new Map(graph.subgraph?[]:graph.classes.map(c=>[c.id,c]));
      pairs=graph.profile?.comparisons||[];
      matrix.reset(classes,graph.profile?.matrices||[],graph.initialCluster);
      showMode(false);
      if(classes.size<2)return;
      $('pairSchema').textContent=[graph.profile?.shortName||graph.schemaName,
        graph.profile?.release||graph.version].filter(Boolean).join(' · ');
      presets.hidden=!pairs.length;
      option(presets,'','Example pairs');presets.firstChild.disabled=true;
      pairs.forEach((p,i)=>option(presets,i,p.label));
    }
    function showMode(isMatrix,ids){
      dialog.classList.toggle('withMatrix',isMatrix);
      $('matrixMode').autofocus=isMatrix;
      $('pairMode').autofocus=!isMatrix;
      $('matrixMode').setAttribute('aria-pressed',isMatrix);
      $('pairMode').setAttribute('aria-pressed',!isMatrix);
      $('pairPanel').hidden=isMatrix;
      presets.hidden=isMatrix||!pairs.length;
      $('matrixPanel').hidden=$('chooseMatrix').hidden=$('matrixSVG').hidden=!isMatrix;
      $('classCSV').title=isMatrix?'Download every filtered field and class individually in matrix order':'Download the filtered rows as CSV';
      if(isMatrix)matrix.show(ids);
      else $('classCSV').disabled=!visible.length;
    }
    $('matrixMode').onclick=()=>showMode(true);
    $('pairMode').onclick=()=>showMode(false);
    function openMatrix(ids,anchor){
      if(ids.length<2||new Set(ids).size!==ids.length||ids.some(id=>!classes.has(id)))return;
      open(ids[0],ids[1],anchor,ids);
    }
    function open(anchor,other,graphAnchor=anchor,ids){
      if(classes.size<2)return;
      if(other!=null&&(!classes.has(anchor)||!classes.has(other)||anchor===other))return;
      if(!aSelect.options.length){
        for(const id of [...classes.keys()].sort((a,b)=>a.localeCompare(b))){
          option(aSelect,id,label(classes.get(id)));option(bSelect,id,label(classes.get(id)));
        }
      }
      if(other!=null||!left||graphAnchor!==previousAnchor){
        const id=classes.has(anchor)?anchor:pairs[0]?.left||aSelect.value;
        const preset=pairs.find(p=>p.left===id)||pairs.find(p=>p.right===id);
        const partner=preset&&[preset.left,preset.right].find(x=>x!==id);
        choose(id,other??partner??suggest(classes.get(id)));
        previousAnchor=graphAnchor;
        showMode(!!ids,ids);
      }
      if(!dialog.open)dialog.showModal();
    }
    // Give an unconfigured class a useful starting point with a similar field set.
    function suggest(c){
      const names=new Set(c.attributes.map(s=>s.name));
      let best=-1,id;
      for(const candidate of classes.values()){
        if(candidate===c)continue;
        let overlap=0;
        for(const a of candidate.attributes)if(names.has(a.name))overlap++;
        const score=overlap/Math.max(1,names.size+candidate.attributes.length-overlap);
        if(score>best){best=score;id=candidate.id}
      }
      return id;
    }
    function choose(a,b,keep=false){
      left=classes.get(a);right=classes.get(b);
      function picker(side,select,c,other){
        select.value=c.id;
        for(const item of select.options)item.disabled=item.value===other.id;
        const count=c.attributes.length;
        $(side+'Summary').textContent=count+(count===1?' field':' fields')+' · '+
          c.attributes.filter(x=>x.required).length+' required';
        $(side+'Header').textContent=(side==='left'?'A  ·  ':'B  ·  ')+(c.label||c.id);
        $(side+'Header').title=label(c);
      }
      picker('left',aSelect,left,right);picker('right',bSelect,right,left);
      const index=pairs.findIndex(p=>p.left===a&&p.right===b);
      presets.value=index<0?'':index;
      rows=compare(left,right);
      if(keep)filter();else clear();
    }
    function clear(){
      search.value='';type.value='all';required.checked=false;scope='all';filter();
    }
    function filter(){
      const q=compact(search.value);
      const matches=(r,k)=>k==='all'||r.kind===k||(k==='shared'&&r.a&&r.b);
      const base=rows.filter(({a,b})=>{
        const uses=[a,b].filter(Boolean);
        return (type.value==='all'||uses.some(x=>classes.has(x.range)===(type.value==='reference')))&&
          (!required.checked||uses.some(x=>x.required))&&
          (!q||uses.some(x=>[x.name,x.label,x.range,x.uri].some(v=>compact(v).includes(q))));
      });
      const counts={};
      for(const [key,total] of scopeButtons){
        counts[key]=base.filter(r=>matches(r,key)).length;
        total.textContent=counts[key];
        total.parentElement.setAttribute('aria-pressed',key===scope);
      }
      const segments=$('pairDistribution').children;
      ['left','shared','right'].forEach((key,i)=>{segments[i].style.flexGrow=counts[key]});
      visible=base.filter(r=>matches(r,scope));
      $('pairResult').textContent=visible.length+' of '+rows.length+' fields';
      $('clearPair').hidden=scope==='all'&&!search.value&&!required.checked&&type.value==='all';
      $('classCSV').disabled=!visible.length;
      $('pairEmpty').hidden=!!visible.length;
      $('pairEmpty').textContent=rows.length?'No fields match these filters.':'Neither class defines fields.';
      body.replaceChildren();
      const fragment=document.createDocumentFragment();
      for(const row of visible)renderRow(fragment,row);
      body.append(fragment);$('pairScroll').scrollTop=0;
    }

    function renderRow(parent,row){
      const {name,a,b,kind,changes}=row;
      const tr=html(parent,'tr');tr.dataset.kind=kind;tr.dataset.field=name;
      const field=html(tr,'th');field.scope='row';
      const expand=button(field,'',()=>{
        const open=expand.getAttribute('aria-expanded')==='true';
        expand.setAttribute('aria-expanded',!open);
        if(open){tr.nextElementSibling.remove();return}
        const details=document.createElement('tr');tr.after(details);
        details.dataset.details=name;
        const td=html(details,'td');td.colSpan=4;
        const grid=html(td,'div',null,'pairDetails');
        detail(grid,'A',left,a,changes);detail(grid,'B',right,b,changes);
        const scroll=$('pairScroll');
        if(details.getBoundingClientRect().bottom>scroll.getBoundingClientRect().bottom){
          tr.scrollIntoView?.({block:'start'});
        }
      },'expandField');
      expand.setAttribute('aria-expanded','false');
      const text=html(expand,'span');html(text,'strong',name);
      const title=(a||b).label;
      if(title&&compact(title)!==compact(name))html(text,'small',title);
      for(const s of [a,b]){
        const td=html(tr,'td');
        if(!s){html(td,'span','—  Absent','pairAbsent');continue}
        const chip=html(td,'span',presence(s),'presence');
        chip.dataset.presence=presence(s);
        if(changes.includes('Presence')||changes.includes('Recommendation'))chip.classList.add('differs');
        const spec=html(td,'div',null,'pairSpec');
        html(spec,'span',s.range,changes.includes('Range')?'differs':'');
        html(spec,'code',s.cardinality,changes.includes('Cardinality')?'differs':'');
      }
      const status=html(tr,'td');
      html(status,'span',scopes[kind],'pairStatus');
      if(kind==='constraint')html(status,'small',changes.join(' · '));
    }
    function detail(parent,side,c,s,changes){
      const panel=html(parent,'div',null,'side'+side);
      const heading=html(panel,'div',null,'pairDetailHeading');
      html(heading,'strong',side+' · '+label(c));
      if(!s){html(panel,'p','Field absent');return}
      button(heading,'Inspect field',()=>fieldDetails.show(c.id,s.name),'jump inspectUse');
      const dl=html(panel,'dl');
      function fact(k,v){
        if(v==null||v==='')return;
        const cls=changes.includes(k)?'differs':'';
        html(dl,'dt',k,cls);html(dl,'dd',v,cls);
      }
      fact('Title',s.label!==s.name?s.label:'');fact('Slot URI',s.uri);
      fact('Declarations',declarations(classes,c,s));
      for(const [k,key] of Object.entries(facets)){
        if(k==='range'||k==='cardinality')continue;
        const value=Object.hasOwn(flags,k)?(s[k]?'Yes':'No'):s[k];
        if(changes.includes(key)||(Object.hasOwn(flags,k)?s[k]:value!=null&&value!==''))fact(key,value??'None');
      }
      if(s.description)html(panel,'p',s.description);
      if(s.examples?.length)html(panel,'p','Example · '+s.examples[0],'pairExample');
    }

    aSelect.onchange=bSelect.onchange=()=>choose(aSelect.value,bSelect.value);
    presets.onchange=()=>{const p=pairs[presets.value];if(p)choose(p.left,p.right)};
    $('swapClasses').onclick=()=>choose(right.id,left.id,true);
    type.onchange=required.onchange=search.oninput=filter;
    $('clearPair').onclick=clear;
    $('closeComparison').onclick=()=>dialog.close();
    $('pairHelp').onclick=()=>{
      const rules=$('pairRules');rules.hidden=!rules.hidden;
      $('pairHelp').setAttribute('aria-expanded',!rules.hidden);
    };
    $('classCSV').onclick=()=>{
      if(!$('matrixPanel').hidden)matrix.exportCSV();
      else download(left.id+'-vs-'+right.id+'.csv',csv(classes,left,right,visible));
    };
    return {open,openMatrix,setGraph};
  }
  return {create,compare,csv,presence,compact,formatCSV,download};
})();
