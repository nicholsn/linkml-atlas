// Run with node tests/expandable-geometry.cjs after generating demo.html.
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
  'src/linkml_atlas/viewer/graph/graph.js', 'src/linkml_atlas/viewer/sharing/subgraph.js', 'src/linkml_atlas/viewer/sharing/views.js'
];
const {project,layout,routes,fold,prepare,capture,hydrate,nodeText} = vm.compileFunction(
  files.map(read).join('\n;\n') +
  '\nreturn {...AtlasGraph,...AtlasViews,...AtlasSubgraph,fold:AtlasNetwork.fold,routes:AtlasNetwork.routes};', ['ELK']
)(require('../src/linkml_atlas/vendor/elk.bundled.js'));

async function drawing(graph, direction, settings) {
  const s={mode:'instances',attrs:true,values:true,spacing:24,branches:new Map(),hops:0,
    flow:'both',predicates:null,direction,...settings};
  const placed=await layout(project(graph,s),s);
  const snapshot=capture(graph,'Source',{s,placed,pan:{x:7,y:12,k:0.8},size:{w:960,h:520},
    branchHistory:[],branchCache:{},pins:[]});
  return hydrate(graph,snapshot);
}

// Exercise both sides of review. The editor receives sanitized data and
// sends a filtered drawing (without its lookup map) back for local IDs.
function reopen({graph,model}) {
  const snapshot=capture(graph,'Excerpt',model);
  const json=JSON.stringify({graph,snapshot});
  const file=JSON.parse(json);
  return {graph:file.graph,model:hydrate(file.graph,file.snapshot),json};
}
function publish(graph,model,allowed,keep=()=>true) {
  const first=reopen(prepare(graph,model,allowed));
  const {groups,nodes,edges}=first.model.placed;
  const kept=nodes.filter(keep),ids=new Set(kept.map(n=>n.id));
  const placed={groups,nodes:kept,edges:edges.filter(e=>ids.has(e.source)&&ids.has(e.target))};
  const final=reopen(prepare(first.graph,{...first.model,placed},null));
  return {...final,first};
}
const seat=n=>[n.x,n.y,n.w,n.h];
const seats=nodes=>nodes.map(n=>JSON.stringify([...seat(n),nodeText(n).label,n.change,!!n.fieldChange])).sort();
function directLinks(d,omit=new Set()) {
  const keep=id=>!omit.has(id)&&!d.map.get(id).summary;
  return d.edges.filter(e=>keep(e.source)&&keep(e.target)).map(e=>JSON.stringify([
    seat(d.map.get(e.source)),seat(d.map.get(e.target)),e.tag.top,e.tag.sub,e.tag.extra,
    e.change,!!e.hierarchy,!!e.inferred,!!e.qualified
  ])).sort();
}
function memberships(d) {
  return d.groups.map(g=>[g.kind,g.tone,g.ordinal,!!g.collapsed,seats(g.ids.map(id=>d.map.get(id)))]);
}
function endpoints(d) {
  assert.equal(d.nodes.length,d.map.size);
  assert.equal(new Set(d.edges.map(e=>e.id)).size,d.edges.length);
  for(const e of d.edges)assert(d.map.has(e.source)&&d.map.has(e.target),'Dangling link '+e.id);
}
function display(d) {
  const shown=fold(d,routes(d));
  endpoints(shown);
  return shown;
}
function check(source,shared,allowed) {
  const d=source.placed;
  const live=d.groups.filter((g,i)=>!g.collapsed||allowed.has(i));
  const frozen=d.groups.filter(g=>!live.includes(g));
  const omitted=new Set(frozen.flatMap(g=>g.ids));
  const expected=d.nodes.filter(n=>!omitted.has(n.id));
  const links=directLinks(d,omitted);
  const count=display(d).nodes.length;
  for(const {graph,model,json} of [shared.first,shared]) {
    const out=model.placed;
    assert.deepEqual(model.camera,source.camera);
    assert.equal(graph.subgraph.comparison,source.s.mode==='compare');
    assert(!json.includes('https://acme.example/knowledge/'));
    assert(!graph.baseline&&!graph.changes);
    endpoints(out);
    assert.equal(out.nodes.filter(n=>n.summary).length,frozen.length);
    assert.deepEqual(seats(out.nodes.filter(n=>!n.summary)),seats(expected));
    assert.deepEqual(directLinks(out),links);
    assert.deepEqual(memberships(out),memberships({...d,groups:live}));
    assert.equal(display(out).nodes.length,count);
  }

  const out=shared.model.placed;
  const open=out.groups.filter(g=>g.collapsed);
  const before=display(out).nodes.length;
  for(const group of open) {
    group.collapsed=false;
    const shown=display(out);
    for(const id of group.ids)assert.equal(shown.map.get(id),out.map.get(id));
    assert.equal(shown.nodes.length,before+group.ids.length-1);
    group.collapsed=true;
  }
  assert.deepEqual(seats(out.nodes.filter(n=>!n.summary)),seats(expected));
}

