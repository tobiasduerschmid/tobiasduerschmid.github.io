// Reproduce the two measured portrait cameras and the older game's
// additional 48 px of headroom. The checked head is the actual film actor.
// On rehearsal.json the same rig can perform any line under either light.
import * as T from '/three/three.module.js';
import { neck } from './crew/anatomy.mjs';
import { performer,part } from './film-actor.mjs';
import { stage } from './film-light.mjs';
import { portraitLamp,portraitStudio } from './film-cabin-light.mjs';
import { loungeActing } from './film-lounge-acting.mjs';
import { portraitGaze,portraitStance,restingExpression } from './crew/portraits.mjs';
import { followLids,ease,restPose,fixation } from './crew/acting.mjs';

export async function comparison({renderer,capture},params){
  // compare=left|right: the cameras of the painted side views (crew/form.mjs); they borrow the front portrait's look.
  const key=params.get('actor')||'sophia',view=params.get('compare'),side=view==='left'||view==='right';
  const lamp=params.get('lit')==='lamp',perform=params.has('acting');
  const light=lamp?portraitLamp():portraitStudio(view);
  light.renderer=renderer;
  light.master=!!capture;
  const {scene,camera}=stage({density:0,back:lamp?0x010307:0x102128,near:.015,far:5,grade:{
    exposure:1,shade:0,reach:0,lampHaze:0,bloom:.3,warmth:.2,
    clarity:.38,vibrance:.08,vignette:0,grain:.1
  }});
  light.camera=camera;
  const [actor,lines]=await Promise.all([
    performer(key,{master:!!capture,light,withHair:!params.has('bald'),
      gear:!(params.has('clean')||params.get('gear')==='0'),soot:params.has('clean')||params.get('soot')==='0'?0:1}),
    perform?part('dialogue.json'):[]]);
  const play=loungeActing(key,lines.filter(l=>l.speaker.toLowerCase()===key));
  const frame=actor.samples[view];
  if(!frame)throw Error('Missing calibration '+view+' for '+key);
  const anchor=new T.Vector3(0,1.442,.074);
  actor.root.quaternion.fromArray(frame.rotation);
  actor.root.position.fromArray(frame.center).applyQuaternion(actor.root.quaternion).negate().add(anchor);
  scene.add(actor.root);
  camera.position.copy(anchor).sub(new T.Vector3(...frame.shift));
  if(params.has('portrait'))camera.position.y-=frame.shift[2]*(48/724)/frame.lens;
  camera.fov=2*Math.atan(.5/frame.lens)*180/Math.PI;
  camera.userData.focus=-frame.shift[2];
  camera.userData.aperture=0;
  // &macro=x,y,times: only the part round this place (shares of the picture's width and height), so many times larger.
  if(params.has('macro')){
    const [x,y,times]=params.get('macro').split(',').map(Number),size=camera.aspect||16/9;
    camera.setViewOffset(size*1e4,1e4,(x-.5/times)*size*1e4,(y-.5/times)*1e4,size*1e4/times,1e4/times);
  }
  camera.updateProjectionMatrix();
  const gaze=portraitGaze(key,side?'front':view);
  const seed={sophia:17,mara:31,malik:47,captain:53}[key];
  const home=restPose({...restingExpression(key,view),...gaze,blink:params.has('shut')?1:0});
  const directed=perform||['arc','yaw','nod','lean','body'].some(name=>params.has(name));
  if(view==='turn'&&!directed){
    Object.assign(home,portraitStance(key,view));
    actor.root.updateMatrix();
    actor.root.matrix.multiply(neck(actor.anatomy,home)[3].invert());
    actor.root.matrix.decompose(actor.root.position,actor.root.quaternion,actor.root.scale);
  }
  function update({time}){
    const pose=perform?{...play(time),...gaze}:{...home};
    // Hold the listener at the calibrated line of sight, allowing the
    // eyes to lead a nod and settle before the head comes to rest.
    if(perform){
      const [x,y]=fixation(time,seed,.76);
      pose.eyeYaw+=x-.71*pose.yaw;
      pose.eyeNod+=y-.76*pose.nod;
      if(key==='mara')pose.eyeYaw-=10.7*ease(9.63,9.79,time)*(1.-ease(12.26,12.56,time));
    }
    if(params.has('arc')){
      const t=time-Number(params.get('arc'));
      pose.yaw+=-28+56*ease(0.,3.6,t)-28*ease(4.,6.5,t);
      pose.eyeYaw+=8-16*ease(-.33,3.37,t)+8*ease(3.71,6.3,t);
    }
    for(const name of Object.keys(pose))if(params.has(name))pose[name]=Number(params.get(name));
    // &p.jaw=.5: any mark by its name, also one that this pose does not hold.
    for(const [name,value] of params)if(name.startsWith('p.'))pose[name.slice(2)]=Number(value);
    followLids(pose);
    actor.update(pose);
    actor.shade();
  }
  const rig={scene,camera,update,dispose:actor.release};
  if(view==='turn'&&params.get('set')==='cabin'){
    const {portraitSet}=await import('./film-portrait-set.mjs');
    return portraitSet(rig,renderer,key);
  }
  return rig;
}
