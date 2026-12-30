// Softer hands for the builders: still two thumbs and four fingers, on the same bones, but round and a little plump, without the bony knuckles and the pointed tips.
// The length of every finger, its joints and most of its inner side stay where they were, because lamps, panes and other hands were fitted to them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const FIRST = 7, SIDE = 25, SHOWN = .75;      // the first finger bone of a side, the bones of a side, and how much of the inner side stays as it was
const { min, max } = Math, soft = (a, b, x) => { const t = min(1, max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
/** Radius of a finger at the share S of its length: full at the root, slender in the middle, a round pad at the end. */
const plump = s => .0205 - .0050*soft(0, .55, s) + .0012*soft(.62, .86, s);

/** The six fingers of the right hand as chains of points, with the way out of the back of the hand for each link. */
function fingersOf(bones) {
  return Array.from({ length:6 }, (_, i) => {
    const links = [0, 1, 2].map(j => { const { at, axes, long } = bones[3 + 3*i + j]; return { at:new T.Vector3(...at), back:new T.Vector3(...axes[1]), along:new T.Vector3(...axes[2]), long }; });
    return { links, whole:links.reduce((sum, { long }) => sum + long, 0) };
  });
}

/** A copy of the body SHAPE whose fingers are softer by AMOUNT (0 to 1). BONES: those of the model, see builder-arms.mjs. */
export function softHands(shape, bones, amount) {
  const { position, normal, bones:of, held } = shape.attributes, fingers = fingersOf(bones), out = shape.clone();
  // A clone shares nothing; positions and normals become plain numbers, so that both can be written.
  const places = new Float32Array(3*position.count), ways = new Float32Array(3*position.count), p = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3(), foot = new T.Vector3(), radial = new T.Vector3();
  for (let v = 0; v < position.count; v++) {
    p.fromBufferAttribute(position, v); n.fromBufferAttribute(normal, v).normalize();
    let share = 0, finger = -1;
    for (let k = 0; k < 4; k++) {
      const bone = Math.round(of.getComponent(v, k)*255) % SIDE, weight = held.getComponent(v, k);
      if (bone >= FIRST && weight > 0) { share += weight; finger = Math.floor((bone - FIRST)/3); }
    }
    if (share > .02) {
      const mirror = p.x < 0 ? -1 : 1, { links, whole } = fingers[finger];
      p.x *= mirror; n.x *= mirror;
      let nearest = 1, before = 0, s = 0, link;
      for (const one of links) {
        const l = min(one.long, max(0, q.copy(p).sub(one.at).dot(one.along))), gap = q.copy(one.at).addScaledVector(one.along, l).distanceTo(p);
        if (gap < nearest) { nearest = gap; s = before + l; link = one; foot.copy(q); }
        before += one.long;
      }
      // The end of a finger is half a ball that reaches as far as the old tip did.
      const last = links[2], ball = plump(1), over = s - (whole - ball);
      if (over > 0) foot.copy(last.at).addScaledVector(last.along, last.long - ball);
      const thickness = plump(s/whole);
      radial.copy(p).sub(foot);
      const old = max(radial.length(), 1e-5);
      radial.divideScalar(old);
      const inner = 1 - SHOWN*soft(.1, -.6, radial.dot(link.back)), web = soft(1.02, 1.32, old/thickness), k = amount*share*inner*(1 - web)*soft(.075, .145, s);      // the skin between two fingers belongs to neither
      p.addScaledVector(radial, (thickness - old)*k);
      n.lerp(radial, .8*k).normalize();
      p.x *= mirror; n.x *= mirror;
    }
    places.set([p.x, p.y, p.z], 3*v); ways.set([n.x, n.y, n.z], 3*v);
  }
  out.setAttribute('position', new T.BufferAttribute(places, 3));
  out.setAttribute('normal', new T.BufferAttribute(ways, 3));
  return out;
}
