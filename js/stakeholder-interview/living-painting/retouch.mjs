import {PAINTING} from './shaders.mjs';
import {createProgram} from './webgl.mjs';

const VERTEX = `#version 300 es
uniform vec4 uPlace;     // left, top, width, height in painting pixels
out vec2 vInside;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vInside = corner * uPlace.zw;
  gl_Position = vec4((uPlace.xy + vInside) / vec2(${PAINTING[0]}., ${PAINTING[1]}.) * 2. - 1., 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uPatches;
uniform vec4 uPlace; uniform vec2 uFrom;
in vec2 vInside;
out vec4 color;
void main() {
  // A patch repeats the painting along its border, so a short fade hides the join.
  vec2 border = min(vInside, uPlace.zw - vInside);
  color = vec4(texture(uPatches, (uFrom + vInside) / vec2(textureSize(uPatches, 0))).rgb, clamp(min(border.x, border.y) / 6., 0., 1.));
}`;

/**
 * Correct a painting in place, before its smaller copies are made. Each patch is [left, top, width, height] in
 * painting pixels, then its left and top in the picture that holds all patches.
 */
export function retouchPainting(gl, painting, {width, height}, patchesTexture, patches) {
  const {program, uniforms} = createProgram(gl, VERTEX, FRAGMENT);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, painting, 0);
  gl.viewport(0, 0, width, height);
  gl.bindVertexArray(null);
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, patchesTexture);
  gl.uniform1i(uniforms.uPatches, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  for (const [left, top, wide, high, fromLeft, fromTop] of patches) {
    gl.uniform4f(uniforms.uPlace, left, top, wide, high);
    gl.uniform2f(uniforms.uFrom, fromLeft, fromTop);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target);
  gl.deleteProgram(program);
}
