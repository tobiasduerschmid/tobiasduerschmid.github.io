import {drift} from '../../motion.mjs';
import {FULL_FRAME_VERTEX} from '../../shaders.mjs';
import {combine, cross, rotation, unit} from '../../solid.mjs';
import {createMesh, createProgram} from '../../webgl.mjs';
import {antennaParts, dishParts, SURFACES} from './model.mjs';
import {createCraftParts, facing, LENS, relayPose, view} from './rig.mjs';
import {BACKGROUND, BOWL_FRAGMENT, PAINTED_FRAGMENT, PANEL_FRAGMENT, PART_VERTEX, STAR_FRAGMENT, STAR_VERTEX, TURNED_FRAGMENT} from './shaders.mjs';
import {RISING_STARS, STARS} from './stars.mjs';

export {retouch} from './retouch.mjs';
export const antialias = true;
export const images = {
  retouch: {file: 'retouch.webp'},
  // Clean surfaces for the parts drawn from their geometry.
  surfaces: {file: 'surfaces.webp', mipmaps: true, maxLod: 2}, bowl: {file: 'bowl.webp', mipmaps: true}, panel: {file: 'panel.webp', mipmaps: true},
  // Mattes for the parts that stay painted, and what lies behind everything that moves.
  matte: {file: 'matte.webp'}, body: {file: 'body.webp', mipmaps: true}, sky: {file: 'sky.webp', mipmaps: true},
  halo: {file: 'halo.webp'}, glow: {file: 'glow.webp'}, glint: {file: 'glint.webp'}, haze: {file: 'haze.webp'}, light: {file: 'light.webp'},
};

// Mars as its painted horizon places it: the direction of its centre, and our distance from it in planet radii.
const NADIR = unit([-.19479, .965113, .174969]);
const DISTANCE = 1.031224;
const HORIZON = Math.asin(1 / DISTANCE);
const ZENITH = NADIR.map(value => -value);
// Fly towards this point of the horizon.
const HEADING = unit([(2250 - 1920) / LENS, (1449 - 1080) / LENS, 1]);
const ORBIT_AXIS = unit(cross(HEADING, ZENITH));
const ORBIT_SPEED = .00078;        // radians a second; the low orbit in the painting really moves this fast

/** How far the ground has turned. Someone who lingers sees the craft ease into a hover. */
export const orbitAngle = time => ORBIT_SPEED * drift(time, {steady: 27, settle: 9});

const UP = [0, 1, 0];
const onBoom = (pose, {pivot, axis, turn}) => ({pivot, axis, angles: [turn * pose.sun, 0]});
const JOINTS = {
  dish: pose => ({pivot: [2010, 755, 0], axis: [-.5744, -.8186, 0], angles: [pose.open, pose.swing]}),
  antenna: pose => ({pivot: [1975, 1224, 0], axis: [0, 0, 1], angles: [pose.antenna, 0]}),
  left: onBoom, right: onBoom,
  none: () => ({pivot: [0, 0, 0], axis: UP, angles: [0, 0]}),
};
// Which channel of the matte cuts a painted part out, and the patches of glow it carries (halo.webp says whose is whose).
const PAINTED = {
  yoke: {matte: 0, glow: [0, 0]}, body: {matte: 1, glow: [1, 2]}, cable: {matte: 2, glow: [3, 3]},
  rimGlow: {matte: -1, glow: [4, 5]}, feedGlow: {matte: -1, glow: [6, 6]},
};
// Painted pixels the sun's reflection slides for each unit its panel's surface turns. A flat mirror would throw it
// four times as far; this is as fast as the eye can follow.
const GLINT_THROW = 1600;

// The far array lies in a little more haze.
const PANEL_TINT = {left: [1, 1, 1], right: [1.16, 1.13, 1.05]};

function programFor({name}) {
  if (name in PAINTED) return 'painted';
  return name === 'panel' || name === 'bowl' ? name : 'turned';
}

/** Which way round a solid's visible triangles run in the picture, so the far side can be left out. */
function visibleWinding(gl, {points, triangles}) {
  let turn = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => points[triangles[i + k]]);
    if ([a, b, c].some(({normal}) => normal[2] < .2)) continue;
    turn += (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }
  return turn < 0 ? gl.CCW : gl.CW;
}

/** All parts in one buffer, from back to front. */
function buildCraft(gl) {
  const vertices = [];
  const indices = [];
  const dish = dishParts().map(part => ({...part, joint: 'dish'}));
  const antenna = antennaParts().map(part => ({...part, joint: 'antenna'}));
  const parts = [...createCraftParts(), ...antenna, ...dish].map(({points, triangles, ...part}) => {
    const base = vertices.length / 11;
    for (const {x, y, z, hold = 1, face = [0, 0], normal = [0, 0, 0]} of points) {
      vertices.push(...view.lift(x, y, z), hold, x, y, ...face, ...normal);
    }
    const first = indices.length;
    for (const index of triangles) indices.push(base + index);
    const solid = Boolean(points[0].normal);
    return {...part, first, count: triangles.length, program: programFor(part), winding: solid && visibleWinding(gl, {points, triangles})};
  });
  const mesh = createMesh(gl, [3, 1, 2, 2, 3], indices);
  mesh.update(new Float32Array(vertices));
  return {parts, mesh};
}

