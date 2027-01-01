import {oceanWorlds,starWaterData} from './film-ocean-worlds.mjs';
import {lagoon} from './film-lagoon.mjs';
import {sea} from './film-sea.mjs';
import {mirrors} from '/js/light-mirrors.mjs';
import {waterCrossing} from './film-water-crossing.mjs';
import {bayView,reefView,descent} from './film-paradise-path.mjs';
import {fade,between} from './film-architect-camera.mjs';
import {brineMix,firstTouch,gateView,ring} from './film-ring-flight.mjs';

// The renderer develops the composite with the active set. Until it
// fills the lens, let the previous set keep its exposure and contrast.
// Depth effects are only meaningful on the geometry which produced them.
function sharedLight(space,reef,surface){
  const air=space.scene.userData.look, day=reef.scene.userData.look, sky=surface.scene.userData.look;
  const orbitStart={...air}, reefStart={...day}, skyStart={...sky};
  const fields=['exposure','bloom','warmth','vignette','clarity','vibrance','grain'];
  function change(source,target,k){
    for(const key of fields)target[key]=between(source[key],target[key],k);
  }
  return {
    reset(){Object.assign(air,orbitStart);Object.assign(day,reefStart);Object.assign(sky,skyStart);},
    set(t){
      if(t>=178.24&&t<descent.submerged){
        change(day,air,1-fade(178.24,178.92,t));
      }
      if(t>=descent.submerged&&t<179.85){
        const settled=fade(descent.submerged,179.85,t);
        day.shade*=settled;
        day.haze*=settled;
        day.lampHaze*=settled;
      }
      if(t>182.45&&t<183.58){
        const submerged=1-fade(182.45,182.94,t);
        day.shade*=submerged;
        day.haze*=submerged;
        day.lampHaze*=submerged;
        if(t>=182.94)change(day,sky,fade(183.04,183.5,t));
      }
    }
  };
}

export async function newWorld(tools, stage){
  const catalogue=await starWaterData();
  const space=await oceanWorlds({...tools,catalogue});
  const reef=await lagoon(tools);
  // Only the reef uses the underwater light probe. Have that set pose for
  // its own reflection so the outer lens never seeks across a crossing.
  const probe=mirrors(tools.renderer);
  probe.prepare(reef,{time:181.5,name:'channel',seconds:0});
  reef.scene.userData.ownMirrors=true;
  const surface=await sea(tools,undefined,{catalogue,moving:true,viewAt:bayView});
  const sun=surface.scene.getObjectByName('Molecular clouds').material.uniforms.sunRay;
  stage?.({space,reef,surface});
  const cross=await waterCrossing(tools);
  const lights=sharedLight(space,reef,surface);
  let active=space;
  return {
    inner:[space.scene,reef.scene,surface.scene],
    // Prepare each environment before the crossing which renders both
    // sides. The internal marks stay on film time across editorial cuts.
    warmAt:({from})=>[from,181.4,178.79,191.8,183.25],
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      cross.clear();
      const t=frame.time;
      lights.reset();
      if(t<descent.submerged)space.update(frame);
      if(t>=descent.clouds&&t<183.58){
        reef.update(frame);
        reefView(reef,t);
      }
      if(t>=182.94)surface.update(frame);
      lights.set(t);
      active=t<descent.submerged?space:t<182.94?reef:surface;
      if(t>=descent.clouds&&t<descent.submerged){
        cross.dive(space,reef,(t-descent.clouds)/(descent.submerged-descent.clouds));
      }
      if(t>=182.94&&t<183.58)cross.blend(reef,surface,(t-182.94)/.64,sun.value);
    },
    dispose(){probe.dispose();cross.dispose();space.dispose?.();reef.dispose?.();surface.dispose?.();}
  };
}

export async function departures(tools, stage){
  const {shoreScene}=await import('./film-farewell.mjs');
  const full=await shoreScene(tools,false),alone=await shoreScene(tools,true);
  const {crossingHome}=await import('./film-crossing-home.mjs');
  const reef=await crossingHome(tools,alone,full);
  stage?.({full,alone,reef});
  const cross=await waterCrossing(tools);
  let active=full;
  return {
    inner:[full.scene,alone.scene,reef.scene],
    get scene(){return active.scene;},get camera(){return active.camera;},
    update(frame){
      cross.clear();
      const t=frame.time;
      active=frame.number>=25?alone:t<ring.enter?full:reef;
      if(active!==alone&&t<ring.clear){
        // Finish the hall exposure before carrying these same rigs through.
        // Restore their parent on a seek back from the open sea, too.
        const {fleet,cast:{figure}}=full.bank;
        if(fleet.parent!==full.scene)full.scene.add(fleet,figure.root);
        const {destination,immersion}=full.bank.pool.material.uniforms;
        const phase=brineMix(t);
        immersion.value=gateView(t);
        full.update(frame);
        if(immersion.value>0&&phase<1){
          destination.value=cross.through(reef.throughGate(full.camera,t));
        }
        if(active===full)return;
        if(phase<1)cross.blend(full,reef,phase,null,firstTouch);
      }
      active.update(frame);
    },
    dispose(){cross.dispose();full.dispose();alone.dispose();reef.dispose();}
  };
}

export {visitor} from './film-proof-of-life.mjs';
