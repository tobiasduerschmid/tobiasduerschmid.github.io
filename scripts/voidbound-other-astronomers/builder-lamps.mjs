// Where the lamps sit in the skin of the builders: node scripts/voidbound-other-astronomers/builder-lamps.mjs
// Writes models/builder-lamps.bin. The search over the skin comes from clip 5 (js/pair-lamps.mjs there). It takes seconds, so the film reads what it found.
// Four patterns for grown ones and four for children, one after the other. A lamp is twelve numbers, in the order of FIELDS in js/voidbound/other-astronomers/builder-lamps.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import * as T from '../../js/vendor/three/0.185.1/three.module.min.js';

const models = new URL('../../assets/voidbound/other-astronomers/models/', import.meta.url), arrays = { float32:Float32Array, int8:Int8Array, uint8:Uint8Array, uint16:Uint16Array, uint32:Uint32Array };
/** The bodies before they got their heads: a lamp never sits on an eyeball or an ear. */
async function read(name) {
  const about = JSON.parse(await readFile(new URL(name + '.json', models))), { buffer, byteOffset } = await readFile(new URL(name + '.bin', models)), shapes = {};
  const part = ({ type, offset, count, size = 1 }) => new arrays[type](buffer.slice(byteOffset + offset, byteOffset + offset + count*size*arrays[type].BYTES_PER_ELEMENT));
  for (const { name:title, attributes, index } of about.meshes) {
    const shape = shapes[title] = new T.BufferGeometry();
    for (const [key, one] of Object.entries(attributes)) shape.setAttribute(key, new T.BufferAttribute(part(one), one.size, one.type !== 'float32'));
    shape.setIndex(new T.BufferAttribute(part(index), 1));
  }
  return shapes;
}
const { near1, near2:body } = await read('builder');
const { sin, cos, min, max, floor, exp, hypot } = Math;
const soft = (a, b, x) => { const t = min(1, max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
function lots(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }

/** How crowded the lamps are at a place on the back of the resting body. */
function crowd(x, z, drift) {
  const s = Math.abs(x), trunk = exp(-((s/(.105 + .02*sin(5*z)))**2))*soft(-1.08, -.92, z)*(1 - .75*soft(.7, 1.5, z)), shoulder = .50*exp(-(((s - .20)/.13)**2) - ((z + .12)/.42)**2), wing = .17*soft(.16, .30, s)*(1 - soft(.55, .92, s));
  return (trunk + shoulder + wing)*(.45 + .55*sin(7.3*x + 3.1*z + drift)*sin(5.7*z - 4.1*x + 2*drift) + .35);
}

/** Places on the skin of the back, in the axes of the resting body, with the way out of the skin. */
function places({ seed, many, gap, thin }) {
  const random = lots(seed), drift = 6.28*random(), p = body.attributes.position, n = body.attributes.normal, index = body.index.array, bones = body.attributes.bones, held = body.attributes.held, share = [], corner = [0, 1, 2].map(() => new T.Vector3()), up = [0, 1, 2].map(() => new T.Vector3());
  let sum = 0;
  for (let t = 0; t < index.length; t += 3) {
    let own = 0, high = 0;
    for (let k = 0; k < 3; k++) { const i = index[t + k]; corner[k].fromBufferAttribute(p, i); high += n.getY(i)/3; if (bones.getX(i) > .001 || held.getX(i) < .99) own = 1; }
    const area = own || high < .30 ? 0 : .5*corner[1].clone().sub(corner[0]).cross(corner[2].clone().sub(corner[0])).length(), x = (corner[0].x + corner[1].x + corner[2].x)/3, z = (corner[0].z + corner[1].z + corner[2].z)/3;
    share.push(sum += area*max(0, thin ? exp(-((x/.055)**2))*soft(-1.0, -.8, z)*(1 - soft(.9, 2.2, z)) + .10*crowd(x, z, drift) : crowd(x, z, drift)));
  }
  const cells = new Map(), key = (x, z) => floor(x/gap)*4096 + floor(z/gap), found = [];
  for (let tries = 0; tries < 30*many && found.length < many; tries++) {
    const at = random()*sum; let low = 0, high = share.length - 1;
    while (low < high) { const middle = low + high >> 1; if (share[middle] < at) low = middle + 1; else high = middle; }
    let a = random(), b = random(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    for (let k = 0; k < 3; k++) { corner[k].fromBufferAttribute(p, index[3*low + k]); up[k].fromBufferAttribute(n, index[3*low + k]); }
    const place = corner[0].clone().multiplyScalar(1 - a - b).addScaledVector(corner[1], a).addScaledVector(corner[2], b), out = up[0].clone().multiplyScalar(1 - a - b).addScaledVector(up[1], a).addScaledVector(up[2], b).normalize();
    let free = true;
    for (let i = -1; i <= 1 && free; i++) for (let j = -1; j <= 1 && free; j++) free = !(cells.get(key(place.x + i*gap, place.z + j*gap)) ?? []).some(q => hypot(q.x - place.x, q.z - place.z) < gap*(.4 + .9*q.wide));
    if (!free) continue;
    const wide = random()**(thin ? 1 : 3.2), one = { x:place.x, y:place.y, z:place.z, out, wide, lot:random(), beat:random(), hue:random() };
    cells.set(key(one.x, one.z), [...cells.get(key(one.x, one.z)) ?? [], one]);
    found.push(one);
  }
  return found;
}

/** Highest point of a body at a place seen from above, or undefined beside it. Only what looks up counts. */
function above({ attributes:{ position:p, normal:n }, index:{ array:index } }) {
  const cell = .02, cells = new Map(), key = (i, j) => i*4096 + j, at = v => floor(v/cell);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if (n.getY(a) + n.getY(b) + n.getY(c) <= 0) continue;
    const xs = [p.getX(a), p.getX(b), p.getX(c)], zs = [p.getZ(a), p.getZ(b), p.getZ(c)];
    for (let i = at(min(...xs)); i <= at(max(...xs)); i++) for (let j = at(min(...zs)); j <= at(max(...zs)); j++) { const list = cells.get(key(i, j)); if (list) list.push(t); else cells.set(key(i, j), [t]); }
  }
  return (x, z) => {
    let high;
    for (const t of cells.get(key(at(x), at(z))) ?? []) {
      const a = index[t], b = index[t + 1], c = index[t + 2], ax = p.getX(a), az = p.getZ(a), bx = p.getX(b) - ax, bz = p.getZ(b) - az, cx = p.getX(c) - ax, cz = p.getZ(c) - az, area = bx*cz - cx*bz;
      const v = ((x - ax)*cz - cx*(z - az))/area, w = (bx*(z - az) - (x - ax)*bz)/area;
      if (v < -1e-4 || w < -1e-4 || v + w > 1.0001 || !area) continue;
      const y = p.getY(a) + v*(p.getY(b) - p.getY(a)) + w*(p.getY(c) - p.getY(a));
      if (high === undefined || y > high) high = y;
    }
    return high;
  };
}
const skins = new Map(), from = shape => skins.get(shape) ?? skins.set(shape, above(shape)).get(shape);
const LEAST = .0007, MOST = .064, STEPS = 28, INSIDE = .025, HEAD = -.64;      // the smallest dust, and the farthest that a light reaches. Before HEAD the skin lies on the round head of builder-face-form.mjs, which has no edge
/** Radius of the largest flat round piece that lies on the resting back at this place, on every one of the BODIES. The skin may fall away under it by a sixth of the way, not more: a rim is round, and a flat piece on it would stand off.
 *  Without OUT, the way out of the skin, it is a light that is painted on: that one cannot stand off and has only to stay inside the outline. */
function room({ x, z, out }, bodies = out ? [body, near1] : [body]) {
  if (z < HEAD) return MOST;
  // Well inside the outline the skin has rays and folds, but no edge.
  if (out) { const inside = room({ x, z }, bodies); if (inside > INSIDE) return inside; }
  const way = out ?? new T.Vector3(0, 1, 0), u = new T.Vector3(1, 0, 0).addScaledVector(way, -way.x).normalize(), v = u.clone().cross(way);
  let wide = MOST;
  for (const shape of bodies) for (let k = 0; k < 12; k++) {
    const height = from(shape), y = height(x, z);       // on a coarser body the same place lies a few millimetres higher or lower
    if (y === undefined) return 0;
    const a = k*Math.PI/6, dx = cos(a)*u.x + sin(a)*v.x, dy = cos(a)*u.y + sin(a)*v.y, dz = cos(a)*u.z + sin(a)*v.z;
    for (let i = 0; i <= STEPS; i++) {
      const r = LEAST*(MOST/LEAST)**(i/STEPS);
      if (r > wide) break;
      const falls = r => { const skin = height(x + r*dx, z + r*dz); return skin === undefined ? Infinity : out ? (y + r*dy - skin)*out.y : 0; };
      // Behind a groove the skin comes back, behind an edge it does not.
      if (falls(r) === Infinity || min(falls(r), falls(r + .004)) > .16*r + .0013) { wide = i ? r*(LEAST/MOST)**(1/STEPS) : 0; break; }
    }
  }
  return wide;
}
/** Large and small lamps and dust of one pattern. Several builders may share a pattern: each lights others of its lamps. */
function pattern(seed, young) {
  return [
    ...places({ seed:9001 + 7*seed, many:young ? 170 : 300, gap:.026 }).map(one => ({ ...one, size:(young ? 1.35 : 1)*(.0028 + .0062*one.wide), strong:.55 + 1.1*one.wide })),
    ...places({ seed:5003 + 7*seed, many:young ? 300 : 620, gap:.0075, thin:true }).map(one => ({ ...one, size:.0011 + .0010*one.wide, strong:.5 })),
  ].map(one => ({ ...one, room:room(one) })).filter(one => one.room > 0);
}


const FIELDS = ['x', 'y', 'z', 'outX', 'outY', 'outZ', 'size', 'strong', 'lot', 'beat', 'hue', 'room'], counts = [], numbers = [];
for (const young of [0, 1]) for (let seed = 0; seed < 4; seed++) {
  const lamps = pattern(seed, young);
  counts.push(lamps.length);
  for (const { out, ...one } of lamps) numbers.push(...FIELDS.map(field => ({ ...one, outX:out.x, outY:out.y, outZ:out.z })[field]));
}
await writeFile(new URL('builder-lamps.bin', models), Buffer.concat([Buffer.from(Uint32Array.from(counts).buffer), Buffer.from(Float32Array.from(numbers).buffer)]));
console.log('Lamps in each pattern:', counts.join(' '));
