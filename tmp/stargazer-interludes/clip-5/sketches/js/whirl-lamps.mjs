// The small blue-green lamps on the backs of the builders, as points of light: they stay visible as sparks from twenty metres, where the picture of the skin has long averaged them away.
// Their places are read once from the picture of the pigment, where every light organ has its lens, and laid on the resting body. The body then moves them with the same strokes as the skin, and they keep away from its edges (js/pair-lamps.mjs).
//
//   const lamps = await createLamps(builder, { number });     a builder of js/pair-builder.mjs; the lamps hang on its mesh
//   lamps.glow({ strength, screen, ripple });                SCREEN: height of the picture in pixels; RIPPLE: { from, since, speed, glows, power }, the wave that wakes them
import * as T from '/three/three.module.js';
import { model, picture } from '/js/assets.mjs';
import { room, seated } from './pair-lamps.mjs';
import { swimming } from './pair-stroke.mjs';

const wellLit = 205;      // of 255 in the fourth channel: inside a lens. 160 is skin without a lamp.

/** The middle and the size of every lens in the picture, from 0 to 1. */
async function lensesInPicture() {
  const { image } = await picture('builder-pigment'), { width, height } = image, sheet = new OffscreenCanvas(width, height), pen = sheet.getContext('2d', { willReadFrequently:true });
  pen.drawImage(image, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height), seen = new Uint8Array(width*height), found = [], queue = [];
  const lies = i => !seen[i] && data[4*i + 3] >= wellLit && data[4*i + 3] < 253;
  for (let first = 0; first < seen.length; first++) {
    if (!lies(first)) continue;
    let x = 0, y = 0, many = 0;
    seen[first] = 1;
    queue.push(first);
    while (queue.length) {
      const i = queue.pop(), px = i % width, py = (i - px)/width;
      x += px; y += py; many++;
      for (const [near, inside] of [[i - 1, px > 0], [i + 1, px < width - 1], [i - width, py > 0], [i + width, py < height - 1]]) if (inside && lies(near)) { seen[near] = 1; queue.push(near); }
    }
    if (many > 3 && many < 4000) found.push({ u:(x/many + .5)/width, v:(y/many + .5)/height, many });
  }
  return found;
}

/** Lays the lenses on the resting body. Only those on the back count. */
async function lampsOnBody() {
  const [{ near1:shape }, lenses] = await Promise.all([model('builder'), lensesInPicture()]), { position, normal, uv } = shape.attributes, index = shape.index.array, cells = 96, grid = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const us = [0, 1, 2].map(k => uv.getX(index[t + k])), vs = [0, 1, 2].map(k => uv.getY(index[t + k])), cell = x => Math.min(cells - 1, Math.max(0, Math.floor(x*cells)));
    for (let i = cell(Math.min(...us)); i <= cell(Math.max(...us)); i++) for (let j = cell(Math.min(...vs)); j <= cell(Math.max(...vs)); j++) { const key = i*cells + j; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(t); }
  }
  const places = [], ups = [], own = [], free = [], a = new T.Vector2(), b = new T.Vector2(), c = new T.Vector2(), p = new T.Vector2(), share = new T.Vector3(), mixed = (attribute, corners) => new T.Vector3(...['getX', 'getY', 'getZ'].map(get => corners.reduce((sum, i, k) => sum + attribute[get](i)*share.getComponent(k), 0)));
  lenses.forEach(({ u, v, many }, number) => {
    p.set(u, v);
    for (const t of grid.get(Math.floor(u*cells)*cells + Math.floor(v*cells)) ?? []) {
      const corners = [index[t], index[t + 1], index[t + 2]];
      [a, b, c].forEach((corner, k) => corner.set(uv.getX(corners[k]), uv.getY(corners[k])));
      const area = (b.x - a.x)*(c.y - a.y) - (c.x - a.x)*(b.y - a.y);
      if (Math.abs(area) < 1e-12) continue;
      share.y = ((p.x - a.x)*(c.y - a.y) - (c.x - a.x)*(p.y - a.y))/area; share.z = ((b.x - a.x)*(p.y - a.y) - (p.x - a.x)*(b.y - a.y))/area; share.x = 1 - share.y - share.z;
      if (Math.min(share.x, share.y, share.z) < -.001) continue;
      const up = mixed(normal, corners).normalize();
      if (up.y < .05) continue;
      const lot = k => { const x = Math.sin((number + 1)*12.9898 + k*78.233)*43758.5453; return x - Math.floor(x); };
      const place = mixed(position, corners);
      free.push(room({ x:place.x, z:place.z, out:up }));
      places.push(...place.toArray()); ups.push(...up.toArray()); own.push(Math.sqrt(many/90), lot(1), lot(2), lot(3));
    }
  });
  const lamps = new T.BufferGeometry();
  lamps.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  lamps.setAttribute('normal', new T.Float32BufferAttribute(ups, 3));
  lamps.setAttribute('own', new T.Float32BufferAttribute(own, 4));
  lamps.setAttribute('room', new T.Float32BufferAttribute(free, 1));
  return lamps;
}
let onBody;

