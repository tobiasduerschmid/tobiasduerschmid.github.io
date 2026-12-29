// Production-side extraction of the fitted 3D skull, eyelids, jaw and hair in
// the recorded pose. This runs only in a muted headless browser for Blender.
import { portraitPasses } from '/js/face-engine/portrait-pass.mjs';
import { faces, portraitModel, vertexSize } from '/js/voidbound/crew-geometry.mjs';
import { castSophia, heldTime } from '/js/film-portrait-cast.mjs';

function copyUniforms(gl, source, target) {
  const count = gl.getProgramParameter(target, gl.ACTIVE_UNIFORMS);
  gl.useProgram(target);
  for (let i=0; i<count; i++) {
    const { name, type } = gl.getActiveUniform(target, i);
    const read = gl.getUniformLocation(source, name), write = gl.getUniformLocation(target, name);
    if (read === null) continue;
    const value = gl.getUniform(source, read);
    if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(write, false, value);
    else if (type === gl.BOOL || type === gl.INT) gl.uniform1i(write, Number(value));
    else if (type === gl.FLOAT) gl.uniform1f(write, value);
    else gl['uniform' + value.length + 'fv'](write, value);
  }
}

// The original vertex stage knows mandible weights and the angle of the neck.
function capturePass(gl) {
  portraitPasses(gl, 1, () => {}, true).skin.resume();
  const source = gl.getParameter(gl.CURRENT_PROGRAM), capture = gl.createProgram();
  const vertex = gl.getAttachedShaders(source).find(shader => gl.getShaderParameter(shader, gl.SHADER_TYPE) === gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fragment, '#version 300 es\nprecision highp float; out vec4 outColour; void main(){outColour=vec4(0.);}');
  gl.compileShader(fragment);
  gl.attachShader(capture, vertex);
  gl.attachShader(capture, fragment);
  gl.transformFeedbackVaryings(capture, ['position', 'gl_Position'], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(capture);
  if (!gl.getProgramParameter(capture, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(capture));
  copyUniforms(gl, source, capture);
  return capture;
}

function uploadHead(gl, points) {
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  let offset = 0;
  [4, 3, 4, 1, 1, 1, 3, 3, 3, 2, 4, 1, 1, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, vertexSize*4, offset*4);
    offset += size;
  });
}

function positions(gl, mesh) {
  const count = mesh.points.length/vertexSize, posed = new Float32Array(count*7);
  const pass = capturePass(gl);
  uploadHead(gl, mesh.points);
  const out = gl.createBuffer();
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, out);
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, posed.byteLength, gl.STREAM_READ);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out);
  gl.enable(gl.RASTERIZER_DISCARD);
  gl.beginTransformFeedback(gl.POINTS);
  gl.drawArrays(gl.POINTS, 0, count);
  gl.endTransformFeedback();
  gl.disable(gl.RASTERIZER_DISCARD);
  gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, posed);
  gl.deleteProgram(pass);
  const status = gl.getError();
  if (status || !posed.every(Number.isFinite) || !posed.some(v => v !== 0)) throw Error('Invalid pose ' + status);
  return posed;
}

function encoded(data) {
  const bytes = new Uint8Array(data.buffer), chunks = [];
  for (let offset=0; offset<bytes.length; offset+=24576) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset+24576))));
  }
  return chunks.join('');
}

export async function capture() {
  const { texture, pose, dispose } = await castSophia(4096);
  const material = texture.toDataURL('image/png').split(',')[1];
  const mesh = portraitModel(faces.hana, false);
  const vertices = positions(texture.getContext('webgl2'), mesh);
  const { starts, hairCount } = mesh;
  const meta = { pose, starts, at:heldTime, hairCount, side:724, depth:1440 };
  dispose();
  return { meta, material, vertices:encoded(vertices), faces:encoded(new Uint32Array(mesh.triangles)) };
}
