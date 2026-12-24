import { paintedSide } from './painted-side.mjs';
import { belowJaw } from './skeleton.mjs';

// A painting shows a face up to the far edge of its cheek and the lower edge of
// its jaw, and nothing of what lies behind. In a turn that skin would come into
// view and show the painted cheek a second time. So it all goes into a narrow hem
// along the outside of the edge, as deep as the edge. There the painting shows the
// cabin or the neck, which belong to other surfaces. The face keeps the edge that
// somebody painted, with its light, in every turn.

// Width of the hem in units of the picture. Skin this much deeper than the edge
// lies at its end.
const width=9, depthOfHem=26;
// The edge is measured in rows this high. Below the mouth and above the brows
// they fan out around a middle, `reach` units away. The hem runs around the chin
// and over the crown. It ends below the near ear and in the hair above it, at
// these angles from the far side in radians.
const row=2, reach=90, nearEar=3.08, nearHair=2.8;

const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

/**
 * Moves the skin behind the far cheek and the jaw of a head.
 * The hem also moves like the edge: `carried` holds the places on the skull with
 * which every vertex moves. `edging` tells them apart: 1 belongs to the face, 2 to the hem, 3 to
 * its end, and 0 to nothing that anybody ever sees.
 */
export function hemFarSide(head,triangles) {
  const {camera,axes,margins,positions}=head, carried=positions.slice();
  const lips=margins[2], corners=[lips[0],lips[lips.length/2]];
  const [mouthX,mouthY]=[0,1].map(j=>(camera[3*corners[0]+j]+camera[3*corners[1]+j])/2);
  const lids=[...margins[0],...margins[1]], browY=lids.reduce((sum,i)=>sum+camera[3*i+1],0)/lids.length-25;
  const count=positions.length/3, side=Math.sign(axes[6]);
  const {edges:all,rear}=paintedSide(camera,triangles);
  // The throat has an edge of its own farther down. It belongs to the torso, as an
  // ear belongs to the hair.
  const ear=i=>Math.abs(positions[3*i])>64 && positions[3*i+2]<12;
  const edges=all.filter(ends=>!ends.some(i=>belowJaw(positions,i) || ear(i)));
  // Where a place lies: along the edge, across it, and which way is outwards.
  const place=(x,y)=>{
    const across=side*(x-mouthX), middle=y<browY ? browY : y>mouthY ? mouthY : y;
    const angle=Math.atan2(y-middle,across), level=middle===y;
    if (level) return [y-mouthY,across,side,0,y];
    return [middle-mouthY+reach*angle,Math.hypot(across,y-middle),side*Math.cos(angle),Math.sin(angle),middle];
  };
  const first=Math.floor((browY-mouthY-reach*Math.PI)/row), rows=Math.ceil(reach*Math.PI/row)-first+1;
  const edge=new Float32Array(rows).fill(-Infinity), depth=new Float32Array(rows);
  const skull=[0,1,2].map(()=>new Float32Array(rows));
  for (const [a,b] of edges) {
    const [s,d]=place(camera[3*a],camera[3*a+1]), [t,e]=place(camera[3*b],camera[3*b+1]);
    const from=Math.min(s,t), to=Math.max(s,t);
    for (let i=Math.ceil(from/row);i<=to/row;i++) {
      const share=t===s ? 0 : (i*row-s)/(t-s), across=d+share*(e-d), k=i-first;
      if (across<=edge[k]) continue;
      edge[k]=across; depth[k]=camera[3*a+2]+share*(camera[3*b+2]-camera[3*a+2]);
      skull.forEach((values,j)=>{ values[k]=positions[3*a+j]+share*(positions[3*b+j]-positions[3*a+j]); });
    }
  }
  const at=(values,s)=>{
    const u=Math.max(0,Math.min(rows-1.001,s/row-first)), i=Math.floor(u);
    return values[i]+(u-i)*(values[i+1]-values[i]);
  };
  // The mesh is coarser than the rows. Even its corners out.
  for (const values of [edge,depth,...skull]) for (let pass=0;pass<6;pass++) {
    const before=values.slice();
    for (let i=1;i<rows-1;i++) if (edge[i-1]>0 && edge[i]>0 && edge[i+1]>0) values[i]=(before[i-1]+2*before[i]+before[i+1])/4;
  }
  const edging=rear.map(behind=>behind ? 0 : 1);
  for (let i=0;i<count;i++) {
    if (!rear[i]) continue;
    const x=camera[3*i], y=camera[3*i+1], z=camera[3*i+2], [s,,outX,outY,middle]=place(x,y);
    const farHalf=positions[3*i]*axes[2]<0;
    const beside=s<=0 && s>=browY-mouthY;
    if (s>reach*nearEar || s<browY-mouthY-reach*nearHair || (beside && !farHalf)) continue;
    const edgeHere=at(edge,s), behind=at(depth,s)-z;
    if (!(edgeHere>0) || behind<=0) continue;
    const out=Math.min(1,behind/depthOfHem), distance=edgeHere+width*smooth(out);
    camera[3*i]=mouthX+outX*distance;
    camera[3*i+1]=middle+outY*distance;
    camera[3*i+2]=at(depth,s)-out;
    skull.forEach((values,j)=>{ carried[3*i+j]=at(values,s); });
    edging[i]=out===1 ? 3 : 2;
  }
  Object.assign(head,{carried,edging});
}