function buildStars(gl) {
  const vertices = [];
  const indices = [];
  const add = (sky, picture, moving) => {
    const base = vertices.length / 7;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vertices.push(...sky, ...picture, x * 15, y * 15, moving);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const star of STARS) add(star, star, 0);
  for (const star of STARS) add(star, star, 1);
  for (const [x, y, like] of RISING_STARS) add([x, y], STARS[like], 1);
  const mesh = createMesh(gl, [2, 2, 3], indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

export function createScene(gl, {bind}) {
  const background = createProgram(gl, FULL_FRAME_VERTEX, BACKGROUND);
  const starry = createProgram(gl, STAR_VERTEX, STAR_FRAGMENT);
  const programs = {
    painted: createProgram(gl, PART_VERTEX, PAINTED_FRAGMENT), panel: createProgram(gl, PART_VERTEX, PANEL_FRAGMENT),
    bowl: createProgram(gl, PART_VERTEX, BOWL_FRAGMENT), turned: createProgram(gl, PART_VERTEX, TURNED_FRAGMENT),
  };
  const stars = buildStars(gl);
  const {parts, mesh} = buildCraft(gl);
  const empty = gl.createVertexArray();

  function drawSpace(time, frame) {
    const turned = orbitAngle(time);
    gl.disable(gl.BLEND);
    gl.useProgram(background.program);
    bind(background, frame, time);
    gl.uniformMatrix3fv(background.uniforms.uGround, false, rotation(ORBIT_AXIS, -turned));
    gl.uniform3fv(background.uniforms.uNadir, NADIR);
    gl.uniform2f(background.uniforms.uOrbit, DISTANCE, LENS);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(starry.program);
    bind(starry, frame, time);
    gl.uniformMatrix3fv(starry.uniforms.uSpin, false, rotation(ORBIT_AXIS, turned));
    gl.uniform1f(starry.uniforms.uLens, LENS);
    gl.uniform3fv(starry.uniforms.uNadir, NADIR);
    gl.uniform1f(starry.uniforms.uHorizon, HORIZON);
    stars.draw();
  }

  function usePartProgram({program, uniforms}, frame, time, pose, craft) {
    gl.useProgram(program);
    bind({uniforms}, frame, time);
    gl.uniform3f(uniforms.uLens, 1920, 1080, LENS);
    gl.uniform3f(uniforms.uCraftPivot, 1800, 820, 0);
    gl.uniform3f(uniforms.uDrift, ...pose.drift, 0);
    gl.uniformMatrix3fv(uniforms.uCraft, false, craft);
    gl.uniform3fv(uniforms.uSecondAxis, UP);
  }

  function setMaterial(part, uniforms, pose) {
    if (part.program === 'turned') {
      gl.uniform4fv(uniforms.uSurface, SURFACES[part.name]);
      gl.uniform2fv(uniforms.uSurfaceSize, SURFACES.size);
    } else if (part.program === 'panel') {
      // As the surface tips one way, the reflection runs the other way.
      const tipped = facing(part, pose.sun);
      gl.uniform2f(uniforms.uGlintShift, ...[0, 1].map(i => (tipped[i] - part.normal[i]) * GLINT_THROW));
      gl.uniform3fv(uniforms.uTint, PANEL_TINT[part.joint]);
    } else if (part.program === 'painted') {
      const {matte, glow} = PAINTED[part.name];
      gl.uniform1i(uniforms.uPart, matte);
      gl.uniform2i(uniforms.uOwn, ...glow);
      // Most of the glow above the arrays comes from the reflection at their edge, and leaves with it.
      gl.uniform1f(uniforms.uGlowing, part.name === 'yoke' ? 1 - .75 * Math.min(1, pose.sun / .1) : 1);
    }
  }

  return {
    draw(time, frame) {
      drawSpace(time, frame);
      const pose = relayPose(time);
      const craft = combine(rotation([0, 0, 1], pose.roll), combine(rotation([1, 0, 0], pose.pitch), rotation(UP, pose.yaw)));
      let current;
      for (const part of parts) {
        const program = programs[part.program];
        if (program !== current) usePartProgram(program, frame, time, pose, craft);
        current = program;
        const {pivot, axis, angles} = JOINTS[part.joint ?? 'none'](pose, part);
        gl.uniform3fv(program.uniforms.uPivot, pivot);
        gl.uniform3fv(program.uniforms.uAxis, axis);
        gl.uniform2f(program.uniforms.uAngles, ...angles);
        setMaterial(part, program.uniforms, pose);
        if (part.winding) {
          gl.enable(gl.CULL_FACE);
          gl.frontFace(part.winding);
        } else {
          gl.disable(gl.CULL_FACE);
        }
        mesh.draw(part.first, part.count);
      }
      gl.disable(gl.CULL_FACE);
    },
  };
}
