// One shared set for the conversations, with a physical chair for the viewer.
import * as T from '/three/three.module.js';
import {model} from '/js/assets.mjs';
import * as presentLight from './film-cabin-light.mjs';
import * as roundOne from './film-cabin-light-round-1.mjs';
import {stage,still} from './film-light.mjs';
import {part,performer} from './crew/index.mjs';
import {practicals,dress} from './film-portrait.mjs';
import {mug} from './film-mug.mjs';
import {casting,seats,stationAt,resetSeats,direction} from './film-dialogue.mjs';
import {readingGlass,laserDots} from './film-glass-entry.mjs';
import {enamel} from './film-table.mjs';
import {tableLight} from './film-table-light.mjs';
import {tableHands} from './film-hand-action.mjs';
import {handLight} from './film-hand-light.mjs';
import {pickup} from './film-kite.mjs';
import {sightLines} from './film-lounge-coverage.mjs';
import {coverage} from './film-lounge-camera.mjs';
import {put,vec} from './film-forms.mjs';
import {fade} from './film-architect-camera.mjs';

// Lamps are hung for each person (film-cabin-light.mjs, sitFor); `&light=1` shows the first version of those lamps, `&light=old` the one
// shared rig used until 30 December.
const asked=new URLSearchParams(globalThis.location?.search??'').get('light'),sets=asked!=='old';
const {readingHour,cabinLighting,ownLight,sitFor,carryAway,arrange}=asked==='1'?roundOne:presentLight;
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
    const own=sets?ownLight(light):light;
    const actor=await performer(key,{master,light:own,seated:true,gear:false,soot:0});
    actor.station=chair(key,actor.seating.seat[1]);
    actor.root.position.fromArray(actor.seating.origin);
    actor.station.add(actor.root);
    if(sets){
      actor.station.updateWorldMatrix(true,true);
      sitFor(own,key,actor.root.localToWorld(actor.eyeCenter.clone()),seats[key]);
    }
    actor.light=own;
    actors[key]=actor;
  }
  const cup=await mug(actors.mara.seating,{master});
  actors.mara.station.add(cup);
  return {actors,cup,guest:chair('guest',.623)};
}
export async function lounge(tools,opening=false){
  const {renderer,capture}=tools;
  const light={renderer,master:!!capture,lamp:vec(.186,1.227,.195),power:1,page:new T.Color(0),pagePosition:vec(.689,1.326,.246)};
  const [{scene,camera},shapes,annex,dialogue]=await Promise.all([
    stage({density:0,near:.015,far:85,grade:{
      // The film of clips 1 and 2 (film/crew-check/notes/lens.md): colour grows with light, no lift of the middle tones, hardly any grain.
      // ember/lounge.mjs only moves exposure, warmth, bloom and vignette with the light of the scene; everything else is decided here.
      exposure:1.04,shade:.15,reach:.09,lampHaze:0,bloom:.83,warmth:.25,
      hues:1,clarity:0,vibrance:0,vignette:.77,grain:.15,matte:1
    }}),model('film-lounge'),model('film-annex'),part('dialogue.json')
  ]);
  dress(scene,shapes);
  // The row of lit switches stands right behind Sophia's head: at full power it outshines her face.
  const switches=new Set();
  scene.getObjectByName('08 • Rail').traverse(part=>{if(part.material?.name==='Cabin amber')switches.add(part.material);});
  for(const paint of switches)paint.emissiveIntensity*=.5;
  const fixtures=cabinLighting(shapes.about.lamps),extras=cabinLighting(annex.about.lamps);
  practicals(scene,fixtures);
  dress(scene,annex);
  practicals(scene,extras,{ambient:false});
  const lamp=scene.getObjectByName('03 • Portable lamp'),bulb=lamp.getObjectByName('Lamplight');
  const home=lamp.position.clone(),power=bulb.intensity;
  const star=scene.getObjectByName('Their star'),ahead=vec(0,0,1);
  const set=still({scene,camera},renderer,{eye:[.689,1.43,2.3],aim:[.69,1.38,.22],
    lens:{fov:41},probe:[.68,1.42,.44],reflections:.23});
  light.cabinMap=scene.environment;
  light.camera=camera;
  readingHour(light);
  const ambient=light.ambient;
  const {actors,cup,guest}=await seated(scene,light,!!capture);
  const hands=await tableHands({actors,light});
  const projection=handLight(actors);
  const business=opening?null:await (await import('./film-carry-lamp.mjs')).carryLamp({
    scene,camera,renderer,capture,actors,lamp,light,star
  });
  const {act,targets}=direction(actors,dialogue,light.lamp,business?.loop);
  const lens=coverage(camera,targets),frameCast=sightLines(actors,camera);
  const [table,kite,pages]=await Promise.all([
    enamel(scene),pickup(scene,targets.kite),tableLight(scene,light,opening)
  ]);
  const {pane,holder}=await readingGlass(scene);
  const marks=opening?null:laserDots(pane);
  const story=opening?await (await import('./film-opening.mjs')).question(tools,scene,camera,pane):null;
  return {scene,camera,inner:story?.inner,update(frame,levels){
    resetSeats(actors,frame.time);
    guest.visible=frame.view!=='single'&&frame.view!=='table';
    cup.userData.fill(!frame.later);
    lamp.position.copy(home);
    lamp.rotation.set(0,0,0);
    bulb.intensity=power;
    light.power=levels?.lampGain??1;
    light.ambient=ambient*(levels?.ambientGain??1);
    light.star=1;
    star.visible=true;
    bulb.getWorldPosition(light.lamp);
    business?.prepare?.(frame);
    light.star*=levels?.blueGain??1;
    lens(frame);
    frameCast(frame);
    const eyes=act(frame.time);
    if(frame.view==='single'){
      // Sharp where the speaker's eyes are now, not where they were before the first lean.
      const at=eyes[casting[frame.person]].clone().applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
      camera.userData.focus=-at.z;
    }
    hands.update(frame);
    pages(frame);
    table.update(frame);
    projection(kite(frame));
    // The reading glass descends into its small stand after the question.
    const dock=frame.number===5;
    pane.scale.setScalar(dock?.49:1);
    pane.position.y=dock?1.19:1.326;
    light.pagePosition.copy(pane.position);
    pane.visible=frame.view==='wide'||frame.number===1;
    marks?.(frame.time,1.75);
    story?.update(frame);
    holder.material.opacity=frame.number===1?Math.min(.28,Math.max(0,frame.time-4.4)*.22):.28;
    business?.update(frame);
    bulb.getWorldPosition(light.lamp);
    const away=frame.number===75?fade(685.9,688.2,frame.time):0;
    if(sets)for(const [key,actor] of Object.entries(actors)){
      actor.skull.updateWorldMatrix(true,false);
      arrange?.(actor.light,{view:frame.view,number:frame.number,levels},eyes[key],camera.position,
        ahead.set(0,0,1).transformDirection(actor.skull.matrixWorld));
      carryAway(actor.light,away,eyes[key],camera.position);
    }
    // The lamp in the hand is the only strong light by then: it reaches the walls it passes.
    if(sets)bulb.intensity=power*(1+1.2*away*away);
    for(const actor of Object.values(actors))if(actor.root.visible)actor.shade();
  },dispose(){
    business?.dispose?.();
    hands.dispose();
    for(const actor of Object.values(actors))actor.release();
    story?.dispose();
    table.dispose();
    set.dispose();
  }};
}
