// The two intermediate poses are the same shape keys as those in Bloom.blend.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { form, put } from './film-forms.mjs';
import { gardenMaterial } from './film-garden-skin.mjs';
import { gardenBed } from './film-garden-roots.mjs';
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

// The same swell passes through plants of different sizes and orientations.
// Bend around the real root along world axes. Neighbours share the pressure
// wave, then trail it by different amounts as their stems spring back.
function sway(){
  const angles=new T.Euler(),turn=new T.Quaternion();
  const root=new T.Vector3(),drift=new T.Matrix4();
  function lean({x,z},t,opened=0){
    const phase=.93*x-.56*z+.76*t;
    const spring=1.78*t+2.81*x+3.3*z;
    const reach=.026+.01*opened;
    angles.set(.012*Math.cos(.79*phase)+.005*Math.sin(spring),
      .012*opened*Math.sin(phase-.43),
      reach*Math.sin(phase)+.007*Math.cos(spring));
    return turn.setFromEuler(angles);
  }
  function bend(pose,time,opened=0){
    root.setFromMatrixPosition(pose);
    drift.makeRotationFromQuaternion(lean(root,time,opened));
    pose.premultiply(drift).setPosition(root);
  }
  return {lean,bend};
}

// Keep the calendar buds, blades and unripe coral in the same current
// as the opening seven-year flowers. The probe set never enters this path.
export function understory(parent,stalks=[]){
  const plants=parent.children.filter(mesh=>mesh.material?.name==='Ribbon wrack'||
    mesh.name.startsWith('Garden | Coral ')||stalks.includes(mesh));
  const rest=plants.map(mesh=>mesh.isInstancedMesh
    ? mesh.instanceMatrix.array.slice():steady(mesh).orientation);
  const current=sway(),pose=new T.Matrix4();
  return time=>{
    for(const [i,mesh] of plants.entries()){
      if(!mesh.isInstancedMesh){
        mesh.quaternion.multiplyQuaternions(current.lean(mesh.position,time),rest[i]);
        continue;
      }
      for(let j=0;j<mesh.count;j++){
        pose.fromArray(rest[i],16*j);
        current.bend(pose,time);
        mesh.setMatrixAt(j,pose);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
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
    gardenBed(parent).plant(mesh,{moving:true});
    const start=steady(mesh);
    const current=sway();
    const glow=dye.emissive;
    const crown=anatomy[name]?.tip;
    const tip=crown?mesh.localToWorld(new T.Vector3(...crown)):null;
    return {mesh,start,tip,pose(time,bloom=1,light=0){
      if(mesh.morphTargetInfluences)openFlower(mesh.morphTargetInfluences,bloom);
      mesh.quaternion.multiplyQuaternions(current.lean(start.position,time,bloom),start.orientation);
      if(crown)mesh.localToWorld(tip.fromArray(crown));
      glow.setRGB(.019*light,.137*light,.182*light);
    }};
  }
  return {shapes,specimen};
}

/** Exchange each planted patch for its articulated duplicate. All roots stay put. */
export function orchard(parent,library,live){
  const bed=gardenBed(parent);
  const flowers=[];
  const carrier=put(parent,new T.Group());
  const weights={morphTargetInfluences:[0,0]};
  parent.traverse(old=>{
    if(!old.isMesh)return;
    const name=old.name.slice('Garden | '.length);
    const grade=live ? name.replace(/^First ripple /,'Field ').replace(/^Portrait /,'First ripple ') : name;
    const shape=library.shapes[grade];
    if(!shape){
      if(old.material?.name==='Moon silk')bed.plant(old,{moving:true});
      return;
    }
    old.visible=false;
    const count=old.isInstancedMesh?old.count:1;
    const mesh=new T.InstancedMesh(shape,old.material,count);
    mesh.name=old.name+' • buds';
    mesh.castShadow=mesh.receiveShadow=true;
    carrier.add(mesh);
    const root=new T.Matrix4();
    old.updateMatrix();
    const saved=old.isInstancedMesh ? old.instanceMatrix.array.slice() : old.matrix.toArray();
    const delay=[];
    for(let i=0;i<count;i++){
      root.fromArray(saved,16*i);
      bed.settle(shape,root,{moving:true});
      root.toArray(saved,16*i);
      const [x,,z]=root.elements.slice(12,15);
      delay.push(.026*(z-56)+.058*Math.sin(x*2.+z*.75));
      mesh.setMatrixAt(i,root);
      mesh.setMorphAt(i,weights);
    }
    flowers.push({mesh,saved,delay});
  });
  const current=sway(),root=new T.Matrix4(),tide=understory(parent);
  let pair;
  return (time,amount)=>{
    tide(time);
    for(const {mesh,saved,delay} of flowers){
      for(let i=0;i<mesh.count;i++){
        const q=T.MathUtils.smootherstep(amount-delay[i],0,1);
        openFlower(weights.morphTargetInfluences,q);
        mesh.setMorphAt(i,weights);
        root.fromArray(saved,16*i);
        current.bend(root,time,q);
        mesh.setMatrixAt(i,root);
      }
      mesh.morphTexture.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
    }
    pair??=parent.children.find(group=>group.name==='Garden | Two plants');
    bed.show(pair?.visible?35:44);
  };
}
