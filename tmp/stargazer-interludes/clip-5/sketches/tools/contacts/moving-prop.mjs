// A bent blade can reach a swimmer even when its resting mesh cannot.
// Enlarge the broad-phase box and evaluate the production deformation
// only for stems that can reach a limb. Snapshot time and planting here.
// A sweep can need the previous pose after the slots have been repacked.
import * as T from '/three/three.module.js';
import {feedback} from './feedback.mjs';

const poses=new WeakMap();

function program(geometry,config){
  const source=`
    #define USE_INSTANCING
    in vec3 position,normal;
    in vec4 life;
    uniform float seconds;
    uniform mat4 instanceMatrix;
    out vec3 place;
    void main(){
      vec3 transformed=position,objectNormal=normal;
      ${config.code}
      place=transformed;
      gl_Position=vec4(place,1.);
    }`;
  const {gl,location,use,read}=feedback(geometry,source,config.inputs);
  const time=location('seconds'),instance=location('instanceMatrix');
  return (clock,plant)=>{
    use();
    if(time)gl.uniform1f(time,clock);
    if(instance)gl.uniformMatrix4fv(instance,false,plant.elements);
    return read(1);
  };
}

export function movingProp(mesh,slot,limits){
  const config=mesh.material.userData?.contactMotion;
  if(!config)return;
  const clock=config.seconds.value,geometry=mesh.geometry;
  const plant=new T.Matrix4();
  if(mesh.isInstancedMesh)mesh.getMatrixAt(slot,plant);
  const box=new T.Box3(new T.Vector3().fromArray(limits),new T.Vector3().fromArray(limits,3));
  box.expandByScalar(config.localMargin??0);
  // The current also pushes the whole plant by a distance in metres.
  // Convert that radius back to local extents, including uneven scales.
  if(config.worldMargin){
    const inv=plant.clone().invert().elements;
    const reach=i=>config.worldMargin*Math.hypot(inv[i],inv[i+4],inv[i+8]);
    box.expandByVector(new T.Vector3(reach(0),reach(1),reach(2)));
  }
  let points;
  return {box,points(){
    if(!poses.has(geometry))poses.set(geometry,new WeakMap());
    const variants=poses.get(geometry);
    if(!variants.has(config))variants.set(config,program(geometry,config));
    return points??=variants.get(config)(clock,plant);
  }};
}
