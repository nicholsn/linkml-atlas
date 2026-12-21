// Check both metrics, average linkage, stable leaf order and full-size MIxS inputs.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),dir=process.argv[2]||path.join(root,'gallery');
const source=fs.readFileSync(path.join(root,'src/linkml_atlas/viewer/matrix/class-cluster.js'),'utf8');
const {cluster,leaves,similarity}=vm.compileFunction(source+'\nreturn AtlasCluster;')();
const [A,R,C,O]=['Absent','Required','Recommended','Optional'];
const metrics=['presence','status'];
const close=(a,b)=>assert(Math.abs(a-b)<1e-12,a+' differs from '+b);
const binary=bits=>Array.from(bits,bit=>bit==='1'?R:A);

assert.equal(cluster([],[]),null);
assert.deepEqual(leaves(null),[]);
assert.deepEqual(cluster(['single'],[[]]),{id:'single',size:1,distance:0});
assert.deepEqual(leaves(cluster(['z','c','a'],[[],[],[]])),['a','c','z']);
assert.equal(similarity([R,C,O,A,A],[C,C,A,R,A]),2/4);
assert.equal(similarity([R,C,O,A,A],[C,C,A,R,A],'status'),1/4);
assert.equal(similarity([R],[O]),1);
assert.equal(similarity([R],[O],'status'),0);
for(const metric of metrics){
  assert.equal(similarity([],[],metric),1);
  assert.equal(similarity([A,A],[A,A],metric),1);
  assert.equal(similarity([R,A],[A,C],metric),0);
}
assert.throws(()=>cluster(['a','a'],[[A],[O]]),/distinct/);
assert.throws(()=>cluster(['a'],[]),/vector/);
assert.throws(()=>cluster(['a','b'],[[R],[]]),/length/);
assert.throws(()=>similarity([],[], 'unknown'),/metric/);
assert.throws(()=>similarity(['unknown'],[R]),/status/);

// C is closer to A than to B. The A,B subtree should put A beside C.
const oriented=cluster(['A','B','C'],['1111','1110','0011'].map(binary));
const adjacent=leaves(oriented).join('');
assert(adjacent==='BAC'||adjacent==='CAB');
close(oriented.distance,0.625);
// A0 and A1 are identical. Their contribution to the root must count twice.
const weighted=cluster(['A0','A1','B','C'],['1110','1110','1111','0011'].map(binary));
close(weighted.distance,(0.75+0.75+0.5)/3);

function reference(a,b,metric){
  let union=0,matches=0;
  for(let i=0;i<a.length;i++){
    if(a[i]===A&&b[i]===A)continue;
    union++;
    if(a[i]!==A&&b[i]!==A&&(metric==='presence'||a[i]===b[i]))matches++;
  }
  return union?matches/union:1;
}
let seed=173;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed}
function vector(n){return Array.from({length:n},()=>[A,A,R,C,O][(random()>>>8)%5])}

// Replay merges in height order against a slow global minimum search. A tie
// can have several valid answers, but every chosen pair must attain the minimum.
function check(ids,vectors,metric){
  const tree=cluster(ids,vectors,metric);
  const reversed=items=>items.slice().reverse();
  assert.deepEqual(cluster(reversed(ids),reversed(vectors),metric),tree);
  assert.deepEqual(cluster(ids,vectors.map(reversed),metric),tree);
  assert.deepEqual(leaves(tree).sort(),ids.slice().sort());
  const distances=vectors.map(a=>vectors.map(b=>1-reference(a,b,metric)));
  const active=new Map(),joins=[];
  function visit(node){
    if(!node.left){active.set(node,[ids.indexOf(node.id)]);return}
    visit(node.left);visit(node.right);
    assert.equal(node.size,node.left.size+node.right.size);
    assert(node.distance>=node.left.distance&&node.distance>=node.right.distance);
    joins.push(node);
  }
  visit(tree);
  function mean(a,b){
    let d=0;
    for(const i of a)for(const j of b)d+=distances[i][j];
    return d/(a.length*b.length);
  }
  for(const node of joins.sort((a,b)=>a.distance-b.distance)){
    const left=active.get(node.left),right=active.get(node.right);
    close(node.distance,mean(left,right));
    let best=Infinity;
    for(const a of active.values())for(const b of active.values())if(a!==b)best=Math.min(best,mean(a,b));
    close(node.distance,best);
    active.delete(node.left);active.delete(node.right);active.set(node,left.concat(right));
  }
  assert.equal(active.size,1);
}
for(const width of [0,1,2,5,13,31,32,33,63,64,65,347,1178]){
  for(let trial=0;trial<4;trial++){
    const ids=Array.from({length:10},(_,i)=>'test '+i),vectors=ids.map(()=>vector(width));
    vectors[9]=vectors[3].slice();
    for(const metric of metrics){
      close(similarity(vectors[0],vectors[1],metric),reference(vectors[0],vectors[1],metric));
      check(ids,vectors,metric);
    }
  }
}

// Build the full matrix from the pinned schema, independently of viewer sort and filters.
const page=fs.readFileSync(path.join(dir,'mixs-matrix.html'),'utf8');
const [graph]=JSON.parse(page.split('id="data">')[1].split('</script>')[0]);
const fields=new Map(),classes=graph.classes.map(c=>c.id);
graph.classes.forEach((cls,i)=>{
  for(const item of cls.attributes){
    const slot=typeof item==='number'?graph.attributeTable[item]:item;
    if(!fields.has(slot.name))fields.set(slot.name,Array(classes.length).fill(A));
    fields.get(slot.name)[i]=slot.required?R:slot.recommended?C:O;
  }
});
assert.equal(fields.size,1178);assert.equal(classes.length,347);
const names=[...fields.keys()],rows=[...fields.values()],columns=classes.map((_,i)=>rows.map(r=>r[i]));
for(const metric of metrics){
  const times=[];
  for(let trial=0;trial<5;trial++){
    const start=performance.now(),rowTree=cluster(names,rows,metric),columnTree=cluster(classes,columns,metric);
    times.push(performance.now()-start);
    assert.equal(rowTree.size,1178);assert.equal(columnTree.size,347);
    assert.deepEqual(leaves(rowTree).sort(),names.slice().sort());
    assert.deepEqual(leaves(columnTree).sort(),classes.slice().sort());
    if(!trial){
      assert.deepEqual(cluster(names.slice().reverse(),rows.slice().reverse(),metric),rowTree);
      assert.deepEqual(cluster(classes.slice().reverse(),columns.slice().reverse(),metric),columnTree);
    }
  }
  console.log('MIxS 1,178 × 347, both axes, '+metric+', median of 5 runs '+times.sort((a,b)=>a-b)[2].toFixed(1)+' ms');
}
