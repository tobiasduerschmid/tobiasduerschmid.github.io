import { earpiece } from './attachments.mjs';
import { assembleHead } from './skeleton.mjs';
import { eyelid, heightAt, hairline, margin } from './geometry.mjs';
import { skullJoints } from './pose-units.mjs';

export const stride=17;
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

// Where the camera of a portrait sees a point given in skull millimetres.
function inCamera([x,y,z],{origin},axes) {
  return origin.map((start,i)=>start+x*axes[i]+y*axes[3+i]+z*axes[6+i]);
}

// Move the far side of the skin outside the photographed outline. In a
// turn it comes into view, and the photograph has nothing to show there.
function tuckFarSide(camera,{nose,eyes},mouthX,mouthCorner) {
  const [cornerX,cornerY]=eyes[1].at(-1);
  let cornerZ=0, nearest=Infinity;
  for (let i=0;i<camera.length;i+=3) {
    const distance=(camera[i]-cornerX)**2+(camera[i+1]-cornerY)**2;
    if (distance<nearest) { nearest=distance; cornerZ=camera[i+2]; }
  }
  for (let i=0;i<camera.length;i+=3) {
    const x=camera[i],y=camera[i+1],z=camera[i+2];
    const far=smooth((x-nose[1])/28);
    if (far===0) continue;
    // Keep the far cheek's tangent outside the outline. Otherwise a turn
    // exposes a second sliver of colour on the return side of the same
    // curve. Stop before the eyes and oral landmarks. Push outwards from
    // the mouth, so that the skin also reaches under the jaw. Above the
    // corner of the mouth push only sideways.
    const cheek=10*far*smooth((y-nose[2]+55)/54)*smooth((120-z)/69);
    if (cheek>0) {
      const across=x-mouthX, down=Math.max(0,y-mouthCorner);
      const push=cheek/(Math.hypot(across,down)||1);
      camera[i]+=push*across;
      camera[i+1]+=push*down;
    }
    // Above the eye the skin ends at the hairline. Let it reach a little
    // under the hair, where it lies deeper than the corner of the eye.
    // Keep that strip level with the hairline: farther back it would trail
    // and come out from behind the hair in a turn towards the lens.
    const above=far*smooth((cornerY-24-y)/24);
    camera[i]+=12*above*smooth((cornerZ-z)/46);
    camera[i+2]+=above*Math.max(0,cornerZ-33-z);
  }
}

// Widen the ear of the skin past the painted rim. The hair has a hole where
// the ear covers it in the photograph, so a narrower ear leaves a gap beside
// it. Under the hair the skin is dark, which gives the ear its shadow.
function fillEar(camera,{at:[x,y],radius,reach:[across,down]}) {
  for (let i=0;i<camera.length;i+=3) {
    const near=Math.exp(-((camera[i]-x)**2+(camera[i+1]-y)**2)/radius**2);
    camera[i]+=near*across;
    camera[i+1]+=near*down;
  }
}

// Texture landmarks are in the calibrated lens, bones in local millimetres.
export function portraitModel(face,compact) {
  const {lips,eyes}=face;
  const half=(lips.at(-2)-lips[0])/2, center=lips[0]+half;
  const line=x=>heightAt(lips,x,true);
  const head=face.model.geometry(compact,camera=>{
    tuckFarSide(camera,face,center,line(lips.at(-2)));
    if (face.earFill) fillEar(camera,face.earFill);
  });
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
  function put(x,y,z,band,v,X,Y,Z,skull,front,mandible) {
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
      skull,muscle,mandible,X,Y,Z],count*stride);
    return count++;
  }
  const indices=assembleHead(head,measure,compact,put);
  const hairCount=head.layers.reduce((n,m)=>n+m.indices.length,0);
  const opaque=indices.length-hairCount;
  function accessory([x,y,z,band,finish=0],width,connect) {
    const k=put(x,y,z,band,finish,0,0,0,1,0,0);
    if (connect) indices.push(k-width-1,k-width,k,k-width-1,k,k-1);
  }
  if (face.receiver) earpiece(accessory,face.receiver);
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
    mouthFrame:[half,line(center)],axes:head.axes,
    joints:{base:inCamera(skullJoints.base,face.model,head.axes),
      atlas:inCamera(skullJoints.atlas,face.model,head.axes)}};
}
