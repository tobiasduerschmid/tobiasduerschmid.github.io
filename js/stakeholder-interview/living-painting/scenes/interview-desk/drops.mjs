import {createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {LENS} from './lens.mjs';
import {createQuads, QUAD_CORNERS} from './quads.mjs';
import {createRivulets, PAINTED_WATER} from './rivulets.mjs';
import {createRuns, dropAt, PANES, TRAIL_LIFE} from './runs.mjs';
import {createSill} from './sill.mjs';
import {CITY, GLASS} from './window.mjs';

const TRAIL_VERTEX = `${HEADER}
layout(location = 0) in vec2 aPlace;
layout(location = 1) in vec4 aTrail;    // across, along, when the drop came by, its size
layout(location = 2) in vec3 aRun;      // the run's own number, how far it still is to the ledge, and how far apart it leaves beads
out vec2 vPoint; out vec4 vTrail; out vec3 vRun;
void main() { vPoint = aPlace; vTrail = aTrail; vRun = aRun; gl_Position = vec4(aPlace * uView.xy + uView.zw, 0., 1.); }`;

/* The drop wipes the glass. Behind it a neck of water thins out and breaks into beads, until new rain covers the place. */
const TRAIL_FRAGMENT = `${FRAGMENT_HEADER}${CITY}${GLASS}${LENS}${PAINTED_WATER}
in vec2 vPoint; in vec4 vTrail; in vec3 vRun;
out vec4 color;
/* The painted beads fade back in softly, some places sooner than others. */
float rainedOn(vec2 p, float age) {
  float when = .3 + .4 * noise(p / 38. + vRun.x * 50.);
  return 1. - smoothstep(when - .12, when + .3, age / ${TRAIL_LIFE}.);
}
vec4 neck(float across, float age, float size, float vague, float blur) {
  float lumps = mix(noise(vec2(vTrail.y / 17., vRun.x * 90.)), .62, .8 * vague);
  float wide = size * (.62 * exp(-age * 5.) + .75 * smoothstep(.12, .8, lumps) * exp(-age * .9));
  // The last of the water runs off into the ledge, and out of focus many drops leave no neck at all.
  wide *= mix(1., smoothstep(8., 70., vRun.y), smoothstep(.05, .5, age)) * mix(1., .8 * smoothstep(.35, .75, vRun.x), vague);
  float ridge = smoothstep(wide + blur * .6, wide - blur * .6 - .5, abs(across)) * smoothstep(1.6, 4.2, wide);
  if (ridge <= 0.) return vec4(0.);
  if (vague > .99) return vec4(softDrop(vPoint, vec2(across / wide * .5, .2), city(vPoint)), ridge * .5 * exp(-age * 2.4));
  // The neck is water from the painting's strongest rivulet, squeezed to its width.
  vec4 water = waterAt(1, across / max(wide, 2.) * 8., 14. + mod(vTrail.y + vRun.x * 911., 440.), vPoint);
  return vec4(water.rgb, ridge * mix(water.a, .3, vague));
}
vec4 bead(float across, float age, float size, float vague, float blur) {
  float spacing = vRun.z, cell = floor(vTrail.y / spacing);
  vec2 chance = hash2(vec2(cell, floor(vRun.x * 997.)));
  float tall = 1.15 + .9 * fract(chance.x * 7.), radius = size * mix(.16, .42, chance.y * chance.y) * step(.4, chance.x) * (1. + .55 * vague);
  radius = min(radius, (.3 * spacing - blur * .5) / tall);   // it must fit between its neighbours
  if (radius < .5) return vec4(0.);
  vec2 place = vec2((chance.y - .5) * size * .5, (cell + .3 + .4 * chance.x) * spacing);
  vec2 off = (vec2(across, vTrail.y) - place) / vec2(1., tall);
  float cover = smoothstep(radius + blur * .5, radius - blur * .5, length(off)) * smoothstep(.25, .7, age);
  if (cover <= 0.) return vec4(0.);
  return vec4(drop(vPoint, off / max(radius + blur * .3, 1.), city(vPoint), melted(vPoint, radius)), cover * mix(.95, .7, vague));
}
void main() {
  float across = vTrail.x, age = uTime - vTrail.z, size = vTrail.w;
  if (age < 0.) discard;
  float vague = unfocus(vPoint.x), blur = 1. + 7. * vague + .35 * max(0., uPixel - 2.);
  float cleared = smoothstep(size * .95 + blur, size * .62 - blur * .5, abs(across));
  across += (noise(vec2(vTrail.y / 37., vRun.x * 70.)) - .5) * 5. * (1. - exp(-age * 5.));
  vec4 water = neck(across, age, size, vague, blur), left = bead(across, age, size, vague, blur);
  vec3 seen = mix(mix(city(vPoint), water.rgb, water.a), left.rgb, left.a);
  color = vec4(seen, 1.) * max(cleared, max(water.a * (1. - vague), left.a)) * rainedOn(vPoint, age) * glass(vPoint);
}`;

const DROP_VERTEX = `${HEADER}
layout(location = 0) in vec2 aPlace;
layout(location = 1) in vec4 aDrop;     // position inside the drop, its radius, how stretched it is
layout(location = 2) in vec2 aKind;     // how much of it shows, and a number of its own
out vec2 vPoint; out vec4 vDrop; flat out vec2 vKind;
void main() { vPoint = aPlace; vDrop = aDrop; vKind = aKind; gl_Position = vec4(aPlace * uView.xy + uView.zw, 0., 1.); }`;

/* A running drop is a lens with the brushwork of one of three fat drops painted in the strongest rivulet. */
const DROP_FRAGMENT = `${FRAGMENT_HEADER}${CITY}${GLASS}${LENS}${PAINTED_WATER}
in vec2 vPoint; in vec4 vDrop; flat in vec2 vKind;
out vec4 color;
const vec4 PAINTED_DROPS[3] = vec4[3](vec4(3707., 95., 9., 14.), vec4(3703.5, 124., 8.5, 16.), vec4(3712., 54., 9., 18.));
void main() {
  vec2 d = vDrop.xy;
  float vague = unfocus(vPoint.x), radius = vDrop.z;
  d.x *= 1. + .3 * vDrop.w * (1. - vague) * smoothstep(.3, -1.1, d.y);   // a running drop is narrower above
  d *= .9 + .3 * noise(vPoint / 8.);      // its outline trembles as it slides over the beaded glass
  float blur = (.9 + 6.6 * vague + .5 * uPixel) / radius;
  float cover = smoothstep(1. + blur * .5, 1. - blur * .7, length(d));
  if (cover <= 0.) discard;
  vec4 like = PAINTED_DROPS[int(vKind.y * 2.99)];
  vec3 brushed = waterColor(like.xy + d * like.zw * vec2(fract(vKind.y * 7.) < .5 ? -1. : 1., 1.), vPoint);
  vec3 light = mix(drop(vPoint, d, city(vPoint), melted(vPoint, radius)), brushed, .5 * (1. - melted(vPoint, radius)));
  color = vec4(light, 1.) * cover * vKind.x * mix(1., .85, vague) * glass(vPoint);
}`;

const TRAIL_MARGIN = 7;          // room beside the drop for a soft edge
const BLURRED = 3050;            // left of here drops look swollen, so the beads they leave stand further apart

/** Two ribbon vertices at every kept point of a run, joined into quads. */
function trailVertices({points, seed}) {
  const vertices = [];
  const {bottom} = PANES.find(({right}) => points[0].x < right + 40);
  const spacing = points[0].x < BLURRED ? 34 : 21;
  let along = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const next = along + Math.hypot(b.x - a.x, b.y - a.y);
    for (const [point, side, s] of [[a, -1, along], [a, 1, along], [b, 1, next], [b, -1, next]]) {
      const reach = side * (point.size + TRAIL_MARGIN);
      vertices.push(point.x + reach, point.y, reach, s, point.time, point.size, seed, bottom(point.x) - point.y, spacing);
    }
    along = next;
  }
  return new Float32Array(vertices);
}

