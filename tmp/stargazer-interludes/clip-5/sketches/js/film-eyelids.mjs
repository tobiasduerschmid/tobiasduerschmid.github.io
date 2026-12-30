// Each cilium is rooted along the actual curved span between canthi.
// Use the short-hair material with the face's shadow atlas and fixtures.
import * as T from '/three/three.module.js';
import {keratin} from './film-groom-light.mjs';

import {follicles,strandShape} from './crew/cilia.mjs';

function geometry(strands,segments){
  const count=strands.length*(segments+1)*3;
  const geo=new T.BufferGeometry(),indices=[];
  function attribute(name,size,dynamic=true){
    const a=new T.BufferAttribute(new Float32Array(count*size),size);
    if(dynamic)a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  }
  for(const name of ['position','normal','fibre'])attribute(name,3);
  const dye=attribute('dye',3,false),lustre=attribute('lustre',4,false);
  let index=0;
  for(const {t,upper,bend} of strands){
    const shade=(upper?.84:1.33)*(.66+.57*t);
    for(let q=0;q<=segments;q++){
      for(let k=0;k<3;k++){
        dye.setXYZ(index,.009*shade,.0046*shade,.0033*shade);
        lustre.setXYZW(index,.13+.49*t,Math.abs(bend)*.67,.124,q/segments);
        const next=k<2?index+1:index-2;
        if(q)indices.push(index-3,next-3,index,index,next-3,next);
        index++;
      }
    }
  }
  geo.setIndex(indices);
  return geo;
}

export function eyelashes(meta,master,headMesh,key){
  const rest=headMesh.geometry.attributes.rest;
  const points={};
  for(const loop of meta.rings.slice(0,2)){
    for(const index of loop)points[index]=new T.Vector3().fromBufferAttribute(rest,index).toArray();
  }
  const strands=follicles(key,meta.rings,points,master);
  const segments=master?6:4;
  for(const strand of strands)strand.knots=strandShape(strand,segments);
  const geo=geometry(strands,segments);
  const {position,normal,fibre}=geo.attributes;
  const origin=new T.Vector3(...meta.eyes[0]).lerp(new T.Vector3(...meta.eyes[1]),.5);
  origin.z-=.046;
  const center=new T.Vector3();
  const skin=headMesh.material[0].uniforms;
  const mesh=new T.Mesh(geo,keratin({...skin,center:{value:center}},key,true));
  mesh.name='Cilia';
  mesh.frustumCulled=false;
  const point=new T.Vector3(),other=new T.Vector3(),base=new T.Vector3();
  const dir=new T.Vector3(),lateral=new T.Vector3(),perp=new T.Vector3();
  const radial=new T.Vector3(),rotation=new T.Matrix3();
  const cos=[1,-.5,-.5],sin=[0,Math.sqrt(.75),-Math.sqrt(.75)];
  function follow(face,head,blink){
    rotation.setFromMatrix4(head);
    center.copy(origin).applyMatrix4(head);
    let i=0;
    for(const {a,b,t,thickness,knots,hinge} of strands){
      point.fromBufferAttribute(face,a).lerp(other.fromBufferAttribute(face,b),t);
      // Pivot the entire cilium about the root as the lid rolls down.
      // A vertical bend alone changes its length halfway through a blink.
      const c=Math.cos(hinge*blink),s=Math.sin(hinge*blink);
      for(let q=0;q<=segments;q++){
        const {x,y,z,dx,dy,dz}=knots[q];
        const radius=thickness*(1.-.97*q/segments);
        base.set(x,y*c-z*s,z*c+y*s).applyMatrix3(rotation).add(point);
        dir.set(dx,dy*c-dz*s,dz*c+dy*s).normalize();
        lateral.set(dir.z,0,-dir.x).normalize().applyMatrix3(rotation);
        dir.applyMatrix3(rotation);
        perp.crossVectors(dir,lateral);
        for(let k=0;k<3;k++){
          radial.copy(lateral).multiplyScalar(cos[k]).addScaledVector(perp,sin[k]);
          normal.setXYZ(i,radial.x,radial.y,radial.z);
          fibre.setXYZ(i,dir.x,dir.y,dir.z);
          radial.multiplyScalar(radius).add(base);
          position.setXYZ(i++,radial.x,radial.y,radial.z);
        }
      }
    }
    position.needsUpdate=normal.needsUpdate=fibre.needsUpdate=true;
  }
  return {mesh,follow};
}
