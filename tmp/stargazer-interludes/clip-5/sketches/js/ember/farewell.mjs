import * as T from '/three/three.module.js';
import {beam} from '../film-light.mjs';
import {departures as crossing} from '../film-paradise-story.mjs';
import {vec,moteField} from '../film-forms.mjs';
import {pulse,fade,track} from '../film-architect-camera.mjs';
import {gallery} from './hall.mjs';
import {lampSeat} from './gallery-detail.mjs';
import {landingSilt} from './landing-silt.mjs';
import {scatter} from './scatter.mjs';

// All the brass cups have a wide spill on the metal and sand. The two
// flanking ones have a narrower throw across the water, as does the lamp on
// the rail. Mount each light on its emitter so the rail light moves with it.
function reflectedLight(scene, emitter, aim, wide, far, resolution) {
  const light = beam(scene,{from:[0,0,0],to:aim,tint:emitter.color,power:0,
    wide,edge:.85,far,shadow:resolution});
  emitter.add(light);
  light.shadow.radius = 2.2;
  return light;
}

function bankLight(scene, bank) {
  const lamps = bank.sconces.family.children.filter(o=>o.isSpotLight);
  const haze = scatter(scene,lamps.length,'Light around the brass cups');
  const amber = new T.Color(1,.53,.147);
  const blue = scene.children.filter(o=>o.isPointLight && o.color.b>o.color.r)
    .map(light=>[light,light.intensity]);
  const overhead = scene.userData.sun;
  const night = overhead.color.clone(), base = overhead.intensity;
  const cups = lamps.map(source=>{
    const spill = new T.PointLight(source.color,0,4.6);
    source.add(spill);
    return {source, spill, range:source.distance};
  });
  const lantern = bank.lamp.children.find(o=>o.isPointLight);
  const rail = reflectedLight(scene,lantern,[-1.35,2.82,4.06],.87,14.6,1024);
  // Start just outside the glass, level with the pearl.
  rail.position.set(.061,0,-.19);
  const left = lamps.reduce((a,b)=>a.position.x<b.position.x ? a : b);
  const right = lamps.reduce((a,b)=>a.position.x>b.position.x ? a : b);
  const side = reflectedLight(scene,left,[-1.86,3.45,3.62],.36,21,768);
  const hands = reflectedLight(scene,right,[2.14,2.62,3.16],.39,19,768);
  // Let the near lantern pick out the family before the stroke. The two
  // brass cups catch the undersides as the wings sweep out into the hall.
  const ambient=scene.children.find(o=>o.isHemisphereLight);
  const baseFill=ambient.intensity;
  // A narrow path from the far brass cups skims the outstretched
  // wings. Keep the near bank darker so the entry is the brightest point.
  side.color.lerp(amber,.46);
  hands.color.lerp(amber,.52);
  return t=>{
    const ready=fade(237.86,241.25,t), entry=pulse(241.93,243.52,245.24,249.55,t);
    const dive = fade(241.98,246.93,t);
    const approach=pulse(241.72,242.92,243.36,245.13,t);
    ambient.intensity=baseFill*(1-.21*ready-.12*entry);
    for(const [fill,power] of blue)fill.intensity = power*(1-.96*dive)*(1-.21*ready);
    overhead.color.copy(night).lerp(amber,.17*ready+.77*fade(241.93,245.55,t)+.16*approach);
    overhead.intensity = base*(1+.16*ready+2.26*dive+.57*entry+.34*approach);
    rail.intensity = 33*ready+203*dive+49*entry;
    side.intensity = 54*ready+334*dive+178*entry+286*approach;
    hands.intensity = 143*ready+872*dive+267*entry+418*approach;
    bank.sconces.illuminate(.92+.11*ready+.46*dive);
    for (const [i,{source,spill,range}] of cups.entries()) {
      source.distance = range+5.3*dive;
      source.intensity *= 1+1.18*dive+.32*approach;
      spill.intensity = 2.46*dive+.68*approach;
      haze.set(i,source.position,3.39,source.color,.145*dive);
    }
    haze.show(dive>0);
  };
}

// A grazing reflection off the lantern glass and filtered light through
// the high gallery. Keep the light paths fixed so the edge breaks as the wing banks.
function skepticLight(scene, bank) {
  const lantern = bank.lamp.children.find(o=>o.isPointLight);
  const warm = reflectedLight(scene,lantern,[1.14,4.57,9.58],.54,8,512);
  // At the rail the warm return through the water catches the lower
  // cheek. Keep both source and aim in the frame of the moving lantern.
  const approach = warm.target, pickup = new T.Object3D();
  pickup.position.set(.413,.614,.59);
  lantern.add(pickup);
  const cool = reflectedLight(scene,scene.userData.sun,[2.56,4.97,10.15],.143,28,768);
  warm.userData.noHaze = true;
  cool.userData.noHaze = true;
  return t=>{
    // Change paths only while the reflection is completely dark.
    const near = t >= 286;
    warm.target = near ? pickup : approach;
    warm.angle = near ? .72 : .54;
    if (near) warm.position.set(.29,.245,1.423);
    else warm.position.set(.18,.055,.035);
    warm.intensity = near ? 1.23*pulse(287.12,288.89,293.27,294.75,t) :
      11*pulse(279.25,281.5,282.72,284.38,t);
    cool.intensity = 618*pulse(278.38,282.31,285.46,289.08,t);
  };
}

