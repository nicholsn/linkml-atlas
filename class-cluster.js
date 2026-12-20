// Average-linkage clustering of field or class vectors in a status matrix.
const AtlasCluster=(()=>{
  'use strict';

  function useStatus(metric){
    if(metric==='presence')return false;
    if(metric==='status')return true;
    throw new RangeError('Expected presence or status as the similarity metric');
  }

  // One presence bit per coordinate, or two bits across adjacent words for
  // the four statuses. A zero in both words always means absent.
  function encode(vector,status){
    const stride=status?2:1,bits=new Uint32Array(Math.ceil(vector.length/32)*stride);
    for(let i=0;i<vector.length;i++){
      const word=(i>>>5)*stride,bit=1<<(i&31);
      switch(vector[i]){
        case 'Absent':break;
        case 'Required':bits[word]|=bit;break;
        case 'Recommended':bits[status?word+1:word]|=bit;break;
        case 'Optional':bits[word]|=bit;if(status)bits[word+1]|=bit;break;
        default:throw new RangeError('Unknown field status at index '+i);
      }
    }
    return bits;
  }
  function count(x){
    x-=(x>>>1)&0x55555555;
    x=(x&0x33333333)+((x>>>2)&0x33333333);
    return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
  }
  function score(a,b,status){
    let union=0,matches=0;
    if(status){
      for(let i=0;i<a.length;i+=2){
        const present=a[i]|b[i]|a[i+1]|b[i+1];
        union+=count(present);
        matches+=count(present&~((a[i]^b[i])|(a[i+1]^b[i+1])));
      }
    }else{
      for(let i=0;i<a.length;i++){
        union+=count(a[i]|b[i]);
        matches+=count(a[i]&b[i]);
      }
    }
    return union?matches/union:1;
  }
  function similarity(a,b,metric='presence'){
    if(a.length!==b.length)throw new RangeError('Matrix vectors must have equal length');
    const status=useStatus(metric);
    return score(encode(a,status),encode(b,status),status);
  }

  const branch=(left,right,distance)=>({left,right,distance,size:left.size+right.size});
  function identical(ids,lo=0,hi=ids.length){
    if(hi-lo===1)return {id:ids[lo],size:1,distance:0};
    const mid=(lo+hi)>>>1;
    return branch(identical(ids,lo,mid),identical(ids,mid,hi),0);
  }
  function leaves(tree){
    const result=[],stack=tree?[tree]:[];
    while(stack.length){
      const node=stack.pop();
      if(node.left)stack.push(node.right,node.left);
      else result.push(node.id);
    }
    return result;
  }
  function reverse(tree){
    if(!tree.distance)return; // Keep identical items alphabetized.
    [tree.left,tree.right]=[tree.right,tree.left];
    reverse(tree.left);reverse(tree.right);
  }

  function cluster(ids,vectors,metric='presence'){
    const status=useStatus(metric);
    if(ids.length!==vectors.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'))
      throw new RangeError('Expected a distinct string ID for each matrix vector');
    if(!ids.length)return null;

    // Canonical ID order makes distance ties independent of the input sort.
    // Pre-merge identical profiles at height zero, keeping their multiplicity.
    const order=ids.map((_,i)=>i).sort((a,b)=>ids[a]<ids[b]?-1:ids[a]>ids[b]?1:0);
    const groups=new Map(),bits=[];
    for(const i of order){
      if(vectors[i].length!==vectors[0].length)throw new RangeError('Matrix vectors must have equal length');
      const vector=encode(vectors[i],status),key=vector.join(',');
      if(!groups.has(key)){groups.set(key,[]);bits.push(vector)}
      groups.get(key).push(ids[i]);
    }
    const trees=Array.from(groups.values(),group=>identical(group)),n=trees.length;
    const first=Array.from({length:n},(_,i)=>i),last=first.slice();
    const distances=new Float64Array(n*n);
    const gap=(i,j)=>1-score(bits[i],bits[j],status);
    for(let i=0;i<n;i++)for(let j=0;j<i;j++)distances[i*n+j]=distances[j*n+i]=gap(i,j);

    // Orient each child to put its closest exposed leaf beside its sibling.
    // This preserves the hierarchy and every within-child adjacent distance.
    function join(a,b){
      let best=gap(last[a],first[b]),flipA=false,flipB=false;
      for(const [x,y] of [[true,false],[false,true],[true,true]]){
        const d=gap(x?first[a]:last[a],y?last[b]:first[b]);
        if(d<best){best=d;flipA=x;flipB=y}
      }
      if(flipA){reverse(trees[a]);first[a]=last[a]}
      if(flipB)reverse(trees[b]);
      last[a]=flipB?first[b]:last[b];
      trees[a]=branch(trees[a],trees[b],distances[a*n+b]);
      trees[b]=null;
    }

    // Reciprocal nearest neighbors can be merged immediately for average
    // linkage. Prefer the previous chain member on ties to prevent cycles.
    const chain=[];
    for(let remaining=n;remaining>1;){
      if(!chain.length){
        let seed=0;
        for(let i=1;i<n;i++)if(trees[i]&&trees[i].size<trees[seed].size)seed=i;
        chain.push(seed);
      }
      const tail=chain[chain.length-1],previous=chain[chain.length-2];
      let nearest=previous,distance=previous===undefined?Infinity:distances[tail*n+previous];
      for(let i=0;i<n;i++){
        if(!trees[i]||i===tail)continue;
        const d=distances[tail*n+i];
        if(d<distance||(d===distance&&nearest!==previous&&trees[i].size<trees[nearest].size)){
          nearest=i;distance=d;
        }
      }
      if(nearest!==previous){chain.push(nearest);continue}
      chain.length-=2;
      // Keep the smaller index live. Each original item has equal weight.
      const a=Math.min(tail,nearest),b=Math.max(tail,nearest);
      const weight=trees[b].size/(trees[a].size+trees[b].size);
      for(let i=0;i<n;i++){
        if(!trees[i]||i===a||i===b)continue;
        const da=distances[a*n+i],db=distances[b*n+i];
        distances[a*n+i]=distances[i*n+a]=da+(db-da)*weight;
      }
      join(a,b);
      remaining--;
    }
    return trees[0];
  }

  return {cluster,leaves,similarity};
})();
