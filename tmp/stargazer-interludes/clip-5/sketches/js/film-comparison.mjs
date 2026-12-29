// Reproduce the source lens and neutral pose to compare the actual film model.
// The full 1:1 portrait is in the middle of the 16:9 film gate.
import * as T from '/three/three.module.js';
import { performer } from './film-actor.mjs';
import { stage } from './film-light.mjs';

export async function comparison({capture},params){
  const key=params.get('actor')||'sophia',view=params.get('compare');
  const light={lamp:new T.Vector3(.186,1.227,.195),power:1};
  const actor=await performer(key,{master:!!capture,light,withHair:!params.has('bald')});
  const {scene,camera}=stage({density:0,back:0x102128,near:.015,far:5,grade:{
    exposure:1,shade:0,reach:0,lampHaze:0,bloom:.3,warmth:.2,
    clarity:.38,vibrance:.08,vignette:0,grain:.1
  }});
  const frame=actor.samples[view];
  if(!frame)throw Error('Missing calibration '+view+' for '+key);
  const anchor=new T.Vector3(0,1.442,.074);
  actor.root.quaternion.fromArray(frame.rotation);
  actor.root.position.fromArray(frame.center).applyQuaternion(actor.root.quaternion).negate().add(anchor);
  scene.add(actor.root);
  camera.position.copy(anchor).sub(new T.Vector3(...frame.shift));
  camera.fov=2*Math.atan(.5/frame.lens)*180/Math.PI;
  camera.userData.focus=-frame.shift[2];
  camera.userData.aperture=0;
  camera.updateProjectionMatrix();
  const near=view==='front';
  const pose={
    yaw:0,nod:0,lean:0,body:0,breath:0,blink:params.has('shut')?1:0,
    eyeYaw:near?0:6,eyeNod:near?-3:-5
  };
  for(const name of Object.keys(pose))if(params.has(name))pose[name]=Number(params.get(name));
  return {scene,camera,update(){actor.update(pose);},dispose:actor.dispose};
}
