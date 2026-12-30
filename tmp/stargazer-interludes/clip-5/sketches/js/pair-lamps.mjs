// The lamps on the backs of the builders: a piece of starry sky. A few large ones, many small ones, most of them at rest, and along the spine a band of dust like a milky way. Never rows.
// Each is a clear lens in a dark cup that lies in the skin. It is drawn as a small round piece of the skin's own surface, so it is sharp from close by, follows every stroke, and stays a spark from afar.
// It never reaches over the edge of a wing: room() measures on the resting body how much skin there is round each lamp, and the shader stretches that with the skin. A lamp at the rim is smaller, and where nothing would fit there is none.
// What the lamps throw on the skin round them is painted once into a picture (halo), which js/pair-skin.mjs lays on the back.
//
//   const lamps = createLamps({ number, young, moving, wake, count });      MOVING: the uniforms that move the skin
//   lamps.glow({ strength, screen });                                       SCREEN: height of the picture in pixels
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { ROUND, swimming } from './pair-stroke.mjs';

const { near0, near1, near2:body } = await model('builder'), { sin, cos, min, max, floor, exp, hypot } = Math;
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
const LEAST = .0007, MOST = .064, STEPS = 28, INSIDE = .025, HEAD = -.64;      // the smallest dust, and the farthest that a light reaches. Before HEAD the skin lies on the round head of js/pair-face-form.mjs, which has no edge
/** Radius of the largest flat round piece that lies on the resting back at this place, on every one of the BODIES. The skin may fall away under it by a sixth of the way, not more: a rim is round, and a flat piece on it would stand off.
 *  Without OUT, the way out of the skin, it is a light that is painted on: that one cannot stand off and has only to stay inside the outline. */
