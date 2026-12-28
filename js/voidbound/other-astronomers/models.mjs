// Two calculations in the dark lantern: two balls of glass as large as rooms, and in each of them a universe. The left one began
// with stronger ripples. Both shots are one take: from the astronomer before the two of them into the left one, to the galaxy that
// grows there, and back out to the right one, which stays dark.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createGalaxy } from './cosmos-galaxy.mjs';
import { createGlass } from './cosmos-glass.mjs';
import { alongPath } from './cosmos-path.mjs';
import { createWeb, webSheet } from './cosmos-web.mjs';
import { bronze, nacre } from './materials.mjs';
import { ease, plankton } from './sea.mjs';
import { view } from './set.mjs';
import { lanternShapes } from './lantern-model.mjs';
import { createSwimmer, signal } from './swimmer.mjs';

const radius = 1.9, bright = new T.Vector3(-2.45, 0, -2.4), dark = new T.Vector3(2.45, 0, -2.4), astronomerAt = new T.Vector3(.10, -.62, 2.1), readsAt = new T.Vector3(-.70, -.62, .70);

/** Where the camera is, where it looks and how it leans. Seconds count from the border between the two shots, so the first one lies before 0. */
const path = [
  [-11.0, [ .55, -.12, 6.90], [0, -.05, -2.4], .00],
  [-5.0, [ .36, -.06, 6.30], [0, -.02, -2.4], .00],
  [ -.4, [ .05,  .12, 4.30], [-.35, .00, -2.4], .00],
  [ 2.3, [-1.62, .38, .60], [-2.34, .00, -2.4], -.04],
  [ 5.2, [-2.10, .42, -1.58], [-2.45, .00, -2.4], -.10],
  [ 7.4, [-2.20, .32, -1.82], [-2.42, .01, -2.4], -.13],
  [ 9.0, [-2.16, .33, -1.78], [-2.40, .01, -2.4], -.13],
  [11.0, [-1.55, .42, -1.00], [-2.15, .02, -2.4], -.09],
  [13.6, [ .60, .30, 1.30], [ .85, .00, -2.4], -.02],
  [16.4, [ .92, .18, 2.05], [1.22, .00, -2.4], .00],
  [21.8, [1.18, .10, 1.55], [1.42, .00, -2.4], .00],
];

async function room(scene, rest) {
  const { outside:lantern } = await lanternShapes(rest), metal = bronze();
  const parts = ['ribs','rails','caps'].map(name => { const part = new T.Mesh(lantern[name], metal); scene.add(part); return part; });
  const panes = new T.Mesh(lantern['panes-nacre'], nacre({ glow:.07 }));
  scene.add(panes);
  return {
    setFineness(fineness) { for (const { geometry } of parts) geometry.setDrawRange(0, geometry.userData.grades?.[fineness] ?? Infinity); },
    show(on) { for (const part of [...parts, panes]) part.visible = on; },
  };
}

// High, narrow openings in the lantern roof. Only their curved reflections
// are visible. Bake them once with the room into the two glass spheres.
function clerestory(scene) {
  const lights = new T.Group();
  for (const [start, arc, height, width, tint] of [
    [.28, .82, 3.3, .082, [.14, 1.65, 4.25]],
    [1.72, .71, 3.4, .058, [4.1, 1.88, .34]],
    [2.49, .25, 3.4, .048, [2.7, 1.16, .18]],
    [3.36, 1.18, -2.7, .046, [.055, .55, 2.25]],
  ]) {
    const slit = new T.TorusGeometry(5.1, width, 8, 32, arc);
    slit.rotateZ(start).rotateX(Math.PI/2).translate(0, height, 0);
    lights.add(new T.Mesh(slit, new T.MeshBasicMaterial({ color:new T.Color(...tint) })));
  }
  scene.add(lights);
  return lights;
}

