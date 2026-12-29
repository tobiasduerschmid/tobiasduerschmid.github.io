// Used when transferring the three-dimensional set to Blender. Each star
// keeps its position in the room, radius and spectrum independent of a lens.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';

export function workingModels(object) {
  const {position,origin,tint,flux,diameter,phase}=object.geometry.attributes;
  const {time,off}=object.material.uniforms;
  const n=position.count*origin.count;
  const points=new Float32Array(3*n), colours=new Float32Array(3*n), sizes=new Float32Array(n);
  const {sin,cos,hypot}=Math;
  for(let k=0;k<origin.count;k++) {
    const a=phase.getX(k),b=phase.getY(k),s=phase.getZ(k),drops=phase.getW(k);
    const spin=b+.073*time.value*s,twist=sin(5*a+b),tilt=b*5.9;
    const intensity=(1-fade(drops,drops+.14,off.value))*(.48+.69*s);
    for(let i=0;i<position.count;i++){
      const j=k*position.count+i;
      const x=position.getX(i),y=position.getY(i),theta=spin+twist*hypot(x,y);
      const h=x*cos(theta)-y*sin(theta),v=(x*sin(theta)+y*cos(theta))*s;
      const u=h*cos(tilt)-v*sin(tilt),w=v*cos(tilt)+h*sin(tilt);
      const z=position.getZ(i)+.19*v;
      points[3*j]=origin.getX(k)+u*cos(a)+z*sin(a);
      points[3*j+1]=origin.getY(k)+w;
      points[3*j+2]=origin.getZ(k)-u*sin(a)+z*cos(a);
      const power=intensity*flux.getX(i);
      colours[3*j]=power*tint.getX(k);
      colours[3*j+1]=power*tint.getY(k);
      colours[3*j+2]=power*tint.getZ(k);
      sizes[j]=1.34*diameter.getX(i);
    }
  }
  const cloud=new T.BufferGeometry();
  cloud.setAttribute('position',new T.BufferAttribute(points,3));
  cloud.setAttribute('tint',new T.BufferAttribute(colours,3));
  cloud.setAttribute('diameter',new T.BufferAttribute(sizes,1));
  const result=new T.Points(cloud,object.material);
  result.name=object.name;
  result.matrix.copy(object.matrix);
  return result;
}

// A modeller can look behind the taking camera. Restore the sections of
// the glass hall culled by the player, and link the native Cathedral later.
export async function fullCabin({scene,camera,crew,pair,ship,night}){
  const {shape}=await import('./pair-builder.mjs');
  night.root.userData.onStage=()=>null;
  for(const [i,part] of ship.parts.entries()){
    part.name=['Aft window','Bronze vault','Nave'][i];
    part.userData.show(()=>true,camera.position,700);
  }
  ship.root.name='Hull';
  ship.glass.root.name='Glasswork';
  const here=new T.Vector3();
  for(const [i,{builder:{mesh}}] of crew.members.entries()){
    mesh.name='Listener '+String(i+1).padStart(2,'0');
    mesh.userData.onStage=()=>{
      const near=here.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position)<9;
      const held=new T.Mesh(near?shape.near1:shape.near0,mesh.material);
      held.name=mesh.name;
      held.matrix.copy(mesh.matrix);
      return held;
    };
  }
  pair.big.mesh.name='Our Listener';
  pair.little.mesh.name='The little one';
  pair.little.mesh.userData.onStage=object=>{
    // Its lamps are still scattered. Use the young skin and its own held
    // wrists without the membership pattern of the adults.
    const skin=Object.create(object.material);
    skin.customProgramCacheKey=()=> 'young-skin';
    const held=new T.Mesh(object.geometry,skin);
    held.name=object.name;
    held.matrix.copy(object.matrix);
    return held;
  };
  return scene;
}