async function fixtures() {
  for(const [direction,settings] of [
    ['TYPES',{mode:'schema'}],
    ['COMMUNITIES',{mode:'compare'}],
    ['TYPES',{types:true,inferred:true}],
    ['COMMUNITIES',{}]
  ]) {
    const source=await drawing(acme,direction,settings);
    source.placed.groups.forEach((g,i)=>{g.collapsed=i!==0});
    const allowed=new Set([1]);
    check(source,publish(acme,source,allowed),allowed);
    assert(source.placed.groups[1].collapsed,'Publishing opened a sender group');
  }
  const source=await drawing(film,'TYPES',{});
  source.placed.groups.forEach(g=>{g.collapsed=true});
  const shared=publish(film,source,new Set([0,1]));
  check(source,shared,new Set([0,1]));
  const d=shared.model.placed;
  d.groups.forEach(g=>{g.collapsed=false});
  const roles=display(d).edges.filter(e=>e.label==='ActedIn');
  assert.deepEqual(roles.map(e=>[e.tag.sub,e.tag.extra]).sort(),
    source.placed.edges.filter(e=>e.label==='ActedIn').map(e=>[e.tag.sub,e.tag.extra]).sort());
  assert.equal(roles.length,3);
  assert(!shared.json.includes('person:mara'));
}

async function boundary() {
  const nodes=['West','East','HiddenOne','HiddenTwo'].map((label,i)=>({
    id:'original-id-'+i,label,classId:i<2?'Region':'Source',properties:{raw:'Private record'}
  }));
  const edges=[[0,2,'uses'],[0,3,'uses'],[0,3,'owns'],[1,2,'uses'],[2,0,'involves'],[2,3,'Private link']]
    .map(([a,b,label],i)=>({id:'original-link-'+i,label,source:nodes[a].id,target:nodes[b].id,
      properties:{note:'Private evidence'}}));
  const graph={classes:[],relationships:[],instances:{nodes,edges}};
  const source=await drawing(graph,'TYPES',{});
  source.placed.groups.forEach(g=>{g.collapsed=true});
  source.selected={node:nodes[2].id};
  source.branchNode=nodes[2].id;
  const frozen=publish(graph,source);
  check(source,frozen,new Set());
  assert.doesNotMatch(frozen.json,/West|East|HiddenOne|HiddenTwo|original-|Private/);

  const allowed=new Set([0]);
  const shared=publish(graph,source,allowed);
  check(source,shared,allowed);
  for(const {json} of [shared.first,shared])assert.doesNotMatch(json,/HiddenOne|HiddenTwo|original-|Private/);
  const d=shared.model.placed;
  function badges(view) {
    const {map,edges}=display(view);
    return edges.map(e=>[map.get(e.source).label,map.get(e.target).label,e.tag.top,e.tag.sub||'']).sort();
  }
  // Nested bundles must count original directed relationships, including
  // secondary predicates and repeated links to the same frozen summary.
  const closed=[['Region','Source','uses × 3','owns'],['Source','Region','involves','']];
  assert.deepEqual(badges(d),closed);
  d.groups[0].collapsed=false;
  assert.deepEqual(badges(d),[['East','Source','uses',''],['Source','West','involves',''],
    ['West','Source','uses × 2','owns']]);
  d.groups[0].collapsed=true;
  assert.deepEqual(badges(d),closed);

  const redacted=publish(graph,source,allowed,n=>n.label!=='West');
  assert.doesNotMatch(redacted.json,/West|HiddenOne|HiddenTwo|original-|Private|owns|involves/);
  const remaining=redacted.model.placed;
  assert.equal(remaining.groups[0].ids.length,1);
  assert.deepEqual(badges(remaining),[['Region','Source','uses','']]);
  remaining.groups[0].collapsed=false;
  assert(display(remaining).nodes.some(n=>n.label==='East'));

  // A recipient can make a tighter excerpt or rearrange the graph, but
  // changing layouts must never turn a summary into a group of its own.
  const smaller=publish(shared.graph,shared.model);
  assert.doesNotMatch(smaller.json,/West|East|HiddenOne|HiddenTwo|original-|Private/);
  assert.deepEqual(badges(smaller.model.placed),closed);
  for(const direction of ['TYPES','COMMUNITIES']) {
    const {placed}=await drawing(shared.graph,direction,{});
    const summary=placed.nodes.find(n=>n.summary);
    assert(summary&&!placed.groups.some(g=>g.ids.includes(summary.id)));
  }
}

async function main() {
  await fixtures();
  await boundary();
  console.log('Selective group export passed projection, round-trip and directed aggregate checks.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
