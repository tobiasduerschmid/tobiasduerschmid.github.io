// The film that the Skeptics kept showing: the tide swings over nearly flat sand, and out of the disorder grow ridges that nobody has made.
// One take. It begins on the sand, rises, and ends over a plain of ripples with one of the builders looking at them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { ease } from './sea.mjs';
import { lightWater } from './lighting.mjs';
import { rests } from './light-prepare.mjs';
import { underWater } from './water.mjs';
import { view } from './set.mjs';
import { createBed } from './tide-bed.mjs';
import { createDrift, swingAt } from './tide-drift.mjs';
import { between } from './tide-path.mjs';
import { createSand } from './tide-sand.mjs';
import { createThings, hollows } from './tide-things.mjs';
import { createWatcher, handAt } from './tide-watcher.mjs';

/** The sun stands to the right of the plain, across the ridges and a little behind them. How high, the hour says. */
const toSun = new T.Vector3(.90, .46, -.44);

// Seconds of the shot, then the place of the camera, the place it looks at, the distance of focus and the aperture.
const path = [
  [0,    -.95,.105,1.15,  .10,.0,.76,    .42,.24],
  [7.6,  -.62,.17,1.05,   .30,.0,.30,    .66,.16],
  [11,   -.40,.30,1.05,   .30,.00,-.10,  1.1,.17],
  [18,   -.45,1.22,2.45,  .82,.42,-.65,  3.0,.2],
  [25.3, -.52,1.32,2.65,  .80,.42,-.60,  3.2,.2],
];
// Seconds of the shot, and how far the ripples have grown, from 0 to 1.
const growth = [[0,0], [1.6,.02], [4.5,.17], [8.2,.43], [13,.78], [18,.97], [25.3,1]];

export async function createTide({ renderer, rest = rests(), fineness:first = 2 } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 16/9, .02, 160);
  const sea = underWater(scene, { density:.040, surface:6 });
  const { sun } = scene.userData;
  sun.position.copy(toSun).multiplyScalar(20);
  scene.userData.look = { exposure:.74, reach:.3, haze:.59, clarity:.94, vibrance:.27 };
  const towards = new T.Vector3(), bed = await createBed(renderer, { stones:hollows, leave:first ? 0 : 1, rest });
  const slide = await createSand(scene, bed, { middle:[-.2,.7], rest });
  const drift = createDrift(scene, bed, await picture('stuff-sand-kind')), watch = createWatcher(scene), sway = await createThings(scene);
  lightWater(scene, sun, 4.5);
  // Shadows as small as a grain are not worth drawing all grains twice.
  scene.getObjectByName('rolling grains').castShadow = false;
  scene.environmentIntensity = .2;
  // Between the crests only the water itself gives light: blue from above, a little gold back from the sand.
  scene.add(new T.HemisphereLight(new T.Color(.028,.48,1.63), new T.Color(1.05,.47,.13), 1.21));
  return {
    scene, camera,
    update({ seconds, fineness = 2 }) {
      const [x, y, z, tx, ty, tz, focus, aperture] = between(path, seconds), [moment] = between(growth, seconds);
      // The afternoon goes on: the sun sinks a little, turns more golden, and all shadows grow longer.
      // The beds of sand emerge slowly through the last dim glass worlds.
      scene.userData.look.exposure = .37+.33*ease(.12,2.65,seconds);
      sea(seconds, { hour:.713 + .039*ease(0, 25, seconds), light:1.58, lagoon:.48 });
      const skim = handAt(seconds);
      bed.show(moment*bed.last, towards.copy(sun.position).sub(sun.target.position).normalize(), fineness, skim);
      slide(swingAt(seconds), fineness);
      drift(seconds, fineness, skim);
      sway(seconds);
      watch(seconds, fineness);
      view(camera, [x,y,z], [tx,ty,tz]);
      Object.assign(camera.userData, { focus, aperture });
    },
    dispose:bed.dispose,
  };
}
