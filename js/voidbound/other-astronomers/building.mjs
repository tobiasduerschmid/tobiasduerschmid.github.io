import { timeline } from './times.mjs';
// "Their ships were filled with water, and so were their suits", and what they built with them. Three pictures on the blows of the music:
//   until beat2   one of us and one of them, each in its own element, on the two sides of a girder before the bare star (building-together.mjs)
//   beat2         the builders at work: metal closes on a lattice (building-work.mjs)
//   beat3         a matched pair of machines feed out trusses from a hub
//   swell         the carriages pass mid-span, then the mirrors turn into the light
// The star and the shell are those of star.mjs, half built, seen from three places.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { starScene } from './building-light.mjs';
import { risingShell } from './building-shell.mjs';
import { createSpan } from './building-span.mjs';
import { createTogether } from './building-together.mjs';
import { createWork } from './building-work.mjs';
const usual = { beat1:3.37, beat2:6.02, beat3:8.67, swell:10.64 };
/** So many seconds after the beginning of her line she says "They grew up in water". */
const theySaid = 5.3;

/** The moment of the film at which "We grew up with air around us" begins. */
async function sentence() {
  const { lines } = timeline;
  return lines.find(({ words }) => words.startsWith('We grew up with air around us'))?.at;
}

export async function createBuilding({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 14000), said = await sentence(), shell = await risingShell({ renderer });
  const light = starScene(scene, renderer), own = { scene, renderer, light, shell };
  scene.add(shell.sheet);
  const together = await createTogether(own), work = await createWork(own), span = await createSpan(own);

  // Scope the water pass to this scene. The same renderer draws the adjoining shots.
  let scale = 1, previous;
  scene.onBeforeRender = card => {
    previous = card.transmissionResolutionScale;
    card.transmissionResolutionScale = scale;
  };
  scene.onAfterRender = card => { card.transmissionResolutionScale = previous; };

  function update({ seconds, duration, from = 0, cues, fineness = 2 }) {
    scale = opticsSize([.5, .5, .75][fineness], 1);
    light.draw(fineness, seconds);
    const at = Object.fromEntries(Object.entries(usual).map(([name, moment]) => [name, cues?.[name] === undefined ? moment : cues[name] - from]));
    const now = seconds < at.beat2 ? together : seconds < at.beat3 ? work : span;
    for (const { root } of [together, work, span]) root.visible = root === now.root;
    Object.assign(scene.userData.look, { bloom:now === work ? .74 : .5, shade:.6 });
    camera.userData.aperture = 0;
    if (now === together) together.draw(camera, seconds, seconds/at.beat2, said ? said + theySaid - from : at.beat1 - .7, fineness);
    else if (now === work) work.draw(camera, seconds, (seconds - at.beat2)/(at.beat3 - at.beat2), fineness);
    else {
      // Spend the extra time on the moving crossheads. Keep the lens
      // moving through the swell, all the way to the narration cut.
      const length = duration - at.beat3;
      span.draw(camera, seconds, (seconds - at.beat3)/length, fineness, (at.swell - at.beat3)/length);
    }
  }
  return { scene, camera, update, share:.85, dispose() { together.dispose(); shell.dispose(); } };
}
