import {createMesh, createPicture, createProgram, OWN_UNIT} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {CAMERA, NEAR, setCamera} from './camera.mjs';
import {sunlight} from './light.mjs';

/**
 * Steam as real steam forms: thin sheets of vapour leave the hot surface and are carried, stretched and
 * folded by turning air. Each vertex finds its own way from the surface to where it is now, so a frame
 * depends on the time alone. How thin a sheet has been stretched, and how it is turned, gives its brightness.
 */
const EDDY_COUNT = 9;
const EDDY_WAVELENGTHS = [820, 610, 470, 360, 290, 235, 190, 150, 118];
const EDDY_SPEEDS = [44, 52, 58, 58, 54, 48, 41, 32, 24];
const GOLDEN_ANGLE = 2.39996;

/** Swirls of falling size. Each moves the air across its own wave, so none of them squeezes it. */
function createEddies() {
  const waves = [], pushes = [];
  EDDY_WAVELENGTHS.forEach((wavelength, i) => {
    const around = i * GOLDEN_ANGLE + .6, rise = .75 * Math.sin(i * 1.7 + .4);
    const level = Math.sqrt(1 - rise * rise), number = 2 * Math.PI / wavelength;
    const wave = [Math.cos(around) * level, rise, Math.sin(around) * level];
    const across = [-Math.sin(around), 0, Math.cos(around)];
    const over = [-wave[0] * rise, level, -wave[2] * rise];
    const turn = i * 2.1 + .3;
    waves.push(...wave.map(value => value * number), i * 1.93);
    pushes.push(...[0, 1, 2].map(axis => (across[axis] * Math.cos(turn) + over[axis] * Math.sin(turn)) * EDDY_SPEEDS[i]));
  });
  return {waves: new Float32Array(waves), pushes: new Float32Array(pushes)};
}

