// "launch": from the bottom of the sea to the stars in one take. The vessel stands in the middle of the scene; its height above the sea comes from launch-path.mjs.
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createAir } from './launch-air.mjs';
import { createCrossing } from './launch-crossing.mjs';
import { createDeep } from './launch-deep.mjs';
import { heave } from './launch-heave.mjs';
import { createMirrors } from './launch-mirrors.mjs';
import { cameraAt, flightTime, heightAt, moments, thrustAt, waterRate } from './launch-path.mjs';
import { createSea, starLight, sunFrom } from './launch-sea.mjs';
import { createSpray } from './launch-spray.mjs';
import { createSteam } from './launch-steam.mjs';
import { heavens } from './heavens.mjs';
import { surroundings } from './materials.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { ease } from './sea.mjs';
import { view } from './set.mjs';
import { createVessel } from './vessel.mjs';
import { underWater, water as shared } from './water.mjs';

// Above this height the scene travels with the vessel, so that numbers stay small enough for the card.
const roof = 900;
// The Milky Way stands to the left of the vessel at the end.
const pictureSize = new T.Vector2(), toSun = new T.Vector3(), skyTurn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 5*Math.PI/180);
/** It is just before sunrise when the shot begins, and the first gold comes down while the gas rises. */
const hourAt = t => ({ hour:.224 + .052*ease(0, 6.4, t), light:1.45 });
const blue = new T.Color(.17, 1.04, 1.83), gold = new T.Color(1.62, .63, .10);
// The water refracts the sun upward. Its bearing is the same on both sides of the surface.
const sunAbove = sunFrom(0, new T.Vector3());

// What a metre of this water takes, compared with the water of the city, for red, green and blue.
const clearness = { eye:new T.Vector3(.355, .292, .31), day:new T.Vector3(.36, .31, .44), sun:new T.Vector3(.50, .55, .62) };

/** Dawn reaches the seabed along the open water of the launch channel. */
function clearer(scene) {
  const { water } = scene.userData, fill = scene.onBeforeRender;
  const clear = () => {
    shared.clear.multiply(clearness.eye); shared.down.multiply(clearness.day); shared.sunDown.multiply(clearness.sun);
    // The deep is dark blue. Jade is only what the sun makes of the water near the surface.
    shared.veil.multiply(blue);
    shared.halo.multiplyScalar(.74);
  };
  // The shared water listens to the lens: in the air the card must not hear of it.
  scene.onBeforeRender = () => { if (scene.userData.water) { fill(); clear(); } };
  return scene.userData.water = { ...water, apply() { water.apply(); clear(); } };
}

// The heights in kilometres for which the surroundings are painted.
const heights = [.012, 2.5, 12, 45, 200];
/** Where a height lies on that ladder; below the first one stands the water at -1. */
function rungOf(high) {
  const next = heights.findIndex(h => h >= high);
  return next < 0 ? heights.length - 1 : next === 0 ? 0 : next - 1 + Math.log(high/heights[next - 1])/Math.log(heights[next]/heights[next - 1]);
}

/** What glass and metal mirror: the water in the deep, then the sky with its sunrise from each of the heights. */
async function mirrorsOnTheWay({ renderer, rest, scene, water, air, sea }) {
  const alone = new T.Scene(), stars = heavens({ renderer }), { uniforms } = sea, all = sea.all.clone();
  await stars.ready;
  stars.turn.copy(skyTurn);
  all.onBeforeRender = sea.all.onBeforeRender;
  alone.add(stars, all);
  const skyFrom = high => painter => {
    air.draw(renderer, high, sunFrom(high, toSun));
    uniforms.eye.value.set(60, high*1000, 60);
    uniforms.disc.value = uniforms.skinned.value = 0;
    uniforms.vesselAt.value = 1e6;
    stars.brightness = ease(8, 60, high);
    const target = painter.fromScene(alone, 0, .1, 100, { size:opticsSize(128,512) });
    uniforms.disc.value = 1;
    return target;
  };
  const deep = painter => {
    const eye = new T.Vector3(26, -80, 14);
    water.painted(water.stand(eye));
    return surroundings(renderer, scene, eye, painter);
  };
  const mirrors = await createMirrors(renderer, [{ at:-1, paint:deep }, ...heights.map((high, i) => ({ at:i, paint:skyFrom(high) }))], rest);
  stars.dispose();
  return mirrors;
}

