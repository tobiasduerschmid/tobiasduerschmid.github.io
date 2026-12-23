import {smoothstep} from '../../../solid.mjs';
import {behindDoor, onRamp} from './airlock.mjs';
import {createCutouts} from './cutouts.mjs';
import {createWay, seen} from './floor.mjs';
import {createGait, createJourney} from './gait.mjs';
import {trolleyStance, walkerGone, walkerPose, walkerShadows} from './pose.mjs';
import {rolledAt} from './room.mjs';
import {createShadows, sunShadow} from './shadows.mjs';
import {MAN} from './skeleton.mjs';
import {createTrolley} from './trolley.mjs';

const SHADOWS_OF_WALKER = 4;                 // one under the body, one in the sun, and one under each foot
const FROM_SUN = [.34, .27, .19];            // the share of the light on the people that comes straight from the sun
const NUDGE = .05;                           // metres over which the pace is compared
const SHADE_OF_SUN = .35;                    // and of the darkness under them that only the sun draws

/** The sun on someone at this point of the way, from a list of [metres, how much of it falls there]. */
function sunAt({patches, colour}, gone) {
  const next = patches.findIndex(([along]) => along >= gone);
  if (next < 1) return colour.map(value => value * patches.at(next)[1]);
  const [[from, before], [to, after]] = [patches[next - 1], patches[next]];
  const sun = before + (after - before) * smoothstep(from, to, gone);
  return colour.map(value => value * sun);
}

/** Someone who pushes a trolley across the floor, up the ramp and out of sight. */
export function createPusher(gl, tools, man, {start, walk, trolley: load, shadows: loadShadows, build, look, sun}) {
  const shadows = createShadows(gl, tools, loadShadows.length + 1 + SHADOWS_OF_WALKER);
  const cutouts = createCutouts(gl, tools);
  const way = createWay(walk.places);
  const {wheelbase} = load;
  // He works uphill from the moment the front wheels climb until the load is over the top.
  const climbs = gone => onRamp(way.along(gone + wheelbase / 2)[0]);
  const end = way.length;
  // The pace is that of the walker. Where the ramp tips the trolley towards him or away, the trolley is the one that hurries or waits.
  const walked = gone => walkerGone({way, build, wheelbase}, gone);
  const paceAt = gone => (1 + (walk.uphill - 1) * climbs(gone)) * 2 * NUDGE / (walked(gone + NUDGE) - walked(gone - NUDGE));
  const travelled = createJourney({...walk, end, paceAt});
  const gait = createGait({...walk, end, straight: MAN.thigh + MAN.shank, strideAt: at => walk.stride.level + (walk.stride.uphill - walk.stride.level) * climbs(at)});
  const trolley = createTrolley(cutouts, {...start, ...load});
  const plan = {way, gait, wheelbase, build};
  cutouts.seal();

  return {
    /** How many metres the walker has come. */
    gone: travelled,
    /** How far away the load is, in metres: who is further away is drawn first. */
    distance: time => way.along(travelled(time))[0][1],
    /** `sunlight(time, at)` is the sun at a place in the painting, 1 as painted. What it lights and what it shades dim together. */
    draw(time, frame, sunlight) {
      const gone = travelled(time);
      if (gone > end - .02) return;
      const rolled = rolledAt(gone);
      const stance = trolleyStance(way, gone, wheelbase);
      trolley.move(stance, gone);
      const pose = walkerPose(plan, gone, time);
      const [x, y, z] = stance.place(...load.middle, 0);
      const sunny = sunlight(time, seen([x, y, z]));
      const lit = along => sunAt(sun, along).map((extra, i) => (1 + extra * sunny) * (1 - FROM_SUN[i] * (1 - sunny)));
      // His clothes have the folds of the step he is in; two steps make a round.
      const clothed = {bones: pose.bones, moment: gait.rhythm(walkerGone(plan, gone)).beat / 2 * man.moments, look, light: lit(gone)};
      const outdoors = smoothstep(.3, -1.2, behindDoor([x, z]));
      const onFloor = [...loadShadows.map(shadow => ({stance, ...shadow})), {...sunShadow([x, z]), size: [.5, .3], dark: .5}, ...walkerShadows(plan, walkerGone(plan, gone), pose)];
      shadows.draw(onFloor.map(({dark, sunlit, ...shadow}) => {
        const share = sunlit ? 1 : SHADE_OF_SUN;
        return {...shadow, dark: Math.min(1, dark * rolled * (sunlit ? outdoors : 1) * (1 - share + share * sunny))};
      }), time, frame);
      cutouts.begin(time, frame);
      trolley.draw(gone, {mirror: true, cover: rolled, sun: lit(gone)});
      man.reflect(time, frame, {...clothed, mirror: pose.ground, cover: 1 - smoothstep(0, .02, pose.ground)});
      cutouts.begin(time, frame);
      // The load goes ahead of him into the light, and out of it.
      trolley.draw(gone, {sun: lit(gone + .5 * smoothstep(0, 1, gone)), roll: gone / load.wheelRadius});
      man.draw(time, frame, clothed);
    },
  };
}