const VERTEX = `${HEADER}
layout(location = 0) in vec3 aSheet;    // place along the sheet from -1 to 1, row by age, number of the sheet
uniform float uTime;
uniform vec4 uSource;                   // centre of the hot surface, how flat we see it, its half width
uniform vec3 uAir;                      // speed near the surface, speed high up, seconds a wisp lasts
uniform vec4 uEddies[${EDDY_COUNT}];
uniform vec3 uPushes[${EDDY_COUNT}];
uniform float uTurbulence;
out float vSpread; out vec3 vVapour; out float vAge; out float vHeight;
const float ROWS = float(ROW_COUNT);
const int STEPS = 12;

/* The air at a place and time, and how a small vector carried by it changes. */
void air(vec3 p, float time, vec3 along, vec3 back, out vec3 flow, out vec3 alongRate, out vec3 backRate) {
  float high = max(p.y, 0.), cool = exp(-high / 420.), near = exp(-high / 210.);
  float lift = 1. - .7 * exp(-high / 46.);
  float rise = mix(uAir.y, uAir.x, cool);
  flow = vec3(0., rise * lift, 0.);
  float riseSlope = (uAir.y - uAir.x) * cool / 420. * lift + rise * .7 * exp(-high / 46.) / 46.;
  alongRate = vec3(0., riseSlope * along.y, 0.); backRate = vec3(0., riseSlope * back.y, 0.);
  // Warm air draws together as it leaves the cup.
  float draw = -.42 * near;
  flow.xz += draw * p.xz; alongRate.xz += draw * along.xz; backRate.xz += draw * back.xz;
  float loose = uTurbulence * (1. - .8 * exp(-high / 150.));
  for (int i = 0; i < ${EDDY_COUNT}; i++) {
    vec3 wave = uEddies[i].xyz;
    float turn = dot(wave, p) - wave.y * uAir.y * .86 * time + uEddies[i].w + time * (.21 + .05 * float(i));
    vec3 push = uPushes[i] * loose;
    float s = sin(turn), c = cos(turn);
    flow += push * s;
    alongRate += push * c * dot(wave, along);
    backRate += push * c * dot(wave, back);
  }
}

void main() {
  float step = uAir.z / (ROWS - 1.);
  float age = (aSheet.y + fract(uTime / step)) * step;
  float born = uTime - age, n = aSheet.z;
  // Chords across the surface, each turned a little and at its own depth.
  float turned = (n - 2.) * .3, depth = (fract(n * .618 + .1) - .5) * 1.25;
  vec3 chord = vec3(cos(turned), 0., sin(turned)) * uSource.w * sqrt(1. - depth * depth);
  float bend = .22 * sin(aSheet.x * 3.4 + n * 2. + born * .5);
  vec3 p = chord * aSheet.x + vec3(0., 0., (depth + bend) * uSource.w);
  vec3 along = chord + vec3(0., 0., .22 * 3.4 * cos(aSheet.x * 3.4 + n * 2. + born * .5) * uSource.w);
  vec3 flow, alongRate, backRate, middleAlong, middleBack;
  air(p, born, along, vec3(0.), flow, alongRate, backRate);
  vec3 back = -flow;
  float dt = age / float(STEPS);
  for (int i = 0; i < STEPS; i++) {
    float now = born + dt * float(i);
    air(p, now, along, back, flow, alongRate, backRate);
    middleAlong = along + alongRate * dt * .5; middleBack = back + backRate * dt * .5;
    air(p + flow * dt * .5, now + dt * .5, middleAlong, middleBack, flow, alongRate, backRate);
    p += flow * dt; along += alongRate * dt; back += backRate * dt;
  }
  // Seen from the front and slightly above.
  vec2 seen = uSource.xy + vec2(p.x, p.z * uSource.z - p.y);
  vec2 a = vec2(along.x, along.z * uSource.z - along.y), b = vec2(back.x, back.z * uSource.z - back.y);
  vSpread = (a.x * b.y - a.y * b.x) / (uSource.w * uAir.x);
  vVapour = vec3(aSheet.x, born, n); vAge = age / uAir.z; vHeight = p.y;
  gl_Position = vec4(seen * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}
in float vSpread; in vec3 vVapour; in float vAge; in float vHeight;
uniform float uClearing;                // how far above the surface the vapour has cooled enough to show
out vec4 color;
void main() {
  vec2 cloth = vec2(vVapour.x * 2.6, vVapour.y * 1.15) + vVapour.z * 13.7;
  float patches = .06 + .5 * noise(cloth) + .27 * noise(cloth * 2.1 + 17.3) + .14 * noise(cloth * 4.3 + 5.1);
  float threads = noise(vec2(vVapour.x * 13. + patches * 3., vVapour.y * 2.4 + vVapour.z * 5.));
  // Holes open where the air dries it, and near the cup, where fresh vapour still leaves in separate breaths.
  float fresh = exp(-max(vHeight, 0.) / 130.);
  float vapour = smoothstep(.31 + vAge * .2 + fresh * .12, .66 + vAge * .07 + fresh * .04, patches) * (.78 + .4 * threads);
  float thickness = .25 + .45 * vAge;
  float density = vapour / sqrt(vSpread * vSpread + thickness * thickness);
  // The surface does not steam to the same width all the time, so the sides of the column wander.
  float width = .55 + .6 * noise(vec2(vVapour.y * .9, vVapour.z * 5.3 + 31. * step(0., vVapour.x)));
  float edges = 1. - smoothstep(width * .55, min(width, 1.), abs(vVapour.x));
  // A sheet thins out while others are dense, so the column never stands there like a pleated curtain.
  float breath = mix(.2, 1.25, smoothstep(.25, .62, noise(vec2(vVapour.y * .42, vVapour.z * 9.1 + 3.))));
  float life = breath * smoothstep(-.25 * uClearing, uClearing, vHeight) * pow(max(1. - vAge, 0.), 1.5);
  color = vec4(density * edges * life, 0., 0., 0.);
}`;

/** Lay the finished vapour over the picture, lit by what is behind it. */
const COMPOSITE_VERTEX = `${HEADER}${CAMERA}
uniform vec4 uBox;
uniform float uNear;                    // it goes where its cup goes
out vec2 vPoint; out vec2 vPlace;
void main() {
  vPlace = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vPoint = mix(uBox.xy, uBox.zw, vPlace);
  gl_Position = vec4(seenAt(vPoint, uNear) * uView.xy + uView.zw, 0., 1.);
}`;

