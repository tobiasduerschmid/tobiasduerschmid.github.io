// The lamps on the backs of the builders: a piece of starry sky. A few large ones, many small ones, most of them at rest, and along the spine a band of dust like a milky way. Never rows.
// Each is a clear lens in a dark cup that lies in the skin. It is drawn as a small round piece of the skin's own surface, so it is sharp from close by, follows every stroke, and stays a spark from afar.
// It never reaches over the edge of a wing: scripts/voidbound-other-astronomers/builder-lamps.mjs has measured on the resting body how much skin there is round each lamp, and the shader stretches that with the skin.
// What the lamps throw on the skin round them is painted once into a picture (halo), which swimmer-skin.mjs lays on the back.
//
//   const lamps = createLamps({ number, young, moving, wake, bare });      MOVING: the uniforms that move the skin. BARE(x, z): true where the skin of this one has no lamps
//   lamps.glow(strength);
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { answer } from './assets.mjs';
import { fileRoot } from './file-root.mjs';
import { swimming } from './builder-stroke.mjs';

const { min } = Math, soft = T.MathUtils.smoothstep;
const PATTERNS = 4, FIELDS = ['x', 'y', 'z', 'outX', 'outY', 'outZ', 'size', 'strong', 'lot', 'beat', 'hue', 'room'];
const bytes = await answer(fileRoot + 'models/builder-lamps.bin').then(r => r.arrayBuffer()), counts = [...new Uint32Array(bytes, 0, 2*PATTERNS)], numbers = new Float32Array(bytes, 8*PATTERNS);
/** Several builders share a pattern. */
export const patternOf = number => Math.abs(Math.floor(number)) % PATTERNS;
function pattern(number, young, bare = () => false) {
  const which = patternOf(number) + (young ? PATTERNS : 0), first = counts.slice(0, which).reduce((sum, n) => sum + n, 0);
  return Array.from({ length:counts[which] }, (_, i) => Object.fromEntries(FIELDS.map((field, k) => [field, numbers[(first + i)*FIELDS.length + k]]))).filter(({ x, z }) => !bare(x, z));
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

/** Where a lamp of the resting skin is now, for every kind of lamp: it goes exactly where the skin goes, by put() of builder-stroke.mjs. ROOM is what room() found round it. */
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

const vertexShader = /* glsl */`
  ${swimming}
  ${wonder}
  ${seated}
  attribute vec4 own;       // half its width, strength, and the corner of its little square
  attribute vec4 lot;       // three lots, and how much skin there is round it on the resting body
  uniform float wake, being;
  uniform float screen, strength;
  varying vec3 glow; varying vec2 on; varying float inWing, spread;
  void main(){
    ownTime = swim.x;
    mat4 at = modelMatrix;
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

/** WAKE: a uniform with the seconds since the ripple reached this one, below 0 for none. */
export function createLamps({ number, young = 0, moving, wake, bare }) {
  const shape = new T.BufferGeometry(), lists = { position:[], normal:[], own:[], lot:[] }, index = [];
  pattern(number, young, bare).forEach((one, i) => {
    for (const [a, b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      lists.position.push(one.x, one.y, one.z);
      lists.normal.push(one.outX, one.outY, one.outZ);
      lists.own.push(one.size, one.strong, a, b);
      lists.lot.push(one.lot, one.beat, one.hue, one.room);
    }
    index.push(4*i, 4*i + 1, 4*i + 2, 4*i, 4*i + 2, 4*i + 3);
  });
  for (const [name, size] of [['position', 3], ['normal', 3], ['own', 4], ['lot', 4]]) shape.setAttribute(name, new T.Float32BufferAttribute(lists[name], size));
  shape.setIndex(index);
  const uniforms = { ...moving, screen:{ value:1080 }, strength:{ value:1 }, wake, being:{ value:patternOf(number) } };
  const material = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, premultipliedAlpha:true });
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'lamps';
  mesh.onBeforeRender = renderer => { uniforms.screen.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return { mesh, glow(strength) { uniforms.strength.value = strength; } };
}

const halos = new Map();
/** The light of all lamps on the skin round them, seen from above the resting body: x from -1 to 1, z from -1.1 to 1.5. Blue in the third channel, green in the second; the first holds how much of it belongs to lamps at rest. */
export function halo(number, young, bare) {
  const name = [patternOf(number), !!young, !!bare].join(' ');
  if (halos.has(name)) return halos.get(name);
  const wide = 1024, high = 1331, sheet = new OffscreenCanvas(wide, high), pen = sheet.getContext('2d');
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, wide, high);
  pen.globalCompositeOperation = 'lighter';
  for (const { x, z, size, strong, lot, beat, hue } of pattern(number, young, bare)) {
    const being = patternOf(number), mine = (lot + .7548*being) % 1, power = .035 + soft(mine, .40, .50)*(.10 + 1.9*((beat + .5698*being) % 1)**5), r = size*13*512, u = (x + 1)*512, v = (z + 1.1)*512, green = 60 + 60*soft(hue, .35, .9), blue = 110 - 30*soft(hue, .35, .9);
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