/** The trails of many runs in one buffer. A run never changes, so its vertices are worked out once. */
function createTrails() {
  const known = new WeakMap();
  return function trailsOf(runs) {
    const parts = runs.map(run => {
      if (!known.has(run)) known.set(run, trailVertices(run));
      return known.get(run);
    });
    const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) { all.set(part, at); at += part.length; }
    return all;
  };
}

function addDrop(vertices, {x, y, size, stretch, cover, seed}) {
  const tall = 1.12 + .5 * stretch, roomy = 1.7;
  for (const [cornerX, cornerY] of QUAD_CORNERS) {
    const u = cornerX * roomy, v = cornerY * roomy;
    vertices.push(x + u * size, y + v * size * tall, u, v, size, stretch, cover, seed);
  }
}

function runningDrops(runs, time) {
  const vertices = [];
  for (const run of runs) {
    const drop = dropAt(run, time);
    if (!drop) continue;
    const tremble = drop.grown < 1 ? Math.sin(time * 19 + run.seed * 40) * .5 * drop.grown : 0;
    addDrop(vertices, {
      x: drop.x + tremble, y: drop.y, size: drop.size * (.35 + .65 * drop.grown),
      stretch: Math.min(1, drop.speed / 260), cover: Math.min(1, drop.grown * 3), seed: run.seed,
    });
  }
  return new Float32Array(vertices);
}

/** Everything that runs down the glass. */
export function createRain(gl, {bind}) {
  const rivulets = createRivulets(gl, {bind});
  const trails = createQuads(gl, createProgram(gl, TRAIL_VERTEX, TRAIL_FRAGMENT), [2, 4, 3]);
  const drops = createQuads(gl, createProgram(gl, DROP_VERTEX, DROP_FRAGMENT), [2, 4, 2]);
  const sill = createSill(gl, {bind});
  const runsAt = createRuns();
  const trailsOf = createTrails();
  const prepare = (time, frame) => program => {
    bind(program, frame, time);
    rivulets.bindCourses(program);
  };

  return {
    draw(time, frame) {
      const runs = runsAt(time);
      rivulets.draw(time, frame);
      trails.draw(trailsOf(runs.filter(run => run.start < time)), prepare(time, frame));
      drops.draw(runningDrops(runs, time), prepare(time, frame));
      sill.draw(runs, time, frame);
    },
  };
}
