import { assembleHead } from './skeleton.mjs';
import { eyelid, heightAt, hairline, margin } from './geometry.mjs';
import { headTurn, neckAxes, onNeck } from './neck.mjs';
import { skullJoints } from './pose-units.mjs';

export const stride=33;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// The cabin is one still quad. The torso in front of it is a grid that
// breath and lean can bend. Both cover the whole portrait square.
const portraitSide=724;
const cabinDepth=-560, torsoDepth=-550;
const torsoCells=compact=>compact?12:24;
const cabinVertices=4;

// Grid lines across the portrait. The interview camera sees a little past
// the photograph, where nothing may move. The outer cells are narrow, so
// that a coarse grid does not carry motion from inside out to the frame.
function gridLines(cells) {
  const rim=portraitSide/24;
  const inner=(portraitSide-2*rim)/(cells-2);
  return Array.from({length:cells+1},(_,i)=>
    i===0 ? 0 : i===cells ? portraitSide : rim+(i-1)*inner);
}

// Where a point of a head lies on its skin, in units of the portrait. The skin is
// seen as it opens up in a strong turn towards the lens. There a pore has to have
// its natural size.
const wideTurn={turn:.55,nod:.5};
function openedSkin(axes) {
  const neck=neckAxes(axes), [skull]=[-1,1]
    .map(side=>headTurn(neck,{...wideTurn,turn:side*wideTurn.turn}).skull)
    .sort((a,b)=>towardsLens(b,neck.front)-towardsLens(a,neck.front));
  return (x,y,z)=>{
    const near=1-z/1440, X=362+(x-362)*near, Y=362+(y-362)*near;
    return [skull[0]*X+skull[3]*Y+skull[6]*z,skull[1]*X+skull[4]*Y+skull[7]*z];
  };
}
// Where a point of a head lies in a second painting of its nose, which shows the head
// after another pose, as [x, y, depth]. Far outside for a head without one.
export function inNosePainting({ nosePaint, model },axes) {
  if (!nosePaint) return ()=>[-1e4,-1e4,0];
  const move=onNeck(headTurn(neckAxes(axes),nosePaint.pose),{ base:model.sight(skullJoints.base), atlas:model.sight(skullJoints.atlas) });
  return (x,y,z)=>{
    const near=1-z/1440, [X,Y,Z]=move([362+(x-362)*near,362+(y-362)*near,z]);
    return [362+(X-362)/(1-Z/1440),362+(Y-362)/(1-Z/1440),Z];
  };
}
const towardsLens=(turn,[x,y,z])=>turn[2]*x+turn[5]*y+turn[8]*z;

// Texture landmarks are in the calibrated lens, bones in local millimetres.
export function portraitModel(face,compact) {
  const {lips,eyes}=face;
  const half=(lips.at(-2)-lips[0])/2, center=lips[0]+half;
  const line=x=>heightAt(lips,x,true);
  const head=face.model.geometry(compact), onSkin=openedSkin(head.axes), onNose=inNosePainting(face,head.axes);
  function measure(feature,t) {
    if (feature===2) {
      const x=lips[0]+2*half*t;
      return [x,line(x),line(x)];
    }
    const loop=eyes[feature];
    const x=loop[0][0]+t*(loop.at(-1)[0]-loop[0][0]);
    const [a,b]=eyelid(eyes,x);
    return [x,a,b];
  }

  const capacity=head.positions.length/3+head.layers.reduce((n,m)=>n+m.vertices.length/4,0)+5000
    +cabinVertices+(torsoCells(compact)+1)**2;
  const points=new Float32Array(capacity*stride);
  let count=0;
  function put(x,y,z,band,v,X,Y,Z,skull,front,mandible,outX=0,outY=0,outZ=1,narrow=0,paintX=0,paintY=0,
    noseX=x,noseY=y,cheekX=x,cheekY=y,cheek=0,softer=0) {
    if (band>=7) {
      points.set([x,y,z,band,v,0,0,0,0,0,0,skull,0,0,X,Y,Z],count*stride);
      return count++;
    }
    const [lash,sill,span,offset,closing]=eyelid(eyes,x);
    const h=y-line(x), u=(x-center)/half;
    const edge=Math.min(margin(face.skin,x,y),y-face.skin[0][0]);
    const muscle=front*smooth(edge/19)*smooth((y-hairline(face,x))/(face.fringeBlend??24));
    if (band===undefined) {
      band=y<=(lash+sill)*.5?0:h<0?2:4;
      v=band===0?1-(lash-y)/300:band===2?(y-sill)/Math.max(1,line(x)-sill):0;
    } else if (band===0) v=1;
    points.set([x,y,z,band,v,u,h,y-lash,span,offset,closing,
      skull,muscle,mandible,X,Y,Z,outX,outY,outZ,...onSkin(x,y,z),narrow,paintX,paintY,noseX,noseY,cheekX,cheekY,cheek,softer,...onNose(x,y,z).slice(0,2)],count*stride);
    return count++;
  }
  const indices=assembleHead(head,measure,compact,put);
  const hairCount=head.layers.reduce((n,m)=>n+m.indices.length,0);
  const opaque=indices.length-hairCount;
  function accessory([x,y,z,band,finish=0],width,connect) {
    const k=put(x,y,z,band,finish,0,0,0,1,0,0);
    if (connect) indices.push(k-width-1,k-width,k,k-width-1,k,k-1);
  }
  face.pickup?.(accessory);
  function grid(cells,depth,band) {
    const lines=gridLines(cells), row=lines.length, quads=[];
    lines.forEach((y,j)=>lines.forEach((x,i)=>{
      const k=put(x,y,depth,band,0,0,0,0,0,0,0);
      if (i && j) quads.push(k-row-1,k-row,k,k-row-1,k,k-1);
    }));
    return quads;
  }
  // Draw the cabin and the torso first so a partially covered jaw pixel
  // resolves against the clean throat. The gear follows, then the hair.
  const cabin=grid(1,cabinDepth,11);
  const behind=[...cabin,...grid(torsoCells(compact),torsoDepth,10)];
  const Index=count>65535 ? Uint32Array : Uint16Array;
  const triangles=new Index(behind.length+indices.length);
  triangles.set(behind);
  triangles.set(indices,behind.length);
  const gear=indices.slice(opaque+hairCount), hair=behind.length+opaque;
  triangles.copyWithin(hair+gear.length,hair,hair+hairCount);
  triangles.set(gear,hair);
  // The eyes lie in one piece between the skin and the mouth.
  let eyesFrom=behind.length;
  const isEye=corner=>points[triangles[corner]*stride+3]===1;
  while (!isEye(eyesFrom)) eyesFrom+=3;
  let mouthFrom=eyesFrom;
  while (isEye(mouthFrom)) mouthFrom+=3;
  return {points:points.subarray(0,count*stride),triangles,hairCount,
    // Where each part of the drawing order begins.
    starts:{torso:cabin.length,skin:behind.length,eyes:eyesFrom,mouth:mouthFrom,gear:hair},
    mouthFrame:[half,line(center)],axes:head.axes,neck:neckAxes(head.axes),
    joints:{base:face.model.sight(skullJoints.base),atlas:face.model.sight(skullJoints.atlas)}};
}
