// One young plant that the current has laid down. A gardener lifts it again.
// The stem bends in its lower half; the leaves at its foot stay on the sand.
import * as T from '/three/three.module.js';
import {form,vec} from './film-forms.mjs';
import {gardenBed} from './film-garden-roots.mjs';
import {fade} from './film-architect-camera.mjs';
import {world} from './film-garden-camera.mjs';

const steps=64, tall=1.2, soft=[.05,.40];

/** SHAPE: a flower of the library with its shape keys; the plant stays the closed bud among them.
 *  AT: [x,z] on the bed. TOWARDS: the way in which it leans. */
export function nursling(parent,shape,material,{at:[x,z],towards,size}){
  const [bud]=shape.morphAttributes.position,[budFaces]=shape.morphAttributes.normal;
  const geometry=new T.BufferGeometry().setIndex(shape.index);
  for(const [name,data] of Object.entries(shape.attributes))geometry.setAttribute(name,data);
  const position=new T.BufferAttribute(new Float32Array(bud.array),3),normal=new T.BufferAttribute(new Float32Array(budFaces.array),3);
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);
  geometry.boundingSphere=new T.Sphere(vec(),tall);
  const plant=form(parent,geometry,material,world([x,0,z]));
  plant.name='Garden | The one that was bent';
  plant.position.y=gardenBed(parent).height(plant.position.x,plant.position.z)-.02;
  plant.scale.setScalar(size);
  const aside=vec(...towards).setY(0).normalize(), axis=aside.clone().cross(vec(0,1,0)).negate();

  // The middle line of the stem, and how far it is turned at each height.
  const turn=(h,angle)=>angle*fade(...soft,h);
  function line(angle){
    const marks=[[0,0]];
    for(let i=1;i<=steps;i++){
      const a=turn((i-.5)/steps*tall,angle),[s,y]=marks[i-1];
      marks.push([s+Math.sin(a)*tall/steps,y+Math.cos(a)*tall/steps]);
    }
    return h=>{
      const at=Math.min(steps-1e-6,Math.max(0,h/tall*steps)),i=Math.floor(at),k=at-i;
      return marks[i].map((v,j)=>v+(marks[i+1][j]-v)*k);
    };
  }
  const p=vec(),q=new T.Quaternion();
  let shown,pressure;
  function lean(angle,held=0){
    if(angle===shown&&pressure===held)return;
    pressure=held;
    shown=angle;
    const middle=line(angle);
    for(let i=0;i<bud.count;i++){
      p.fromBufferAttribute(bud,i);
      const h=p.y;
      if(h<soft[0]){position.setXYZ(i,p.x,p.y,p.z);continue;}
      const [s,y]=middle(h);
      q.setFromAxisAngle(axis,turn(h,angle));
      p.setY(0);
      // The leaves on the underside fold along the stalk under the supporting
      // palm and spring back on release. Preserve the bud and the thick stem.
      const pad=held*fade(.11,.24,h)*fade(.69,.57,h);
      const bend=pad*Math.max(0,p.dot(aside)-.038);
      p.addScaledVector(aside,-bend).applyQuaternion(q).addScaledVector(aside,s);
      position.setXYZ(i,p.x,p.y+y,p.z);
      p.fromBufferAttribute(budFaces,i).applyQuaternion(q);
      normal.setXYZ(i,p.x,p.y,p.z);
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  /** The stem at height H when it leans by ANGLE, on the bed: the place, the way it runs, and which way its lower side looks. */
  function stem(h,angle){
    const [s,y]=line(angle)(h),a=turn(h,angle),up=vec(0,1,0);
    const place=aside.clone().multiplyScalar(s).add(vec(0,y,0)).multiplyScalar(size)
      .add(plant.position).sub(vec(...world([0,0,0])));
    return {place,runs:aside.clone().multiplyScalar(Math.sin(a)).addScaledVector(up,Math.cos(a)),
      under:aside.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,-Math.sin(a))};
  }
  return {mesh:plant,lean,stem,foot:stem(0,0).place};
}
