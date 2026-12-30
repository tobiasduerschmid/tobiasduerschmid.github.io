import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bendsOf } from './archive-suit-fingers.mjs';
import { dress } from './archive-suit-dress.mjs';
import { foldsOf, framesOf } from './archive-suit-frames.mjs';
import { linesOf, manyLines } from './archive-suit-shade.mjs';
import { frames as manyFrames } from './archive-suit-kinds.mjs';

// What a suit is made of and how it moves, for three.js. The graphics card puts every point where the pose of this moment has it, in the picture and in every shadow map alike: archive-suit-standing.mjs. What it looks like there is in archive-suit-look.mjs.

/**
 * The suit of somebody: CLOTH is what `clothMaps` has made, AROUND are the panoramas of archive-around.mjs, OWNER is the colour of the bands, and PERSON 0 for her and 1 for him. `pieces` are its materials, each { material, shades }: `hard`, `torso`, `cap`,
 * `arm`, `leg`, `waist`, `finger` and `palm`. `wear(pose, wears, before, every)` puts it on: a pose of glass-suit-pose.mjs or glass-swim.mjs with the grips of both hands, and the poses of the last moments, the latest first, EVERY so many seconds.
 * `lit(gold, night, outside, dazzled)` tells how much of both is in the hall that its metal mirrors, and with OUTSIDE 1 it mirrors the night of the crater instead. DAZZLED is how far the gold still blinds our eyes, see archive-dazzled.mjs.
 */
export function createSuit(cloth, around, owner, person) {
  const uniforms = {
    retainer:{ value:new T.Vector2(1, 0) },
    bones:{ value:Array.from({ length:8 }, () => new T.Matrix4()) }, limbs:{ value:Array.from({ length:16 }, () => new T.Vector3()) }, build:{ value:new T.Vector2(1, 1) }, late:{ value:new T.Vector3() }, fingers:{ value:Array.from({ length:10 }, () => new T.Vector4()) },
    owner:{ value:new T.Color(...owner) }, ...around.shared, lines:{ value:Array.from({ length:2*manyLines }, () => new T.Vector3()) }, tall:{ value:1 }, goldAround:{ value:0 }, dazzled:{ value:0 }, nightAround:{ value:.6 }, outside:{ value:0 }, thrownBack:{ value:new T.Color(0, 0, 0) }, nearLamp:{ value:0 },
    frames:{ value:Array.from({ length:manyFrames }, () => new T.Matrix4()) }, shifts:{ value:[new T.Vector3(), new T.Vector3()] }, fronts:{ value:Array.from({ length:4 }, () => new T.Vector3()) }, twists:{ value:[0, 0] }, opened:{ value:0 }, breath:{ value:0 }, bent:{ value:Array.from({ length:4 }, () => new T.Vector3()) }, swings:{ value:Array.from({ length:4 }, () => new T.Vector3()) }, worked:{ value:new T.Vector4() }, loose:{ value:new T.Vector4() }, tiles:{ value:cloth.tiles }, stuff:{ value:cloth.stuff }, labels:{ value:cloth.labels }, badges:{ value:cloth.badges }, person:{ value:person }, screen:{ value:.5 },
  };
  const piece = name => dress(name.toUpperCase(), uniforms, { folds:{ value:cloth[`${name}Folds`] ?? cloth.torsoFolds }, seams:{ value:cloth[`${name}Seams`] } }), pieces = { hard:dress('HARD', uniforms, {}), torso:piece('torso'), cap:piece('cap'), arm:piece('arm'), leg:piece('leg'), waist:piece('waist'), finger:piece('finger'), palm:piece('palm') };
  return {
    pieces,
    wear(pose, { left, right }, before, every) {
      const { bones, sleeves, size, wide, fingers = [] } = pose, { frames, shifts, fronts, twists } = framesOf(pose);
      frames.forEach(([right, up, ahead, origin], i) => uniforms.frames.value[i].set(right[0], up[0], ahead[0], origin[0], right[1], up[1], ahead[1], origin[1], right[2], up[2], ahead[2], origin[2], 0, 0, 0, 1));
      shifts.forEach((way, i) => uniforms.shifts.value[i].set(...way));
      fronts.forEach((way, i) => uniforms.fronts.value[i].set(...way));
      uniforms.twists.value = twists;
      uniforms.opened.value = pose.frame ?? 0;
      uniforms.retainer.value.set(pose.retainer?.slide ?? 1, pose.retainer?.lift ?? 0);
      uniforms.breath.value = pose.breath ?? 0;
      foldsOf(pose, before, every).forEach((way, i) => uniforms.bent.value[i].set(...way));
      ['hoseLeft', 'hoseRight', 'frame', 'antenna'].forEach((name, i) => uniforms.swings.value[i].set(...pose.hangs?.[name] ?? [0, 0, 0]));
      uniforms.bones.value.forEach((matrix, i) => { const b = bones.slice(12*i, 12*i+12); matrix.set(b[0], b[3], b[6], b[9], b[1], b[4], b[7], b[10], b[2], b[5], b[8], b[11], 0, 0, 0, 1); });
      uniforms.limbs.value.forEach((place, i) => place.fromArray(sleeves, 3*i));
      uniforms.build.value.set(size, wide/size);
      uniforms.tall.value = size;
      linesOf(pose).forEach((place, i) => uniforms.lines.value[i].set(...place));
      [left, right].forEach((grip, side) => (fingers[side] ?? bendsOf(grip)).forEach((bends, n) => uniforms.fingers.value[5*side+n].set(...bends)));
    },
    /** The dust on the left and the right leg, on the boots and on the right hand, 0 to 1 each: what is WORKED into the weave, and what lies LOOSE on it. */
    soils({ worked, loose }) { uniforms.worked.value.set(...worked); uniforms.loose.value.set(...loose); },
    /** How far the gas holds its hoses back, in the metres of the hall. */
    holdsBack(way) { uniforms.late.value.set(...way); },
    lit(gold, night, outside, dazzled) { uniforms.dazzled.value = dazzled; uniforms.goldAround.value = gold; uniforms.nightAround.value = night; uniforms.outside.value = outside; },
    /** The light that comes back from everything around that is lit, and whether a lamp stands NEAR, 0 or 1. */
    around(colour, near) { uniforms.thrownBack.value.set(...colour); uniforms.nearLamp.value = near; },
    dispose() { for (const one of Object.values(pieces)) one.dispose(); },
  };
}
