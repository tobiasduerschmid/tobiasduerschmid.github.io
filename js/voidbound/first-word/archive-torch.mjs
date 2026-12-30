// The lamp of the two as a thing, in a hand, on a belt, or standing somewhere: tools/lamp_model.py has built it. It points along z, and its origin is the middle of its handle. There are three nets of it: 0 for near by, 1 for some steps away, 2 for far away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { mirroredByMetal } from './archive-crater.mjs';
import { madeOf } from './archive-made.mjs';
import { readNets, readSheet, readSurfaces } from './archive-net.mjs';

/** It has been built larger than it is: its head is 7 centimetres wide. */
export const lampSize = .75;
/** So many metres of the model ahead of the middle of its handle: its glass, the end of the handle, and the hinge of the bow on which it stands. And how thick the end of the handle is, how long the bow, and how thick its foot. */
const [glass, end, hinge, thick, bow, foot] = [.146, -.092, .064, .0205, .098, .0052];
/** How far its glass is ahead of the middle of its handle, in metres. */
export const glassAhead = lampSize*glass;
const looks = {
  2:{ colour:[.56, .575, .60], rough:.36, metal:1, tile:'brushed', lean:.05, tone:.18, under:.5 }, 4:{ colour:[.62, .62, .63], rough:.27, metal:1, tile:'brushed', lean:.03, under:.3 }, 5:{ colour:[.020, .020, .021], rough:.76, tile:'coat', lean:.10 },
  7:{ colour:[.80, .82, .86], rough:.2, tile:'coat' }, 9:{ colour:[.42, .090, .012], rough:.42, tile:'coat', lean:.03 }, 10:{ colour:[.026, .027, .030], rough:.36, metal:.3, tile:'coat', lean:.05, under:1 }, 11:{ colour:[.78, .80, .82], rough:.14, metal:1, tile:'coat', lean:.01 },
};
const down = new T.Vector3(0, -1, 0);
/** How high the glass of a lamp is over the ground when it stands on its bow and points up by an angle that RISES, in radians. */
export const standsHigh = rises => lampSize*(thick*Math.cos(rises)+(glass-end)*Math.sin(rises));

let made;
const load = renderer => made ??= Promise.all([readNets('first-word-archive-lamp'), readSurfaces(), readSheet('first-word-archive-lamp-wear', renderer)]);
/** What only throws a shadow. Nobody sees in a shadow how fine the net is that has thrown it. */
const unseen = new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false });
/** One lamp as { root, ready, stands(at, aim), lies(matrix), shines(much), grade(n), dispose }. */
export function createTorch({ renderer } = {}) {
  const root = new T.Group(), leg = new T.Group(), shining = new T.Color(0), light = new T.Color(.86, .94, 1), mine = [], seen = {};
  let nets, now = 0;
  root.add(leg);
  leg.position.z = hinge;
  // Folded it lies before the head.
  leg.rotation.x = Math.PI/2;
  const shapeOf = name => nets[now ? `${name} ${now}` : name];
  async function build() {
    const [own, surfaces, sheet] = await load(renderer), material = madeOf({ looks, sheet, surfaces, shines:7, around:mirroredByMetal(), uniforms:{ shining:{ value:shining } } });
    nets = own;
    for (const [name, on] of [['lamp', root], ['bow', leg]]) {
      seen[name] = Object.assign(new T.Mesh(shapeOf(name), material), { receiveShadow:true });
      on.add(seen[name], Object.assign(new T.Mesh(nets[name+' 2'], unseen), { castShadow:true }));
    }
    mine.push(material);
  }
  return {
    root, ready:build(),
    /** Stands on the ground, the end of its handle and its bow on it. AT is the place of its glass, of which only the way over the ground counts, and AIM where it points; both in three.js. */
    stands(at, aim) {
      const rises = Math.asin(aim.y), side = new T.Vector3().crossVectors(down, aim).normalize().negate(), up = new T.Vector3().crossVectors(aim, side);
      root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, up, aim));
      root.scale.setScalar(lampSize);
      root.position.set(at.x, standsHigh(rises), at.z).addScaledVector(aim, -glassAhead);
      const high = thick*Math.cos(rises)+(hinge-end)*Math.sin(rises)-foot, leans = Math.acos(Math.min(1, high/bow));
      // The bow points along its y. It goes down and a little ahead, so that the lamp cannot fall on its face.
      leg.rotation.x = Math.PI-rises-leans;
    },
    /** Lies where a MATRIX says. The size of the lamp has to be in it, see lampSize. */
    lies(matrix) { matrix.decompose(root.position, root.quaternion, root.scale); },
    shines(much) { shining.copy(light).multiplyScalar(much); },
    /** Shows the net for so near: 0 up to about two metres, 1 up to about eight, 2 beyond. */
    grade(n) {
      now = n;
      for (const [name, mesh] of Object.entries(seen)) mesh.geometry = shapeOf(name);
    },
    dispose() { for (const one of mine) one.dispose(); },
  };
}
