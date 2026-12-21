// Always show the class-specific rule alongside its owner. A global range
// alone is insufficient to tell someone what they can put in a record.
const AtlasHierarchyDetails=(()=>{
  const names={object:'Object',literal:'Value',enum:'Choice',other:'Other'};
  const presence=a=>a.required?'Required':a.recommended?'Recommended':'Optional';
  function create({$,html,button,model,fieldDetails,preferred,navigate}){
    const {classes,enums,kind}=model;
    const info=$('slotInformation'),path=$('treePath');
    function follow(parent,entry,label=entry.name,open=null){
      const b=button(parent,label,()=>navigate(entry,open),'treeLink');
      if(entry.map===classes)b.dataset.class=entry.name;
      return b;
    }
    function relation(label,items){
      if(!items.length)return;
      const section=html(info,'section',null,'treeRelations');
      html(section,'h4',label,'section-title');
      for(const entry of items)follow(section,entry);
    }
    function badge(parent,type,label=names[type]){
      const el=html(parent,'span',label,'rangeTag '+type);
      el.title={object:'Object · class range',literal:'Literal value',enum:'Enumeration',other:'Open or unspecified range'}[type];
    }
    function range(parent,name,a,expression=a?.rangeExpression){
      const type=kind(name,expression);
      badge(parent,type,type==='object'&&a?(a.inlined?'Embedded record':'Linked record'):names[type]);
      if(classes.has(name))follow(parent,classes.get(name));
      else html(parent,'span',name||'Unspecified');
      if(a?.minimumValue!=null)html(parent,'span',' ≥ '+a.minimumValue);
      if(a?.maximumValue!=null)html(parent,'span',' ≤ '+a.maximumValue);
    }
    function endpoint(parent,label,declared,effective,expression){
      const box=html(parent,'div');
      html(box,'small','Declared '+label);
      function value(name,expr){
        if(!name)html(box,'span','Unspecified');
        else if(label==='range')range(box,name,null,expr);
        else if(classes.has(name))follow(box,classes.get(name));
        else html(box,'span',name);
      }
      value(declared);
      if(effective&&declared!==effective){
        html(box,'small','Effective '+label);
        value(effective,expression);
      }
    }
    function fieldDialog(declaration,owner){
      $('slotsDialog').close();
      fieldDetails.show(owner,declaration.name,new Set(declaration.uses.map(u=>u.c.name)));
    }
    function origin(cell,{a,declaration}){
      const source=declaration?.owner||a.declaredOn;
      if(classes.has(source))follow(cell,classes.get(source),source,a.name);
      else html(cell,'span',source);
      if(classes.get(source)?.data.mixin)html(cell,'small','Mixin');
      if(source!==a.declaredOn)html(cell,'small','Refined on '+a.declaredOn);
    }
    function explain(parent,use,isClass){
      const {c,a,declaration}=use;
      if(a.description)html(parent,'p',a.description);
      const previous=AtlasHierarchy.ancestors(c).reverse()
        .map(entry=>entry.uses.find(u=>u.declaration===declaration&&u.a.name===a.name)).find(Boolean);
      if(previous&&['required','recommended','cardinality','range','inlined'].some(key=>previous.a[key]!==a[key])){
        const statement=html(parent,'p',null,'treeRule');
        const rule=x=>presence(x)+' · '+(kind(x.range,x.rangeExpression)==='object'?(x.inlined?'embedded ':'linked '):'')+x.range+' ['+x.cardinality+']';
        follow(statement,previous.c,previous.c.name,a.name);
        statement.append(' '+rule(previous.a)+' → '+c.name+' '+rule(a));
      }
      const notes=[a.identifier&&'Identifier',a.key&&'Key',a.role,a.uri,
        a.pattern&&'Pattern '+a.pattern,...(a.examples||[]).slice(0,2).map(x=>'Example '+x)].filter(Boolean);
      if(notes.length)html(parent,'p',notes.join(' · '),'treeRule');
      if(enums.has(a.range))fieldDetails.renderEnum(parent,enums.get(a.range));
      const links=html(parent,'div',null,'treeInlineLinks');
      if(!isClass)follow(links,c,'Browse class',a.name);
      if(declaration){
        if(isClass)follow(links,declaration,'Find in Slots',c.name);
        button(links,'Field details',()=>fieldDialog(declaration,c.name),'treeLink');
      }
    }
    function fields(entry,state,isClass){
      const uses=entry.uses;
      const section=html(info,'section',null,'treeFields');
      const head=html(section,'h4',isClass?'Fields':'Uses by class','section-title');
      const number=html(head,'span');
      number.setAttribute('role','status');
      if(!uses.length){
        html(section,'p',isClass?'No fields are defined on this class.':
          'No class uses this slot, even through inheritance. It is available in the vocabulary.','treeRule');
        return;
      }
      if(!isClass){
        const variations=new Set(uses.map(u=>u.a.range));
        if(variations.size>1)html(section,'p',variations.size+' effective ranges. Check the rule on the class you use.');
        else if(!variations.has(entry.range))html(section,'p','The class rule changes the range to '+uses[0].a.range+'.');
        const owner=uses.find(u=>u.c.name===preferred())?.c||uses[0].c;
        button(section,'View field on '+uses.length+(uses.length===1?' class':' classes'),
          ()=>fieldDialog(entry,owner.name),'jump').id='slotUses';
      }
      const tools=html(section,'div',null,'treeRowTools');
      const search=html(tools,'input');
      search.id='treeFieldSearch';search.type='search';search.value=state.field;
      search.placeholder=isClass?'Find a field or range':'Find a class or range';
      search.setAttribute('aria-label',search.placeholder);
      const filter=html(tools,'select');filter.setAttribute('aria-label','Filter effective ranges');
      for(const [value,label] of [['','All ranges'],['object','Objects'],['literal','Literals'],['enum','Choices'],['other','Other']]){
        html(filter,'option',label).value=value;
      }
      filter.value=state.fieldKind;
      const required=button(tools,'Required · '+uses.filter(u=>u.a.required).length,()=>{
        state.required=!state.required;draw();
      },'requireFilter');
      const container=html(section,'div');
      const itemKey=use=>isClass?use.a.name:use.c.name;
      const rows=uses.slice().sort((a,b)=>itemKey(a).localeCompare(itemKey(b)));
      function reveal(row){
        const pane=$('slotDetails'),bounds=pane.getBoundingClientRect();
        const top=row.getBoundingClientRect().top;
        const bottom=(row.nextElementSibling||row).getBoundingClientRect().bottom;
        const available=top-bounds.top-12;
        // Keep the field name and as much of its explanation as possible together.
        pane.scrollTop+=Math.min(available,Math.max(0,bottom-bounds.bottom+12));
      }
      function draw(){
        required.setAttribute('aria-pressed',state.required);
        const key=AtlasHierarchy.compact(state.field);
        const shown=rows.filter(({c,a})=>(!state.required||a.required)&&
          (!state.fieldKind||kind(a.range,a.rangeExpression)===state.fieldKind)&&
          (!key||[...(isClass?[a.name,a.label,a.uri]:[c.name,c.data.label]),a.range].some(n=>AtlasHierarchy.compact(n).includes(key))));
        const exact=key&&shown.findIndex(u=>AtlasHierarchy.compact(itemKey(u))===key);
        if(exact>0)shown.unshift(...shown.splice(exact,1));
        number.textContent=shown.length===uses.length?String(uses.length):shown.length+' of '+uses.length;
        container.replaceChildren();
        if(!shown.length){html(container,'p','No matches. Clear a filter to see more.');return}
        const table=html(container,'table'),headers=html(html(table,'thead'),'tr');
        const columns=isClass?['Field','What to provide','Rule','Defined on']:['Class','Effective range','Rule'];
        for(const name of columns)html(headers,'th',name).scope='col';
        const body=html(table,'tbody');
        for(const use of shown){
          const {a,c}=use,id=itemKey(use);
          const row=html(body,'tr');
          const cell=html(row,'td');
          const label=isClass?a.label:c.data.label;
          function expand(){
            row.className='treeActive';
            toggle.setAttribute('aria-expanded','true');
            const explanation=document.createElement('tr');
            row.after(explanation);
            const expanded=html(explanation,'td',null,'treeExplanation');
            expanded.colSpan=columns.length;
            explain(expanded,use,isClass);
          }
          const toggle=button(cell,label||id,()=>{
            const previous=body.querySelector('.treeActive');
            if(previous){
              previous.classList.remove('treeActive');
              previous.querySelector('.treeField').setAttribute('aria-expanded','false');
              previous.nextElementSibling.remove();
            }
            state.open=state.open===id?null:id;
            if(state.open!==null){expand();reveal(row)}
            else row.scrollIntoView?.({block:'nearest'});
          },'treeField');
          toggle.dataset.field=id;
          toggle.setAttribute('aria-expanded',state.open===id);
          if(label&&label!==id)html(cell,'small',id);
          range(html(row,'td'),a.range,a);
          const rule=html(row,'td',presence(a),'treePresence');
          if(a.required)rule.classList.add('mandatory');
          html(rule,'small',a.cardinality+(a.multivalued?' · multiple':''));
          if(isClass)origin(html(row,'td'),use);
          if(state.open===id)expand();
        }
      }
      search.oninput=()=>{state.field=search.value;draw()};
      filter.onchange=()=>{state.fieldKind=filter.value;draw()};
      draw();
      const open=container.querySelector('.treeActive');
      if(open)reveal(open);
    }
    return function render(state){
      const entry=state.current,isClass=state.tab==='classes';
      path.replaceChildren();info.replaceChildren();
      $('treeShowGraph').hidden=!entry||!isClass;
      const status=$('slotStatus'),title=$('slotTitle');
      if(!entry){
        status.textContent='';title.textContent=isClass?'No matching classes':'No matching slots';
        html(info,'p','Try a shorter search or clear a filter.');return;
      }
      const d=entry.data;
      const category=isClass?(d.relationshipClass?'Relationship class':'Class'):
        entry.owner?'Class-local field':d.unbound?'Unbound global slot':'Global slot';
      status.textContent=[category,d.abstract&&'Abstract',d.mixin&&'Mixin',d.treeRoot&&'Tree root',d.isGroupingSlot&&'Grouping slot']
        .filter(Boolean).join(' · ');
      title.textContent=d.label||entry.name;
      for(const ancestor of AtlasHierarchy.ancestors(entry)){
        follow(path,ancestor);path.append(' › ');
      }
      if(path.childElementCount)path.append(entry.name);
      const meta=[d.label!==entry.name&&entry.name,d.uri].filter(Boolean);
      if(meta.length)html(info,'div',meta.join(' · '),'treeMeta');
      if(d.description)html(info,'p',d.description);
      if(!isClass){
        if(entry.owner)follow(info,classes.get(entry.owner),'Defined on '+entry.owner,entry.name);
        const ends=html(info,'div',null,'slotEnds');
        endpoint(ends,'domain',d.domain,d.effectiveDomain);
        endpoint(ends,'range',d.range,d.effectiveRange,d.rangeExpression);
        if(enums.has(entry.range))fieldDetails.renderEnum(info,enums.get(entry.range));
        if(d.slotGroup){
          if(entry.group)relation('Slot group',[entry.group]);else html(info,'p','Slot group · '+d.slotGroup);
        }
        relation('Slots in this group',entry.members);
      }
      relation('Mixins',entry.mixins);
      fields(entry,state,isClass);
      relation(isClass?'Parent class':'Parent slot',entry.parent?[entry.parent]:[]);
      relation(isClass?'Subclasses':'Child slots',entry.children);
      relation('Used as a mixin by',entry.users);
    };
  }
  return {create,names};
})();
