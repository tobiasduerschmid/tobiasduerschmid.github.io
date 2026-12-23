import {createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, FULL_FRAME_VERTEX} from '../../shaders.mjs';
import {createRain} from './drops.mjs';
import {CLOUD_SHADE, SUNLIGHT, shadowLean, sunStrength} from './light.mjs';
import {BEHIND_PLANT, createPlant} from './plant.mjs';
import {RECORDER} from './recorder.mjs';
import {CITY, GLASS} from './window.mjs';

export {retouch} from './retouch.mjs';

export const images = {
  retouch: {file: 'retouch.webp'},
  city: {file: 'city.webp', mipmaps: true}, rivulets: {file: 'rivulets.webp', mipmaps: true},
  leavesA: {file: 'leaves-a.webp'}, leavesB: {file: 'leaves-b.webp'}, under: {file: 'under.webp', mipmaps: true},
  bare: {file: 'bare.webp', mipmaps: true}, behindLeaves: {file: 'behind-leaves.webp'},
  light: {file: 'light.webp'}, sway: {file: 'sway.webp'},
};

/* Electric light does not follow the sun: the kitchen lamp, and the recorder's own. */
const LAMPS = `
float lampLit(vec2 p) { return max(within(p, vec4(1100., -99., 1960., 330.), 60.), lamp(p, vec2(3158., 766.), 70.)); }
`;

const ROOM = `${FRAGMENT_HEADER}${CITY}${GLASS}${BEHIND_PLANT}${CLOUD_SHADE}${SUNLIGHT}${LAMPS}${RECORDER}
in vec2 vPoint;
out vec4 color;
void main() {
  vec3 seen = painting(vPoint);
  if (vPoint.x < PLANT_BOX.z && vPoint.y < PLANT_BOX.w) seen = behindPlant(vPoint);
  float outside = glass(vPoint);
  if (outside < 1.) {
    vec3 lit = throughCloud(seen * wanderingLight(vPoint), 1. - lampLit(vPoint));
    seen = outside > 0. ? mix(lit, seen * weather(vPoint), outside) : lit;
  } else {
    seen *= weather(vPoint);
  }
  seen = wetLedge(vPoint, seen);
  if (within(vPoint, RECORDER_BOX, 1.) > 0.) seen = recorder(vPoint, seen);
  color = vec4(seen, 1.);
}`;

export function createScene(gl, {bind}) {
  const room = createProgram(gl, FULL_FRAME_VERTEX, ROOM);
  const rain = createRain(gl, {bind});
  const plant = createPlant(gl, {bind});
  const empty = gl.createVertexArray();
  return {
    draw(time, frame) {
      gl.disable(gl.BLEND);
      gl.useProgram(room.program);
      bind(room, frame, time);
      plant.placeVines(room, time);
      gl.uniform1f(room.uniforms.uSun, sunStrength(time));
      gl.uniform2f(room.uniforms.uShadows, ...shadowLean(time));
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      rain.draw(time, frame);
      plant.draw(time, frame);
    },
  };
}
