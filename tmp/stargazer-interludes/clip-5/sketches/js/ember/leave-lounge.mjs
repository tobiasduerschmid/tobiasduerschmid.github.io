// Render the cabin and the ship in the same depth buffer. Each keeps its
// native light rig and coordinate system. The second pass can only obscure
// Sophia where there is actual plating between her and the lens.
import * as T from '/three/three.module.js';
import {between,fade} from '../film-architect-camera.mjs';

const distant=4.24;

function lineUp(cabin,origin) {
  const eye=new T.Vector3(),rotation=new T.Quaternion(),turn=new T.Quaternion();
  return (camera,t,port)=>{
    camera.near=between(cabin.near,.9,fade(.86,2.65,t));
    camera.updateProjectionMatrix();
    if(t>=distant)return;
    const drift=fade(1.22,2.45,t);
    rotation.setFromRotationMatrix(port.frame);
    eye.copy(cabin.position).sub(origin).applyQuaternion(rotation).add(port.anchor);
    camera.position.lerp(eye,1-drift);
    camera.quaternion.slerp(turn.multiplyQuaternions(rotation,cabin.quaternion),1-drift);
    camera.fov=between(cabin.fov,camera.fov,drift);
    for(const field of ['aperture','focus']){
      camera.userData[field]=between(cabin.userData[field],camera.userData[field],drift);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    rotation.invert();
    cabin.position.copy(camera.position).sub(port.anchor).applyQuaternion(rotation).add(origin);
    cabin.quaternion.multiplyQuaternions(rotation,camera.quaternion);
    cabin.updateMatrixWorld();
  };
}

export function leaveLounge({set,frame:arrival}) {
  const {scene:cabin,camera}=set;
  const origin=cabin.getObjectByName('05 • Window').position;
  const liner=cabin.getObjectByName('07 • Pressure hull');
  const stars=cabin.getObjectByName('09 • Outside');
  let ship,sky,near,outside,clear;
  function pose(frame) {
    near=frame.seconds<distant;
    outside=frame.seconds>.4;
    // Let the collar fill the shot before the full-size hull enters.
    ship.visible=frame.seconds>1.56;
    sky.visible=frame.seconds>3.2;
    if(!near)return false;
    set.update({...arrival,seconds:arrival.duration+frame.seconds,time:frame.time,
      fineness:frame.fineness,studio:frame.studio,progress:1});
    return true;
  }
  function install(scene) {
    ship=scene.getObjectByName('Stargazer');
    sky=scene.getObjectByName('shell');
    sky.material.depthTest=true;
    scene.background=null;
    scene.onBeforeRender=(renderer,_,lens)=>{
      // During a shader warm-up the renderer isolates a few parts on a
      // separate layer. They don't need a full pass over all four actors.
      if(!near||!lens.layers.test(camera.layers))return;
      // Retire the interior backing once the real shell wraps the window.
      // Never change the room returned by an earlier seek.
      const wall=liner.visible,night=stars.visible;
      if(outside)liner.visible=stars.visible=false;
      // Copy the actual shutter sample, including its sub-pixel shift.
      camera.projectionMatrix.copy(lens.projectionMatrix);
      camera.projectionMatrixInverse.copy(lens.projectionMatrixInverse);
      try {
        renderer.render(cabin,camera);
      } finally {
        liner.visible=wall;
        stars.visible=night;
        camera.updateProjectionMatrix();
      }
      clear=renderer.autoClear;
      renderer.autoClear=false;
    };
    scene.onAfterRender=renderer=>{
      if(clear!==undefined)renderer.autoClear=clear;
      clear=undefined;
    };
  }
  const align=lineUp(camera,origin);
  function expose(frame,look) {
    const blend=fade(.46,2.61,frame.seconds);
    if(blend===1)return;
    for(const [field,value] of Object.entries(cabin.userData.look)){
      if(typeof value==='number'&&field in look)look[field]=between(value,look[field],blend);
    }
  }
  return {install,pose,expose,align};
}
