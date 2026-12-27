import { timeline } from './times.mjs';
// "Their ships were filled with water, and so were their suits", and what they built with them. Three pictures on the blows of the music:
//   until beat2   one of us and one of them, each in its own element, on the two sides of a girder before the bare star (building-together.mjs)
//   beat2         the builders at work: metal closes on a lattice (building-work.mjs)
//   beat3         the mirrors of a frame are drawn tight and catch the star, and a wave of gold runs towards us until it fills the picture
// The star and the shell are those of star.mjs, half built, seen from three places.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { gentle } from '../gentle-light.mjs';
import { starScene } from './building-light.mjs';
import { risingShell } from './building-shell.mjs';
import { goldenMirror } from './building-things.mjs';
import { createTogether } from './building-together.mjs';
import { createWork } from './building-work.mjs';
import { alongPath } from './cosmos-path.mjs';
import { ease } from './sea.mjs';
import { vector } from './set.mjs';

const usual = { beat1:3.37, beat2:6.02, beat3:8.67, swell:10.64 };
/** So many seconds after the beginning of her line she says "They grew up in water". */
const theySaid = 5.3;

/** The moment of the film at which "We grew up with air around us" begins. */
async function sentence() {
  const { lines } = timeline;
  return lines.find(({ words }) => words.startsWith('We grew up with air around us'))?.at;
}

/** The three axes of a camera at EYE that looks at TARGET, leaning by LEAN. */
function axesAt(eye, target, lean) {
  const ahead = vector(...target).sub(vector(...eye)).normalize(), right = ahead.clone().cross(vector(0,1,0)).normalize().applyAxisAngle(ahead, lean);
  return [right, right.clone().cross(ahead), ahead];
}

// Low over a frame beside the star. The camera goes towards it while the mirrors come towards the camera.
const filling = [
  [0, [.35,.72,.84], [.085,.575,.715], .06],
  [1, [.30,.685,.80], [.050,.565,.715], .0],
];
const focal = 930;

export async function createBuilding({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 14000), said = await sentence(), shell = await risingShell({ renderer });
  const light = starScene(scene, renderer), own = { scene, renderer, light, shell }, gold = goldenMirror();
  scene.add(shell.sheet, gold.mesh);
  const together = await createTogether(own), work = await createWork(own);

  function drawFrames(seconds, part, fineness) {
    const [eye, target, lean] = alongPath(filling, .5*part + .5*ease(0, 1, part)), axes = axesAt(eye, target, lean), calm = gentle();
    shell.paint(30 + seconds, {
      eye, look:axes.map(axis => axis.toArray()), focal, built:[-.9045,.3015,.3015,.95], later:[.02,.06], filled:[-1,.10], fill:[-.906,0,.423,.02 + .52*ease(-.25, .95, part)],
      detail:[.4, .7, 1][fineness], vague:true, halo:0, vignette:.2, starGain:calm ? .6 : .85, flash:calm ? .35 : 1,
    });
    gold.state.seconds.value = seconds;
    gold.state.drawn.value = ease(.62, 1.04, part);
  }

  function update({ seconds, duration, from = 0, cues, fineness = 2 }) {
    // What one sees through the water of a suit is drawn beforehand. A small computer does that coarsely.
    renderer.transmissionResolutionScale = [.5, .5, .75][fineness];
    light.draw(fineness, seconds);
    const at = Object.fromEntries(Object.entries(usual).map(([name, moment]) => [name, cues?.[name] === undefined ? moment : cues[name] - from])), last = Math.min(at.swell, duration);
    const now = seconds < at.beat2 ? together : seconds < at.beat3 ? work : undefined;
    for (const { root } of [together, work]) root.visible = root === now?.root;
    gold.mesh.visible = !now;
    Object.assign(scene.userData.look, now ? { bloom:.5, shade:.6 } : { bloom:0, shade:0 });
    camera.userData.aperture = 0;
    if (now === together) together.draw(camera, seconds, seconds/at.beat2, said ? said + theySaid - from : at.beat1 - .7, fineness);
    else if (now === work) work.draw(camera, seconds, (seconds - at.beat2)/(at.beat3 - at.beat2), fineness);
    else drawFrames(seconds, (seconds - at.beat3)/(last - at.beat3), fineness);
  }
  return { scene, camera, update, share:.85, dispose() { together.dispose(); shell.dispose(); } };
}
