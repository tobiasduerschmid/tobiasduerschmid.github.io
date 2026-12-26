import { waitForCard } from './card-pace.mjs';

// The gas of the star, painted once on the six sides of cubes, see `heatShader` and `cellShader` in cathedral-shaders.mjs.

/** An empty cube, SIZE texels wide. */
export function cubeOf(gl, size, format) {
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, image);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1+Math.floor(Math.log2(size)), format, size, size);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, name, value);
  return image;
}
/** So many rows of a cube are painted at once, and so many milliseconds without a break. More would hold up the running film: one saw it falter. */
const rowsAtOnce = 32, atMost = 4;
/** Paints a cube in bands, for the film goes on meanwhile, and gives it at the end. USE begins the program, and SIDE is its uniform for which side is painted. */
export function *paintCube(gl, size, format, use, side) {
  const image = cubeOf(gl, size, format), frame = gl.createFramebuffer(), empty = gl.createVertexArray(), bands = Math.max(1, size/rowsAtOnce);
  let began = performance.now();
  for (let i=0; i<6; i++) for (let k=0; k<bands; k++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X+i, image, 0);
    gl.viewport(0, 0, size, size);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, size*k/bands, size, size/bands);
    use();
    gl.uniform1i(side(), i);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    waitForCard(gl);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
    if (performance.now()-began < atMost) continue;
    yield;
    began = performance.now();
  }
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, image);
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.deleteFramebuffer(frame);
  gl.deleteVertexArray(empty);
  yield;
  return image;
}
