// The Lantern Room and the reef window catch the same film crew in
// their glass. Keep the borrowed camera, operator, lights and optics.
import * as T from '/three/three.module.js';
import {createRecordingSwimmer} from '/js/swimmer.mjs';
import {recordingCamera} from '/js/recording-camera.mjs';
import {reflectedView} from '/js/recording-mirror.mjs';
import {formatOf} from '/js/light-fineness.mjs';

function takeHold(rig,swimmer,format){
  const {x_center:x,depth,radius}=rig.userData.handle;
  const {root}=swimmer, scale=1.18, pivot=new T.Vector3();
  // Fitted against both fluted grips at all three mesh resolutions.
  // The first knuckles rest on the rubber. Both opposing thumbs have
  // to clear the wider brass collars at the ends of each handle.
  const offset=(radius+.02215)/scale, trail=.226;
  const wrist=new T.Vector3(x/scale+offset,-.185,-.920);
  const grip={wrist,offset,depth:trail/scale,radius:(radius+.0098)/scale,pitch:0};
  root.name='Camera operator';
  root.scale.setScalar(scale);
  rig.add(root);
  for(const side of [-1,1]){
    const spill=new T.PointLight(0x84dfff,.24,.22,2);
    spill.position.set(side*(x-.026),.032,depth-radius-.078);
    rig.add(spill);
  }
  return t=>{
    // The wing stroke carries the shoulders through an arc while
    // the wrists stay planted in the camera's coordinate system.
    root.rotation.x=grip.pitch=-.61+.053*Math.sin(1.6*t);
    pivot.copy(wrist).setX(0).applyQuaternion(root.quaternion);
    root.position.set(0,0,depth+trail).addScaledVector(pivot,-scale);
    swimmer.draw(format.level);
    swimmer.swim(t,{grip,energy:.44,look:.39,speak:.55,tone:1});
    rig.userData.tally.emissiveIntensity=4.6+.7*Math.sin(t*3);
  };
}

export async function operatorInGlass(renderer){
  const format=formatOf(renderer), rig=recordingCamera();
  rig.name='Recording camera';
  const hold=takeHold(rig,await createRecordingSwimmer({seed:17,best:format.best}),format);
  const scene=new T.Scene(), eye=new T.PerspectiveCamera(40,1,.04,90), normal=new T.Vector3();
  scene.add(rig,new T.HemisphereLight(0xc6faff,0x496fa6,1.05));
  for(const [colour,power,x,y,z] of [[0xffc06b,4.2,-2,3,-2],[0x53c6ff,4.7,2,-1,-1],[0x74daff,6,0,2,3]]){
    const light=new T.DirectionalLight(colour,power);
    light.position.set(x,y,z);
    rig.add(light,light.target);
  }
  const {target,draw}=reflectedView(renderer,4);
  const uniforms={operatorImage:{value:target.texture},toOperator:{value:new T.Matrix3()},
    silver:{value:0},operatorSpan:{value:3.6}};

  function update(camera,time,strength,metres,{axis,span=3.6}={}){
    uniforms.silver.value=0;
    if(!renderer||!strength||metres<=0||metres>=32)return;
    if(axis)normal.copy(axis).normalize();
    else camera.getWorldDirection(normal).negate();
    const distance=2*Math.max(.14,metres);
    eye.position.copy(camera.position).addScaledVector(normal,-distance);
    eye.lookAt(camera.position);
    eye.updateMatrixWorld();
    eye.fov=T.MathUtils.radToDeg(2*Math.atan(.5*span/distance));
    eye.updateProjectionMatrix();
    uniforms.toOperator.value.setFromMatrix4(eye.matrixWorldInverse);
    uniforms.operatorSpan.value=span;
    uniforms.silver.value=Number(strength)*(1-T.MathUtils.smoothstep(metres,18,32));
    rig.position.copy(camera.position);
    rig.quaternion.copy(camera.quaternion);
    hold(time);
    const width=renderer.domElement.width, size=width>2304?2048:width>1280?1536:768;
    draw(scene,eye,format.capture?3072:Math.min(size,[512,768,2048][format.level]));
  }
  function dispose(){
    target.dispose();
    rig.traverse(o=>{
      if(!o.isMesh)return;
      o.material.dispose();
      o.customDepthMaterial?.dispose();
      o.customDistanceMaterial?.dispose();
    });
  }
  return {uniforms,update,dispose};
}
