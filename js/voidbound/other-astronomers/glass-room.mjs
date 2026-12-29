// The first take with the plates, aboard the ship: Sophia before the glass, the plate on the reading bench, and the way into it. It is one set for the film; inside are two, each with a lens of its own.
import { createGlassBench } from './glass-bench.mjs';
import { rehearse } from './glass-lens.mjs';
import { createSophia } from './sophia.mjs';

export async function createGlassRoom(options) {
  const [portrait, bench] = [await createSophia(options), await createGlassBench(options)];
  await rehearse(portrait, [{ name:'sophia', seconds:2, duration:4, time:9 }], options);
  await rehearse(bench, [.6, 7, 9.1, 11.3, 12.1, 13.8, 16.1].map(seconds => ({ name:'glass', seconds })), options);
  let now = portrait;
  return {
    get scene() { return now.scene; },
    inner:[portrait.scene,...portrait.inner,bench.scene,...bench.inner],
    get camera() { return now.camera; },
    update(frame) {
      now = frame.name === 'sophia' ? portrait : bench;
      now.update(frame);
    },
    dispose() { portrait.dispose(); bench.dispose(); },
  };
}
