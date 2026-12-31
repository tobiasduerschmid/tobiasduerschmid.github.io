// The two intermediate poses are the same shape keys as those in Bloom.blend.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { form, put } from './film-forms.mjs';
import { gardenMaterial } from './film-garden-skin.mjs';
import { gardenBed } from './film-garden-roots.mjs';
import { seedField } from './film-garden-seeds.mjs';
import { steady,world } from './film-garden-camera.mjs';
import { nurslingAt,rippleAt } from './film-garden-places.mjs';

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
  // For the wild garden: stems whose flower is gone, and a plant in its first year.
  const stems=['Empty 4','Empty 8','Empty 12'].map(name=>flora[name]),seedling=flora['First year'];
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
    const seeds=shapes[name]&&seedField(mesh,current.bend,openFlower);
    return {mesh,start,tip,localTip:crown,crownIndex:anatomy[name]?.crown,pose(time,clock,light=0,remaining=1){
      const bloom=(clock?.amount??1)*remaining;
      if(seeds){
        seeds.clear();
        seeds.release(time,clock);
        seeds.show();
      }
      if(mesh.morphTargetInfluences)openFlower(mesh.morphTargetInfluences,bloom);
      mesh.quaternion.multiplyQuaternions(current.lean(start.position,time,bloom),start.orientation);
      if(crown)mesh.localToWorld(tip.fromArray(crown));
      glow.setRGB(.019*light,.137*light,.182*light);
    }};
  }
  return {shapes,specimen,stems,seedling};
}

// The coral buds of the bed were modelled shut. Where they have to open, the flower of the white kind with as many petals
// takes their place and their pigment, which is measured on the coral flower of the close-up from the foot of a petal to its tip.
function coralShapes({shapes},live){
  const steps=12, sums=Array.from({length:steps},()=>[0,0,0,0]);
  const {uv,tissue,color}=shapes['Copper eleven'].attributes;
  const step=(uv,i)=>Math.min(steps-1,Math.floor(uv.getX(i)*steps));
  for(let i=0;i<uv.count;i++)if(tissue.getX(i)>.5){
    const sum=sums[step(uv,i)];
    sum[0]+=color.getX(i);sum[1]+=color.getY(i);sum[2]+=color.getZ(i);sum[3]++;
  }
  const pigment=sums.map(([r,g,b,n])=>n?[r/n,g/n,b/n]:[.5,.14,.07]);
  return [0,1].map(i=>{
    const white=shapes[(live?'Field ':'First ripple ')+i], coral=white.clone();
    const {uv,tissue}=white.attributes;
    const dyed=white.attributes.color.clone();
    for(let k=0;k<uv.count;k++)if(tissue.getX(k)>.5)dyed.setXYZ(k,...pigment[step(uv,k)]);
    coral.setAttribute('color',dyed);
    return coral;
  });
}

// Leave two working lanes between the rows. Move the roots with their buds,
// before fitting them to the sloping bed, so the same gaps remain at supper.
function gardenPaths(root,planted){
  const e=root.elements,[left,,front]=world([0,0,0]);
  for(const {at:[x,z]} of [nurslingAt,rippleAt]){
    const depth=z-(e[14]-front);
    if(depth<-.45||depth>4.3)continue;
    const centre=left+x+Math.max(0,depth)*.30;
    const dx=e[12]-centre;
    const width=x===nurslingAt.at[0] ? .9 : 1.28;
    const margin=width*Math.min(1,(depth+.45)/.55,(4.3-depth)/1.1);
    e[12]+=(dx<0?-1:1)*Math.max(0,margin-.52*Math.abs(dx));
  }
  // Where the two paths pinch a row, stagger a crowded bud one planting
  // interval along the path. The same roots stay put when the flowers open.
  const room=(dz,space)=>planted.every(([x,z])=>
    Math.hypot(e[12]-.30*dz-x,e[14]+dz-z)>=space);
  if(!room(0,.24)){
    for(const step of [.5,-.5]){
      if(!room(step,.35))continue;
      e[12]-=.30*step;
      e[14]+=step;
      break;
    }
  }
  planted.push([e[12],e[14]]);
}

/** Exchange each planted patch for its articulated duplicate.
 *  Call what this returns with the seconds of the current and with open(x,z,kind), which says how far a flower of the KIND
 *  'seven' or 'eleven' at this place is open, from 0 to 1. CORAL: let the coral ones open as well. They are twice the work. */
export function orchard(parent,library,live,{coral=false}={}){
  const corals=coral && coralShapes(library,live);
  const bed=gardenBed(parent);
  const flowers=[],planted=[];
  const carrier=put(parent,new T.Group());
  const weights={morphTargetInfluences:[0,0]};
  parent.traverse(old=>{
    if(!old.isMesh)return;
    const name=old.name.slice('Garden | '.length);
    const grade=live ? name.replace(/^First ripple /,'Field ').replace(/^Portrait /,'First ripple ') : name;
    const kind=name.startsWith('Coral ') ? 'eleven' : 'seven';
    const shape=kind==='eleven' ? corals && corals[+name.slice(-1)] : library.shapes[grade];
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
    const places=[];
    for(let i=0;i<count;i++){
      root.fromArray(saved,16*i);
      if(name.startsWith('First ripple '))gardenPaths(root,planted);
      bed.settle(shape,root,{moving:true});
      root.toArray(saved,16*i);
      const [x,,z]=root.elements.slice(12,15);
      places.push([x,z]);
      mesh.setMatrixAt(i,root);
      mesh.setMorphAt(i,weights);
    }
    flowers.push({mesh,saved,places,kind});
  });
  const current=sway(),root=new T.Matrix4(),tide=understory(parent);
  for(const patch of flowers)patch.seeds=seedField(patch.mesh,current.bend,openFlower);
  let pair;
  return (time,open)=>{
    tide(time);
    for(const {mesh,saved,places,kind,seeds} of flowers){
      seeds.clear();
      for(let i=0;i<mesh.count;i++){
        const clock=open(...places[i],kind),q=clock.amount;
        seeds.release(time,clock,{saved,index:i});
        openFlower(weights.morphTargetInfluences,q);
        mesh.setMorphAt(i,weights);
        root.fromArray(saved,16*i);
        current.bend(root,time,q);
        mesh.setMatrixAt(i,root);
      }
      seeds.show();
      mesh.morphTexture.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
    }
    pair??=parent.children.find(group=>group.name==='Garden | Two plants');
    bed.show(pair?.visible?35:44);
  };
}
