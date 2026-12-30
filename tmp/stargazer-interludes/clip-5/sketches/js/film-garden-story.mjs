// Three complete layouts at the same world coordinates. The probe can fly
// over the very table where the guests were, with the dishes still in place.
import { createReef } from './film-reef.mjs';
import { cicadas } from './film-garden-earth.mjs';
import { furnish } from './film-garden-set.mjs';
import { flowerLibrary } from './film-garden-bloom.mjs';
import { years } from './film-garden-years.mjs';
import { crescent } from './film-garden-crescent.mjs';
import { probe } from './film-garden-probe.mjs';
import { patina } from './film-garden-patina.mjs';
import { daylight,throughLeaves } from './film-garden-sea.mjs';
import { traffic } from './film-garden-traffic.mjs';
import { observeStar } from './film-window-star.mjs';

function stopOnTheBeat(frame){
  if(frame.number!==44||frame.time<frame.cues.stops)return frame;
  const time=frame.cues.stops,seconds=time-frame.from;
  return {...frame,time,seconds,progress:seconds/frame.duration};
}

export async function gardenStory(tools,{meal,field,plant}={}){
  const reef=await createReef(tools),{scene,camera}=reef;
  const live=!tools.capture,water=daylight(reef,live);
  const current=await traffic(scene,tools.rest);
  const [row,evening,after,flora]=await Promise.all([
    furnish(scene,36,live),furnish(scene,44,live),furnish(scene,66,live),flowerLibrary()]);
  // The sand is the lowest opaque surface. It receives the beam shadows
  // without being redrawn into all three depth maps in the live player.
  if(live)for(const set of [row,evening,after]){
    set.root.getObjectByName('Garden | Sand').castShadow=false;
  }
  for(const lamp of evening.lamps)if(lamp.isSpotLight){
    lamp.shadow.intensity=.84;
    lamp.shadow.radius=2.73;
  }
  patina(evening.root);
  patina(after.root);
  plant?.(evening.root);
  const party=await crescent(evening,flora,live,meal),search=probe(after,field);
  const count=years(row,flora),sunbeam=throughLeaves(row);
  const star=await observeStar(scene,tools);
  const dome=scene.getObjectByName('Starlight through water');
  const earth=await cicadas();
  const set={scene,camera,inner:[scene,earth.scene],
    share:frame=>live&&frame.number===44 ? .88 : 1,
    select(frame){
      const shot=frame.number===37 ? earth : reef;
      set.scene=shot.scene;
      set.camera=shot.camera;
    },
    update(now){
      set.select(now);
      if(now.number===37){
        earth.update(now);
        return;
      }
      const frame=stopOnTheBeat(now),n=frame.number;
      row.root.visible=n===36||n===38;
      after.root.visible=n>=63;
      evening.root.visible=!row.root.visible&&!after.root.visible;
      if(row.root.visible)sunbeam(frame,count(frame,camera));
      else if(after.root.visible)search(frame,camera);
      else party(frame,camera);
      water(frame,after.root.visible ? after:evening,current(frame));
      dome.visible=n===39;
      if(dome.visible&&!frame.studio)star.update(camera,frame.seconds,0,.06);
    },
    dispose(){star.dispose();reef.dispose();}
  };
  return set;
}
