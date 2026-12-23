import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {smoothstep} from '../../../solid.mjs';
import {createMesh, createProgram} from '../../../webgl.mjs';
import {UNVEILED} from './sheets.mjs';

/**
 * The greenhouse without the two walkers, and what they do to it. The plate shows plants, planter and floor
 * where they stood, with their trolleys, shadows and reflections gone. The painted shade puts those back for the
 * first moment, and leaves with the walkers.
 */

const ROOM = [716, 984, 1760, 1830];
const FLOOR_BEGINS = 1326;                // below this row the painted shade lies on the floor
const BETWEEN = 1078;                    // left of this line everything belongs to the far walker

const vec4 = values => `vec4(${values.map(value => `${value}.`).join(', ')})`;

/**
 * The room without the two walkers, for any shader of the scene. With these images among the scene's own, and `glsl`
 * after the fragment header, `withoutPeople(p)` takes the place of `painting(p)`.
 */
export const places = {
  images: {peopleRoom: {file: 'people-room.webp', mipmaps: true}},
  glsl: `
uniform sampler2D uPeopleRoom;
${UNVEILED}
const vec4 PEOPLE_ROOM = ${vec4(ROOM)};
vec3 withoutPeople(vec2 p) {
  vec3 seen = painting(p);
  if (any(lessThan(p, PEOPLE_ROOM.xy)) || any(greaterThan(p, PEOPLE_ROOM.zw))) return seen;
  vec4 cleared = sharpWithAlpha(uPeopleRoom, boxed(p, PEOPLE_ROOM), PEOPLE_ROOM.zw - PEOPLE_ROOM.xy);
  return mix(seen, cleared.rgb, unveiled(cleared.a));
}`,
};

/** How far the floor has lost its painted shadow. The shadow that travels takes over by the same measure. */
export const rolledAt = gone => smoothstep(0, .14, gone);
/** What hugs the painted figures, such as the light along their edges, goes the moment they move. */
const looseAt = gone => smoothstep(0, .012, gone);

const VERTEX = `${HEADER}
layout(location = 0) in vec2 aCorner;
out vec2 vPoint;
void main() { vPoint = aCorner; gl_Position = vec4(aCorner * uView.xy + uView.zw, 0., 1.); }`;

function createRoomPiece(gl, {bind}, fragment) {
  const program = createProgram(gl, VERTEX, `${FRAGMENT_HEADER}${fragment}`);
  const [left, top, right, bottom] = ROOM;
  const mesh = createMesh(gl, [2], [0, 1, 2, 0, 2, 3]);
  mesh.update(new Float32Array([left, top, right, top, right, bottom, left, bottom]));
  return (time, frame, prepare) => {
    gl.useProgram(program.program);
    bind(program, frame, time);
    prepare?.(program.uniforms);
    mesh.draw();
  };
}

/** Draws the empty places over any picture of the greenhouse. */
export const createEmptyRoom = (gl, tools) => createRoomPiece(gl, tools, `${places.glsl}
in vec2 vPoint;
out vec4 color;
void main() { color = vec4(withoutPeople(vPoint), 1.); }`);

/** The painted shadows and reflections over the empty places, as a share of the light there. */
export function createPaintedShade(gl, tools) {
  const draw = createRoomPiece(gl, tools, `
uniform sampler2D uPeopleShade;
uniform vec4 uLeft;                      // how far the glow and the ground have been left, for the far and the near walker
in vec2 vPoint;
out vec4 color;
void main() {
  vec3 shade = texture(uPeopleShade, boxed(vPoint, ${vec4(ROOM)})).rgb;
  float onWall = clamp((${FLOOR_BEGINS}. - vPoint.y) / 8., 0., 1.);
  vec2 left = vPoint.x < ${BETWEEN}. ? uLeft.xy : uLeft.zw;
  // Half strength leaves the light as it is, so that the painting may be brighter than the empty room as well.
  color = vec4(mix(shade, vec3(.5), mix(left.y, left.x, onWall)), 1.);
}`);
  return {
    /** `gone` lists how many metres the far and the near walker have come. */
    draw(time, frame, gone) {
      if (Math.min(...gone.map(rolledAt)) === 1) return;
      gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
      draw(time, frame, uniforms => gl.uniform4fv(uniforms.uLeft, gone.flatMap(metres => [looseAt(metres), rolledAt(metres)])));
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
  };
}