// The two views from the landing share a camera mark and the same light on
// the rail. It is the other lights in the room that disappear between visits.
function landing({scene,bank,update},empty) {
  const lightLanding = empty ? skepticLight(scene,bank) : bankLight(scene,bank);
  const lights = gallery(scene);
  lampSeat(bank);
  const markCrossings = landingSilt(bank.pool);
  const reflection = scatter(scene,1,'Lamp glass in the current');
  const amber = new T.Color(1,.38,.064);
  const key = new T.PointLight(0xffbb66,0,5.4);
  key.userData.noHaze = true;
  // The return from the water above the lantern leaves with the lamp.
  // Its offset preserves the match at the instant the foot meets the rail.
  key.position.set(-1.4,5.22,8.84).sub(bank.glow.position);
  const keyAt = key.position.y;
  bank.glow.add(key);
  const look = scene.userData.look;
  return frame => {
    const t = frame.time;
    const leaving = fade(240.14,253.1,t);
    const shut = fade(272.25,276.42,t);
    const alone = pulse(284.38,289.9,293.25,297.46,t);
    const gathering = pulse(242.1,243.89,245.36,251.41,t);
    const level = empty ? .022+.121*(1-shut) : .88-.72*leaving+.28*gathering;
    lightLanding(t);
    lights(level,empty ? 0 : .87*gathering);
    // Once the lamp stands, the light goes up out of the way of those who swim past below it, and grows as much as it is farther off.
    const risen = empty ? 0 : fade(241.5,244,t);
    key.position.y = keyAt + 1.2*risen;
    key.intensity = empty ? .54 + 8.66*alone : 11.4*(1-leaving)*(1+.5*risen);
    look.vignette = empty ? .77 : .58;
    look.bloom = empty ? .91 : .73+.17*gathering;
    look.exposure = empty ? 1.31-.11*alone : 1.15-.06*gathering;
    // Only the physical fixture participates in the mirror pass. The haze
    // goes at its current position after the grip animation has run.
    reflection.show(false);
    update(frame);
    markCrossings();
    reflection.set(0,bank.glow.position,1.32,amber,(empty ? .152 : .092)+.034*alone);
    reflection.show();
  };
}

// Follow the light that is still coming through the narrow patch of home.
// Air bubbles would break the illusion of passing between two liquids.
function farSide({scene,update}) {
  const honey = new T.Color(1,.48,.086);
  const rim = new T.PointLight(0xffba51,0,10.4);
  rim.userData.noHaze = true;
  const sky = new T.DirectionalLight(0x8acfff,.84);
  sky.position.set(1.9,3.2,-.43);
  scene.add(rim,sky);
  const dust = moteField({parent:scene, centre:[0,.49,-8.4],extent:[19,11,29],
    grain:.0061,seed:961,count:7600,light:(x,y,z) => {
      const phase = (Math.cos(.7*x+y-.54*z)+1)*.5;
      const value = .16+.67*phase**12;
      return [.26*value,1.15*value,1.31*value];
    }});
  const glow = scatter(scene,2,'Scattered light from the last view of home');
  const window = scene.getObjectByName('The last sight of the landing');
  const beacon = window.children.find(o=>o.geometry?.type==='SphereGeometry');
  const actor = scene.getObjectByName('architects · 3');
  const at = vec();
  const direction = vec(), from = vec(-2.53,2.36,-2.76);
  const time = track([
    [261.18,261.18],[262.67,262.97],[265.15,265.68],
    [267.37,266.96],[268.13,267.55],[269.67,269.26],[270.75,270.75]
  ]);
  return frame => {
    const t = frame.time;
    const here = t < 261.18 ? t : time(t)[0];
    update({...frame,time:here});
    const parting = pulse(261.2,262.67,267.37,270.55,t);
    const glimpse = pulse(264.41,266.12,267.83,270.24,t);
    const arrival = pulse(253.16,255.1,258.37,261.18,t);
    // Swing the reflected light onto the actual lamp bearing by the time
    // the swimmer looks back. The beacon also anchors the distant glow.
    beacon.getWorldPosition(at);
    direction.copy(at).sub(actor.position).setLength(3.41);
    rim.position.copy(from).lerp(direction,fade(259.61,262.32,t)).setLength(3.68).add(actor.position);
    rim.intensity = 39 + 35*parting + 16*arrival;
    sky.intensity = .81+.95*arrival+.1*parting;
    dust.position.set(.127*Math.sin(t-252),.24*Math.cos(.35*t),.14*(t-261));
    glow.set(0,window.position,10.64,honey,.047+.054*glimpse);
    glow.set(1,at,4.27,honey,.32+.21*glimpse);
    glow.show();
    scene.userData.look.exposure = 1.25+.12*parting;
    scene.userData.look.vignette = .51;
  };
}

export function departures(tools) {
  return crossing(tools, ({full,alone,reef}) => {
    full.update = landing(full,false);
    alone.update = landing(alone,true);
    reef.update = farSide(reef);
  });
}
