// These temporary lenses apply only to the workprint. The 3D sets are live.
import * as T from '/three/three.module.js';

async function passage(tools,scenes) {
  const ocean=await scenes['film-paradise'](tools);
  const rough=await scenes.hall(tools);
  let current=rough;
  return {
    get scene(){return current.scene;},get camera(){return current.camera;},
    update(frame){
      const t=frame.time;
      current=(t>=178.77&&t<183.29)||t>=188?ocean:rough;
      current.update(frame);
    },
    dispose(){ocean.dispose?.();rough.dispose?.();}
  };
}

export async function rehearse(name,tools,scenes) {
  if(name==='film-paradise')return passage(tools,scenes);
  const set=await scenes[name](tools);
  const update=set.update.bind(set);
  const water=set.scene.getObjectByName('Open water')??set.scene.getObjectByName('Still water');
  const home=set.camera.clone();
  const shift=new T.Vector3();
  set.update=frame=>{
    if(name==='film-crossing')set.camera.copy(home);
    update(frame);
    const {progress,time,number}=frame;
    const {camera}=set;
    const anchor=number===22?240:number===26?285:131;
    if(water?.material.uniforms?.brineTime)water.material.uniforms.brineTime.value=time-anchor;
    if(number===22||number===26)return;
    const travel=.5-.5*Math.cos(Math.PI*progress);
    const focus=Math.min(18,camera.userData.focus??3.5);
    const target=camera.getWorldDirection(shift).multiplyScalar(focus).add(camera.position);
    camera.translateX((travel-.48)*focus*.18);
    camera.translateZ((.5-travel)*focus*.146);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    camera.userData.focus=camera.position.distanceTo(target);
  };
  return set;
}
