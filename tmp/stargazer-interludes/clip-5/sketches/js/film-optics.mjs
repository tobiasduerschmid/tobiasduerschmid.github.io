// Pose a lens without initializing any renderer, texture or browser state.
import * as T from '/three/three.module.js';

export const vec=(...xyz)=>new T.Vector3(...xyz);

export function look(camera,at,to,{fov=40,roll=0,aperture=0,focus}={}){
  if(camera.fov!==fov){
    camera.fov=fov;
    camera.updateProjectionMatrix();
  }
  camera.position.set(...at);
  camera.up.set(0,1,0);
  camera.lookAt(...to);
  camera.rotateZ(roll);
  camera.updateMatrixWorld();
  camera.userData.aperture=aperture;
  camera.userData.focus=focus??camera.position.distanceTo(vec(...to));
}
