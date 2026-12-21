// Link every visible Film and Acme item and verify the destination projection.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const {project,fragment,resolve}=vm.compileFunction(
  read('src/linkml_atlas/viewer/graph/graph.js')+'\n'+read('src/linkml_atlas/viewer/graph/links.js')+'\nreturn {...AtlasLinks,project:AtlasGraph.project}',
  ['ELK'])(class {});
const graphs=JSON.parse(read('demo.html').split('id="data">')[1].split('</script>')[0]);
let checked=0;
for(const g of graphs){
  for(const s of [{mode:'schema'}, {mode:'schema',expand:true}, {mode:'compare'},
    {mode:'compare',expand:true}, {mode:'instances',types:true,inferred:true}]){
    const view=project(g,s);
    for(const kind of ['node','edge']){
      for(const item of view[kind+'s']){
        const params=fragment(g,s,view,kind==='node'?item:null,kind==='edge'?item:null);
        assert(params,item.id);
        const to=resolve(g,new URLSearchParams(params.toString()));
        assert.equal(to.mode,s.mode);
        assert.deepEqual(to.selected,{[kind]:item.id});
        const visible=project(g,{...to,hops:1});
        assert(visible[kind+'s'].some(row=>row.id===item.id),item.id+' missing for '+params);
        checked++;
      }
    }
  }
}

const film=structuredClone(graphs[0]);
const edge=film.instances.edges.find(e=>e.properties.role==='Narrator');
const link=fragment(film,{mode:'instances'},null,null,edge);
assert(!link.has('edge'));
assert(!link.toString().includes('Narrator'));
const oldId=edge.id;
edge.id='$.credits[42]';
const keys=film.linkKeys.edges={...film.linkKeys.edges};
keys[edge.id]=keys[oldId];
delete keys[oldId];
assert.equal(resolve(film,link).selected.edge,edge.id);
assert.equal(resolve(film,new URLSearchParams({record:edge.source,edge:oldId})).selected.edge,edge.id);
// A stale or ambiguous key must never silently choose a different role.
film.linkKeys.edges={...keys,[oldId]:keys[edge.id]};
assert.equal(fragment(film,{mode:'instances'},null,null,edge),null);
assert.deepEqual(resolve(film,link).selected,{node:edge.source});
film.linkKeys.edges={};
assert(resolve(film,link).missing);
// Explicit relationship identifiers take precedence over the edge's values.
edge.id='credit:42/#?&';
const named=fragment(film,{mode:'instances'},null,null,edge);
edge.properties.role='Edited';
assert.equal(resolve(film,new URLSearchParams(named.toString())).selected.edge,edge.id);
console.log(checked+' schema and instance links passed, including expanded roles, types and inferred edges.');
