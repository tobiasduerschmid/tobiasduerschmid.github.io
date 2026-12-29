import { completion } from '../face-engine/card.mjs';
import { hasFilmDetail } from './film-detail.mjs';

const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

function link(gl, source, vertices = vertex) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertices], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(type);
    const fine = hasFilmDetail(gl) && code.includes('FILM_DETAIL');
    gl.shaderSource(shader, fine ? code.replace('#version 300 es', '#version 300 es\n#define FILM_DETAIL 1') : code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

// An unused uniform has a null location for the lifetime of the linked
// program. Remember that answer too, including in passes linked ahead of time.
export function uniformLocation(gl, pass, name) {
  const { uniforms } = pass;
  if (!Object.hasOwn(uniforms, name)) uniforms[name] = gl.getUniformLocation(pass.program, name);
  return uniforms[name];
}

function resolvePass(gl, program) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  for (const name of ['time', 'phase', 'resolution', 'plate', 'glass', 'basalt', 'clouds', 'frame', 'alloy', 'amount', 'dayMap', 'nightMap', 'plating', 'shadowMap', 'light', 'nebula', 'cyclone']) uniforms[name] = gl.getUniformLocation(program, name);
  return { program, uniforms };
}

export function compile(gl, source, vertices) {
  return resolvePass(gl, link(gl, source, vertices));
}

// Checking LINK_STATUS immediately can stall the current shot for the
// whole shader compile. Collect uniform locations once the driver is
// finished, or synchronously on first use if the viewer jumps ahead.
// `settled` resolves when nothing has to wait for the program any more.
export function preloadPass(gl, source, vertices) {
  const program = link(gl, source, vertices);
  const complete = completion(gl, program);
  let pass, settle;
  const settled = new Promise(resolve => { settle = resolve; });
  function poll() {
    if (pass !== undefined || gl.isContextLost()) return settle();
    if (complete()) {
      pass = resolvePass(gl, program);
      settle();
    } else requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
  function ready() {
    if (pass === undefined) pass = resolvePass(gl, program);
    if (!pass) throw new Error('Scene program unavailable');
    return pass;
  }
  return {
    settled,
    get program() { return ready().program; },
    get uniforms() { return ready().uniforms; },
  };
}
