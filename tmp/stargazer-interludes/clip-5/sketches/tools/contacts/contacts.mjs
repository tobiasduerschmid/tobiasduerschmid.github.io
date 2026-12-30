import {overlaps,visit} from './surface.mjs';
import {inside} from './interior.mjs';

export function worldPoints(local,matrix) {
  // Keep the renderer’s posed vertices, but retain precision through
  // the world translation. Tiny features far from the origin can land
  // on the wrong side of a neighbouring face in single precision.
  const out=new Float64Array(local.length), m=matrix.elements;
  for(let i=0;i<out.length;i+=3) {
    const x=local[i], y=local[i+1], z=local[i+2];
    for(let j=0;j<3;j++) out[i+j]=m[j]*x+m[4+j]*y+m[8+j]*z+m[12+j];
  }
  return out;
}

function neighbours(a,b) {
  if (a.owner!==b.owner || !a.owner) return false;
  if (a.part===b.part) return true; // e.g. a sleeve and the skin inside it
  if ((a.seam&&b.flank)||(b.seam&&a.flank)) return true; // fin inserted into this mantle
  if (a.skin===b.skin) return false; // the mesh visitor skips the shared seam
  const sameSide=a.part[0]===b.part[0];
  const connected=(x,y)=>x==='trunk'?/upper arm|thigh/.test(y):sameSide&&(
    (x.endsWith('upper arm')&&y.endsWith('forearm'))||
    (x.endsWith('forearm')&&y.endsWith('palm'))||
    (x.endsWith('palm')&&y.includes('digit'))||
    (x.endsWith('calf')&&/foot|thigh/.test(y)));
  return connected(a.part,b.part)||connected(b.part,a.part);
}

export function crossings(a,b) {
  if (!overlaps(a.extent,b.extent)||neighbours(a,b)) return;
  let min=[Infinity,Infinity,Infinity], max=min.map(x=>-x), count=0, point;
  let fraction=1,left,right;
  visit(a,b,(where,i,j,t)=>{
    if(!point||t<fraction){
      point=where;
      fraction=t;
      left=i;
      right=j;
    }
    count++;
    for (let i=0;i<3;i++) {
      min[i]=Math.min(min[i],where[i]);
      max[i]=Math.max(max[i],where[i]);
    }
  });
  if (!count) {
    point=inside(a,b)??inside(b,a);
    if(!point)return;
    return {a:a.label,b:b.label,count:1,span:0,point,fraction:1};
  }
  const span=Math.hypot(...max.map((v,i)=>v-min[i]));
  // The search may reorder faces. Report original mesh vertex IDs so
  // an artist can locate the offending triangles on the posed model.
  const triangles=[Array.from(a.shape.faces.subarray(left,left+3)),
    Array.from(b.shape.faces.subarray(right,right+3))];
  return {a:a.label,b:b.label,count,span,point,fraction,triangles};
}

// Only the limb has to move. Obstacles include the performer's own
// other limbs, torso and head, other performers and moving solids.
export function examine(skins,obstacles) {
  const hits=[];
  // Sweep once along X. In the hall there can be thousands of obstacles
  // and fingers. A solid only needs to be considered against active limbs.
  const order=[...skins,...obstacles].sort((a,b)=>a.extent[0]-b.extent[0]);
  const limbs=[], solids=[];
  function check(active,next) {
    let write=0;
    for(const prior of active) {
      if(prior.extent[3]<next.extent[0])continue;
      active[write++]=prior;
      if(!overlaps(prior.extent,next.extent))continue;
      const a=prior.limb?prior:next, b=prior.limb?next:prior;
      const result=crossings(a,b.resolve?b.resolve():b);
      if(result)hits.push(result);
    }
    active.length=write;
  }
  for (const item of order) {
    if(item.limb)check(solids,item);
    check(limbs,item);
    (item.limb?limbs:solids).push(item);
  }
  return hits;
}
