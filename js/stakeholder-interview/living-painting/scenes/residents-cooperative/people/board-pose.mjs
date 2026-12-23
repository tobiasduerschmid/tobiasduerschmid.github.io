import {minus} from '../../../solid.mjs';
import {ARMS, BENDS, FACES, LEANS, LOOKS, PHOTOS, ROUND, SIGHTS, TILTS} from './board-acts.mjs';
import {armAt, armSpread} from './board-arms.mjs';
import {headingOf, legsAt, overFeet, SIDES, weightAt, within} from './board-steps.mjs';
import {onWall, WALL} from './board-view.mjs';
import {acts, eased, heavily, track} from './calm.mjs';
import {frame, legTo, named, spineOn, turned, WOMAN} from './skeleton.mjs';

/**
 * The bones of the woman at the board while she works. She moves in the order that people do: her eyes and head go
 * first, her chest and hips follow, and what her hands do comes last.
 */

const DEGREE = Math.PI / 180;
const HEAVY = .3;                                    // seconds in which her weight answers
const LISTS = 3.8;                                   // degrees by which her hips rise over the leg she stands on
const TURNS_HEAD = 72;                               // as far as she looks aside

const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);
/** Small movements that never stop: so many of them in a round. */
const wave = (time, times, starts = 0) => Math.sin(2 * Math.PI * times * time / ROUND + starts);
const breathed = time => (.8 + .2 * wave(time, 3)) * (1 - Math.cos(2 * Math.PI * 10 * time / ROUND + .35 * wave(time, 2))) / 2;

/** Where her hips are over the floor: over her feet, a little behind when she leans or reaches out. Nobody stands quite still. */
function hipsAt(moment) {
  const time = within(moment), upright = headingOf(track(within(time - .06), FACES) * DEGREE);
  const reaching = 1 - (acts(time, ARMS.R.down) + acts(time, ARMS.L.down)) / 2;
  const [x, z] = heavily(time, HEAVY, moment => overFeet(within(moment)));
  const [carried] = heavily(time, HEAVY, moment => [weightAt(within(moment))]);
  const back = .0016 * track(time, LEANS) + .012 * reaching;
  return {
    at: [x - upright[0][0] * back + .0035 * wave(time, 8) + .002 * wave(time, 5, 1), z - upright[0][2] * back + .004 * wave(time, 6, 2) + .002 * wave(time, 11)],
    upright, carried, list: LISTS * DEGREE * (2 * carried - 1),
  };
}

const sightAt = (name, time) => {
  if (name !== 'rightHand') return onWall(SIGHTS[name]);
  const [px, py] = track(time, ARMS.R.at);
  return onWall([px + 6, py - 34]);
};
/** The way to what she looks at, as degrees to the right and down. She turns from one thing to the next. */
function looksAt(time, eyes) {
  const angles = name => {
    const [x, y, z] = minus(sightAt(name, time), eyes);
    return [Math.atan2(x, z) / DEGREE, -Math.atan2(y, Math.hypot(x, z)) / DEGREE];
  };
  let way = angles('friends');
  for (const [start, takes, name] of LOOKS) {
    if (time <= start) break;
    way = mix(way, angles(name), eased((time - start) / takes));
  }
  return way;
}

/** How far each photo has been turned, in radians. Once straight, they stay so. */
export const photosTurned = told => Object.fromEntries(Object.entries(PHOTOS).map(([name, {first, straight, acts: list, again}]) =>
  [name, (told < ROUND ? acts(told, list, first) : acts(within(told), again, straight)) * DEGREE]));

export function boardPose(told) {
  const time = within(told), air = breathed(time);
  const place = hipsAt(time), {at: [x, z], upright, list} = place;
  const {high, feet} = legsAt(time, hipsAt);
  const lean = track(time, LEANS), bend = track(time, BENDS), facing = Math.atan2(upright[0][0], upright[0][2]) / DEGREE;
  const pelvis = frame([x, high, z], ...turned(upright, {pitch: (8 + .4 * lean) * DEGREE, roll: list}));

  // Where she looks decides how her head turns; neck, chest and waist go along, each a little less and later.
  const eyes = [x + upright[0][0] * .1, high + .74, z + upright[0][2] * .1];
  const [[to, below], [toLater]] = [looksAt(time, eyes), looksAt(Math.max(0, time - .14), eyes)];
  const aside = Math.max(-TURNS_HEAD, Math.min(TURNS_HEAD, to - facing)), later = toLater - facing;
  const lowered = SIDES.map(([side]) => acts(time, ARMS[side].down)), reaching = 1 - (lowered[0] + lowered[1]) / 2;
  const handsAre = SIDES.map(([side], i) => (1 - lowered[i]) * (Math.atan2(onWall(track(time, ARMS[side].at))[0] - x, WALL - z) / DEGREE - facing));
  const reaches = .2 * (handsAre[0] + handsAre[1]) + 9 * (lowered[0] - lowered[1]);
  const tilt = track(time, TILTS), listed = list / DEGREE;
  const degrees = angles => Object.fromEntries(Object.entries(angles).map(([name, value]) => [name, value * DEGREE]));
  const spine = spineOn(pelvis, upright, {
    belly: degrees({pitch: .75 * lean + 1, roll: -.25 * listed - .4 * bend, yaw: .07 * later + .35 * reaches}),
    chest: degrees({pitch: lean + 4 - 7 * reaching - .8 * air, roll: -.8 * listed - bend, yaw: .2 * later + reaches}),
    neck: degrees({pitch: .6 * lean + 15 - 9 * reaching + .4 * below, roll: -.5 * bend - .45 * tilt, yaw: .55 * aside + .3 * reaches}),
    head: degrees({pitch: .8 * below + 2, roll: -tilt, yaw: .93 * aside}),
  }, WOMAN);
  spine.chest.at[1] += .003 * air;

  const body = {chest: spine.chest, pelvis, upright};
  return Object.assign({...spine}, ...SIDES.flatMap(([side, sign], i) => [
    named(side, legTo(pelvis, sign, feet[i], upright, WOMAN)), named(side, armAt(side, sign, body, time, .012 * wave(time, 6, sign) + .008 * wave(time, 10))),
  ]));
}

/** The pose she was sculpted in: feet apart, arms a little out and ahead. */
export function herRest() {
  const upright = headingOf(0), pelvis = {at: [0, .872, 0], axes: turned(upright, {pitch: 8 * DEGREE})};
  const spine = spineOn(pelvis, upright, {belly: {pitch: 2 * DEGREE}, chest: {pitch: 4 * DEGREE}, neck: {pitch: 15 * DEGREE}, head: {pitch: 2 * DEGREE}}, WOMAN);
  return Object.assign({...spine}, ...SIDES.flatMap(([side, sign]) => [
    named(side, legTo(pelvis, sign, {foot: frame([sign * .2, .11, 0], ...upright), toes: frame([sign * .2, .014, .115], ...upright)}, upright, WOMAN)),
    named(side, armSpread(spine.chest, sign)),
  ]));
}
