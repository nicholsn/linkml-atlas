// node tests/generalization.cjs [gallery directory] [metrics.json]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname,'..');
const gallery = process.argv[2] || path.join(root,'gallery');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const files = [
  'src/linkml_atlas/vendor/cytoscape.bundled.js', 'src/linkml_atlas/viewer/graph/force.js', 'src/linkml_atlas/viewer/graph/network.js',
  'src/linkml_atlas/viewer/graph/graph.js', 'src/linkml_atlas/viewer/sharing/subgraph.js'
];
const {unpack,project,layout,nodeText,frames,fold} = vm.compileFunction(
  files.map(read).join('\n;\n')+'\nreturn {...AtlasGraph,...AtlasSubgraph,...{frames:AtlasNetwork.frames,fold:AtlasNetwork.fold}}',
  ['ELK'])(require('../src/linkml_atlas/vendor/elk.bundled.js'));

function geometry({nodes,edges,map},heads=[]){
  assert(nodes.length>0 && nodes.length===map.size);
  assert.equal(new Set(edges.map(e=>e.id)).size,edges.length);
  const boxes=[...nodes,...heads,...edges.map(e=>({x:e.lx,y:e.ly,w:e.tag.w,h:e.tag.h,link:e}))];
  let overlaps=0,obstructions=0;
  for(const [i,b] of boxes.entries()){
    assert([b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.w>0&&b.h>0);
    for(let j=0;j<i;j++){
      const a=boxes[j];
      if(Math.abs(a.x-b.x)<(a.w+b.w)/2-.01&&Math.abs(a.y-b.y)<(a.h+b.h)/2-.01)overlaps++;
    }
  }
  for(const e of edges){
    assert(map.has(e.source)&&map.has(e.target));
    assert(e.points.length>1&&e.points.every(p=>Number.isFinite(p.x+p.y)));
    for(let i=1;i<e.points.length;i++){
      const a=e.points[i-1],b=e.points[i];
      const dx=b.x-a.x,dy=b.y-a.y,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
      for(const box of boxes){
        if(box.link===e||box.id===e.source||box.id===e.target)continue;
        const w=box.w/2-.01,h=box.h/2-.01,x=box.x-cx,y=box.y-cy;
        if(Math.abs(x)<w+Math.abs(dx)/2&&Math.abs(y)<h+Math.abs(dy)/2&&
           Math.abs(x*dy-y*dx)<w*Math.abs(dy)+h*Math.abs(dx))obstructions++;
      }
    }
  }
  return {nodes:nodes.length,edges:edges.length,overlaps,obstructions};
}

async function test(name){
  const html=fs.readFileSync(path.join(gallery,name+'.html'),'utf8');
  const [g]=JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
  unpack(g);
  assert(!g.instances.nodes.length&&!g.warnings.length);
  const s={mode:'schema',direction:g.initialLayout,anchor:g.focus,hops:1,attrs:true,
    branches:new Map(),spacing:24,flow:'both',predicates:null};
  const info={classes:g.classes.length,attributeUses:g.classes.reduce((n,c)=>n+c.attributes.length,0),
    enums:g.enums.length,explicitValues:g.enums.reduce((n,e)=>n+e.values.length,0),
    references:g.relationships.length,unbound:g.slotVocabulary?.filter(v=>v.unbound).length||0,
    distinctCaptions:new Set(g.classes.map(c=>nodeText(c).label)).size,focus:g.focus};
  const all={...s,anchor:null,hops:0};
  const full=project(g,all);
  const hierarchy=full.edges.filter(e=>e.hierarchy).length;
  assert.equal(full.edges.length,info.references+hierarchy);
  const {flow,hops,predicates}=g.profile.trace;
  const designs={opening:s,trace:{...s,flow,hops,predicates},layered:{...all,direction:'RIGHT'},
    network:{...all,direction:'FCOSE'},communities:{...s,direction:'COMMUNITIES'},types:{...s,direction:'TYPES'}};
  for(const [label,state] of Object.entries(designs)){
    const view=project(g,state);
    const start=performance.now();
    const drawing=await layout(view,state);
    const timing=Math.round(performance.now()-start);
    const result=geometry(drawing,frames(drawing).map(f=>f.header));
    info[label]=result;
    assert.equal(result.nodes,view.nodes.length);
    assert.equal(result.edges,view.edges.length);
    if(label==='trace'){
      assert(view.edges.length && view.edges.every(e=>predicates.includes(e.label)));
    }
    if(drawing.groups){
      for(const group of drawing.groups)group.collapsed=true;
      info[label+'Folded']=geometry(fold(drawing));
    }
    console.log(name,label,result.nodes,result.edges,'overlaps',result.overlaps,'obstructions',result.obstructions,timing+'ms');
  }
  return info;
}
async function main(){
  const results={};
  for(const name of ['biolink','nmdc','mixs','meta'])results[name]=await test(name);
  if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(results,null,2)+'\n');
  for(const [k,r] of Object.entries(results)){
    for(const [mode,geom] of Object.entries(r)){
      if(typeof geom!=='object')continue;
      assert.equal(geom.overlaps,0,k+' '+mode);
      assert.equal(geom.obstructions,0,k+' '+mode+' route intersections with unrelated boxes');
    }
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
