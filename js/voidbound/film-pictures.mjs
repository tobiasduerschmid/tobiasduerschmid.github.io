// Puts finished pictures over each other: a view of the engine as it is, or several that melt into one another.
const vertex = `#version 300 es
out vec2 uv;
void main() { uv = vec2(gl_VertexID%2,gl_VertexID/2)*2.; gl_Position = vec4(uv*2.-1.,0.,1.); }`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D picture;
uniform float share;
uniform float bright;
uniform vec4 place; // where the picture lies: its lower left corner and its size
uniform sampler2D mask;
uniform bool masked; // only where the mask is white
void main() {
  vec2 at = (uv-place.xy)/place.zw;
  if (min(at.x,at.y) < 0. || max(at.x,at.y) > 1.) discard;
  vec4 taken = texture(picture,at);
  float seen = share*taken.a;
  if (masked) seen *= texture(mask,uv).r;
  color = vec4(taken.rgb*bright,seen);
}`;

const whole = [0, 0, 1, 1];
/** STATE: layers, from the lowest up: { picture, share, bright, place, mask }, all places from the lower left, 0 to 1. */
export function createFilmPictures(gl, compile) {
  const pass = compile(gl, fragment, vertex);
  let empty, places;
  return {
    pictures:[],
    advance() {
      empty ??= gl.createVertexArray();
      places ??= Object.fromEntries(['picture','share','bright','place','mask','masked'].map(name => [name, gl.getUniformLocation(pass.program, name)]));
      return true;
    },
    draw(time, textures, { layers }) {
      gl.useProgram(pass.program);
      gl.bindVertexArray(empty);
      gl.uniform1i(places.picture, 0);
      gl.uniform1i(places.mask, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (const { picture, share = 1, bright = 1, place = whole, mask } of layers) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, mask ?? null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, picture);
        gl.uniform1f(places.share, share);
        gl.uniform4f(places.place, ...place);
        gl.uniform1i(places.masked, mask ? 1 : 0);
        gl.uniform1f(places.bright, bright);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
    release() {
      gl.deleteProgram(pass.program);
      if (empty) gl.deleteVertexArray(empty);
      empty = places = undefined;
    },
  };
}
