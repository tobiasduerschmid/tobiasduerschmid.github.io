import { entry, inShot, phrase } from './clip-clock.mjs';
import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { passing } from './orbit-shots.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { deckShift, gripBelow, gripHinge, height, lidHinge, post, reach } from './buoy-parts.mjs';

// How the survey buoy gets from the deck into space. Everything here follows from
// the second of the picture, so a seek shows the same as playing up to there.
// The frame of the deck: x to starboard, y up and z out of the hangar.

const clamp = x => Math.max(0, Math.min(1, x));
const ease = (from, to, t) => { const u = clamp((t-from)/(to-from)); return u*u*(3-2*u); };
// Starts and stops without a jerk.
const glide = (from, to, t) => { const u = clamp((t-from)/(to-from)); return u*u*u*(u*(6*u-15)+10); };
const degrees = Math.PI/180;

// Where something in the sky of the bridge window stands in the frame of the deck.
const bearingOf = ([x, y, z]) => ({ azimuth:Math.atan2(x, z), rise:Math.atan2(y, Math.hypot(x, z)) });
/** The way to the ringed planet, see ringed in planet.mjs. Its weight swings her on to the star. */
export const planetBearing = bearingOf([603-800, 681-450, 1260]);

// A frame is the axes x, y and z of a part, one after the other, and its origin.
const times = (m, v) => [0, 1, 2].map(i => m[i]*v[0]+m[3+i]*v[1]+m[6+i]*v[2]);
const plus = (a, b) => a.map((v, i) => v+b[i]);
const still = { basis:[1,0,0, 0,1,0, 0,0,1], origin:[0,0,0] };
/** The frame INNER, given in the frame OUTER. */
function within(outer, inner) {
  return { basis:[0, 3, 6].flatMap(axis => times(outer.basis, inner.basis.slice(axis, axis+3))),
    origin:plus(outer.origin, times(outer.basis, inner.origin)) };
}
const aboutX = a => [1,0,0, 0,Math.cos(a),Math.sin(a), 0,-Math.sin(a),Math.cos(a)];
const aboutY = a => [Math.cos(a),0,-Math.sin(a), 0,1,0, Math.sin(a),0,Math.cos(a)];
const aboutZ = a => [Math.cos(a),Math.sin(a),0, -Math.sin(a),Math.cos(a),0, 0,0,1];
/** A turn about an axis through HINGE. */
const hinged = (turn, hinge) => ({ basis:turn, origin:hinge.map((v, i) => v-times(turn, hinge)[i]) });

// The arm: its bearing over the deck and where it lets go.
const parked = 127*degrees, outboard = 2*degrees;
const away = timing('buoy-away').lead/1000+openingAudio['buoy-away'].starts[1];
/** The seconds of the launch. Malik says “away” as the grip opens, and her engine lights on the big entry of the music. */
export const launchBeats = {
  swings:[2.9, away-.3], opens:[away-.15, away+.55], free:away+.2,
  // First she looks where she has to go.
  turns:[away+.3, inShot('buoy-away', entry)+.15], unfolds:[away+.55, inShot('buoy-away', entry)+.35], burns:inShot('buoy-away', entry),
};
const said = i => timing('two-cameras').lead/1000+openingAudio['two-cameras'].starts[i];
/** When the lid falls over the lenses, at the very start of the launch. */
export const lidShuts = [.08, 1.15];

const drift = [-3,15,17]; // units a second, from the spring
const pull = 96;

/** Where the buoy is, how she is turned and how hard she burns. */
function flight(t, held) {
  const { free, turns, burns } = launchBeats, since = Math.max(0, t-free);
  const burning = Math.max(0, t-burns), way = pull*burning**3;
  const { azimuth, rise } = planetBearing;
  const ahead = [Math.sin(azimuth)*Math.cos(rise), Math.sin(rise), Math.cos(azimuth)*Math.cos(rise)];
  const share = glide(...turns, t);
  // Her cameras look along -z.
  const facing = held.facing+(azimuth-held.facing)*share;
  const basis = within({ ...still, basis:aboutY(facing-Math.PI) }, { ...still, basis:aboutX(rise*share) });
  const roll = -.09*Math.sin(Math.PI*clamp((t-turns[0])/(turns[1]-turns[0]+1.5)));
  return {
    basis:within(basis, { ...still, basis:aboutZ(roll) }).basis,
    origin:held.origin.map((v, i) => v+drift[i]*(since-.25*(1-Math.exp(-4*since)))+ahead[i]*way),
    thrust:ease(burns-.12, burns+.5, t)*(1+.05*Math.sin(41*t)+.04*Math.sin(67*t)),
  };
}

