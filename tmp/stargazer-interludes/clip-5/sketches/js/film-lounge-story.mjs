// One shared set for the conversations, with a physical chair for the viewer.
import * as T from '/three/three.module.js';
import {model} from '/js/assets.mjs';
import {stage,still} from './film-light.mjs';
import {part,performer} from './film-actor.mjs';
import {practicals,dress} from './film-portrait.mjs';
import {mug} from './film-mug.mjs';
import {casting,stationAt,direction} from './film-dialogue.mjs';
import {readingGlass,laserDots} from './film-glass-entry.mjs';
import {enamel} from './film-table.mjs';
import {tableLight} from './film-table-light.mjs';
import {fade} from './film-architect-camera.mjs';
import {tableHands} from './film-hand-action.mjs';
import {pickup} from './film-kite.mjs';
import {coverage} from './film-lounge-camera.mjs';
import {put,vec} from './film-forms.mjs';

async function seated(scene,light,master){
  const actors={},back=scene.getObjectByName('06 • Seat');
  const pan=scene.getObjectByName('12 • Seat pan');
  const foot=scene.getObjectByName('11 • Foot support');
  for(const part of [back,foot,pan])part.removeFromParent();
  function chair(key,height){
    const station=put(scene,new T.Group());
    station.name=key+' • Chair';
    stationAt(station,key);
    put(station,back.clone(),[0,.919+height-.647,-.226]);
    put(station,pan.clone(),[0,height,0]);
    station.add(foot.clone());
    return station;
  }
  for(const key of Object.values(casting)){
    const actor=await performer(key,{master,light,seated:true});
    actor.station=chair(key,actor.seating.seat[1]);
    actor.root.position.fromArray(actor.seating.origin);
    actor.station.add(actor.root);
    actors[key]=actor;
  }
  const cup=await mug(actors.mara.seating,{master});
  actors.mara.station.add(cup);
  return {actors,cup,guest:chair('guest',.623)};
}
export async function lounge(tools,opening=false){
  const {renderer,capture}=tools;
  const light={lamp:vec(.186,1.227,.195),power:1,page:new T.Color(0)};
  const [{scene,camera},shapes,annex,dialogue]=await Promise.all([
    stage({density:0,near:.015,far:85,grade:{
      exposure:1,shade:.15,reach:.09,lampHaze:0,bloom:.83,warmth:.25,
      clarity:.38,vibrance:.14,vignette:.77,grain:.56
    }}),model('film-lounge'),model('film-annex'),part('dialogue.json')
  ]);
  dress(scene,shapes);
  practicals(scene,shapes.about.lamps);
  dress(scene,annex);
  practicals(scene,annex.about.lamps,{ambient:false});
  const lamp=scene.getObjectByName('03 • Portable lamp'),bulb=lamp.getObjectByName('Lamplight');
  const home=lamp.position.clone(),power=bulb.intensity;
  const star=scene.getObjectByName('Their star');
  const set=still({scene,camera},renderer,{eye:[.689,1.43,2.3],aim:[.69,1.38,.22],
    lens:{fov:41},probe:[.68,1.42,.44],reflections:.23});
  const {actors,cup,guest}=await seated(scene,light,!!capture);
  const hands=await tableHands({actors,light});
  const {act,targets}=direction(actors,dialogue,light.lamp);
  const lens=coverage(camera,targets);
  const [table,kite,pages]=await Promise.all([
    enamel(scene),pickup(scene,targets.kite),tableLight(scene,light,opening)
  ]);
  const {pane,holder}=await readingGlass(scene);
  const marks=opening?null:laserDots(pane);
  const story=opening?await (await import('./film-opening.mjs')).question(tools,scene,camera,pane):null;
  const business=opening?null:await (await import('./film-carry-lamp.mjs')).carryLamp({
    scene,camera,renderer,capture,actors,lamp,light,star
  });
  return {scene,camera,inner:story?.inner,update(frame){
    for(const [key,actor] of Object.entries(actors)){
      stationAt(actor.station,key);
      actor.root.visible=true;
      if(key==='captain')actor.station.translateZ(-.061*(1-fade(18.85,19.7,frame.time)));
    }
    guest.visible=frame.view!=='single'&&frame.view!=='table';
    cup.userData.fill(!frame.later);
    lamp.position.copy(home);
    lamp.rotation.set(0,0,0);
    bulb.intensity=power;
    light.power=1;
    star.visible=true;
    bulb.getWorldPosition(light.lamp);
    business?.prepare?.(frame);
    act(frame.time);
    hands.update(frame);
    pages(frame);
    table.update(frame);
    kite(frame);
    lens(frame);
    pane.visible=frame.view==='wide'||frame.number===1;
    marks?.(frame.time,1.75);
    story?.update(frame);
    holder.material.opacity=frame.number===1?Math.min(.28,Math.max(0,frame.time-4.4)*.22):.28;
    business?.update(frame);
    bulb.getWorldPosition(light.lamp);
  },dispose(){
    business?.dispose?.();
    hands.dispose();
    for(const actor of Object.values(actors))actor.dispose();
    story?.dispose();
    table.dispose();
    set.dispose();
  }};
}
