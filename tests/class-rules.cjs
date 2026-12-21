// node tests/class-rules.cjs [gallery directory for CSV exports]
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const gallery=process.argv[2]||path.join(root,'gallery');
const {compare,csv}=vm.compileFunction(fs.readFileSync(path.join(root,'src/linkml_atlas/viewer/matrix/class-compare.js'),'utf8')+
  '\nreturn AtlasClassCompare')();

const field={name:'quantity',range:'integer',cardinality:'0..1',declared:true};
const one=(a,b)=>compare({attributes:[{...field,...a}]},{attributes:[{...field,...b}]})[0];
for(const [key,value,label] of [
  ['minimumValue',0,'Minimum'],['maximumValue',0,'Maximum'],['range','decimal','Range'],
  ['pattern','^abc$','Pattern'],['role','OBJECT','Role'],['identifier',true,'Identifier'],
  ['key',true,'Key'],['designatesType',true,'Type designator'],['inlined',true,'Inlined'],
  ['multivalued',true,'Multivalued'],['cardinality','0..*','Cardinality']
]){
  const row=one({}, {[key]:value});
  assert.equal(row.kind,'constraint');assert.deepEqual(row.changes,[label]);
}
assert.equal(one({required:true,recommended:true},{required:true}).kind,'same');
assert.equal(one({recommended:true},{}).kind,'guidance');
assert.equal(one({recommended:true},{required:true}).kind,'constraint');
assert.equal(one({description:'first',declaredOn:'X',uri:'A:1'},{declaredOn:'Y',uri:'B:2'}).kind,'same');
assert.equal(one({name:'Quantity'},{}).kind,'left');
const union=(ranges,op='any_of')=>({range:ranges.join(' or '),
  rangeExpression:{range:'Anything',[op]:ranges.map(range=>({range}))}});
assert.equal(one(union(['string','decimal']),union(['decimal','string'])).kind,'same');
assert.equal(one(union(['string','decimal']),union(['string','decimal'],'exactly_one_of')).kind,'constraint');
const src={id:'Left',mixins:[],attributes:[{...field,label:'=1+1',pattern:'"one",\ntwo',minimumValue:-2}]};
const dst={id:'Right',mixins:[],attributes:[]};
const example=csv(new Map(),src,dst,compare(src,dst));
assert(example.includes("\"'=1+1\"")&&example.includes('"""one"",\ntwo"')&&example.includes('"-2"'));

const [g]=JSON.parse(fs.readFileSync(path.join(gallery,'mixs-comparison.html'),'utf8')
  .split('id="data">')[1].split('</script>')[0]);
const classes=new Map(g.classes.map(c=>[c.id,{...c,attributes:c.attributes.map(i=>g.attributeTable[i])}]));
const checklists=[...classes.values()].filter(c=>c.isA==='Checklist');
assert.equal(checklists.length,13);
let pairs=0;
for(const [i,a] of checklists.entries())for(const b of checklists.slice(i+1)){
  const rows=compare(a,b);
  assert.equal(rows.length,new Set([...a.attributes,...b.attributes].map(s=>s.name)).size);
  assert.equal(rows.filter(r=>r.a).length,a.attributes.length);
  assert.equal(rows.filter(r=>r.b).length,b.attributes.length);
  for(const {a:x,b:y,kind,changes} of rows){
    if(!x||!y){assert.equal(kind,x?'left':'right');continue}
    if(x.required!==y.required){
      assert.equal(kind,'constraint');assert.deepEqual(changes,['Presence','Cardinality']);
    }else if(!x.required&&!!x.recommended!==!!y.recommended)assert.equal(kind,'guidance');
    else assert.equal(kind,'same');
  }
  pairs++;
}
assert.equal(pairs,78);
const expected=[
  ['Mims','MigsBa',44,2,15,4,11,29],
  ['MigsBa','MigsEu',57,2,2,2,4,51],
  ['MimsSoil','MimsWater',50,48,75,1,0,49],
];
assert.equal(g.profile.comparisons.length,expected.length);
for(const [i,{left,right}] of g.profile.comparisons.entries()){
  const a=classes.get(left),b=classes.get(right),rows=compare(a,b);
  assert.deepEqual([left,right,rows.filter(r=>r.a&&r.b).length,
    ...['left','right','constraint','guidance','same'].map(k=>rows.filter(r=>r.kind===k).length)],expected[i]);
  const text=csv(classes,a,b,rows);
  if(left==='MimsSoil')assert(text.includes('Soil (required) · Mims (recommended)'));
  if(process.argv[2])fs.writeFileSync(path.join(gallery,left+'-vs-'+right+'.csv'),'\uFEFF'+text);
}
console.log('Class rules, CSV, 78 MIxS checklist pairs and three presets passed.');
