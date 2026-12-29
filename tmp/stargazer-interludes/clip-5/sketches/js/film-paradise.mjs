import { lagoon } from './film-lagoon.mjs';
import { sea } from './film-sea.mjs';

/** Two independent, held setups in the same shot. */
export async function paradise(tools) {
  const day=await lagoon(tools), night=await sea(tools);
  let current=day;
  return {
    get scene(){return current.scene;},
    get camera(){return current.camera;},
    update(frame){
      current=frame.time>=188 ? night:day;
      current.update(frame);
    },
    dispose(){
      day.dispose?.();night.dispose?.();
    }
  };
}