// A wing is folded like a paper fan: the first leaf along her side, the second back
// along the first, the third over the second.
function wing(hub, side, fold) {
  const quarter = side*fold*90*degrees, half = side*fold*180*degrees, face = 4.7;
  const first = hinged(aboutY(-quarter), [side*91.5,0,-35]);
  const second = within(first, hinged(aboutY(half), [side*177,0,-35-face]));
  const third = within(second, hinged(aboutY(-half), [side*263,0,-35+face]));
  return [first, second, third].map(leaf => within(hub, leaf));
}

/** Whether only the buoy is there, and neither deck nor arm. Then she stands at the origin. */
export const farFromDeck = scene => scene === 'rings';

// Under way she looks along her path, which the ringed planet bends towards the star,
// and trims her course a little. Where she is closest to it she burns hard: this deep in
// the pull of the planet every push counts more.
const [view] = passing, closest = inShot('past-the-rings', phrase(12))+4.8;
function cruising(seconds) {
  const [before, after] = [view(seconds-.05).from, view(seconds+.05).from];
  const { azimuth, rise } = bearingOf(after.map((v, i) => v-before[i]));
  const [yaw, pitch, roll] = [.020*Math.sin(.41*seconds+1), .014*Math.sin(.53*seconds), .17+.03*Math.sin(.37*seconds+.6)];
  const facing = within({ ...still, basis:aboutY(azimuth+yaw-Math.PI) }, { ...still, basis:aboutX(rise+pitch) });
  const hub = { ...within(facing, { ...still, basis:aboutZ(-roll) }), origin:[0,0,0] };
  const lid = within(hub, { basis:aboutX(-103*degrees), origin:lidHinge });
  const [left, right] = [-1, 1].map(side => wing(hub, side, 0));
  return { thrust:.55+.60*ease(closest-3.4, closest-1.6, seconds)*(1-.65*ease(closest+.4, closest+2.6, seconds))+.05*Math.sin(23*seconds), parts:{ hub, lid,
    leafL0:left[0], leafL1:left[1], leafL2:left[2], leafR0:right[0], leafR1:right[1], leafR2:right[2] } };
}

/**
 * The frame of every part of buoy-parts.mjs at a moment of the scene `hangar`, where
 * she waits on the arm, `launch`, or `rings`, where she is under way with her lid
 * open. `thrust` runs from 0 to 1.
 */
export function buoyAt(scene, seconds) {
  if (farFromDeck(scene)) return cruising(seconds);
  const launching = scene === 'launch', beats = launchBeats;
  const bearing = launching ? parked+(outboard-parked)*glide(...beats.swings, seconds) : parked;
  const out = [Math.sin(bearing), 0, Math.cos(bearing)];
  const held = { facing:Math.PI+bearing-parked, origin:plus(post, [reach*out[0], height, reach*out[2]]) };
  const mount = { basis:aboutY(held.facing-Math.PI), origin:held.origin };
  const grip = launching ? 34*degrees*ease(...beats.opens, seconds) : 0;
  const hub = launching ? flight(seconds, held) : { ...mount, thrust:0 };
  const fold = launching ? 1-glide(...beats.unfolds, seconds) : 1;
  const shut = launching ? ease(...lidShuts, seconds)**1.6 : 0;
  const lid = within(hub, { basis:aboutX(-(1-shut)*103*degrees), origin:lidHinge });
  const [left, right] = [-1, 1].map(side => wing(hub, side, fold));
  return {
    thrust:hub.thrust,
    parts:{
      deck:still, turntable:{ ...still, origin:post },
      arm:{ basis:aboutY(bearing), origin:post }, saddle:mount,
      left:within(mount, hinged(aboutZ(grip), [-gripHinge,gripBelow,0])),
      right:within(mount, hinged(aboutZ(-grip), [gripHinge,gripBelow,0])),
      hub, lid,
      leafL0:left[0], leafL1:left[1], leafL2:left[2], leafR0:right[0], leafR1:right[1], leafR2:right[2],
    },
  };
}

/** The middle of the buoy and a point in her frame, in the frame of the deck. */
export const onBuoy = (scene, seconds, point = [0,0,0]) => {
  const { hub } = buoyAt(scene, seconds).parts;
  return plus(hub.origin, times(hub.basis, point));
};
const word = (line, name) => said(line)+openingPerformances['two-cameras-'+line][1][name]/100;
export const cameraWords = { optical:said(1), heat:said(1)+3.4, both:said(2) };
/** When Sophia says what the heat camera will find: a warm plate or a cold one. */
export const findings = { warm:[word(2, 'warms'), word(3, 'warm')], cold:[word(2, 'cold'), word(3, 'cold')] };
export { deckShift };
