// Cast and physical eyelines for any scene. Marks are mutable world points.
// Evaluate every body at the requested time before aiming any pair of eyes.
import {performance,followLids,restPose} from './acting.mjs';
import {looking,addTorso} from './gaze.mjs';

function trackFor(actor,script,seed,marks){
  const {attention=[],motion,prepare,steadiness}=script;
  const read=script.poseAt??performance(script);
  for(const [i,cue] of attention.entries()){
    if(!Number.isFinite(cue.at)||i&&cue.at<=attention[i-1].at){
      throw new RangeError('Attention cues must be in time order');
    }
    if(!marks[cue.target]?.isVector3)throw new Error('Missing sight line to '+cue.target);
  }
  const gaze=looking(actor,attention,script.seed??seed,script.mount);
  return function block(t,moving,key){
    const pose=script.poseAt?restPose(read(t)):read(t);
    const look=attention.length?gaze.block(pose,t,marks):null;
    const finish=prepare?.(pose,t,look);
    const torso=motion?.torso??actor.clothes?.userData.torso;
    addTorso(pose,torso?.(t));
    moving[key]=gaze.eyes(pose);
    return ()=>{
      if(look)gaze.follow(pose,moving,look,steadiness?.(look,t)??1);
      else followLids(pose);
      finish?.();
      actor.update(pose);
      motion?.update(t);
    };
  };
}

// A reaction or line is one performance. A named point may refer to another
// actor, a mark held in the hand, or a point outside the current frame.
export function ensemble(actors,tracks={},targets={}){
  const entries=Object.entries(actors);
  const marks={...targets};
  for(const [key,actor] of entries){
    marks[key]??=actor.root.localToWorld(actor.eyeCenter.clone());
  }
  const plans=entries.map(([key,actor],i)=>[key,trackFor(actor,tracks[key]??{},i+1,marks)]);
  return {targets:marks,act(t){
    const moving={...marks};
    const settle=plans.map(([key,block])=>block(t,moving,key));
    for(const play of settle)play();
    return moving;
  }};
}
