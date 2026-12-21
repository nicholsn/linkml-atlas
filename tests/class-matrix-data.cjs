// Run with a gallery directory to write the same CSV and SVG as the unfiltered viewer.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),dir=process.argv[2]||path.join(root,'gallery');
const source=['class-compare.js','class-cluster.js','class-cuts.js','dendrogram.js','class-matrix.js']
  .map(file=>fs.readFileSync(path.join(root,'src/linkml_atlas/viewer/matrix',file),'utf8')).join('\n');
const {build,sorted,scopes,csv,svg,arrange,identicalGroups,project}=vm.compileFunction(source+'\nreturn {...AtlasClassMatrix,...AtlasTrees,project:AtlasCuts.project};')();
const [g]=JSON.parse(fs.readFileSync(path.join(dir,'mixs-matrix.html'),'utf8').split('id="data">')[1].split('</script>')[0]);
const ids=g.initialMatrix;
const direct=g.classes.filter(c=>c.isA==='Checklist');
assert.equal(direct.length,13);assert.equal(ids.length,direct.length);
assert.deepEqual(new Set(ids),new Set(direct.map(c=>c.id)));
assert.deepEqual(ids,g.profile.matrices[0].classes);
const columns=ids.map(id=>{
  const c=direct.find(c=>c.id===id);
  return {...c,attributes:c.attributes.map(i=>typeof i==='number'?g.attributeTable[i]:i)};
});
const rows=sorted(build(columns));
assert.equal(rows.length,116);
assert.equal(columns.reduce((n,c)=>n+c.attributes.length,0),730);
const totals={Required:0,Recommended:0,Optional:0,Absent:0};
for(const [i,c] of columns.entries()){
  for(const r of rows){
    const use=c.attributes.find(a=>a.name===r.name);
    assert.equal(r.cells[i],!use?'Absent':use.required?'Required':use.recommended?'Recommended':'Optional');
    totals[r.cells[i]]++;
  }
}
assert.deepEqual(totals,{Required:189,Recommended:338,Optional:203,Absent:778});
for(const [key,n] of Object.entries({all:116,shared:27,unique:11,universal:10,variable:94,mixed:43})){
  assert.equal(rows.filter(scopes[key][2]).length,n,key);
}
assert.deepEqual(rows.filter(r=>r.diversity===4).map(r=>r.name).sort(),
  ['assembly_qual','compl_score','num_replicons','number_contig','tax_ident']);
assert.deepEqual(rows.find(r=>r.name==='num_replicons').counts,{Required:1,Recommended:1,Optional:1,Absent:10});
assert.equal(sorted(rows,'required')[0].counts.Required,13);
assert.equal(sorted(rows,'coverage')[0].coverage,13);
assert.deepEqual(sorted(rows,'name').map(r=>r.name),rows.map(r=>r.name).sort((a,b)=>a.localeCompare(b,'en')));
const matrix=csv(columns,rows);
const drawing=svg(columns,rows,[g.profile.shortName,g.version].join(' · '));
assert.equal(matrix.trim().split('\r\n').length,117);
assert(drawing.includes('num_replicons')&&drawing.includes('MimarksCMisip'));
const custom=[{id:'One<&',attributes:[{name:'a,b',required:true,recommended:true,label:'=name'},
  {name:'a b',recommended:true}]},{id:'Two',attributes:[{name:'a b'}]}];
