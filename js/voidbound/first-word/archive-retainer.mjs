// The crosspiece that draws the two retaining straps over a full
// carrier. Model the hard edges, finger pad and inset studs together
// so every part casts the same moving shadow.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bridgeOn } from './glass-retainer.mjs';
import { stackOf } from './glass-way-up.mjs';
import { there } from './archive-staging.mjs';

function crosspiece() {
  const positions = [], normals = [], colours = [], triangles = [];
  const point = new T.Vector3(), base = new T.Vector3(), normal = new T.Vector3();
  const alloy = 0xa6b1b6, black = 0x222831, grip = 0x46474a, gold = 0xffab48;
  // Millimetres about the middle of the slide. On each face keep the
  // centre flat and roll the last two segments around the edge.
  function bevel(colour, centre, size, radius) {
    const half = size.map(d => .5*d-radius), rgb = new T.Color(colour);
    const block = new T.BoxGeometry(2, 2, 2, 5, 5, 5), vertices = block.attributes.position;
    const first = positions.length/3;
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i);
      for (let k = 0; k < 3; k++) {
        const v = point.getComponent(k);
        base.setComponent(k, Math.sign(v)*half[k]);
        normal.setComponent(k, Math.round(2.5*v-.5*Math.sign(v)));
      }
      normal.normalize();
      point.fromArray(centre).add(base).addScaledVector(normal, radius).multiplyScalar(.001);
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      colours.push(rgb.r, rgb.g, rgb.b);
    }
    for (const n of block.index.array) triangles.push(first+n);
    block.dispose();
  }
  bevel(black, [0, 0, 0], [218, 10, 18], 2.1);
  bevel(alloy, [-31, 4, 0], [150, 4, 15], 1.2);
  bevel(black, [-21, 6, 0], [73, 1, 8], .4);
  for (const x of [-75, 75]) {
    bevel(grip, [x, -4, 0], [32, 9, 18], 1.8);
    bevel(black, [x, 3, 0], [27, 8, 20], 2);
  }
  for (const x of [-83, -67]) {
    bevel(alloy, [x, 7, 0], [6, 2, 6], .95);
    bevel(black, [x, 8, 0], [3, .4, .8], .19);
  }
  bevel(black, [74, 12, 0], [84, 19, 34], 3);
  for (let z = -12; z <= 12; z += 4) bevel(grip, [74, 21.8, z], [78, 2.4, 3], 1.1);
  bevel(gold, [39, 22, 0], [5, 2.6, 29], 1.1);
  for (const x of [-101, -95]) bevel(gold, [x, 6, 0], [3, 1, 13], .49);

  const geometry = new T.BufferGeometry();
  geometry.setIndex(triangles);
  for (const [key, values] of Object.entries({ position:positions, normal:normals, color:colours })) {
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, 3));
  }
  return geometry;
}

export function createRetainer() {
  const root = new T.Mesh(crosspiece(), new T.MeshStandardMaterial({
    vertexColors:true, roughness:.53, metalness:.32,
  }));
  root.castShadow = root.receiveShadow = true;
  root.matrixAutoUpdate = false;
  return {
    root,
    live(pose) {
      root.visible = Boolean(pose.frame);
      if (!root.visible) return;
      const { axes:[right, up, forward], at } = bridgeOn(stackOf(pose), pose.retainer);
      root.matrix.makeBasis(there(right), there(up), there(forward).negate()).setPosition(there(at));
      root.matrixWorldNeedsUpdate = true;
    },
    dispose() {
      root.geometry.dispose();
      root.material.dispose();
    },
  };
}
