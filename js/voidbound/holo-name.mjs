import { filmWide } from './holo-camera.mjs';

// The one word on the map: the name of the ship, beside her light. All measures are parts of
// the height of the picture.

const word = 'STARGAZER', family = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
// How high a capital is, and where the word begins, counted from the light of the ship. A window
// that stands upright belongs to a phone, where everything is smaller.
const wide = { capital:.0185, aside:[.040,-.034] }, upright = { capital:.027, aside:[.045,-.045] };
const sheet = { wide:1024, high:160, size:128, left:16, base:126 };

export const nameVertex = `#version 300 es
precision highp float;
uniform vec4 box;     // left, top, width, height on the film
out vec2 on;
void main() {
  on = vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1));
  vec2 film = box.xy+on*box.zw;
  gl_Position = vec4(2.*film.x/${filmWide.toFixed(5)}-1.,1.-2.*film.y,0.,1.);
}`;
export const nameLook = `#version 300 es
precision highp float;
in vec2 on;
uniform sampler2D letters;
uniform float ink;
out vec4 color;
void main() { color = vec4(vec3(1.35,.80,.32)*ink*texture(letters,on).r,0.); }`;

// The word on a sheet of its own. The letters are set one by one, because not every browser can space them.
function lettering(gl) {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.wide;
  canvas.height = sheet.high;
  const ctx = canvas.getContext('2d');
  ctx.fillRect(0, 0, sheet.wide, sheet.high);
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${sheet.size}px ${family}`;
  let x = sheet.left;
  for (const letter of word) {
    ctx.fillText(letter, x, sheet.base);
    x += ctx.measureText(letter).width+22;
  }
  const image = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, image);
  // Another picture may be on its way to the card in bands, and that one is turned over.
  const flipped = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipped);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return { image, cap:ctx.measureText('H').actualBoundingBoxAscent };
}

/** The name in the open picture. PASS is its program, LIGHT where the ship stands on the film. */
export function createName(gl, pass) {
  const { image, cap } = lettering(gl);
  const place = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program, name);
  return (light, ink, isUpright) => {
    const { capital, aside } = isUpright ? upright : wide, unit = capital/cap;
    gl.useProgram(pass.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(place('letters'), 0);
    gl.uniform1f(place('ink'), ink);
    gl.uniform4f(place('box'), light[0]+aside[0]-sheet.left*unit, light[1]+aside[1]-sheet.base*unit, sheet.wide*unit, sheet.high*unit);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
