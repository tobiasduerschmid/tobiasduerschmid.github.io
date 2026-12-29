// The two intermediate poses are the same shape keys as those in Bloom.blend.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { form, put } from './film-forms.mjs';
import { gardenMaterial } from './film-garden-skin.mjs';
import { steady } from './film-garden-camera.mjs';

function unfold(shape,index){
  const [a,b,c]=[1,2,3].map(n=>shape.getAttribute('uv'+(n+index*3)));
  const points=new Float32Array(a.count*3), normals=new Float32Array(a.count*3);
  for(let i=0;i<a.count;i++){
    points[3*i]=(a.getX(i)-.5)*3;
    points[3*i+1]=(a.getY(i)-.5)*3;
    points[3*i+2]=(b.getX(i)-.5)*3;
    normals[3*i]=(b.getY(i)-.5)*2;
    normals[3*i+1]=(c.getX(i)-.5)*2;
    normals[3*i+2]=(c.getY(i)-.5)*2;
  }
  return [new T.BufferAttribute(points,3),new T.BufferAttribute(normals,3)];
}

function articulated(raw){
  const geometry=new T.BufferGeometry();
  for(const key of ['position','normal','color','uv','tissue'])geometry.setAttribute(key,raw.attributes[key]);
  geometry.setIndex(raw.index);
  const [closed,rising]=[0,1].map(n=>unfold(raw,n));
  geometry.morphAttributes.position=[closed[0],rising[0]];
  geometry.morphAttributes.normal=[closed[1],rising[1]];
  geometry.computeBoundingSphere();
  return geometry;
}

export function openFlower(influences,opened){
  const bud=1.-T.MathUtils.clamp(opened,0,1);
  influences[0]=bud*bud;
  influences[1]=2*bud*(1.-bud);
}

export async function flowerLibrary(){
  const flora=await model('film-garden-bloom');
  const {anatomy,material,layouts}=flora.about;
  const shapes={};
  for(const key of Object.keys(anatomy))shapes[key]=articulated(flora[key]);
  function specimen(parent,id,name){
    const matrix=layouts[id].models[name][0];
    const dye=gardenMaterial(material);
    const mesh=form(parent,shapes[name]??flora[name],dye);
    mesh.name='Garden | '+name;
    new T.Matrix4().fromArray(matrix).decompose(mesh.position,mesh.quaternion,mesh.scale);
    const start=steady(mesh);
    const glow=dye.emissive;
    return {mesh,start,pose(time,bloom=1,light=0){
      if(mesh.morphTargetInfluences)openFlower(mesh.morphTargetInfluences,bloom);
      const phase=time*.72+start.position.x*1.62+start.position.z*.75;
      mesh.quaternion.copy(start.orientation);
      mesh.rotateZ(.035*Math.sin(phase)+.009*Math.sin(phase*2.4));
      mesh.rotateX(.019*Math.cos(phase*.69));
      glow.setRGB(.019*light,.137*light,.182*light);
    }};
  }
  return {shapes,specimen};
}

/** Exchange each planted patch for its articulated duplicate. All roots stay put. */
export function orchard(parent,library,live){
  const flowers=[];
  const carrier=put(parent,new T.Group());
  const weights={morphTargetInfluences:[0,0]};
  parent.traverse(old=>{
    if(!old.isMesh)return;
    const name=old.name.slice('Garden | '.length);
    const grade=live ? name.replace(/^First ripple /,'Field ').replace(/^Portrait /,'First ripple ') : name;
    const shape=library.shapes[grade];
    if(!shape)return;
    old.visible=false;
    const count=old.isInstancedMesh?old.count:1;
    const mesh=new T.InstancedMesh(shape,old.material,count);
    mesh.name=old.name+' • buds';
    mesh.castShadow=mesh.receiveShadow=true;
    carrier.add(mesh);
    const root=new T.Matrix4();
    old.updateMatrix();
    const saved=old.isInstancedMesh ? old.instanceMatrix.array.slice() : old.matrix.toArray();
    const phase=[],delay=[];
    for(let i=0;i<count;i++){
      root.fromArray(saved,16*i);
      const [x,,z]=root.elements.slice(12,15);
      phase.push(x*1.7+z*.34);
      delay.push(.026*(z-56)+.058*Math.sin(x*2.+z*.75));
      mesh.setMatrixAt(i,root);
      mesh.setMorphAt(i,weights);
    }
    flowers.push({mesh,saved,phase,delay});
  });
  const drift=new T.Matrix4(),root=new T.Matrix4();
  return (time,amount)=>{
    for(const {mesh,saved,phase,delay} of flowers){
      for(let i=0;i<mesh.count;i++){
        const q=T.MathUtils.smootherstep(amount-delay[i],0,1);
        openFlower(weights.morphTargetInfluences,q);
        mesh.setMorphAt(i,weights);
        const tilt=.033*Math.sin(phase[i]+time*.81)+.013*Math.cos(time*1.92+phase[i]);
        root.fromArray(saved,16*i).multiply(drift.makeRotationZ(tilt));
        mesh.setMatrixAt(i,root);
      }
      mesh.morphTexture.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}