export function room({ x, z, out }, bodies = out ? [body, near1] : [body]) {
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
const known = new Map();
/** Large and small lamps and dust of one pattern. Several builders may share a pattern: each lights others of its lamps. SCHOOL: drawn on the coarsest body, too, whose outline is simpler. */
function pattern(seed, young, school = false) {
  const name = [seed, young, school].join(' ');
  if (!known.has(name)) known.set(name, [
    ...places({ seed:9001 + 7*seed, many:young ? 170 : 300, gap:.026 }).map(one => ({ ...one, size:(young ? 1.35 : 1)*(.0028 + .0062*one.wide), strong:.55 + 1.1*one.wide })),
    ...places({ seed:5003 + 7*seed, many:young ? 300 : 620, gap:.0075, thin:true }).map(one => ({ ...one, size:.0011 + .0010*one.wide, strong:.5 })),
  ].map(one => ({ ...one, room:room(one, school ? [body, near1, near0] : undefined) })).filter(one => one.room > 0));
  return known.get(name);
}

/** What the wave of wonder does at a place of the resting body T seconds after it began there: it opens like a fan, from the head and the front edge to the back. The same words are used for lamps and skin. */
export const wonder = /* glsl */`
  float wonderAt(vec3 rest, float t) {
    if (t < 0. || t > 6.) return 0.;
    float s = abs(rest.x), wing = smoothstep(.12, .30, s)*step(rest.z, .95), a = -.713 + 1.581*pow(min(s, 1.), 1.45), b = .713 + .155*s - .4185*sin(3.14159*min(s, 1.));
    float late = mix(.50*(rest.z + 1.02), .35 + .95*clamp((rest.z - a)/max(b - a, .03), 0., 1.) + .55*s, wing);
    float q = t - late;
    return smoothstep(0., .30, q)*(1. - smoothstep(.34, 1.35, q)) + .34*smoothstep(1.35, 1.6, q)*(1. - smoothstep(1.65, 2.6, q));
  }
`;

/** Where a lamp of the resting skin is now, for every kind of lamp: it goes exactly where the skin goes, by put() of js/pair-stroke.mjs. ROOM is what room() found round it. */
export const seated = /* glsl */`
  struct Seat { vec3 at, up, across, along; float free, hidden; };       // free: so much skin is round it now; hidden: 1 where an eye opens and there is no skin to sit on
  Seat seatOf(vec3 rest, vec3 straight, float room) {
    vec3 u = normalize(cross(straight, abs(straight.y) < .8 ? vec3(0,1,0) : vec3(1,0,0))), v = cross(straight, u), at[3];
    float near = min(.01, room);      // beside the edge there is no skin that could say which way it faces
    Seat seat;
    for (int i = 0; i < 3; i++) { at[i] = put(rest + (i == 0 ? vec3(0.) : near*(i == 1 ? u : v))); if (i == 0) seat.hidden = byTheEye(rest); }
    seat.at = at[0];
    vec3 du = (at[1] - at[0])/near, dv = (at[2] - at[0])/near;
    seat.up = cross(du, dv);
    // The skin round it stretches and shrinks with the form of its owner and with every stroke. What counts is the direction in which it is shortest.
    float a = dot(du, du), b = dot(dv, dv), c = dot(du, dv);
    seat.free = room*sqrt(max(.5*(a + b - sqrt((a - b)*(a - b) + 4.*c*c)), 0.));
    // A lamp stays round however the skin under it is stretched.
    seat.across = normalize(du);
    seat.along = normalize(dv - seat.across*dot(dv, seat.across));
    return seat;
  }
`;

const vertexShader = many => /* glsl */`
  ${swimming}
  ${wonder}
  ${seated}
  attribute vec4 own;       // half its width, strength, and the corner of its little square
  attribute vec4 lot;       // three lots, and how much skin there is round it on the resting body
  ${many ? 'attribute vec2 whose;' : 'uniform float wake, being;'}
  uniform float screen, strength;
  varying vec3 glow; varying vec2 on; varying float inWing, spread;
  void main(){
    ownTime = swim.x;
    mat4 at = modelMatrix;
    ${many ? 'at = at*instanceMatrix; float wake = whose.x, being = whose.y;' : ''}
    Seat seat = seatOf(position, normal, lot.w);
    vec3 up = normalize(mat3(at)*seat.up);
    vec4 seen = viewMatrix*at*vec4(seat.at, 1.);
    float far = length(seen.xyz), towards = dot(mat3(viewMatrix)*up, -seen.xyz/far), size = length(at[0].xyz);
    // Nobody shines like a row of diodes: many rest, a few are bright, and each breathes in a rhythm of its own.
    float mine = fract(lot.x + .7548*being), wakes = smoothstep(.40, .50, mine), power = .035 + wakes*(.10 + 1.9*pow(fract(lot.y + .5698*being), 5.));
    float breath = .80 + .20*sin(ownTime*(.4 + .9*lot.z) + 40.*lot.y), crest = wonderAt(position, wake);
    // Joy wakes the resting lamps too, first on the head and then down the back, and lets a pulse run; sorrow and fear dim all of them.
    float lively = clamp(faceLids.z + faceMood.z, 0., 1.), glad = 1.5*faceLids.z + .7*faceLids.y + .7*faceMood.x + .8*faceMood.z, dim = clamp(.80*faceLids.w + .65*faceMood.y, 0., .88);
    power += .32*glad*fract(lot.y*5.3 + .21*being);
    power *= (1. + glad*(.55 + .45*sin(6.4*ownTime - 7.*(position.z + 1.))*lively))*(1. - dim);
    power = power*breath + crest*(.55 + 2.2*pow(fract(lot.y + .37*being), 2.));
    // The dark cup, 1.75 times as wide as the lens, ends a little before the edge.
    float lens = min(own.x*(1. + .25*crest), seat.free/2.1), fits = smoothstep(.35, .55, lens/own.x), wide = lens*size, px = wide*projectionMatrix[1][1]*.5*screen/far, seenAs = max(px, .62*screen/1080.);
    // Beyond the reach of the eye it stays a spark, only weaker.
    vec3 hue = mix(vec3(.05,.60,1.), vec3(.10,1.,.76), smoothstep(.35, .9, lot.z));
    glow = mix(hue, vec3(.55,1.,.95), .30*crest)*own.y*power*strength*pow(px/seenAs, 1.35)*smoothstep(.02, .30, towards)*fits;
    // And its light ends with the skin, too: there is nothing in the water that it could shine on.
    spread = clamp(seat.free*px/(lens*seenAs), 1.75, own.x > .0024 ? 6.5 : 3.5);
    on = own.zw*spread;
    inWing = smoothstep(.17, .30, abs(position.x))*step(position.z, .9)*smoothstep(1.0, 2.2, px)*fits;
    seen.xyz += mat3(viewMatrix)*mat3(at)*(seat.across*on.x + seat.along*on.y)*(lens*seenAs/px);
    seen.xyz *= 1. - .008*size/far;
    gl_Position = projectionMatrix*seen;
    // Where the eye opens there is no skin to sit on, and close by a lamp would outshine it.
    if (towards < .0 || glow.g + inWing < .0015 || seat.hidden > .5 || fits <= 0.) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const fragmentShader = /* glsl */`
  varying vec3 glow; varying vec2 on; varying float inWing, spread;
  void main(){
    float r = length(on), lens = 1. - smoothstep(.80, 1.06, r), end = 1. - smoothstep(.55*spread, spread, r);
    // A bright heart, the clear lens round it, and a breath of its light in the water before the skin.
    vec3 light = glow*(lens*(.42 + 2.6*exp(-3.4*r*r)) + .050*end/(.35 + r*r));
    // Before a glowing wing one sees the dark cup in which the lens sits.
    float cup = inWing*(1. - smoothstep(1.15, 1.75, r))*(1. - .35*lens);
    gl_FragColor = vec4(light, .86*cup);
  }`;

/** WAKE: a uniform with the seconds since the ripple reached this one, below 0 for none. For a school (COUNT) both that and the number of each being come from an attribute of the instances, whose. */
/** DUST: with the fine band along the spine. OF: attributes of the instances of a school. */
export function createLamps({ number, young = 0, moving, wake, count = 0, dust = true, of = {} }) {
  const all = pattern(count ? number % 4 : number, young, count > 0).filter(one => dust || one.size > .0024), shape = count ? new T.InstancedBufferGeometry() : new T.BufferGeometry(), lists = { position:[], normal:[], own:[], lot:[] }, index = [];
  all.forEach((one, i) => {
    for (const [a, b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { lists.position.push(one.x, one.y, one.z); lists.normal.push(one.out.x, one.out.y, one.out.z); lists.own.push(one.size, one.strong, a, b); lists.lot.push(one.lot, one.beat, one.hue, one.room); }
    index.push(4*i, 4*i + 1, 4*i + 2, 4*i, 4*i + 2, 4*i + 3);
  });
  for (const [name, size] of [['position', 3], ['normal', 3], ['own', 4], ['lot', 4]]) shape.setAttribute(name, new T.Float32BufferAttribute(lists[name], size));
  shape.setIndex(index);
  for (const [name, attribute] of Object.entries(of)) shape.setAttribute(name, attribute);
  const uniforms = { ...moving, screen:{ value:1080 }, strength:{ value:1 }, wake, being:{ value:number } };
  const material = new T.ShaderMaterial({ uniforms, vertexShader:vertexShader(count), fragmentShader, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, premultipliedAlpha:true });
  const mesh = count ? new T.InstancedMesh(shape, material, count) : new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'lamps';
  return { mesh, places:all, glow({ strength = 1, screen } = {}) { uniforms.strength.value = strength; if (screen) uniforms.screen.value = screen; } };
}

const halos = new Map();
/** The light of all lamps on the skin round them, seen from above the resting body: x from -1 to 1, z from -1.1 to 1.5. Blue in the third channel, green in the second; the first holds how much of it belongs to lamps at rest. */
export function halo(number, young) {
  const name = number + ' ' + young;
  if (halos.has(name)) return halos.get(name);
  const wide = 1024, high = 1331, sheet = new OffscreenCanvas(wide, high), pen = sheet.getContext('2d');
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, wide, high);
  pen.globalCompositeOperation = 'lighter';
  for (const { x, z, size, strong, lot, beat, hue } of pattern(number, young)) {
    const mine = (lot + .7548*number) % 1, power = .035 + soft(.40, .50, mine)*(.10 + 1.9*((beat + .5698*number) % 1)**5), r = size*13*512, u = (x + 1)*512, v = (z + 1.1)*512, green = 60 + 60*soft(.35, .9, hue), blue = 110 - 30*soft(.35, .9, hue);
    const paint = pen.createRadialGradient(u, v, 0, u, v, r), k = min(1, strong*power*.9), rest = min(1, .55*strong);
    for (const [t, a] of [[0, 1], [.18, .62], [.4, .26], [.7, .07], [1, 0]]) paint.addColorStop(t, `rgb(${70*rest*a},${green*k*a},${blue*k*a})`);
    pen.fillStyle = paint;
    pen.fillRect(u - r, v - r, 2*r, 2*r);
  }
  const map = new T.CanvasTexture(sheet);
  map.flipY = false;
  map.anisotropy = 4;
  halos.set(name, map);
  return map;
}
export { ROUND };
