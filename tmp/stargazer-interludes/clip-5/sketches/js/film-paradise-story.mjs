import {oceanWorlds,starWaterData} from './film-ocean-worlds.mjs';
import {lagoon} from './film-lagoon.mjs';
import {sea} from './film-sea.mjs';
import {mirrors} from '/js/light-mirrors.mjs';
import {waterCrossing} from './film-water-crossing.mjs';
import {alongPath,curve} from '/js/cosmos-path.mjs';
import {look} from './draft-kit.mjs';

const channel=[
  [178.05,[-1.11,3.62,4.26],[-.11,.03,-.31],-.121],
  [178.91,[-.76,2.26,4.39],[-.21,.17,-.67],-.075],
  [179.96,[.31,1.016,4.52],[-.98,1.37,-2.02],-.031],
  [180.57,[.53,.82,3.84],[-.74,1.2,-.79],.009],
  [181.52,[.61,1.018,2.88],[.194,1.16,1.14],.027],
  [182.28,[.91,1.25,2.93],[.67,1.54,1.36],.023],
  [182.97,[1.23,2.5,2.24],[.72,3.44,-.26],-.033],
  [183.58,[1.36,3.68,1.44],[.04,4.39,-4.14],0]
];
const times=channel.map(c=>c[0]);
const focal=curve(times,[66,65,61.5,58,50,55,54,44]);
const distance=curve(times,[3.08,3.6,3.64,2.47,1.47,1.35,2.41,5]);
const iris=curve(times,[0,.09,.091,.128,.135,.074,.01,0]);

function follow(reef,frame){
  reef.update(frame);
  const t=frame.time;
  const [eye,aim,roll]=alongPath(channel,t);
  look(reef.camera,eye,aim,{roll,fov:focal(t),focus:distance(t),aperture:iris(t)});
}

export async function newWorld(tools){
  const catalogue=await starWaterData();
  const space=await oceanWorlds({...tools,catalogue});
  const reef=await lagoon(tools);
  // Only the reef uses the underwater light probe. Have that set pose for
  // its own reflection so the outer lens never seeks across a crossing.
  const probe=mirrors(tools.renderer);
  probe.prepare(reef,{time:181.5,name:'channel',seconds:0});
  reef.scene.userData.ownMirrors=true;
  const surface=await sea(tools,undefined,{catalogue,moving:true});
  const cross=await waterCrossing(tools);
  let active=space;
  return {
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      cross.clear();
      const t=frame.time;
      if(t<179.33)space.update(frame);
      if(t>=178.24&&t<183.58)follow(reef,frame);
      if(t>=182.94)surface.update(frame);
      active=t<178.24?space:t<182.94?reef:surface;
      if(t>=178.24&&t<179.33)cross.blend(space,reef,(t-178.24)/1.09,false);
      if(t>=182.94&&t<183.58)cross.blend(reef,surface,(t-182.94)/.64,true);
    },
    dispose(){probe.dispose();cross.dispose();space.dispose?.();reef.dispose?.();surface.dispose?.();}
  };
}

export async function departures(tools){
  const {shoreScene}=await import('./film-farewell.mjs');
  const full=await shoreScene(tools,false),alone=await shoreScene(tools,true);
  const {crossingHome}=await import('./film-crossing-home.mjs');
  const reef=await crossingHome(tools,alone);
  const cross=await waterCrossing(tools);
  let active=full;
  return {
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      cross.clear();
      const t=frame.time;
      active=frame.number>=25?alone:t<253.13?full:reef;
      active.update(frame);
      if(active===reef&&t<254.18){
        full.update(frame);
        cross.blend(full,reef,(t-253.13)/1.05,false);
      }
    },
    dispose(){cross.dispose();full.dispose();alone.dispose();reef.dispose();}
  };
}

export {visitor} from './film-proof-of-life.mjs';
