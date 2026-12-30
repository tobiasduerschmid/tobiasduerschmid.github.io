// The travelling lamp takes over from the last resting pose at the table.
import * as T from '/three/three.module.js';
import {bodyTrack} from './crew/motion.mjs';

function grip(t){
  const rise=T.MathUtils.smoothstep(t,1.935,2.38);
  return rise*(1-T.MathUtils.smoothstep(t,6.017,6.361));
}

async function hands(key,actor,previewCamera){
  const action=await bodyTrack(actor,{take:key+'-hands',palms:key+'-palms',previewCamera});
  return {
    update(frame){
      const carry=key==='sophia'&&frame.number===75;
      // Blocking and shared eye targets have already sampled this torso.
      // Keep the last applied stamp until the actor returns to the shot.
      if(previewCamera&&!actor.root.visible&&!carry)return;
      action.update(frame.time,carry?grip(frame.seconds):0,carry);
    },
    dispose(){
      action.dispose();
    }
  };
}

export async function tableHands({actors,light}){
  const previewCamera=light?.master===false?light.camera:null;
  const cast=await Promise.all(Object.entries(actors).map(([key,actor])=>hands(key,actor,previewCamera)));
  return {
    update(frame){for(const actor of cast)actor.update(frame);},
    dispose(){for(const actor of cast)actor.dispose();}
  };
}