export async function createLaunch({ renderer, rest = () => {}, fineness:begin = 2 } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 16/9, .3, 2500), wet = new T.Group(), dry = new T.Group();
  const immerse = underWater(scene, { density:.02, surface:0, snow:1, sunAbove }), ocean = scene.children.filter(one => one.isMesh || one.isPoints);
  const { sun } = scene.userData, surface = ocean.find(one => one.isMesh).material.uniforms, water = clearer(scene);
  const air = createAir(begin), sea = await createSea(air, heave, begin), sky = heavens({ renderer });
  const operator = await recordingMirror(renderer);
  const vessel = await createVessel({ looksFrom:-.8, operator });
  await sky.ready;
  sky.turn.copy(skyTurn);
  await rest();
  const spray = createSpray(sea), steam = await createSteam(sea);
  dry.add(sky, sea.all, sea.skin, spray.root, steam.root);
  const splashOnLens = createCrossing(sea.uniforms.ripples.value);
  scene.add(wet, dry, vessel.root);
  const deep = await createDeep({ ...vessel.light, tanks:vessel.about.tanks.map(([y]) => y), sun, fineness:begin });
  wet.add(deep.root);
  const nearWindow = new T.Vector3();
  await rest();
  /** Lets the sun shine on the vessel from the direction WAY. */
  function aim(way) {
    sun.target.position.copy(vessel.root.position);
    sun.position.copy(way).multiplyScalar(130).add(vessel.root.position);
  }
  vessel.root.position.y = heightAt(0);
  aim(sunAbove);
  immerse(3, hourAt(3));
  scene.updateMatrixWorld();
  const mirrors = await mirrorsOnTheWay({ renderer, rest, scene, water, air, sea });
  scene.environment = mirrors.texture;
  const engine = new T.PointLight(0x6ac4ff,0,38,1.75);
  engine.position.set(0,vessel.about.engines.mouth-1.36,0);
  vessel.root.add(engine);
  const shade = new T.HemisphereLight(0x3666ed, new T.Color(.038, .43, .84), 0);
  scene.add(shade);
  scene.userData.ownMirrors = true;
  // Turned a little, so that at the end no rib stands before the lamp.
  vessel.root.rotation.y = .23;
  sun.castShadow = begin > 0;
  sun.shadow.mapSize.setScalar(begin > 1 ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left:-52, right:52, top:52, bottom:-52, near:1, far:260 });
  sun.shadow.normalBias = .06;
  sun.shadow.bias = -.0004;

  function update({ seconds, duration, time = seconds, fineness = 2 }) {
    const t = flightTime(seconds, duration);
    const high = heightAt(t), shift = Math.max(0, high - roof), { eye, target, wide } = cameraAt(t), y = high - shift;
    vessel.root.position.y = y;
    if (camera.fov !== wide) { camera.fov = wide; camera.updateProjectionMatrix(); }
    view(camera, [eye[0], eye[1] + y, eye[2]], [target[0], target[1] + y, target[2]]);
    camera.updateMatrixWorld();
    const lens = high + eye[1], under = lens < 0;
    // The camera passes the curved hull at crew height. Use its nearest
    // section for the optical distance and fade before the lens surfaces.
    let distance = Infinity;
    if (under) {
      const radius = Math.hypot(eye[0], eye[2]);
      for (const [height, hullRadius] of vessel.about.wall) {
        distance = Math.min(distance, Math.hypot(eye[1]-height, radius-hullRadius));
      }
    }
    operator.update(camera, time, ease(0,3,-lens), distance);
    // Begin on the familiar amber glass. Pull focus across the elevated
    // line in optical power so the distant tower resolves gradually.
    const rack = ease(.57,1.86,t);
    if(rack<1) {
      const depth = -nearWindow.copy(deep.window).applyMatrix4(camera.matrixWorldInverse).z;
      camera.userData.focus = 1/T.MathUtils.lerp(1/Math.max(depth,18),1/camera.userData.focus,rack);
    }
    camera.userData.aperture = under ? (.46+.34*rack)*(1 - ease(2, 5, t)) : 0;
    aim(sunAbove);
    immerse(t, hourAt(t), .63*(1-ease(1.5,4.1,t)));
    // From so deep down the bright place in the surface is small and far away. It grows as we rise.
    surface.lowSun.value *= .24 + .26*ease(4, 6.8, t);
    sun.color.lerp(gold, .4);
    surface.sky.value.multiplyScalar(.22);
    surface.sunlight.value.lerp(gold, .5).multiplyScalar(1.3);
    for (const one of ocean) one.visible = under;
    wet.visible = under;
    dry.visible = !under;
    scene.userData.water = under ? water : undefined;
    // Keep the long beams in the harbour. On the way up the path through
    // suspended water shortens and the sunlit hull regains contrast.
    const immersed = ease(0,8,-lens), deepLight = ease(9,75,-lens);
    scene.userData.look = under ? {
      haze:(.71 + .58*deepLight)*immersed, lampHaze:.42*immersed,
      exposure:1+(.09+.09*deepLight)*immersed, clarity:1.05,
    } : { clarity:.75, haze:0, shade:t > 9.5 && fineness > 1 ? .8 : 0, lampHaze:0 };
    if (!under) {
      scene.fog.density = 0;
      air.draw(renderer, Math.max(lens, 2)/1000, sunFrom(Math.max(lens, 2)/1000, toSun));
      aim(toSun);
      sun.color.setRGB(1, .56, .23).lerp(new T.Color(1, .80, .52), ease(2000, 60000, high));
      sun.intensity = starLight;
    }
    const { uniforms } = sea;
    uniforms.octaves.value = opticsSize([8, 7, 9][fineness],11);
    uniforms.eye.value.set(camera.position.x, lens, camera.position.z);
    uniforms.seconds.value = t;
    uniforms.tideTime.value = (t - moments.nose)*waterRate;
    uniforms.shift.value = shift;
    uniforms.vesselAt.value = high;
    mirrors.mix(under ? -1 : rungOf(lens/1000));
    const fire = thrustAt(t, vessel.about.low);
    uniforms.engineLight.value = fire;
    engine.intensity = (960+1340*(1-ease(moments.foot+.18,moments.foot+.53,t)))*fire;
    if (under) deep.update(t, fineness, seconds, vessel.root.position);
    else { spray.update(t, fineness); steam.update(renderer, camera, { seconds:t, high, power:fire, fineness }); }
    // Once even the bottom of the frame looks beyond the 170 m wake,
    // the planet shader alone owns the ocean and the weather over it.
    sea.skin.visible = lens < 490;
    uniforms.skinned.value = +sea.skin.visible;
    sky.brightness = ease(8000, 60000, high);
    sky.visible = sky.brightness > .001;
    // How many points of the picture one of the crew is high: below twenty nobody sees who is there.
    const points = 2.8*(renderer.getDrawingBufferSize(pictureSize).y/2)*camera.projectionMatrix.elements[5]/Math.hypot(...eye.map((x, i) => x - [0, vessel.about.crew.height, 0][i]));
    const crownLight = ease(1.33,1.89,t)*(1-ease(2.02,2.92,t));
    vessel.update({ seconds:t, crownLight, sun, fineness, manned:points > 20, glass:fineness > 0 ? 1 : ease(9.2, 10, t), sea:-shift, running:ease(moments.nose - .2, moments.nose, t)*(1 - ease(9, 10.2, t)), air:Math.exp(-high/14000), fire, open:ease(10, 11.4, t), close:t > 10.3, clear:ease(9.4, 10.8, t), drift:ease(9.4, 10.6, t) });
    // The deep blue shade of space: what the planet and the stars send back.
    const orbit = ease(9.6, 11, t);
    // The cabin light reaches the backs of the crew. A blue reflection from
    // the ocean below brings out the markings on the wings turned towards us.
    vessel.lamps[0].intensity *= 1 + 1.10*orbit;
    shade.intensity = 3.25*orbit + 1.2*ease(6.8,7.65,t)*(1-orbit);
    scene.environmentIntensity = 1 + 2.6*orbit;
    if (!under) sea.mirror.draw(renderer, scene, camera, high, [dry]);
  }
  return { scene, camera, update, filterLens:splashOnLens.draw, dispose() { for (const thing of [air, sea, sky, mirrors, steam, operator, splashOnLens]) thing.dispose(); } };
}
