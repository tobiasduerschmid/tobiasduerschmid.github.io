import { gripAt } from './glass-suit-hands.mjs';
import { forearmOf } from './glass-suit-pose.mjs';
import { cross, dot, lowest, plus, scaled, through, unit } from './glass-vectors.mjs';

// How a hand closes around a bar, a rail or the upright of a shelf.

const degrees = Math.PI/180;

/** What it costs when a bar lies at a slant in the hand, and when the fist goes around it to another side than the one that is nearest to the shoulder, against a bent wrist. */
const slanted = .30, aside = .06;
/**
 * The hand on a SIDE, -1 left and 1 right, of somebody of that SIZE around a bar: PLACE is on its middle, and ALONG is its way to where the thumb points. The arm comes from its SHOULDER, and its elbow
 * points towards POLE. It takes the bar as it is most comfortable. It answers with the place of the wrist and the ways of the fingers and of the back of the hand, as `swimmer` takes them.
 */
export function aroundBar(side, size, place, along, shoulder, pole) {
  const comes = plus(place, shoulder, -1), nearest = unit(plus(comes, along, -dot(comes, along))), beside = cross(along, nearest);
  function hand(slant, round) {
    const across = plus(scaled(nearest, Math.cos(round)), beside, Math.sin(round)), ahead = plus(scaled(across, Math.cos(slant)), along, Math.sin(slant));
    const thumb = scaled(along, -side), right = unit(plus(thumb, ahead, -dot(thumb, ahead))), back = cross(ahead, right);
    return { at:plus(place, through([right, back, ahead], gripAt), -size), ahead, back };
  }
  function strain(slant, round) {
    const { at, ahead } = hand(slant, round), forearm = forearmOf(scaled(shoulder, 1/size), scaled(at, 1/size), pole), bend = Math.acos(Math.max(-1, Math.min(1, dot(forearm, ahead))));
    return bend*bend+slanted*slant*slant+aside*round*round;
  }
  let slant = 0, round = 0;
  for (const step of [12*degrees, 5*degrees]) {
    round = lowest(angle => strain(slant, angle), round, step);
    slant = lowest(angle => strain(angle, round), slant, .8*step);
  }
  return hand(slant, round);
}
