// The lamps on the backs of the builders: a piece of starry sky. A few large ones, many small ones, most of them at rest, and along the spine a band of dust like a milky way. Never rows.
// Each is a clear lens in a dark cup that lies in the skin. It is drawn as a small round piece of the skin's own surface, so it is sharp from close by, follows every stroke, and stays a spark from afar.
// What the lamps throw on the skin round them is painted once into a picture (halo), which js/pair-skin.mjs lays on the back.
//
//   const lamps = createLamps({ number, young, moving, wake, count });      MOVING: the uniforms that move the skin
//   lamps.glow({ strength, screen });                                       SCREEN: height of the picture in pixels
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { ROUND, swimming } from './pair-stroke.mjs';

const { near2:body } = await model('builder'), { sin, cos, min, max, floor, exp, hypot } = Math;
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
const known = new Map();
/** Large and small lamps and dust of one pattern. Several builders may share a pattern: each lights others of its lamps. */
function pattern(seed, young) {
  const name = seed + ' ' + young;
  if (!known.has(name)) known.set(name, [
    ...places({ seed:9001 + 7*seed, many:young ? 170 : 300, gap:.026 }).map(one => ({ ...one, size:(young ? 1.35 : 1)*(.0028 + .0062*one.wide), strong:.55 + 1.1*one.wide })),
    ...places({ seed:5003 + 7*seed, many:young ? 300 : 620, gap:.0075, thin:true }).map(one => ({ ...one, size:.0011 + .0010*one.wide, strong:.5 })),
  ]);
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

const vertexShader = many => /* glsl */`
  ${swimming}
  ${wonder}
  attribute vec4 own;       // half its width, strength, and the corner of its little square
  attribute vec3 lot;
  ${many ? 'attribute vec2 whose;' : 'uniform float wake, being;'}
  uniform float screen, strength;
  varying vec3 glow; varying vec2 on; varying float inWing, spread;
  void main(){
    ownTime = swim.x;
    mat4 at = modelMatrix;
    ${many ? 'at = at*instanceMatrix; float wake = whose.x, being = whose.y;' : ''}
    vec3 m = normal, u = normalize(cross(m, abs(m.y) < .8 ? vec3(0,1,0) : vec3(1,0,0))), v = cross(m, u), p = put(position);
    vec3 du = (put(position + .01*u) - p)/.01, dv = (put(position + .01*v) - p)/.01, up = normalize(mat3(at)*cross(du, dv));
    // A lamp stays round however the skin under it is stretched.
    du = normalize(du); dv = normalize(dv - du*dot(dv, du));
    vec4 seen = viewMatrix*at*vec4(p, 1.);
    float far = length(seen.xyz), towards = dot(mat3(viewMatrix)*up, -seen.xyz/far), size = length(at[0].xyz);
    // Nobody shines like a row of diodes: many rest, a few are bright, and each breathes in a rhythm of its own.
    float mine = fract(lot.x + .7548*being), wakes = smoothstep(.40, .50, mine), power = .035 + wakes*(.10 + 1.9*pow(fract(lot.y + .5698*being), 5.));
    float breath = .80 + .20*sin(ownTime*(.4 + .9*lot.z) + 40.*lot.y), crest = wonderAt(position, wake);
    power = power*breath + crest*(.55 + 2.2*pow(fract(lot.y + .37*being), 2.));
    float wide = own.x*size*(1. + .25*crest), px = wide*projectionMatrix[1][1]*.5*screen/far, seenAs = max(px, .62*screen/1080.);
    // Beyond the reach of the eye it stays a spark, only weaker.
    vec3 hue = mix(vec3(.05,.60,1.), vec3(.10,1.,.76), smoothstep(.35, .9, lot.z));
    glow = mix(hue, vec3(.55,1.,.95), .30*crest)*own.y*power*strength*pow(px/seenAs, 1.35)*smoothstep(.02, .30, towards);
    spread = own.x > .0024 ? 6.5 : 3.5;
    on = own.zw*spread;
    inWing = smoothstep(.17, .30, abs(position.x))*step(position.z, .9)*smoothstep(1.0, 2.2, px);
    seen.xyz += mat3(viewMatrix)*mat3(at)*(du*on.x + dv*on.y)*(own.x*seenAs/px*(1. + .25*crest));
    seen.xyz *= 1. - .008*size/far;
    gl_Position = projectionMatrix*seen;
    if (towards < .0 || glow.g + inWing < .0015) gl_Position = vec4(2., 2., 2., 1.);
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
  const all = pattern(count ? number % 4 : number, young).filter(one => dust || one.size > .0024), shape = count ? new T.InstancedBufferGeometry() : new T.BufferGeometry(), lists = { position:[], normal:[], own:[], lot:[] }, index = [];
  all.forEach((one, i) => {
    for (const [a, b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { lists.position.push(one.x, one.y, one.z); lists.normal.push(one.out.x, one.out.y, one.out.z); lists.own.push(one.size, one.strong, a, b); lists.lot.push(one.lot, one.beat, one.hue); }
    index.push(4*i, 4*i + 1, 4*i + 2, 4*i, 4*i + 2, 4*i + 3);
  });
  for (const [name, size] of [['position', 3], ['normal', 3], ['own', 4], ['lot', 3]]) shape.setAttribute(name, new T.Float32BufferAttribute(lists[name], size));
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