const vertexShader = /* glsl */`
  ${swimming}
  ${seated}
  attribute vec4 own;       // size, and three lots
  attribute float room;     // how much skin there is round it on the resting body
  uniform float screen, strength, number, glows, power;
  uniform vec4 wave;        // where the ripple began, and how far it has come
  varying vec3 glow;
  void main(){
    ownTime = swim.x;
    mat4 at = modelMatrix;
    Seat seat = seatOf(position, normal, room);
    vec3 up = normalize(mat3(at)*seat.up);
    vec4 stands = at*vec4(seat.at, 1.), seen = viewMatrix*stands;
    float far = length(seen.xyz), towards = dot(mat3(viewMatrix)*up, -seen.xyz/far);
    // It sits in its cup, a finger's width before the skin, so that the skin does not cut it.
    seen.xyz *= 1. - .016*length(at[0].xyz)/far;
    gl_Position = projectionMatrix*seen;
    float own_ = .0068*own.x*(.6 + .8*own.w), lens = min(own_, .5*seat.free), wide = lens*length(at[0].xyz), px = wide*projectionMatrix[1][1]*.5*screen/far, core = max(px, .85*screen/1080.);
    // Nobody shines like a row of diodes: most of the lamps rest, a few are bright, and each breathes in a rhythm of its own. From afar only the bright ones are left.
    float lot = fract(own.y + .7548*number), few = mix(.80, .52, smoothstep(.25, 1.8, px/screen*1080.)), wakes = smoothstep(few, few + .06, lot), much = .10 + 1.5*pow(fract(own.z + .5698*number), 4.);
    float breath = .78 + .22*sin(ownTime*(.5 + .8*own.w) + 40.*own.z);
    // The ripple: a front that passes, a crest of light behind it, and then a slow fading. It reaches the resting lamps, too.
    float past = wave.w - distance(stands.xyz, wave.xyz), crest = smoothstep(-.25, .35, past)*exp(-max(past, 0.)/max(glows, .01)), called = crest*power*(.18 + .82*fract(own.y*7.31 + own.z));
    vec3 colour = mix(mix(vec3(.05,.66,1.), vec3(.10,1.,.78), own.w), vec3(.62,.95,1.), .55*crest*crest);
    glow = colour*(max(wakes*much*breath, called)*strength*pow(px/core, .55)*smoothstep(-.02, .30, towards)*smoothstep(.35, .55, lens/own_));
    gl_PointSize = 7.*core;
    // Where the eye opens there is no skin to sit on.
    if (glow.g < .004 || seat.hidden > .5) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const fragmentShader = /* glsl */`
  varying vec3 glow;
  void main(){
    vec2 p = 7.*(gl_PointCoord - .5); float r = dot(p, p);
    // The lens itself, and a breath of its light on the skin round it.
    gl_FragColor = vec4(glow*(exp(-1.4*r) + .045*exp(-.42*r))*step(r, 12.25), 1.);
  }`;

export async function createLamps({ mesh, skin }, { number = 0 } = {}) {
  const body = await (onBody ??= lampsOnBody()), uniforms = { ...skin.moving, screen:{ value:1080 }, strength:{ value:1 }, number:{ value:number }, glows:{ value:1 }, power:{ value:0 }, wave:{ value:new T.Vector4(0, 0, 0, -1e3) } };
  const points = new T.Points(body, new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent:true, depthWrite:false, blending:T.AdditiveBlending }));
  points.frustumCulled = false;
  points.renderOrder = 4;
  mesh.add(points);
  return { points, glow({ strength = 1, screen, ripple }) {
    uniforms.strength.value = strength;
    if (screen) uniforms.screen.value = screen;
    if (!ripple) return;
    uniforms.power.value = ripple.since > 0 ? ripple.power : 0;
    uniforms.glows.value = ripple.glows*ripple.speed;
    uniforms.wave.value.set(...ripple.from, ripple.since*ripple.speed);
  } };
}
