import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {grid} from '../../../solid.mjs';
import {createMesh, createProgram} from '../../../webgl.mjs';
import {BEHIND_DOOR, groundAt, THROUGH_DOOR} from './airlock.mjs';
import {CENTRE, LENS, seen, standing} from './floor.mjs';

/**
 * Soft shadows on the floor. Most light comes from the whole sky behind the roof, so they are dark close to what
 * casts them. The low sun stands beyond the upper right corner and draws them out a little, towards us and to the left.
 */

const VERTEX = `${HEADER}
layout(location = 0) in vec3 aSeen;
layout(location = 1) in vec4 aPlace;     // metres from the middle of the shadow, and half its size
layout(location = 2) in vec2 aLook;      // how dark, and how soft in metres
out vec4 vPlace; out vec2 vLook; out vec2 vPoint; out float vBehind;
${BEHIND_DOOR}
void main() {
  vPlace = aPlace; vLook = aLook; vPoint = aSeen.xy;
  vBehind = behindDoor((aSeen.x - ${CENTRE}.) * aSeen.z / ${LENS}., aSeen.z);
  gl_Position = vec4((aSeen.xy * uView.xy + uView.zw) * aSeen.z, 0., aSeen.z);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}
in vec4 vPlace; in vec2 vLook; in vec2 vPoint; in float vBehind;
out vec4 color;
${THROUGH_DOOR}
void main() {
  // A rounded box; a small one is an ellipse.
  float corner = min(vPlace.z, vPlace.w);
  vec2 beyond = max(abs(vPlace.xy) - vPlace.zw + corner, 0.);
  float edge = length(beyond) - corner;
  float dark = vLook.x * (1. - smoothstep(-vLook.y, vLook.y, edge)) * throughDoor(vPoint, vBehind);
  color = vec4(mix(vec3(1.), vec3(.3, .24, .24), dark), 1.);
}`;

const FROM_THE_SUN = -148 * Math.PI / 180;

/** Where the sun throws the shadow of something that stands here. It has faded before it is as long as the thing is tall. */
export const sunShadow = at => ({stance: standing(at, FROM_THE_SUN), middle: [.34, 0], soft: .17, sunlit: true});

const PATCH = grid(4, 4, (u, v) => [2 * u - 1, 2 * v - 1]);      // fine enough to lie on the ramp and its edges

export function createShadows(gl, {bind}, most) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const corners = PATCH.points.length;
  const mesh = createMesh(gl, [3, 4, 2], Array.from({length: most}, (_, i) => PATCH.triangles.map(corner => i * corners + corner)).flat());
  const vertices = new Float32Array(most * corners * 9);
  return {
    /** Each shadow lies in a stance: its middle and half size, ahead and to the right in metres. */
    draw(shadows, time, frame) {
      shadows.forEach(({stance, middle, size, dark, soft}, i) => {
        PATCH.points.forEach(([u, v], corner) => {
          const forward = u * (size[0] + soft), side = v * (size[1] + soft);
          const [x, , z] = stance.place(middle[0] + forward, middle[1] + side, 0);
          vertices.set([...seen([x, groundAt([x, z]), z]), forward, side, ...size, dark, soft], (i * corners + corner) * 9);
        });
      });
      mesh.update(vertices);
      gl.useProgram(program.program);
      bind(program, frame, time);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      mesh.draw(0, shadows.length * PATCH.triangles.length);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
  };
}
