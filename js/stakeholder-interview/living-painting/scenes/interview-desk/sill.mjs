import {createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {smoothstep} from '../../solid.mjs';
import {LENS} from './lens.mjs';
import {createQuads, QUAD_CORNERS} from './quads.mjs';
import {CITY} from './window.mjs';

/**
 * Water ends on the wet ledge below the glass. A drop that lands spreads there and lights the ledge up for a moment.
 * On the near pane the water then gathers at the front edge, swells, lets go, and runs down the dark wood of the frame.
 */
const LEDGE_DEPTH = 19;                            // from the foot of the glass to the front edge, in painting pixels
const NEAR_PANE = 3170;                            // left of here the recorder hides the wood
const DRIP_SHARE = .55;                            // of the landings let a drip go
const GATHER = 1.5, SLIDE = 1.15, DRY = .7;        // seconds
const FEET = [{x: 3600, y: 562, late: .55}, {x: 3677, y: 570, late: .1}];   // where the two thick rivulets end, and when they first drip
const FEET_RHYTHM = 3.7;                           // seconds from one drip to the next at such a foot

const woodTop = x => 644 + .15 * (x - 3160);       // where the frame meets the desk

const VERTEX = `${HEADER}
layout(location = 0) in vec2 aPlace;
layout(location = 1) in vec4 aInside;   // position inside the shape, its size, what it is
layout(location = 2) in float aShown;
out vec2 vPoint; out vec4 vInside; out float vShown;
void main() { vPoint = aPlace; vInside = aInside; vShown = aShown; gl_Position = vec4(aPlace * uView.xy + uView.zw, 0., 1.); }`;

const GLOW = 0, DROP = 1, STREAK = 2;

const FRAGMENT = `${FRAGMENT_HEADER}${CITY}${LENS}
in vec2 vPoint; in vec4 vInside; in float vShown;
out vec4 color;
void main() {
  vec2 d = vInside.xy;
  float size = vInside.z, reach = length(d), blur = (.8 + 2.5 * unfocus(vPoint.x) + .4 * uPixel) / size;
  if (vInside.w < .5) {
    // The painted ledge itself lights up, in a ring that opens from where the drop fell.
    float ring = exp(-pow((reach - .25 - .5 * (1. - vShown)) * 3.2, 2.));
    color = vec4(painting(vPoint) * .5 * ring * smoothstep(1., .6, reach) * vShown, 0.);
  } else if (vInside.w < 1.5) {
    d.x *= 1. + .5 * smoothstep(.3, -1.1, d.y);
    float cover = smoothstep(1. + blur * .5, 1. - blur * .7, length(d)) * vShown;
    vec3 behind = painting(vPoint);
    // In front of the dark wood a drop has less of the bright sky to show.
    color = vec4(mix(behind, drop(vPoint, d, behind, melted(vPoint, size)), .8), 1.) * cover;
  } else {
    // The track of a drip breaks up on the grain of the wood.
    float track = smoothstep(1., .1, abs(d.x + .5 * sin(vPoint.y / 13. + vPoint.x))) * smoothstep(-1.1, .7, d.y);
    color = vec4(vec3(.12, .22, .34) * track * smoothstep(.3, .75, noise(vPoint / vec2(30., 7.))) * vShown, 0.);
  }
}`;

function addShape(vertices, kind, {x, y, wide, tall, size = wide, shown}) {
  const roomy = kind === DROP ? 1.4 : 1;
  for (const [cornerX, cornerY] of QUAD_CORNERS) {
    const u = cornerX * roomy, v = cornerY * roomy;
    vertices.push(x + u * wide, y + v * tall, u, v, size, kind, shown);
  }
}

/** A drop flattens on the ledge as it lands, and drains away. */
function addLanding(vertices, {x, y: above, size}, age) {
  if (age > GATHER) return;
  const y = above + .7 * size, spread = smoothstep(0, .22, age);
  addShape(vertices, GLOW, {x, y: y + 8, wide: 20 + 34 * Math.sqrt(age), tall: 9 + 4 * spread, shown: Math.exp(-age * 3.2)});
  addShape(vertices, DROP, {
    x, y: y + 4 * spread, wide: size * (1 + .5 * spread), tall: size * (1.3 - .7 * spread), size, shown: 1 - smoothstep(.04, .24, age),
  });
}

/** Water gathers at the front edge of the ledge, lets go, and slides down the frame. */
function addDrip(vertices, {x, y, seed}, age) {
  const falling = age - GATHER;
  if (falling > SLIDE + DRY) return;
  const edge = y + LEDGE_DEPTH, end = woodTop(x) - 8;
  const down = Math.min(1, Math.max(0, falling / SLIDE)) ** (1.7 + seed);
  const at = edge + (end - edge) * down;
  const grown = smoothstep(.2, GATHER, age), radius = 2.4 + 2.4 * grown;
  if (falling > 0) {
    addShape(vertices, STREAK, {
      x, y: (edge + at) / 2, wide: 2.6, tall: (at - edge) / 2, shown: 1 - smoothstep(SLIDE * .6, SLIDE + DRY, falling),
    });
  }
  if (falling < SLIDE) {
    const fast = smoothstep(0, .5, falling), about = smoothstep(.3, 0, Math.abs(falling));   // about to let go
    addShape(vertices, DROP, {
      x, y: at + radius * .6, wide: radius * (1 - .2 * fast), tall: radius * (1.15 + .5 * grown * about + .9 * fast), size: radius,
      shown: grown * (1 - smoothstep(.82, 1, down)),
    });
  }
}

/** The thick rivulets never stop, so their feet drip again and again. */
function addFeet(vertices, time) {
  FEET.forEach(({x, y, late}, i) => {
    const turn = time / FEET_RHYTHM - late, number = Math.floor(turn);
    if (number < 0) return;
    const seed = (number * .618 + i * .37) % 1;
    addDrip(vertices, {x: x + 26 * (seed - .5), y, seed}, (turn - number) * FEET_RHYTHM);
  });
}

export function createSill(gl, {bind}) {
  const water = createQuads(gl, createProgram(gl, VERTEX, FRAGMENT), [2, 4, 1]);
  return {
    /** `runs` are the drops on the glass, among them those that have just landed. */
    draw(runs, time, frame) {
      const vertices = [];
      addFeet(vertices, time);
      for (const {points, end, seed} of runs) {
        const age = time - end, foot = points.at(-1);
        if (age < 0) continue;
        addLanding(vertices, foot, age);
        if (foot.x > NEAR_PANE && seed < DRIP_SHARE) addDrip(vertices, {...foot, x: foot.x + 40 * (seed / DRIP_SHARE - .5), seed}, age);
      }
      water.draw(new Float32Array(vertices), program => bind(program, frame, time));
    },
  };
}
