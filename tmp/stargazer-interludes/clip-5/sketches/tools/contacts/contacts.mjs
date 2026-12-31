import {overlaps,surface,visit} from './surface.mjs';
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
  // The ring on a neck is sewn to the wearer's skin. It is still
  // solid against limbs and every other swimmer, including their heads.
  if((a.external||a.part==='trunk')&&b.wearer&&a.skin===b.wearer)return true;
  if (a.owner!==b.owner || !a.owner) return false;
  if (a.external) return true;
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

// A positive check for a planted hand. Sweep a copy of the fingers down
// by the allowed gap. The actual skin must still pass the ordinary
// penetration checks. Never change the vertices used by the next frame.
export function reachesBed(hand,bed,gap){
  if(!hand.length)return false;
  const xyz=hand[0].xyz,lowered=xyz.slice();
  for(let i=1;i<lowered.length;i+=3)lowered[i]-=gap;
  return hand.some(part=>visit(surface(part.shape,lowered,xyz),bed,()=>true));
}

// All parts of an alien can hit scenery or another performer. The
// seated human rig still initiates checks only from its mapped limbs.
export function examine(skins,obstacles) {
  const hits=[];
  const active=item=>item.limb||item.fullBody;
  const order=[...skins,...obstacles].sort((a,b)=>a.extent[0]-b.extent[0]);
  const actors=[], solids=[];
  function check(candidates,next) {
    let write=0;
    for(const prior of candidates) {
      if(prior.extent[3]<next.extent[0])continue;
      candidates[write++]=prior;
      if(!overlaps(prior.extent,next.extent))continue;
      const first=prior.limb||(!next.limb&&active(prior));
      const a=first?prior:next, b=first?next:prior;
      const result=crossings(a,b.resolve?b.resolve():b);
      if(result)hits.push({...result,keys:[a.key??a.label,b.key??b.label]});
    }
    candidates.length=write;
  }
  for (const item of order) {
    if(active(item))check(solids,item);
    check(actors,item);
    (active(item)?actors:solids).push(item);
  }
  return hits;
}
