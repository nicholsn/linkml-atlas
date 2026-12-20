// This editor only receives the sanitized, already clipped drawing. Nothing
// about unchecked items or edit history is saved in the recipient's file.
const AtlasPreview=(()=>{
  // Use the text that survived clipping. Treat values as literals, including
  // punctuation in identifiers. A billing order of 1 should not hide 10.
  const normalize=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
  const literal=s=>s.trim().replace(/…$/u,'').trim();
  function contains(text,key){
    if(!key||!text)return false;
    const value=normalize(text);
    if(!/^\d+(?:\.\d+)?$/.test(key))return value.includes(key);
    return value.match(/\d+(?:\.\d+)?/g)?.includes(key)??false;
  }
  const matchesValue=(row,key)=>row.parts.some(part=>contains(part,key));
  // Across group toggles a link may split into individual arrows or merge
  // into a summary. A hidden connection must not reappear under a new ID.
  function inheritedHides(review,hidden,edges){
    const guarded=new Set();
    if(!review||!hidden.size)return guarded;
    const withheld=new Map();
    for(const id of hidden.keys()){
      const [owner,field]=id.split(':');
      const sources=review.links.get(owner);
      if(!sources)continue;
      for(const source of sources){
        // A plain edge property isn't printed on its summary arrow.
        if(!field||source.id!==owner)withheld.set(source.id,owner);
      }
    }
    for(const e of edges){
      for(const {id,from,to} of review.links.get(e.id)){
        if((withheld.has(id)&&withheld.get(id)!==e.id)||
           (from!==e.source&&hidden.has(from))||(to!==e.target&&hidden.has(to))){
          guarded.add(e.id);
        }
      }
    }
    for(const {kind,caption,summary,members} of review.choices){
      const sources=kind==='types'?members:caption?[caption]:[];
      if(sources.some(id=>hidden.has(id)||hidden.has(id+(kind==='types'?':type':':label')))){
        guarded.add(summary+':label');
      }
    }
    return guarded;
  }
  function checklist(model,hidden=new Map(),review,enabled){
    const {nodes,edges,map}=model.placed;
    const rows={nodes:[],edges:[],values:[],labels:[],groups:[]};
    const rules=new Map(),covered=new Set();
    const guarded=inheritedHides(review,hidden,edges);
    const membership=new Map();
    for(const group of review?.choices||[]){
      const {members,internal}=group;
      const detail=members.length+(members.length===1?' member':' members')+' · '+
        internal+(internal===1?' internal link':' internal links');
      rows.groups.push({...group,group:true,detail});
      for(const id of members)membership.set(id,group.label);
    }
    function subtitleParts(n){
      if(n.withoutType)return ['',n.subtitle||''];
      const [type,...rest]=(n.subtitle||'').split(' · ');
      return [type,rest.join(' · ')];
    }
    function add(tab,id,label,detail,parents=[],text=label){
      rows[tab].push({id,label,detail,parents,text});
    }
    // One entry per displayed value, independent of repeated text in the
    // descriptions used for searching. Indices locate SVG text runs, never IDs
    // from the source bundle. Plain graph labels are also inspected for matches.
    function value(parent,key,label,detail,indices,text=label,parts=[label],plain=false){
      rows[plain?'labels':'values'].push({id:parent.id+':'+key,label,detail,parents:[parent.id],
        text:literal(text),parts,indices});
    }
    for(const n of nodes){
      const info=n.subtitle||(n.rel?'Relationship class':'Class');
      add('nodes',n.id,n.label,[info,n.summary?'Summary only':membership.get(n.id)].filter(Boolean).join(' · '));
      const nameRuns=n.names?.length===2?[0,1]:[0];
      value(n,'label',n.label,n.record?'Record name · '+(n.subtitle||'Record'):'Class name',
        nameRuns,n.label,[n.label],!n.record);
      if(n.record){
        const [type,detail]=subtitleParts(n);
        if(type)value(n,'type',type,'Type · '+n.label,[nameRuns.length]);
        if(detail)value(n,'detail',detail,'Detail · '+n.label,[nameRuns.length]);
      }
      let pos=n.mixin||n.abstract||n.rel||n.typeNode?2:1;
      n.lines.forEach((a,i)=>{
        if(a.more){
          value(n,i,'+'+a.more+' more','Field count · '+n.label,[pos++]);
        }else if(a.delta){
          value(n,i+'name',a.name,'Attribute · '+n.label,[pos++],a.name,[a.name],true);
          for(const side of ['before','after']){
            const prefix=side==='before'?'Before':'After';
            value(n,i+side,prefix+' · '+a.delta[side],n.label+' · '+a.name,[pos++],a.delta[side],[a.delta[side]]);
            rows.values.at(-1).parents.push(n.id+':'+i+'name');
          }
        }else{
          value(n,i,a.name+' · '+a.range,'Attribute · '+n.label,[pos,pos+1],a.name,[a.name,a.range]);
          pos+=2;
        }
      });
    }
    for(const [index,e] of edges.entries()){
      const endpoints=map.get(e.source).label+' → '+map.get(e.target).label;
      const {top,sub,extra}=e.tag;
      const number='Link '+(index+1);
      add('edges',e.id,top,[endpoints,sub,extra,number].filter(Boolean).join('  ·  '),[e.source,e.target],e.label);
      const owner=number+' · '+e.label+' · '+endpoints;
      value(e,'predicate',top,'Relationship name · '+endpoints,[0],e.label,[top,e.label],!e.record||!e.qualified);
      for(const key of ['sub','extra']){
        const line=e.tag[key];
        if(!line)continue;
        const badge=key==='extra'?line.replace(/   \+\d+$/,''):line;
        const text=e.record&&badge.includes(' · ')?badge.slice(badge.indexOf(' · ')+3):badge;
        value(e,key,line,owner,[key==='sub'?1:2],text,[badge]);
      }
    }
    const slots=rows.values.concat(rows.labels);
    const byId=new Map([...rows.nodes,...rows.edges,...slots].map(row=>[row.id,row]));
    const blocked=row=>row.group?
      [row.summary,row.summary+':label',row.summary+':detail'].some(id=>hidden.has(id)):
      guarded.has(row.id)||covered.has(row.id)||row.parents.some(id=>!included(byId.get(id)));
    const included=row=>row.group?enabled.has(row.id):!hidden.has(row.id)&&!blocked(row);
    const omit=(item,key)=>[hidden,covered,guarded].some(ids=>ids.has(item.id+':'+key));
    function setRule(text,enable){
      const key=normalize(text);
      if(enable&&key)rules.set(key,text);
      else rules.delete(key);
      covered.clear();
      for(const term of rules.keys()){
        for(const row of slots)if(matchesValue(row,term))covered.add(row.id);
        for(const n of nodes)if(n.record&&contains(n.subtitle,term)&&
          !subtitleParts(n).some(part=>contains(part,term))){
          covered.add(n.id+':type');covered.add(n.id+':detail');
        }
      }
    }
    const restricted=text=>[...rules.keys()].some(key=>contains(text,key));
    const neutral=label=>[label,'Item','—','◆'].find(text=>!restricted(text))||'';
    function maskNode(n,index){
      const label=omit(n,'label')?neutral((n.record?'Record ':'Class ')+(index+1)):n.label;
      if(n.record){
        const [type,detail]=subtitleParts(n);
        const subtitle=[!omit(n,'type')&&type,!omit(n,'detail')&&detail].filter(Boolean).join(' · ');
        return {...n,label,names:omit(n,'label')?[label]:n.names,subtitle,
          withoutType:n.withoutType||omit(n,'type')||undefined};
      }
      const lines=[];
      n.lines.forEach((a,i)=>{
        if(omit(n,i)||omit(n,i+'name'))return;
        if(!a.delta){lines.push(a);return}
        const before=omit(n,i+'before'),after=omit(n,i+'after');
        if(!before||!after)lines.push({...a,delta:{
          before:before?neutral('Hidden'):a.delta.before,after:after?neutral('Hidden'):a.delta.after
        }});
      });
      const changes=n.changes?lines.length+(n.changes-n.lines.length):undefined;
      return {...n,label,lines,changes,fieldChange:n.fieldChange&&(lines.length===n.lines.length||lines.some(a=>a.change))};
    }
    function maskEdge(e){
      const tag={...e.tag};
      let label=e.label;
      if(omit(e,'predicate')){
        label=tag.top=neutral('Link');delete tag.total;
        if(tag.counts)tag.counts=[1,...tag.counts.slice(1)];
      }
      if(omit(e,'sub')){
        tag.sub='';
        if(tag.counts)tag.counts=tag.counts.slice(0,1);
      }
      if(omit(e,'extra'))tag.extra='';
      if(!tag.sub&&tag.extra){tag.sub=tag.extra;tag.extra=''}
      if(omit(e,'predicate')||omit(e,'sub')||omit(e,'extra')){
        tag.w=Math.min(tag.w,Math.max(56,tag.top.length*7.9+23,Math.max((tag.sub||'').length,(tag.extra||'').length)*6.7+24));
        tag.h=Math.min(tag.h,tag.extra?65:tag.sub?46:29);
      }
      return {...e,label,tag};
    }
    function filtered(){
      // Removing a link never implicitly removes either endpoint. Disconnected
      // components remain in the drawing at their original coordinates.
      const keep=item=>included(byId.get(item.id));
      return {...model,placed:{groups:model.placed.groups,
        nodes:nodes.filter(keep).map(maskNode),edges:edges.filter(keep).map(maskEdge)}};
    }
    function repeatsName(name){
      return [...hidden.values()].some(text=>contains(name,normalize(literal(text))))||
        [...byId.values()].some(row=>!included(row)&&contains(name,normalize(literal(row.text))));
    }
    // Always audit the newly prepared recipient drawing. Its IDs, text rows
    // and badge positions may all have changed since the source was opened.
    function audit(recipient,title){
      const exported=checklist(recipient).slots;
      for(const key of rules.keys()){
        if(contains(title,key)||exported.some(row=>matchesValue(row,key))||
           recipient.placed.nodes.some(n=>contains(n.subtitle,key))||
           recipient.s.predicates?.some(label=>contains(label,key)))throw Error('Unresolved exclusion');
      }
      const local=new Map();
      // A value can still occur in another group after its original group
      // returns to summary only. Keep the warning until the hide is undone.
      for(const [id,text] of hidden)if(id.includes(':')&&text)local.set(normalize(text),text);
      const hits=[];
      for(const [key,text] of local){
        if(contains(title,key))hits.push({key,text,detail:'Shared view name'});
        for(const row of exported)if(matchesValue(row,key)){
          hits.push({key,text,detail:row.detail,owner:row.parents[0],indices:row.indices});
        }
      }
      return hits;
    }
    return {rows,slots,hidden,included,blocked,guarded,filtered,repeatsName,rules,setRule,restricted,neutral,audit,omit};
  }

  function editor({$,html,download}){
    const dialog=$('sharePreview'),stage=$('previewStage'),list=$('previewList');
    const name=$('previewName'),find=$('previewSearch'),send=$('previewDownload');
    const tabs=[...dialog.querySelectorAll('[data-preview-tab]')];
    const groupTab=tabs.find(btn=>btn.dataset.previewTab==='groups');
    const enabled=new Set();
    let project,review;
    let draft,tab,baseTitle,custom,frame,file,size,render,timer;
    let hits=[],hitKeys=[],cursor=0;
    function clear(){
      clearTimeout(timer);
      send.disabled=$('previewRestart').disabled=true;
      $('previewClear').hidden=true;
      file=null;frame=null;stage.replaceChildren();
    }
    function close(){
      clear();draft=null;list.replaceChildren();name.value='';find.value='';
      hits=[];hitKeys=[];custom=null;$('previewRules').replaceChildren();$('previewLocation').textContent='';
      baseTitle='';render=project=review=null;enabled.clear();dialog.close();
    }
    function scale(){
      if(!frame||!stage.clientWidth||!stage.clientHeight)return;
      const ratio=stage.clientWidth<660?1:Math.min(1,stage.clientWidth/size.w,stage.clientHeight/size.h);
      frame.style.width=stage.clientWidth/ratio+'px';
      frame.style.height=stage.clientHeight/ratio+'px';
      frame.style.transform='scale('+ratio+')';
    }
    if(window.ResizeObserver)new ResizeObserver(scale).observe(stage);
    function mount(candidate){
      clear();
      const el=document.createElement('iframe');
      frame=el;el.id='previewFrame';el.title='Interactive HTML as shared';
      el.setAttribute('sandbox','allow-scripts');
      el.referrerPolicy='no-referrer';
      el.onload=()=>{
        if(frame!==el)return;
        file=candidate;send.disabled=$('previewRestart').disabled=false;
        $('previewClear').hidden=!draft.rules.size||!!hits.length;
        notifyFrame();
      };
      el.srcdoc=candidate.body;
      stage.append(el);scale();
    }
    // Highlighting is a temporary overlay on the unmodified preview. Send
    // only the recipient's own IDs and text positions across the sandbox.
    function notifyFrame(jump=false){
      if(!frame||!file||!hits.length)return;
      const marks=hits.filter(h=>h.owner).map(h=>[h.owner,h.indices]);
      frame.contentWindow?.postMessage({type:'atlas-preview',marks,
        title:hits.some(h=>!h.owner),jump:jump?hits[cursor].owner:null},'*');
    }
    function changeRule(text,enable){
      draft.setRule(text,enable);
      update();
    }
    function showRules(){
      const box=$('previewRules');
      box.replaceChildren();box.hidden=!draft.rules.size;
      if(!draft.rules.size)return;
      html(box,'strong','Hidden everywhere');
      for(const [key,text] of draft.rules){
        const button=html(box,'button');
        button.dataset.restoreEverywhere=key;
        button.title='Restore “'+text+'” everywhere except individual hides';
        button.setAttribute('aria-label','Restore everywhere · '+text);
        html(button,'span',text);html(button,'b','×');
        button.onclick=()=>changeRule(text,false);
      }
    }
    function showHits(){
      hitKeys=[...new Set(hits.map(hit=>hit.key))];
      $('previewRepeat').hidden=!hits.length;
      name.classList.toggle('previewMatch',hits.some(h=>!h.owner));
      if(!hits.length)return;
      const current=hits[cursor];
      $('previewHitCount').textContent=hits.length===1?'1 match remains':(cursor+1)+' of '+hits.length+' matches';
      const location=$('previewLocation');
      location.textContent='“'+current.text+'” · '+current.detail;
      location.title='Locate '+location.textContent;
      $('previewPrev').hidden=hits.length===1;
      $('previewNext').textContent=hits.length===1?'Locate':'Next';
      $('previewHideAll').title='Hide “'+current.text+'” everywhere';
    }
    function step(by){
      if(!hits.length)return;
      cursor=(cursor+by+hits.length)%hits.length;
      showHits();
      if(!hits[cursor].owner){
        dialog.classList.remove('largePreview');$('previewExpand').textContent='Enlarge';
        name.focus();name.select();
      }
      notifyFrame(true);
    }
    $('previewPrev').onclick=()=>step(-1);
    $('previewNext').onclick=()=>step(1);
    $('previewLocation').onclick=()=>step(0);
    $('previewHideAll').onclick=()=>{if(hits.length)changeRule(hits[cursor].text,true)};
    function markLabel(parent,row){
      const element=html(parent,'strong');
      const visible=draft.included(row)&&!draft.omit(row,'label')&&!draft.omit(row,'predicate');
      const keys=visible?hitKeys.filter(key=>contains(row.label,key)):[];
      if(!keys.length){element.textContent=row.label;return}
      // Keep the original spelling. If Unicode normalization changed offsets,
      // highlight the whole value instead of cutting a character in two.
      const clean=normalize(row.label);
      if(clean.length!==row.label.length){html(element,'mark',row.label);return}
      let offset=0;
      while(offset<clean.length){
        const next=keys.map(key=>({key,index:clean.indexOf(key,offset)})).filter(item=>item.index>=0)
          .sort((a,b)=>a.index-b.index||b.key.length-a.key.length)[0];
        if(!next)break;
        element.append(row.label.slice(offset,next.index));
        offset=next.index+next.key.length;
        html(element,'mark',row.label.slice(next.index,offset));
      }
      element.append(row.label.slice(offset));
    }
    const matches=()=>{
      const q=normalize(find.value);
      return draft.rows[tab].filter(r=>normalize(r.label+' '+r.detail).includes(q));
    };
    function choose(rows,include,focus){
      clear();
      for(const row of rows)if(!draft.blocked(row)){
        if(row.group){
          if(include)enabled.add(row.id);
          else enabled.delete(row.id);
        }else if(include)draft.hidden.delete(row.id);
        else draft.hidden.set(row.id,row.text);
      }
      if(tab==='groups')rebuild(focus);
      else update(focus);
    }
    function groupStatus(row){
      if(draft.blocked(row))return 'Restore the summary in Nodes or Values first';
      if(!enabled.has(row.id))return 'Summary only';
      const kept=row.members.filter(id=>!draft.hidden.has(id)).length;
      if(!kept)return 'Omitted · all members hidden';
      return kept===row.members.length?'Expandable':'Expandable · '+kept+' included';
    }
    function showRows(focus){
      const scroll=list.scrollTop;
      list.replaceChildren();
      const rows=matches(),available=rows.filter(row=>!draft.blocked(row));
      $('previewInclude').disabled=!available.some(r=>!draft.included(r));
      $('previewExclude').disabled=!available.some(draft.included);
      const scope=find.value.trim()?' matches':' all';
      $('previewInclude').textContent=(tab==='groups'?'Allow':'Show')+scope;
      $('previewExclude').textContent=tab==='groups'?'Summary only':'Hide'+scope;
      if(!rows.length)html(list,'p',find.value?'No matches.':'No '+(tab==='edges'?'links':tab)+' in this view.','emptyRows');
      for(const row of rows){
        const wrap=html(list,'div',null,'previewOption');
        const label=html(wrap,'label',null,row.group?'previewRow previewGroup':'previewRow');
        const input=html(label,'input');
        input.type='checkbox';
        input.setAttribute('data-preview-'+tab.slice(0,-1),row.id);
        input.checked=draft.included(row);
        input.disabled=draft.blocked(row);
        const desc=html(label,'span');
        if(row.group)html(desc,'strong',row.label);
        else markLabel(desc,row);
        html(desc,'small',row.detail);
        if(row.group)html(desc,'b',groupStatus(row));
        else if(draft.guarded.has(row.id)){
          html(desc,'small','Hidden by an edit in another group view.');
        }else if(input.disabled)label.title=tab==='edges'?'An endpoint is hidden':'Hidden everywhere or by the owning node or link';
        if(tab==='values'&&row.text&&!input.disabled){
          const everywhere=html(wrap,'button','Hide everywhere','hideEverywhere');
          everywhere.dataset.hideEverywhere=row.id;
          everywhere.title='Hide “'+row.text+'” in all displayed text, including longer labels and the shared name';
          everywhere.setAttribute('aria-label','Hide everywhere · '+row.text+' · '+row.detail);
          everywhere.onclick=()=>changeRule(row.text,true);
        }
        input.onchange=()=>choose([row],input.checked,row.id);
        if(focus===row.id)input.focus({preventScroll:true});
      }
      list.scrollTop=scroll;
    }
    function changeTab(next){
      tab=next;find.value='';list.scrollTop=0;
      for(const btn of tabs)btn.setAttribute('aria-pressed',btn.dataset.previewTab===tab);
      $('previewList').setAttribute('aria-label',tab==='groups'?'Groups recipients can expand':'Included items');
      find.placeholder=tab==='groups'?'Find a collapsed group':'Search this list';
      $('previewHint').textContent=tab==='groups'?'Check a group to include its members and links in the file. Recipients can expand it.':
        tab==='nodes'?'Uncheck a node to omit its links too. Other nodes stay in place.':
        tab==='edges'?'Hide a single arrow without removing either node. Links with hidden endpoints are unavailable.':
        'Uncheck one occurrence or hide the value everywhere, including in longer labels and the shared name.';
      showRows();
    }
    function update(focus){
      clear();
      hits=[];cursor=0;
      const counts={};
      for(const btn of tabs){
        const key=btn.dataset.previewTab,rows=draft.rows[key];
        counts[key]=rows.filter(draft.included).length;
        btn.querySelector('span').textContent=counts[key]+'/'+rows.length;
      }
      const {nodes,edges}=counts;
      $('previewCount').textContent=nodes+(nodes===1?' node':' nodes')+' · '+edges+(edges===1?' link':' links')+(review?' in file':'');
      $('previewReset').disabled=!enabled.size&&!draft.hidden.size&&!draft.rules.size&&custom===null;
      const preferred=custom??baseTitle;
      const renamed=draft.restricted(preferred)||(custom===null&&draft.repeatsName(preferred));
      if(renamed||custom===null||name.value!==preferred)name.value=renamed?draft.neutral('Shared view'):preferred;
      const title=name.value.trim();
      const note=$('previewNameNote');
      note.textContent=renamed?'Renamed to omit a hidden label.':
        title&&draft.repeatsName(title)?'The name repeats hidden text. Check it before sharing.':'';
      note.hidden=!note.textContent;
      showRules();
      if(!nodes||!title){
        html(stage,'p',!nodes?'Select at least one node to preview the file.':'Enter a name for the shared view.','previewMessage');
      }else try{
        const {recipient,...candidate}=render(draft.filtered(),title);
        hits=draft.audit(recipient,title);
        mount(candidate);
      }catch{
        clear();
        html(stage,'p','Could not prepare this selection. Reset to try again. No file was created.','previewMessage');
      }
      showHits();showRows(focus);
    }
    function rebuild(focus,reset=false){
      clear();
      try{
        const {initial,render:build}=project(enabled);
        const next=checklist(initial,reset?new Map():draft.hidden,review,enabled);
        if(!reset)for(const text of draft.rules.values())next.setRule(text,true);
        draft=next;render=build;
        size={w:Math.max(1160,initial.camera.w+310),h:Math.max(620,initial.camera.h+210)};
        update(focus);
      }catch{
        clear();render=null;
        $('previewReset').disabled=false;
        html(stage,'p','Could not prepare this selection. Reset to try again. No file was created.','previewMessage');
      }
    }
    for(const btn of tabs)btn.onclick=()=>changeTab(btn.dataset.previewTab);
    find.oninput=()=>{list.scrollTop=0;showRows()};
    name.oninput=()=>{
      custom=name.value;clear();
      $('previewRepeat').hidden=true;
      // Stop any old download immediately, but only reload the viewer once
      // the sender has paused typing the new name.
      if(!name.value.trim()){update();return}
      timer=setTimeout(update,160);
    };
    $('previewInclude').onclick=()=>choose(matches(),true);
    $('previewExclude').onclick=()=>choose(matches(),false);
    $('previewReset').onclick=()=>{
      enabled.clear();
      custom=null;find.value='';rebuild(undefined,true);
    };
    $('previewBack').onclick=close;
    dialog.oncancel=ev=>{ev.preventDefault();close()};
    $('previewRestart').onclick=()=>{if(file)mount(file)};
    $('previewExpand').onclick=()=>{
      const large=dialog.classList.toggle('largePreview');
      $('previewExpand').textContent=large?'Edit selection':'Enlarge';
    };
    send.onclick=()=>{
      if(!file||send.disabled)return;
      try{download(file);close()}
      catch{
        clear();
        html(stage,'p','Download unavailable. Change the selection or reset to try again.','previewMessage');
      }
    };
    return (title,select,index)=>{
      baseTitle=title;custom=null;project=select;review=index;
      enabled.clear();groupTab.hidden=!review;
      find.value='';tab=review?'groups':'nodes';
      dialog.classList.remove('largePreview');$('previewExpand').textContent='Enlarge';
      dialog.showModal();rebuild(undefined,true);
      if(draft)changeTab(tab);
    };
  }
  return {editor};
})();
