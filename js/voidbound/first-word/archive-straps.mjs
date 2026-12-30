import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { swimmingSince } from './glass-scenes.mjs';
import { cross, long as far, mixed, plus, scaled, unit } from './glass-vectors.mjs';

// The loose ends of two straps, at the belt and at the pack of each of the two. The gas in the archive does not move, and such an end is light and soft: it leaves its buckle along the body, and then bends to where its owner has come from.

const links = 16, wide = .010, thick = .0014, hook = .010;
/** Where they hang: the bone of the hips or of the chest, the place on it to the right, up and ahead, the way in which the buckle lets them go there, and how long they are. */
const straps = [{ name:'strapBelt', bone:0, at:[-.128, .055, .070], leaves:[-.35, -.90, .25], long:.21 }, { name:'strapPack', bone:1, at:[-.095, .062, -.262], leaves:[-.20, -.55, -.80], long:.18 }];
/** A place on a bone, or with IS 0 a way, for a pose, with z towards us. */
function onBone({ bones }, bone, [right, up, ahead], is = 1) {
  const b = bones.slice(12*bone, 12*bone+12), [x, y, z] = [0, 1, 2].map(i => b[i]*right+b[3+i]*up+b[6+i]*ahead+is*b[9+i]);
  return [x, y, -z];
}

/**
 * Where the places of the bones were a little while ago. POSESAT is asked only for even moments, a fifteenth of a second apart, and each is kept for a while: so while the film runs only one more is needed now and then, and any second can be
 * asked for all the same.
 */
export function createTrail(posesAt, every = 1/15, many = 14) {
  const kept = new Map();
  return {
    every, many,
    /** The poses of the last moments before a SECOND, the latest first. */
    before(second) {
      const last = Math.ceil(second/every)-1, from = swimmingSince(second);
      const all = Array.from({ length:many }, (_, i) => {
        const at = Math.max(from, (last-i)*every);
        if (!kept.has(at)) kept.set(at, posesAt(at).map(({ pose }) => pose));
        return kept.get(at);
      });
      for (const at of kept.keys()) if (at > second || at < second-2*many*every) kept.delete(at);
      return all;
    },
  };
}

