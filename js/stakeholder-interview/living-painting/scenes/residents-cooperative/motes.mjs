import {createMesh, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {SUNBEAMS, SUNLIGHT} from './air.mjs';

/** Fine dust that lights up where a shaft of sun reaches it, above everybody's head. */
const COUNT = 420;
const AREA = [560, 470, 1400, 480];       // where it floats: left, top, width, height

const VERTEX = `${HEADER}
layout(location = 0) in vec4 aMote;       // its place in the area (0 to 1), nearness, and its own rhythm
layout(location = 1) in vec2 aCorner;
uniform float uTime, uPixel;
out vec2 vCorner; out vec2 vPlace; out float vNear; out float vShine;
const vec4 AREA = vec4(${AREA.map(value => value.toFixed(1)).join(', ')});
void main() {
  float near = aMote.z, own = aMote.w * 6.2832;
  // It sinks and drifts with the air, leaves at one side and returns at the other while it is dark.
  vec2 along = fract(aMote.xy + uTime * vec2(.0042, .0021) * mix(.5, 2.2, near) * mix(.6, 1.4, aMote.w));
  vec2 edge = smoothstep(vec2(0.), vec2(.1), along) * smoothstep(vec2(1.), vec2(.9), along);
  vec2 stray = vec2(sin(uTime * .43 + own) + .5 * sin(uTime * .97 + own * 3.), sin(uTime * .37 + own * 2.)) * mix(7., 24., near);
  vPlace = AREA.xy + along * AREA.zw + stray;
  // It tumbles, so its shine comes and goes.
  vShine = edge.x * edge.y * (.45 + .55 * sin(uTime * mix(.5, 1.3, aMote.w) + own * 5.));
  float size = mix(1.5, 4.2, near * near);
  float shown = max(size, uPixel * .8);
  vShine *= size / shown;
  vNear = near;
  vCorner = aCorner;
  gl_Position = vec4((vPlace + aCorner * shown * 2.) * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}${SUNLIGHT}${SUNBEAMS}
in vec2 vCorner; in vec2 vPlace; in float vNear; in float vShine;
out vec4 color;
void main() {
  float disc = exp(-4. * dot(vCorner, vCorner)) - .018;
  if (disc <= 0. || vShine <= 0.) discard;
  float sun = sunbeams(vPlace) * sunlight(vPlace) * smoothstep(.5, 3., uTime);
  color = vec4(vec3(1., .8, .52) * disc * vShine * sun * mix(.45, .6, vNear), 0.);
}`;

/** A fixed scatter: the golden ratio spreads the motes evenly without rows. */
function scatter(index) {
  const spread = step => (index * step + .5) % 1;
  return [spread(.754877666), spread(.569840291), spread(.618033989) ** 2, spread(.414213562)];
}

export function createMotes(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const vertices = [];
  const indices = [];
  for (let mote = 0; mote < COUNT; mote++) {
    const base = mote * 4;
    for (const corner of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vertices.push(...scatter(mote), ...corner);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const mesh = createMesh(gl, [4, 2], indices);
  mesh.update(new Float32Array(vertices));
  return {
    draw(time, frame) {
      gl.useProgram(program.program);
      bind(program, frame, time);
      mesh.draw();
    },
  };
}
