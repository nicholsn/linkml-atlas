// Run with node tests/group-geometry.cjs after generating demo.html.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const graphs = JSON.parse(read('demo.html').split('id="data">')[1].split('</script>')[0]);
const film = graphs.find(g => g.classes.some(c => c.id === 'Movie'));
const acme = graphs.find(g => g.classes.some(c => c.id === 'Dataset'));
const files = [
  'src/linkml_atlas/vendor/cytoscape.bundled.js', 'src/linkml_atlas/viewer/graph/force.js', 'src/linkml_atlas/viewer/graph/network.js',
  'src/linkml_atlas/viewer/graph/graph.js'
];
const source = files.map(read).join('\n;\n');
const {project, layout, fold, subset} = vm.compileFunction(
  source + '\nreturn {...AtlasGraph, fold:AtlasNetwork.fold, subset:AtlasNetwork.subset};', ['ELK']
)(require('../src/linkml_atlas/vendor/elk.bundled.js'));

let checked = 0;
const rect = ({x,y,w,h}) => [x,y,w,h];
const route = e => [e.id,e.source,e.target,e.points,e.lx,e.ly];
const pair = (a,b) => JSON.stringify([a,b]);
const snapshot = d => JSON.stringify([d.nodes.map(n=>[n.id,...rect(n)]),d.edges.map(route),d.groups]);
function sameEdges(edges, expected) {
  // Identity matters for parallel links with the same label and different properties.
  assert.equal(edges.length, expected.length);
  const pending = new Set(expected);
  for (const e of edges) assert(pending.delete(e), 'Duplicated or unknown link ' + e.id);
}
function crosses(a,b,box) {
  // Separating axes for a rectangle and a segment, excluding grazing contact.
  const dx=b.x-a.x, dy=b.y-a.y;
  const x=box.x-(a.x+b.x)/2, y=box.y-(a.y+b.y)/2;
  const w=box.w/2-.01, h=box.h/2-.01;
  return Math.abs(x)<w+Math.abs(dx)/2 && Math.abs(y)<h+Math.abs(dy)/2 &&
    Math.abs(x*dy-y*dx)<w*Math.abs(dy)+h*Math.abs(dx);
}
function checkBoxes(nodes, edges, frames) {
  const boxes = [...nodes];
  for (const f of frames) if (!f.collapsed) boxes.push({...f.header,id:'heading ' + f.label});
  for (const e of edges) {
    assert(e.tag.top && e.points.length >= 2 && e.points.every(p=>Number.isFinite(p.x+p.y)), e.id);
    boxes.push({id:'label ' + e.id,x:e.lx,y:e.ly,w:e.tag.w,h:e.tag.h,edge:e});
  }
  for (const e of edges) {
    const ends=e.points.slice(1);
    for (const box of boxes) {
      if (box.id===e.source || box.id===e.target) continue;
      const hit=ends.some((p,i)=>crosses(e.points[i],p,box));
      if (box.edge===e) assert(hit,'Detached badge on ' + e.id);
      else if (hit) assert.fail(e.id + ' crosses ' + box.id);
    }
  }
  for (const [i,a] of boxes.entries()) {
    assert(rect(a).every(Number.isFinite) && a.w>0 && a.h>0, 'Invalid box ' + a.id);
    for (const b of boxes.slice(0,i)) {
      if (Math.abs(a.x-b.x)<(a.w+b.w)/2-.01 && Math.abs(a.y-b.y)<(a.h+b.h)/2-.01)
        assert.fail('Overlap between ' + a.id + ' and ' + b.id);
    }
  }
}