const other=build(custom);
assert.deepEqual(other.map(r=>r.cells),[['Required','Absent'],['Recommended','Optional']]);
assert(csv(custom,other).includes('"a,b","\'=name"'));
assert(svg(custom,other,'<test>').includes('One&lt;&amp;'));
assert.equal(build([{id:'A',attributes:[]},{id:'B',attributes:[]}]).length,0);
const original=new Map(rows.map(r=>[r.name,r]));
// Counts independently derived from SchemaView's induced slots and the mean
// similarity of original vector pairs across each join, including exact ties.
function checkProjection(v,p,expected){
  const states=['Required','Recommended','Optional','Absent'];
  assert.deepEqual(p.rows.flatMap(r=>r.band.ids),v.rows.map(r=>r.name));
  assert.deepEqual(p.columns.flatMap(c=>c.band.ids),v.columns.map(c=>c.id));
  let mixed=0;
  for(const r of p.rows)for(const [i,c] of p.columns.entries()){
    const cell=r.cells[i],counts=[0,0,0,0];
    for(const name of r.band.ids)for(const id of c.band.ids){
      const state=original.get(name).cells[ids.indexOf(id)];
      counts[states.indexOf(state)]++;
    }
    if(!r.band.folded&&!c.band.folded){
      assert.equal(cell,states[counts.indexOf(1)]);
      assert.equal(r.uses[i],original.get(r.name).uses[ids.indexOf(c.id)]);
    }else{
      const total=r.band.ids.length*c.band.ids.length;
      assert.deepEqual(cell.counts,counts);
      assert.equal(cell.total,total);
      assert.equal(cell.uniform,states[counts.indexOf(total)]);
      assert.equal(r.uses[i],null);
      if(!cell.uniform)mixed++;
    }
  }
  assert.deepEqual([p.rows.length,p.row.collapsed.size,p.columns.length,p.column.collapsed.size,mixed],expected);
}
for(const metric of ['presence','status']){
  const v=arrange(columns,rows,{byRows:true,byColumns:true,metric});
  assert.equal(v.rowTree.size,116);assert.equal(v.columnTree.size,13);
  const groups=identicalGroups(v.rowTree);
  assert.equal(groups.length,metric==='presence'?15:16);
  if(metric==='presence')assert(groups.some(g=>g.length===6&&g.includes('pcr_primers')&&g.includes('target_gene')));
  for(const r of v.rows)for(const [i,c] of v.columns.entries()){
    assert.equal(r.cells[i],original.get(r.name).cells[ids.indexOf(c.id)]);
    assert.equal(r.uses[i],original.get(r.name).uses[ids.indexOf(c.id)]);
  }
  const title=[g.profile.shortName,g.version].join(' · ');
  const presence=metric==='presence',settings={row:{cut:50},column:{cut:70}};
  const p=project(v,settings);
  checkProjection(v,p,presence?[11,10,6,4,28]:[26,18,6,4,43]);
  checkProjection(v,project(v,{row:{cut:0},column:{cut:0}}),[1,1,1,1,1]);
  checkProjection(v,project(v,{row:{cut:100},column:{cut:100}}),
    presence?[25,15,13,0,65]:[51,16,13,0,0]);
  checkProjection(v,project(v,{row:{cut:0,full:true},column:{cut:0,full:true}}),[116,0,13,0,0]);
  const sip=p.row.bands.find(b=>b.ids.includes('isotope'));
  assert.equal(sip.ids.length,presence?16:5);
  assert.deepEqual(p.column.bands.find(b=>b.ids.includes('MigsBa')).ids.slice().sort(),
    ['MigsBa','MigsEu','MigsOrg','MigsPl','MigsVi']);
  // A local expansion should leave the sibling and opposite-axis cuts intact.
  const opened=project(v,{...settings,row:{cut:50,overrides:new Map([[sip.folded,false]])}});
  assert.deepEqual(opened.column.bands,p.column.bands);
  assert.deepEqual(opened.row.bands.map(b=>b.ids),
    p.row.bands.flatMap(b=>b===sip?b.ids.map(id=>[id]):[b.ids]));
  const treeDrawing=svg(v.columns,v.rows,title,'Field status',v);
  assert.equal(treeDrawing.match(/data-merge=/g).length,127);
  assert(!treeDrawing.includes('NaN'));
  if(process.argv[2]){
    const name=metric==='presence'?'mixs-clustered':'mixs-clustered-status';
    fs.writeFileSync(path.join(dir,name+'.svg'),treeDrawing);
    fs.writeFileSync(path.join(dir,name+'.csv'),'\uFEFF'+csv(v.columns,v.rows));
    if(presence){
      fs.writeFileSync(path.join(dir,name+'-preview.svg'),svg(v.columns,v.rows,title,'Checklist and field clusters',v,16));
      const overview=svg(p.columns,p.rows,title,'Field status',{...v,projection:p});
      assert(!/NaN|undefined|\[object Object\]/.test(overview));
      fs.writeFileSync(path.join(dir,'mixs-overview.svg'),overview);
    }
  }
}
if(process.argv[2]){
  fs.writeFileSync(path.join(dir,'mixs-matrix.csv'),'\uFEFF'+matrix);
  fs.writeFileSync(path.join(dir,'mixs-matrix.svg'),drawing);
  const varied=rows.filter(r=>r.diversity===4);
  fs.writeFileSync(path.join(dir,'mixs-matrix-preview.svg'),svg(columns,varied,'MIxS 7.0.1','Fields with all four statuses'));
}
console.log('Matrix checked for all 13 direct MIxS checklists, 116 fields and 1,508 statuses.');
