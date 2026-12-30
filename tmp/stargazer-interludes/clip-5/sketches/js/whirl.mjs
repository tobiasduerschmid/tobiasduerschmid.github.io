// The inside of the Listeners' ship, seen down its axis: the crew swims a slow whirl before the window, their star shines through the wings, and in the still middle
// a big one and a little one look at the light they are leaving. What happens stands in js/whirl-scene.mjs, the thoughts behind it in WHIRL.md.
//
//   const set = await createWhirl({ renderer });      a set for the lens: { scene, camera, update({ seconds, fineness }) }
// Draw it with js/whirl-lens.mjs, which knows the light in the water of this ship and can stand in place of clip 4's lens.mjs for a whole film. With lens.mjs itself the scene works, but its water is black.
import * as T from '/three/three.module.js';
import { film } from '/js/light-fineness.mjs';
import * as plan from './whirl-scene.mjs';
import { createPair } from './pair.mjs';
import { createStarship } from './starship.mjs';
import { createCrew } from './whirl-crew.mjs';
import { createLamps } from './whirl-lamps.mjs';
import { createNight } from './whirl-night.mjs';

const v3 = (...p) => new T.Vector3(...p), degrees = Math.PI/180, mix = T.MathUtils.lerp, soft = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const starWay = v3(...plan.star.way).normalize();

/** Starts and ends without a jerk: speed and its change are 0 at both ends. */
const softly = t => { t = T.MathUtils.clamp(t, 0, 1); return t*t*t*(t*(6*t - 15) + 10); };
/** Puts the camera where it is at this moment and gives back what it looks at. */
function stand(camera, seconds) {
  const stops = plan.camera, i = Math.max(0, stops.findLastIndex(({ at }) => at <= seconds)), a = stops[i], b = stops[i + 1] ?? a, t = b === a ? 0 : softly((seconds - a.at)/(b.at - a.at)), three = key => a[key].map((x, k) => mix(x, b[key][k], t)), one = key => mix(a[key], b[key], t);
  camera.position.set(...three('eye'));
  camera.up.set(0, 0, 1);
  camera.lookAt(...three('look'));
  camera.rotateZ(one('lean'));
  camera.fov = 2*Math.atan(18/one('lens')*9/16)/degrees;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  camera.userData.focus = one('focus');
  camera.userData.aperture = one('aperture');
}
/** How far the plates of the shell are turned: 0 lets the star shine, as in clip 2 it goes out for a moment with each count. */
const shut = seconds => plan.star.depth*plan.star.count.reduce((sum, at) => sum + soft(at - .46, at - .06, seconds)*(1 - soft(at + .12, at + .60, seconds)), 0);

/** What metal and wet skin mirror: the night, and the star as a disc of light behind its plates. */
function surroundings(renderer) {
  const around = new T.Scene(), painter = new T.PMREMGenerator(renderer);
  around.background = new T.Color(.0030, .0075, .026);
  const disc = new T.Mesh(new T.SphereGeometry(100*Math.sin(10*degrees), 32, 16), new T.MeshBasicMaterial({ color:new T.Color(1, .56, .20).multiplyScalar(13) }));
  disc.position.copy(starWay).multiplyScalar(100);
  around.add(disc);
  const { texture } = painter.fromScene(around, 0, .1, 300, { size:film.ultra ? 1024 : 256 });
  painter.dispose();
  return texture;
}

/** TRY changes something for one picture of the lab: { night, look, light, water, star, camera }; WITHOUT:['ship'] leaves parts out. */
export async function createWhirl({ renderer, try:own = {}, choreography }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 16/9, .08, 900), size = new T.Vector2(), light = { ...plan.light, ...own.light }, water = { ...plan.water, ...own.water };
  const night = await createNight({ renderer, star:plan.star, fleet:plan.fleet, ...own.night }), crew = createCrew(own.crew), [ship, pair] = await Promise.all([createStarship({ renderer }), createPair()]);
  const lamps = await Promise.all([...crew.members.map(({ builder }) => builder), pair.big, pair.little].map((builder, i) => createLamps(builder, { number:17*i })));
  scene.add(night.root, ship.root, crew.root, pair.root);
  ship.sees(night);
  // While it records, the painter of the star waits for the shifted pictures, and the lenses of the window would stay empty. So their star is painted before the recording begins.
  if (film.ultra) ship.prepare();
  scene.environment = surroundings(renderer);

  // One lamp: the star. Its light comes through the window along the ship. The map of its shadows begins 8 m before the window and ends far behind the first place of the camera.
  const sun = new T.DirectionalLight(new T.Color(...light.sunColour), light.sun), middle = v3(0, 12, 0), before = 20, wide = 11.2;
  sun.position.copy(starWay).multiplyScalar(40).add(middle);
  sun.target.position.copy(middle);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left:-wide, right:wide, top:wide, bottom:-wide, near:before, far:72 });
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0006;
  sun.shadow.radius = 4;
  sun.shadow.intensity = light.shadow;
  sun.userData.water = { ...water, shines:1, wall:plan.ship.nave, disc:(own.disc ?? plan.star.discDegrees)*degrees, half:plan.star.halfDegrees*degrees, from:40 - middle.y - before - .6, long:27 };
  const breath = new T.HemisphereLight(new T.Color(...light.nightAbove), new T.Color(...light.nightBelow), light.night);
  scene.add(sun, sun.target, breath);
  scene.userData.sun = sun;
  // Flakes and bubbles: not judged in motion yet, so they come only when asked for, with &try={"drift":1}.
  const drift = own.drift && (await import('./whirl-drift.mjs')).createDrift({ sun, starWay });
  if (drift) scene.add(drift.root);
  scene.userData.look = { warmth:0, vignette:.75, shade:1, reach:.7, haze:1, density:.0005, lampHaze:0, bloom:.35, grain:1, ...own.look };

  for (const name of own.without ?? []) ({ night, ship, crew, pair })[name].root.visible = false;
  if (own.shadows === 0) sun.castShadow = false;

  // A full-length take drives the same set without changing the short study's plan.
  const perform=choreography?.({scene,camera,crew,pair,ship,night});
  function update(frame) {
    const {seconds,fineness=2}=frame;
    const act=perform?.(frame);
    if(!act)stand(camera, seconds);
    renderer.getDrawingBufferSize(size);
    // When the star goes dark for a moment, its light in the water and on everything goes with it, and only the lamps are left.
    const dark = act?.dark ?? shut(seconds), shines = 1 - dark;
    sun.intensity = light.sun*shines;
    sun.userData.water.shines = shines;
    scene.environmentIntensity = .15 + .85*shines;
    ship.prepare();
    night.paint(seconds, camera, { shut:dark, ...film.ultra ? {} : { detail:[.45, .75, 1][fineness] }, ...own.star });
    ship.update({ seconds, fineness, camera, shines });
    crew.update({ seconds:act?.swim ?? seconds, eye:act?.eye ?? camera.position, fineness });
    pair.pose(seconds,act?.pair);
    // What has to know where everybody is by now: faces, for instance.
    act?.placed?.();
    const { power, dark:open, ripple } = plan.lamps;
    const wave = { ...ripple, since:seconds - (act?.rippleAt ?? ripple.at), from:pair.about.little.at, ...act?.ripple };
    for (const one of lamps) one.glow({ strength:power*mix(1, open, dark), screen:size.y, ripple:wave });
    if (own.camera) Object.assign(camera.userData, own.camera);
    drift?.update({ seconds, camera, size, fineness, shines });
  }
  return { scene, camera, update, dispose() { night.dispose(); } };
}