const COMPOSITE_FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uVapour;
uniform vec4 uBox, uRim;                // the near rim: lowest point, how fast it rises to the left and to the right
uniform float uStrength, uSun;
in vec2 vPoint; in vec2 vPlace;
out vec4 color;
const vec3 SUNLIGHT = vec3(1., .66, .46);
void main() {
  float soft = mix(.6, 2.4, smoothstep(.75, .1, vPlace.y));
  vec2 texel = exp2(soft) / vec2(textureSize(uVapour, 0)) * .5;
  float vapour = 0., veil = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 offset = vec2(i & 1, i >> 1) - .5;
    vapour += textureLod(uVapour, vPlace + mat2(.8, .6, -.6, .8) * offset * texel * 2., soft).r * .25;
    veil += textureLod(uVapour, vPlace + mat2(.8, .6, -.6, .8) * offset * .05, 4.5).r * .25;
  }
  // Near the cup a thin veil hangs behind the folds, or a narrow gap between them would look like a crack.
  vapour = max(vapour, veil * .95 * smoothstep(640., 380., uRim.y - vPoint.y));
  float across = vPoint.x - uRim.x;
  float rim = uRim.y - across * across * (across < 0. ? uRim.z : uRim.w);
  vapour *= smoothstep(1.5, -1.5, vPoint.y - rim);
  // The painting shows no steam yet: it gathers over the cup, then climbs.
  vapour *= smoothstep(0., 1.3, uTime - (1. - vPlace.y) * 1.5);
  float dense = 1. - exp(-vapour * uStrength);
  vec3 behind = softPainting(vPoint, 260.);
  vec3 light = mix(behind * 1.6, SUNLIGHT * uSun, .62);
  color = vec4(light * dense, dense * .55);
  color.rgb += (hash(vPoint) - .5) / 255. * step(.002, dense);
}`;

const MOST_SHEETS = 5, COLUMNS = 60, ROW_COUNT = 90;
const TRIANGLE_POINTS = COLUMNS * (ROW_COUNT - 1) * 6;    // in one sheet

function sheetMesh(gl) {
  const vertices = [], indices = [];
  for (let sheet = 0; sheet < MOST_SHEETS; sheet++) {
    const first = vertices.length / 3;
    for (let row = 0; row < ROW_COUNT; row++) {
      for (let column = 0; column <= COLUMNS; column++) {
        vertices.push(column / COLUMNS * 2 - 1, row, sheet);
        if (row === ROW_COUNT - 1 || column === COLUMNS) continue;
        const a = first + row * (COLUMNS + 1) + column, below = a + COLUMNS + 1;
        indices.push(a, a + 1, below, a + 1, below + 1, below);
      }
    }
  }
  const mesh = createMesh(gl, [3], indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

// For what each value means, see the uniforms above.
const COFFEE = {
  source: [2968, 1158, .23, 195], air: [285, 150, 5], turbulence: 1, clearing: 150, sheets: 5, strength: .29,
  box: [2500, 170, 3460, 1210], rim: [3000, 1193, .00070, .00088], near: NEAR.mug,
};

// The porridge only breathes: a wide, slow, faint warmth.
const PORRIDGE = {
  source: [1950, 1345, .23, 430], air: [170, 95, 5.4], turbulence: .8, clearing: 330, sheets: 3, strength: .12,
  box: [1300, 640, 2620, 1500], rim: [1950, 1560, 0, 0], near: NEAR.bowl,
};

export function createSteam(gl, {bind}) {
  const vapour = createProgram(gl, VERTEX.replace('ROW_COUNT', ROW_COUNT), FRAGMENT);
  const composite = createProgram(gl, COMPOSITE_VERTEX, COMPOSITE_FRAGMENT);
  const mesh = sheetMesh(gl);
  const eddies = createEddies();
  const empty = gl.createVertexArray();

  /** One cup's sheets, added up. */
  function addSheets(time, frame, {source, air, turbulence, clearing, sheets}) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(vapour.program);
    bind(vapour, frame, time);
    gl.uniform4fv(vapour.uniforms.uSource, source);
    gl.uniform3fv(vapour.uniforms.uAir, air);
    gl.uniform4fv(vapour.uniforms.uEddies, eddies.waves);
    gl.uniform3fv(vapour.uniforms.uPushes, eddies.pushes);
    gl.uniform1f(vapour.uniforms.uTurbulence, turbulence);
    gl.uniform1f(vapour.uniforms.uClearing, clearing);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    mesh.draw(0, sheets * TRIANGLE_POINTS);
  }

  /** The finished vapour, over the picture. */
  function lay(time, frame, {box, rim, near, strength, picture}) {
    gl.viewport(0, 0, frame.width, frame.height);
    gl.useProgram(composite.program);
    bind(composite, frame, time);
    setCamera(gl, composite.uniforms, time);
    gl.uniform1f(composite.uniforms.uNear, near);
    gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, picture.texture);
    gl.uniform1i(composite.uniforms.uVapour, OWN_UNIT);
    gl.uniform4fv(composite.uniforms.uBox, box);
    gl.uniform4fv(composite.uniforms.uRim, rim);
    gl.uniform1f(composite.uniforms.uStrength, strength);
    gl.uniform1f(composite.uniforms.uSun, sunlight(time));
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const cups = [PORRIDGE, COFFEE].map(cup => ({
    ...cup, picture: createPicture(gl, {box: cup.box, width: 600, height: 650, format: gl.R16F, mipmaps: true}),
  }));

  return {
    draw(time, frame) {
      for (const cup of cups) {
        cup.picture.draw(own => addSheets(time, own, cup));
        lay(time, frame, cup);
      }
    },
  };
}
