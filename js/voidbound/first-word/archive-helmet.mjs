import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { loadHelmet } from './archive-helmet-model.mjs';
import { dazzledAt } from './archive-dazzled.mjs';
import { ringLampsAt } from './archive-face-light.mjs';
import { createHelmetLook } from './archive-helmet-look.mjs';
import { begins, scenes, when } from './glass-scenes.mjs';
import { readStuff } from './archive-stuff.mjs';
import { thrownBackAt } from './archive-thrown-back.mjs';
import { film } from '../other-astronomers/light-fineness.mjs';

// The two helmets on the stage: a hard white shell with a frame for the visor that is screwed on and swung round two hinges at the ears, a sun shield of gold pushed up under its hood, latches, a bar of lamps on each temple, a small camera, a valve, and inside cushions, a duct for the air, two microphones and the
// rubber that closes the neck. The glass, and whoever looks out of it, is in archive-face-layers.mjs. A helmet stands on the ring of the suit and turns with the head.

/** As long as a metre of a helmet has fewer pixels than this in the picture, nobody sees that it has fewer triangles: the middle net, and the coarse one. */
const enoughFor = [1100, 330];
/** How much of the night one sees in the hall that they mirror. Before the light has come nobody has seen it, and they must not give it away. */
const nightInHall = (after, gold) => after < scenes.light ? .05 : .6*(1-.5*gold);
/** Dust of the moon lies on them until the gas of the lock takes it away, and again after they have come up. */
const dustAt = after => after < scenes.lock ? 1 : after < scenes.dark ? 1-.75*Math.min(1, Math.max(0, (after-scenes.lock-.6)/5)) : after < when.home ? .25 : .6;

/** Sends all SHAPES to the graphics card before the film runs, each drawn once where nobody sees it. Otherwise the first picture that needs another grade would have to wait for some megabytes. */
function sendAhead(renderer, shapes, material) {
  const target = new T.WebGLRenderTarget(4, 4), all = new T.Scene(), eye = new T.OrthographicCamera(), before = renderer.getRenderTarget();
  for (const shape of shapes) all.add(Object.assign(new T.Mesh(shape, material), { frustumCulled:false }));
  renderer.setRenderTarget(target);
  renderer.render(all, eye);
  renderer.setRenderTarget(before);
  target.dispose();
}
/** Loads them: { root, live(nth, stands, { seconds, gold, inside, place, pixels }), dispose }. STANDS is the matrix of a neck, see `neckOf` in archive-face.mjs, and PIXELS how many of them a metre of this helmet has in the picture. */
export async function createHelmets(kit, around) {
  const [model, stuff] = await Promise.all([loadHelmet(kit, film.fineness), readStuff(kit.renderer)]), root = new T.Group(), onlyShade = new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false }), best = film.fineness;
  sendAhead(kit.renderer, model.shapes, onlyShade);
  const both = [0, 1].map(whose => {
    const look = createHelmetLook(model, around, stuff, whose), mesh = new T.Mesh(model.shapes[0], look.material), shade = new T.Mesh(model.shapes[1], onlyShade);
    Object.assign(mesh, { receiveShadow:true, matrixAutoUpdate:false, name:`helmet ${whose}` });
    Object.assign(shade, { castShadow:true, matrix:mesh.matrix, matrixAutoUpdate:false, name:`shadow of helmet ${whose}` });
    root.add(mesh, shade);
    return { look, mesh, shade };
  });
  return {
    root,
    live(nth, stands, { seconds, gold, inside, place, pixels }) {
      const { look, mesh, shade } = both[nth], outside = place === 'ground' || place === 'case';
      // The lining and inner glass fill her periphery in first person.
      // The same shell still casts its shadow on her suit.
      mesh.visible = !inside;
      mesh.matrix.copy(stands);
      mesh.matrixWorldNeedsUpdate = shade.matrixWorldNeedsUpdate = true;
      const grade = Math.max(2-best, enoughFor.filter(many => pixels < many).length);
      mesh.geometry = model.shapes[grade];
      // In a shadow nobody sees its screws.
      shade.geometry = model.shapes[Math.min(2, grade+1)];
      look.lit({ gold, night:nightInHall(seconds, gold), outside:+outside, thrownBack:thrownBackAt(seconds, place), dusty:dustAt(seconds), rings:ringLampsAt(begins+seconds, gold), dazzled:place === 'hall' ? dazzledAt(seconds) : 0 });
    },
    dispose() { for (const { look } of both) look.dispose(); onlyShade.dispose(); model.dispose(); },
  };
}