function check(d, cards) {
  const before = snapshot(d);
  const {nodes,edges,map,frames} = fold(d,e=>e);
  assert.equal(snapshot(d), before, 'Folding mutated original geometry or membership');
  assert.equal(frames.length, d.groups.length);
  assert.equal(nodes.length, map.size);
  for (const n of nodes) assert.equal(map.get(n.id), n);
  const owner = new Map(), internal = [];
  for (const [i,g] of d.groups.entries()) {
    const f = frames[i], ids = new Set(g.ids);
    assert.equal(f.index, i);
    assert.deepEqual(f.ids,g.ids);
    assert.equal(f.collapsed, !!g.collapsed);
    sameEdges(f.internal,d.edges.filter(e=>ids.has(e.source)&&ids.has(e.target)));
    sameEdges(f.incoming,d.edges.filter(e=>!ids.has(e.source)&&ids.has(e.target)));
    sameEdges(f.outgoing,d.edges.filter(e=>ids.has(e.source)&&!ids.has(e.target)));
    if (!f.collapsed) continue;
    assert.equal(f.card.groupIndex,i);
    assert.equal(map.get(f.card.id), f.card);
    assert(!d.map.has(f.card.id),'A group card reused a domain ID');
    const seat = [f.card.id,...rect(f.card)];
    if (cards.has(i)) assert.deepEqual(seat,cards.get(i),'Folding another group moved card ' + i);
    cards.set(i,seat);
    for (const id of g.ids) owner.set(id,f.card.id);
    internal.push(...f.internal);
  }
  for (const n of d.nodes) {
    if (owner.has(n.id)) assert(!map.has(n.id),'Folded node is still displayed');
    else assert.equal(map.get(n.id),n,'Visible node was replaced');
  }
  assert.equal(nodes.length,d.nodes.length-owner.size+frames.filter(f=>f.collapsed).length);

  // Each link occurs exactly once as a visible original, an internal link,
  // or a member of the directed bundle between the two displayed endpoints.
  const bundles = new Map(), originals = [];
  for (const e of d.edges) {
    const a=owner.get(e.source), b=owner.get(e.target);
    if (a==null && b==null) { originals.push(e);continue; }
    if (a===b) continue;
    const key = pair(a??e.source,b??e.target);
    if (!bundles.has(key)) bundles.set(key,[]);
    bundles.get(key).push(e);
  }
  assert.equal(new Set(edges.map(e=>e.id)).size,edges.length);
  sameEdges(edges.filter(e=>!e.members),originals);
  for (const e of edges.filter(e=>e.members)) {
    const key=pair(e.source,e.target);
    assert(map.has(e.source)&&map.has(e.target)&&bundles.has(key),'Invalid bundle ' + key);
    assert(!d.edges.some(original=>original.id===e.id),'Bundle reused a domain ID');
    sameEdges(e.members,bundles.get(key));
    bundles.delete(key);
  }
  assert.equal(bundles.size,0,'Missing aggregate relationship');
  sameEdges(internal.concat(edges.flatMap(e=>e.members||[e])),d.edges);
  checkBoxes(nodes,edges,frames);
  checked++;
}

async function run(graph,direction,settings,each=false) {
  const s={mode:'instances',attrs:true,values:true,spacing:24,branches:new Map(),hops:0,
    direction,...settings};
  const d=await layout(project(graph,s),s);
  const groups=d.groups, cards=new Map();
  assert(groups.length);
  function show(hidden) {
    groups.forEach((g,i)=>{g.collapsed=hidden(i)});
    try {check(d,cards)}
    catch (error) {
      console.error({direction,settings,hidden:groups.map((g,i)=>g.collapsed?i:null).filter(i=>i!=null)});
      throw error;
    }
  }
  show(()=>false);
  show(()=>true);
  if (each) for (const i of groups.keys()) {
    show(j=>j!==i); // drill into just one group
    show(j=>j===i); // hide just that group
  }
  show(i=>i%2===0);
  show(i=>i%2!==0);
  show(()=>false);
  return d;
}

async function main() {
  const metric='https://acme.example/knowledge/metrics/weekly-active-users';
  for (const direction of ['TYPES','COMMUNITIES']) {
    await run(acme,direction,{},true);
    await run(acme,direction,{types:true,inferred:true,spacing:80});
    await run(acme,direction,{concepts:true});
    await run(acme,direction,{anchor:metric,hops:1});
    await run(acme,direction,{anchor:metric,hops:Infinity,flow:'out',predicates:['dependsOn','derivedFrom']});
    const schema=await run(acme,direction,{mode:'schema'});
    assert(schema.edges.some(e=>e.source===e.target));
    await run(acme,direction,{mode:'compare',changesOnly:true});
    await run(acme,direction,{mode:'compare',spacing:48});
    const cast=await run(film,direction,{},true);
    assert.equal(cast.edges.filter(e=>e.source==='person:mara'&&e.target==='movie:after-rain'&&
      e.relationshipId==='ActedIn').length,2);
  }
  const ids=['@g0','@g1','item / 1','item / 2'];
  const nodes=ids.map((id,i)=>({id,label:id,classId:i<2?'Person':'Product'}));
  const edges=[[0,2,'uses'],[0,2,'uses'],[0,3,'owns'],[2,0,'involves'],[2,2,'self'],[1,0,'knows']]
    .map(([a,b,label],i)=>({id:'@a'+i+'-'+(i+1),source:ids[a],target:ids[b],label,properties:{index:i}}));
  const d=await run({classes:[],relationships:[],instances:{nodes,edges}},'TYPES',{},true);
  d.groups[1].collapsed=true;
  const remap=new Map([[ids[2],'local']]);
  const result=subset(d.groups,remap);
  assert.equal(result.length,1);
  assert.deepEqual(result[0].ids,['local']);
  assert.equal(result[0].collapsed,true);
  // New branch neighbors stay outside the original frames until rearrangement.
  // All three outgoing links from the ungrouped person point to the product group.
  d.groups.shift();
  check(d,new Map());
  const display=fold(d,e=>e);
  assert.equal(display.map.get(ids[0]),d.map.get(ids[0]));
  const aggregate=display.edges.find(e=>e.source===ids[0]);
  assert.equal(aggregate.members.length,3);
  assert.match(aggregate.label,/uses × 2/);
  assert.match(aggregate.label,/owns/);
  console.log(checked+' grouped views passed stable positioning, collision and directed link checks.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
