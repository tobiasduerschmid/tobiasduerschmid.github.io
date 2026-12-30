// The archive as one set for clip 4's lens: { scene, camera, update(frame), dispose() }. Each of its parts has a file of its own.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { hallAround } from './archive-around.mjs';
import { apertureAt, blueAt, clearAt, createLamps, createNight, createStar, gasAt, lampGlass, lampsOnPeople, leadsAt, moonAt, roomAt, goldenAt, starOnPeople, starWide, surfacesAt } from './archive-light.mjs';
import { cameraAt } from './archive-path.mjs';
import { programsReady, startThings } from './archive-programs.mjs';
import { createShine } from './archive-shine.mjs';
import { learn, teach } from './archive-soft.mjs';
import { plateAt, stagedAt, there } from './archive-staging.mjs';
import * as times from './glass-scenes.mjs';

const { scenes, when } = times;
/**
 * The parts: how to load what creates each of them, and between which seconds one sees it. DARK is a second at which a part that throws light on the others throws none. RARELY is for what paints a picture of its own each time: it takes part in one rehearsal of so many only. They are created in this order, and each finds those before it in the kit by their names. The
 * letters come last, because they lie on everything that is there by then.
 */
const parts = {
  crater:{ load:async () => (await import('./archive-crater.mjs')).createCrater },
  ground:{ load:async () => (await import('./archive-ground.mjs')).createGround },
  sky:{ load:async () => (await import('./archive-sky.mjs')).createSky, from:when.looksUp },
  door:{ load:async () => (await import('./archive-door.mjs')).createDoor, from:scenes.door, to:scenes.lock },
  lock:{ load:async () => (await import('./archive-lock.mjs')).createLock, from:scenes.lock, to:when.home },
  hall:{ load:async () => (await import('./archive-hall.mjs')).createHall, from:scenes.dark-.05 },
  shelf:{ load:async () => (await import('./archive-shelf.mjs')).createShelf, from:scenes.dark },
  people:{ load:async () => (await import('./archive-people.mjs')).createPeople },
  face:{ load:async () => (await import('./archive-face.mjs')).createFace, rarely:4 },
  dust:{ load:async () => (await import('./archive-dust.mjs')).createDust, from:scenes.lock },
  case:{ load:async () => (await import('./archive-case.mjs')).createCase, from:scenes.plate },
  echoes:{ load:async () => (await import('./archive-echoes.mjs')).createEchoes, from:times.onReturn.opens, to:times.onReturn.beyond },
  letters:{ load:async () => (await import('./archive-letters.mjs')).createLetters, from:scenes.plate, dark:scenes.plate },
};
// The shell is hidden at the eyes. Keep the near plane close so it
// cannot slice through a sleeve when Sophia looks straight down.
const makeEye = () => new T.PerspectiveCamera(50, 16/9, .03, 420);

export function archiveCameraAt(after, eye = makeEye()) {
  const { from, look, focal, focus, aperture, visor } = cameraAt(after), [right, up, ahead] = [0, 3, 6].map(i => there(look.slice(i, i+3)));
  eye.position.copy(there(from));
  eye.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, ahead.negate()));
  eye.fov = 2*Math.atan(450/focal)*180/Math.PI;
  eye.userData.visor = visor;
  eye.updateProjectionMatrix();
  eye.updateMatrixWorld();
  Object.assign(eye.userData, { focus, aperture });
  return eye;
}

/** RENDERER, REST and FINENESS as clip 4 gives them to its sets, and the GAS of archive-air.mjs. TOLD hears after each part which share of them is there. */
export async function createArchiveSet({ renderer, rest, fineness, gas, last, told }) {
  const scene = new T.Scene(), camera = makeEye(), star = createStar(scene), lamps = createLamps(scene), night = createNight(scene), shine = createShine(renderer, [{ light:star.light, radius:starWide }, ...lamps.lamps.map(({ light }) => ({ light, radius:lampGlass }))]), built = [];
  // The lens fills the empty space with this colour, see archive-soft.mjs.
  scene.userData.behind = new T.Color(.0011, .0022, .0068);
  const kit = { gas, last, renderer, rest, fineness, times, star, lamps:lamps.lamps, scene, camera, stagedAt, plateAt, posesAt:after => stagedAt(after).people, around:await hallAround() };
  // All their scripts are fetched at once, and then they are created one after the other.
  const names = Object.keys(parts), makers = await Promise.all(names.map(name => parts[name].load()));
  for (const [i, name] of names.entries()) {
    const one = kit[name] = await makers[i](kit);
    built.push({ ...parts[name], name, one });
    scene.add(one.root);
    // Lights stand in the scene itself. Whoever hides a part, as the mirror in the floor does, would otherwise change their number, and every material would have to be built anew.
    const lights = [];
    one.root.traverse(thing => { if (thing.isLight) lights.push(thing); });
    for (const light of lights) scene.attach(light);
    told((i+1)/names.length);
    await rest();
  }
  await startThings(kit, teach);
  await programsReady(renderer);
  // A second projection for the fixed shelves. Only the main view is drawn.
  const other = camera.clone(), through = new T.Matrix4();
  function sweep(after) {
    const at = times.shelfExposure(after);
    if (at === undefined) return null;
    archiveCameraAt(at, other);
    return through.multiplyMatrices(other.projectionMatrix, other.matrixWorldInverse);
  }
  let lately;
  return {
    scene, camera, parts:Object.fromEntries(built.map(({ name, one }) => [name, one])),
    /** FRAME.time is the film clock, including any shutter offset. REHEARSAL is the number of a moment that is only drawn to have everything ready. Whoever prepares asks for the same moment several times. */
    update(frame) {
      if (frame === lately) return;
      lately = frame;
      const { time, rehearsal = 0 } = frame, after = time-times.begins, { share, haze } = gasAt(after);
      Object.assign(gas, { night:share*blueAt(after), sharp:undefined, clock:after });
      gas.moonlight = moonAt(after);
      gas.room = roomAt(after);
      gas.golden = goldenAt(after);
      gas.clear = clearAt(after);
      star.live(after);
      lamps.live(after, gas, share);
      night.live(after);
      camera.userData.sweep = sweep(after);
      archiveCameraAt(after, camera);
      shine.show(surfacesAt(after), leadsAt(after), { star:starOnPeople(after), lamps:lampsOnPeople(after) }, camera);
      // Only the hall says what metal mirrors, and only while one sees it.
      scene.environmentIntensity = 0;
      scene.userData.look = { exposure:apertureAt(after), shade:.8, haze, density:.030, lampHaze:share, bloom:.8, warmth:.4, vignette:.8 };
      for (const { one, from = -Infinity, to = Infinity, dark, rarely = 1 } of built) {
        const was = one.root.visible;
        one.root.visible = after >= from && after < to;
        if (one.root.visible && rehearsal%rarely === 0) one.live?.(after, frame, camera);
        // Whoever jumps back to a time before it must not find its light on the others.
        else if (was && dark !== undefined) one.live(dark, frame, camera);
      }
      learn(scene);
    },
    dispose() {
      for (const { one } of built) one.dispose?.();
      shine.dispose();
      for (const { light } of [star, ...lamps.lamps]) light.dispose();
    },
  };
}