export async function createModels({ renderer, rest }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 16/9, .03, 120);
  scene.background = new T.Color(.0009, .009, .035);
  const current = plankton(scene), openings = clerestory(scene);
  const [web, galaxy, house] = await Promise.all([createWeb({ most:[2, 1] }), createGalaxy({ order:6 }), room(scene, rest)]);
  await rest?.();
  [bright, dark].forEach((at, i) => { web.clouds[i].position.copy(at); web.clouds[i].scale.setScalar(radius*.985); });
  web.clouds[1].rotation.set(.4, 2.1, .3);
  web.clouds[0].rotation.set(.15, .5, .1);
  const sheet = webSheet(web);
  sheet.renderOrder = 5;
  sheet.onBeforeRender = (card, _, seenBy) => web.gather(card, seenBy);
  scene.add(sheet);
  galaxy.position.copy(bright);
  scene.add(galaxy);
  const astronomer = createSwimmer({ marked:true, seed:0 });
  await rest?.();
  astronomer.root.position.copy(astronomerAt);
  astronomer.root.scale.setScalar(1.25);
  scene.add(astronomer.root);
  const glow = new T.PointLight(0xffffff, 0, 14, 2), mist = new T.PointLight(0x4fa3b8, 0, 12, 2), night = new T.HemisphereLight(0x489fc8, 0x243554, .68);
  glow.position.copy(bright);
  mist.position.copy(dark);
  scene.add(glow, mist, night);
  const afterglow = new T.Color(0xffcf88), gold = new T.Color(0xffb449), blue = new T.Color(0x348eff);
  await rest?.();
  const glass = await createGlass(scene, { radius, bright, dark, astronomer:astronomer.root, web, galaxy });
  scene.userData.look = { vignette:.8, warmth:.4, clarity:.91, haze:0, lampHaze:0, shade:.8 };

  let drawn;
  function setFineness(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    for (const set of [web.setFineness, galaxy.setFineness, house.setFineness, glass.setFineness]) set(fineness);
  }

  function update({ name, seconds, duration, fineness = 2 }) {
    setFineness(fineness);
    const time = name === 'models' ? seconds-duration : seconds;
    const [left, right] = web.uniforms, [eye, target, lean] = alongPath(path, time);
    // Nothing moves until gravity pulls. The orchestra gathers there, .4 s after the border, and the first knots catch fire. It gathers
    // a second time at 10.9 s: then the galaxy stands in its full light, and we begin to leave it.
    const run = ease(-.2, 7.2, time), born = ease(2.7, 5.0, time), away = ease(11.2, 14.4, time), swell = ease(8.6, 11, time);
    left.growth.value = .17+.47*run;
    right.growth.value = .012;
    left.hollow.value = born;
    left.ignite.value = ease(.4, 3.2, time);
    right.amount.value = 1-.86*ease(0, 15, time);
    web.clouds[0].rotation.y = .5+.012*(time+12);
    web.clouds[1].rotation.y = 2.1+.012*(time+12);
    scene.userData.look.exposure = 1.12;
    view(camera, eye, target, lean);
    [[bright, left], [dark, right]].forEach(([at, { slice }]) => slice.value.set(Math.max(.25, camera.position.distanceTo(at)), radius*.42));
    galaxy.visible = born > 0;
    galaxy.scale.setScalar(.52*(.35+.65*born));
    galaxy.rotation.set(-1.02, .16, .7-.035*(time-4)-1.4*(1-born));
    galaxy.brightness.value = born*(1.08+.65*swell);
    // Both balls are the lamps of the room: first with the last warmth of their beginning, then the left one with its stars.
    const ember = 1-ease(-3.5, 1.4, time), cold = 1-ease(1, 9, time);
    sheet.material.uniforms.ember.value = .33*ember;
    sheet.material.uniforms.brightness.value = 1.22-.19*born;
    glow.color.copy(afterglow).lerp(gold, run);
    glow.intensity = 43*ember+78*run+39*swell;
    mist.color.copy(blue).lerp(afterglow, .41*ember);
    // Once the second sky has faded, only a little blue light through
    // the glass remains on the reader and the bronze supports.
    mist.intensity = 45*ember+16*cold+15*away;
    // While we are inside, the astronomer comes closer to the dark one.
    astronomer.root.position.lerpVectors(astronomerAt, readsAt, ease(3, 13, time));
    // Wide open wings are the way in which this people looks.
    const feeling = time < 0 ? signal(time, -8.5, 1, 1.02, 5.3) : signal(time, 12.4, 2, 1.14, 6.8);
    astronomer.swim(time+20, { energy:.30, reach:.2, look:.85, ...feeling });
    astronomer.root.rotation.set(.12, .04+.22*ease(-2, 3, time)-1.05*ease(5, 13, time), .05*Math.sin(time*.5), 'YXZ');
    const focus = T.MathUtils.lerp(camera.position.distanceTo(bright), camera.position.distanceTo(dark), ease(9, 12, time));
    camera.userData.focus = Math.max(.25, focus-radius*.8);
    // Inside the glass everything is sharp, for its matter hangs at all distances.
    camera.userData.aperture = .15*(1-ease(-1, 2, time)+ease(12, 14.6, time));
    // From inside the bright one there is only its own space to see.
    const inside = camera.position.distanceTo(bright);
    const outside = ease(radius-.1, radius+.9, inside);
    glass.close(1-outside);
    // Beyond the ribs the distant plankton resembles a third, fainter sky.
    current(time, .18*outside);
    house.show(inside > radius-.1);
    web.clouds[1].visible = inside > radius-.1;
    glass.mirror(renderer, time);
    openings.visible = false;
  }
  return { scene, camera, update, dispose() { web.dispose(); glass.dispose(); } };
}