/** The straps of one person. MATERIAL is for the cloth and METAL for the hooks. */
export function createStraps(cloth, metal, own) {
  const root = new T.Group(), all = straps.map((one, n) => {
    // A flat band: four corners around each link.
    const shape = new T.BufferGeometry(), places = new T.BufferAttribute(new Float32Array(3*4*(links+1)), 3).setUsage(T.DynamicDrawUsage), looks = new T.BufferAttribute(new Float32Array(3*4*(links+1)), 3).setUsage(T.DynamicDrawUsage), order = [];
    for (let i = 0; i < links; i++) for (let k = 0; k < 4; k++) { const a = 4*i+k, b = 4*i+(k+1)%4; order.push(a, b, b+4, a, b+4, a+4); }
    shape.setAttribute('position', places);
    shape.setAttribute('normal', looks);
    shape.setAttribute('uv', new T.Float32BufferAttribute(Array.from({ length:4*(links+1) }, (_, i) => [[0, 1, 1, 0][i%4], 60*one.long*Math.floor(i/4)/links]).flat(), 2));
    shape.setIndex(order);
    const band = new T.Mesh(shape, cloth), end = new T.Mesh(new T.TorusGeometry(hook, .0026, 6, 16), metal);
    band.frustumCulled = false;
    for (const mesh of [band, end]) mesh.castShadow = mesh.receiveShadow = true;
    root.add(band, end);
    return { ...one, n, band, end, places, looks };
  });
  /** The places of all links, for a buckle that has come along a WAY, the latest place first, and lets the strap go in a direction, LEAVES. */
  function lies(way, leaves, long, clock, n) {
    // Where it has come from: its beginning feels the last moments, its end those before. As its owner sinks, a strap floats a little upwards.
    const since = k => way[Math.min(way.length-1, k)], floats = [.02*Math.sin(clock*.23+2.1*n+own), .035, .02*Math.cos(clock*.19+1.3*n+own)], [first, last] = [[0, 5], [4, 12]].map(([from, to]) => unit(plus(plus(since(to), since(from), -1), floats)));
    const points = [way[0]];
    let ahead = unit(leaves);
    for (let i = 1; i <= links; i++) {
      const share = i/links, late = 3.4*share, waves = [Math.sin(clock*1.9-late+n+own), .6*Math.sin(clock*1.4-late*1.3+2*n), Math.cos(clock*1.6-late+3*n+own)];
      ahead = unit(plus(mixed(ahead, mixed(first, last, share), .15), waves, .05*share));
      points.push(plus(points.at(-1), ahead, long/links));
    }
    return points;
  }
  /** The same for a pose that says how far the end SWINGS from its rest place: the strap bends from its buckle on, more and more. */
  function hangs(pose, bone, at, leaves, long, swings) {
    const way = unit(leaves);
    return Array.from({ length:links+1 }, (_, i) => { const share = i/links; return onBone(pose, bone, at.map((v, k) => v+way[k]*long*share+swings[k]*share**1.6)); });
  }
  return {
    root,
    /** POSE is that of now, and BEFORE are those of the last moments. */
    live(pose, before, clock) {
      for (const { name, bone, at, leaves, long, n, band, end, places, looks } of all) {
        const way = [onBone(pose, bone, at)];
        for (const then of before) {
          const place = onBone(then, bone, at);
          // Whoever has been put to another place has not come from there.
          if (far(plus(place, way.at(-1), -1)) > .9) break;
          way.push(place);
        }
        const swings = pose.hangs?.[name], points = swings ? hangs(pose, bone, at, leaves, long, swings) : lies(way, onBone(pose, bone, leaves, 0), long*pose.size, clock, n);
        let side = unit(cross(unit(plus(points[1], points[0], -1)), [Math.sin(own+n), .3, Math.cos(own+n)]));
        points.forEach((point, i) => {
          const along = unit(plus(points[Math.min(links, i+1)], points[Math.max(0, i-1)], -1)), out = unit(cross(side, along));
          side = unit(cross(along, out));
          // It twists a little on its way.
          const turn = 1.1*Math.sin(i/links*2.6+clock*.6+n), across = plus(scaled(side, Math.cos(turn)), out, Math.sin(turn)), up = unit(cross(across, along));
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], k) => {
            places.setXYZ(4*i+k, ...plus(plus(point, across, x*wide), up, y*thick));
            looks.setXYZ(4*i+k, ...unit(plus(scaled(up, y), across, .35*x)));
          });
        });
        places.needsUpdate = looks.needsUpdate = true;
        const last = points.at(-1), ahead = unit(plus(last, points.at(-3), -1));
        end.position.set(...plus(last, ahead, hook));
        end.lookAt(...plus(plus(last, ahead, hook), unit(cross(ahead, side))));
      }
    },
    dispose() { for (const { band, end } of all) { band.geometry.dispose(); end.geometry.dispose(); } },
  };
}
/** What the straps are made of: woven dark cloth, and worn metal. */
export function strapMaterials() {
  const size = 32, weave = new Uint8Array(4*size*size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = 150+70*Math.sin(x/size*Math.PI*8)*Math.sin(y/size*Math.PI*8)-(x < 2 || x > size-3 ? 60 : 0); weave.set([v, v, v, 255], 4*(y*size+x)); }
  const map = new T.DataTexture(weave, size, size);
  Object.assign(map, { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, generateMipmaps:true, needsUpdate:true });
  return { cloth:new T.MeshStandardMaterial({ color:0x6b6256, map, bumpMap:map, bumpScale:.6, roughness:.92, side:T.DoubleSide }), metal:new T.MeshStandardMaterial({ color:0xa9a294, roughness:.38, metalness:.85 }), dispose() { map.dispose(); this.cloth.dispose(); this.metal.dispose(); } };
}
