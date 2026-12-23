import {createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, FULL_FRAME_VERTEX} from '../../shaders.mjs';
import {CAMERA, DEPTH, setCamera} from './camera.mjs';
import {setRoomLight, setTableLight} from './light.mjs';
import {createPlant} from './plant.mjs';
import {ROOM} from './room.mjs';
import {createSteam} from './steam.mjs';
import {setValleyUniforms, VALLEY} from './valley.mjs';

export {retouch} from './retouch.mjs';

/** Corrections to the painting, mattes, and what the camera or a movement uncovers. */
export const images = {
  retouch: {file: 'retouch.webp'}, matte: {file: 'matte.webp'}, sky: {file: 'sky.webp', mipmaps: true},
  plain: {file: 'plain.webp', mipmaps: true}, masts: {file: 'masts.webp', mipmaps: true}, table: {file: 'table.webp'},
  bars: {file: 'bars.webp', mipmaps: true}, things: {file: 'things.webp'}, behind: {file: 'behind.webp', mipmaps: true},
  wall: {file: 'wall.webp', mipmaps: true}, stems: {file: 'stems.webp', mipmaps: true}, leaves: {file: 'leaves.webp', mipmaps: true},
};

const BACKGROUND = `${FRAGMENT_HEADER}
bool inside(vec2 p, vec4 box) { return p.x > box.x && p.y > box.y && p.x < box.z && p.y < box.w; }
${CAMERA}${DEPTH}${ROOM}${VALLEY}
in vec2 vPoint;
out vec4 color;
vec3 roomAndValley(vec2 seen) {
  vec2 p = roomAt(seen);
  float opening = inside(p, WINDOW) ? matte(uMatte, p, WINDOW).r : 0.;
  vec3 view = opening < 1. ? room(p) : vec3(0.);
  return opening > 0. ? mix(view, valley(paintedAt(seen, VALLEY_NEAR)), opening) : view;
}

void main() {
  vec4 things = thingsOnTable(vPoint);
  color = vec4(things.a < 1. ? things.rgb + (1. - things.a) * roomAndValley(vPoint) : things.rgb, 1.);
}`;

export function createScene(gl, {bind}) {
  const background = createProgram(gl, FULL_FRAME_VERTEX, BACKGROUND);
  const plant = createPlant(gl, {bind});
  const steam = createSteam(gl, {bind});
  const empty = gl.createVertexArray();
  return {
    draw(time, frame) {
      gl.disable(gl.BLEND);
      gl.useProgram(background.program);
      bind(background, frame, time);
      setCamera(gl, background.uniforms, time);
      setRoomLight(gl, background.uniforms, time);
      setTableLight(gl, background.uniforms, time);
      setValleyUniforms(gl, background.uniforms, time);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      plant.draw(time, frame);
      steam.draw(time, frame);
    },
  };
}
