import {createMesh, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {grid} from '../../solid.mjs';

/**
 * Steam as thin sheets of vapour. Every point of a sheet left its source at some moment and has been carried,
 * stretched and curled ever since. Where a sheet folds over itself it looks dense, where it is pulled apart it
 * vanishes: the same thing that draws the curls in real steam.
 */

const MUG = {
  source: [2826, 1336], reach: [150, 13], jet: [0, 0], rise: 92, life: 6.4, narrow: .5, spread: 30, curl: 9, strength: 2.4, threads: 9, puffs: .6, widen: 0, sheets: 4, mesh: [44, 120],
};
const KETTLE = {
  source: [833, 1158], reach: [9, 3], jet: [34, -34], rise: 70, life: 3.4, narrow: 1.2, spread: 30, curl: 19, strength: 4.2, threads: 1.1, puffs: 1.9, widen: 11, sheets: 4, mesh: [14, 64],
};
// Each sheet is drawn as a few fainter ones that drift apart with age, the way vapour blurs into the air.
const VEILS = [-.1, -.034, .034, .1];

const VERTEX = `${HEADER}
layout(location = 0) in vec3 aSheet;     // place across the sheet from -1 to 1, share of its life, which sheet
uniform float uTime;
uniform vec4 uSource;    // where the vapour leaves, and how far the source reaches
uniform vec4 uFlight;    // first push, speed of rising, life
uniform vec4 uTurmoil;   // how the plume narrows, spreads and curls, strength
uniform float uApart;    // a slightly different fate, see VEILS
uniform float uPuffs;    // how often the vapour comes in puffs
uniform float uWiden;    // how fast a narrow jet opens out as it mixes with the air
out vec2 vLabel; out vec2 vPoint; out float vDense; flat out float vSheet;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y) * 2. - 1.;
}
/* Where vapour of this age is now. Its restlessness was set when it left; age only lets it grow. */
vec2 carried(float across, float age) {
  float left = uTime - age, own = aSheet.z * 17.3 + uApart;
  float grown = age * age / (age + .8);
  vec2 from = uSource.xy + uSource.zw * vec2(across * (.8 + .2 * noise(vec2(left * .4, own))), 1.6 * noise(vec2(across + own, left * .3)));
  from.x += uSource.z * .35 * noise(vec2(left * .23, own + 5.));
  float gather = mix(1., uTurmoil.x, smoothstep(0., 1.8, age));
  vec2 at = vec2(uSource.x + (from.x - uSource.x) * gather, from.y);
  at += uFlight.xy * (1. - exp(-age * 2.4)) * (1. + .55 * noise(vec2(left * .45, own + 11.)));     // a jet never blows quite evenly
  at.y -= uFlight.z * (age - .7 * (1. - exp(-age / .7)));
  float drift = noise(vec2(left * .31, 3.)) + .28 * noise(vec2(left * .7, own));
  at.x += uTurmoil.y * grown * (.55 * drift + .85 * noise(vec2(across * 1.1 + own, left * .5)) + .3 * noise(vec2(across * 2.6 - own, left * 1.05)));
  at.x += across * uWiden * age;
  float turn = age * 1.7 + 4. * noise(vec2(across * .9 + own, left * .36));
  return at + uTurmoil.z * grown * vec2(cos(turn), .8 * sin(turn));
}
void main() {
  float across = aSheet.x, age = aSheet.y * uFlight.w;
  const float STEP = .02;
  vec2 here = carried(across, age);
  vec2 alongSheet = (carried(across + STEP, age) - here) / STEP, alongTime = (carried(across, age + STEP) - here) / STEP;
  float area = abs(alongSheet.x * alongTime.y - alongSheet.y * alongTime.x), whole = uSource.z * uFlight.z;
  float puff = smoothstep(-.7, .8, noise(vec2(across * 1.3 + aSheet.z * 9., (uTime - age) * uPuffs)));
  float fading = smoothstep(0., .1 * uFlight.w, age) * pow(1. - aSheet.y, 1.7) * (1. - smoothstep(.25, 1., abs(across)));
  float blurred = whole * .8 + (uTurmoil.y + uWiden) * uFlight.z * age * .55;   // a sheet thickens as it mixes with the air, so its folds soften
  vDense = uTurmoil.w * puff * fading * whole / (area + blurred);
  vLabel = vec2(across, uTime - age); vPoint = here; vSheet = aSheet.z;
  gl_Position = vec4(here * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}
in vec2 vLabel; in vec2 vPoint; in float vDense; flat in float vSheet;
uniform float uShown, uThreads;
out vec4 color;
const vec2 LAMP = vec2(3660., 290.);
/* Threads run along the flow. The lamp lights the vapour from the right, and the room gives it the rest. */
void main() {
  float age = uTime - vLabel.y;
  float threads = noise(vec2(vLabel.x * uThreads + vSheet * 3., vLabel.y * 1.6)) * .7 + noise(vec2(vLabel.x * uThreads * 2.5, vLabel.y * 2.6 + vSheet)) * .5;
  float dense = vDense * mix(1., mix(.55, 1.35, smoothstep(.2, 1., threads)), smoothstep(.3, 1.8, age));     // it leaves the source as an even veil
  float cover = uShown * .3 * (1. - exp(-dense));      // a fold is never brighter than a few layers of vapour
  vec3 lamp = softPainting(LAMP, 40.) * mix(.42, .72, smoothstep(2900., 900., distance(vPoint, LAMP)));
  lamp = mix(lamp, vec3(dot(lamp, vec3(.3, .59, .11))), .42);
  vec3 lit = lamp * 1.05 + softPainting(vPoint, 160.) * .6;
  color = vec4(lit, 1.) * cover;
}`;

/** The mesh of a source: fine enough for its curls, but never finer than a screen pixel, where thin triangles would sparkle. */
function buildSheets(gl, {sheets, mesh: [columns, rows]}) {
  const {points, triangles} = grid(columns, rows, (u, v) => [u * 2 - 1, v ** 1.25]);
  const vertices = [];
  const indices = [];
  for (let sheet = 0; sheet < sheets; sheet++) {
    for (const [across, age] of points) vertices.push(across, age, sheet);
    for (const index of triangles) indices.push(index + sheet * points.length);
  }
  const mesh = createMesh(gl, [3], indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

export function createSteam(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const plumes = [MUG, KETTLE].map(plume => ({...plume, vapour: buildSheets(gl, plume)}));
  return {
    draw(time, frame) {
      const {uniforms} = program;
      gl.useProgram(program.program);
      bind(program, frame, time);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(uniforms.uShown, Math.min(1, time / 2.5) ** 2);
      for (const {source, reach, jet, rise, life, narrow, spread, curl, strength, threads, puffs, widen, vapour} of plumes) {
        gl.uniform4f(uniforms.uSource, ...source, ...reach);
        gl.uniform4f(uniforms.uFlight, ...jet, rise, life);
        gl.uniform4f(uniforms.uTurmoil, narrow, spread, curl, strength / VEILS.length);
        gl.uniform1f(uniforms.uThreads, threads);
        gl.uniform1f(uniforms.uPuffs, puffs);
        gl.uniform1f(uniforms.uWiden, widen);
        for (const apart of VEILS) {
          gl.uniform1f(uniforms.uApart, apart);
          vapour.draw();
        }
      }
      gl.disable(gl.BLEND);
    },
  };
}
