import { earpiece } from './attachments.mjs';
import { assembleHead } from './skeleton.mjs';
import { eyelid, heightAt, hairline, margin } from './geometry.mjs';

export const stride=17;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// Texture landmarks are in the calibrated lens, bones in local millimetres.
export function portraitModel(face,compact) {
  const head=face.model.geometry(compact);
  // Keep the far cheek's tangent outside the photographed outline.
  // Otherwise a turn exposes a second sliver of colour on the return
  // side of the same curve. Stop before the eyes and oral landmarks.
  const {camera}=head;
  for (let i=0;i<camera.length;i+=3) {
    const x=camera[i],y=camera[i+1],z=camera[i+2];
    const side=smooth((x-face.nose[1])/28)*smooth((y-face.nose[2]+55)/54);
    camera[i]+=10*side*smooth((120-z)/69);
  }
  const {lips,eyes}=face;
  const half=(lips.at(-2)-lips[0])/2, center=lips[0]+half;
  const line=x=>heightAt(lips,x,true);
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

  const capacity=head.positions.length/3+head.layers.reduce((n,m)=>n+m.vertices.length/4,0)+5000;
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
  // Draw the torso first so a partially covered jaw pixel resolves
  // against the clean throat. The gear follows, then the hair.
  const base=count;
  for (const [x,y] of [[0,0],[724,0],[724,724],[0,724]]) {
    put(x,y,-550,10,0,0,0,0,0,0,0);
  }
  const Index=count>65535 ? Uint32Array : Uint16Array;
  const triangles=new Index(indices.length+6);
  triangles.set([base,base+1,base+2,base,base+2,base+3]);
  triangles.set(indices,6);
  const gear=indices.slice(opaque+hairCount);
  triangles.copyWithin(6+opaque+gear.length,6+opaque,6+opaque+hairCount);
  triangles.set(gear,6+opaque);
  return {points:points.subarray(0,count*stride),triangles,hairCount,
    mouthFrame:[half,line(center)],axes:head.axes};
}
