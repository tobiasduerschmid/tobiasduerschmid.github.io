// Who is where in the archive, at any second: the poses of the two and what they wear, their two lamps, the plate in her hands, those in the case, and the gold. All of it in the metres of glass-measures.mjs; `there` takes a place or a way from
// there to three.js, whose z comes towards us.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { moved } from './archive-moves.mjs';
import { lowered } from './archive-poses.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { kneelingAt } from './glass-kneeling.mjs';
import { gatheringAt } from './glass-gather.mjs';
import { returningAt } from './glass-return.mjs';
import { hangs } from './glass-lock-measures.mjs';
import { lockAt } from './glass-lock.mjs';
import { begins, flashAt, onReturn, scenes, when } from './glass-scenes.mjs';
import { plateInHall } from './glass-shelf.mjs';
import { glassAhead } from './glass-suit-hands.mjs';
import { bones, lampFront } from './glass-suit-shape.mjs';
import { plus, unit } from './glass-vectors.mjs';
import { visitAt } from './glass-visit.mjs';

const { lock, dark } = scenes;
export const there = ([x, y, z]) => new T.Vector3(x, y, -z);
/** What the two wear, and how their gloves hold: hers first. At the shelf her lamp stays on her chest strap, and both her hands are for the plate. */
const swimming = [{ sleeves:'hers-dust', left:'lamp', right:'rest' }, { sleeves:'his-dust', left:'lamp', right:'rest' }];
const atTheShelf = ({ both }) => { const hand = both ? 'carry' : 'rest'; return [{ sleeves:'hers-plate', left:hand, right:hand }, swimming[1]]; };
function inTheLock(after) {
  const { people, lamps } = lockAt(begins+after), deeper = ([x, y, z]) => [x, y-hangs, z];
  return { place:'lock', people:people.map(({ pose, wears }) => ({ pose:lowered(pose, hangs), wears })), lamps:lamps.map(({ at, ...lamp }) => ({ ...lamp, at:deeper(at) })), ...flashAt(after) };
}
function everywhereElse(after) {
  if (after >= when.gathers && after < onReturn.beyond) {
    const { two, panes } = after < when.crosses ? gatheringAt(after) : { two:returningAt(after) };
    const people = two.map((pose, n) => ({
      pose:{ ...pose, frame:1 }, wears:{ ...swimming[n], left:'rest' },
    }));
    return { place:'hall', people, panes, lamps:two.map(pose => ({ ...pose.lamp, power:0 })), ...flashAt(after) };
  }
  const { people, lamps, held, packs } = visitAt(after), place = after < lock ? 'ground' : packs ? 'case' : 'hall', wears = place === 'hall' && (held ? atTheShelf(held) : swimming);
  // On the clear floor they kneel as glass-kneeling.mjs has them, and his lamp hangs switched off at his belt.
  const kneeling = place === 'ground' && kneelingAt(begins+after, lamps[0]);
  return {
    place, people:kneeling || people.map(({ pose, wears:own }, n) => ({ pose, wears:wears ? wears[n] : own })),
    lamps:kneeling ? [lamps[0], kneeling[1].pose.lamp] : lamps.map(({ at, aim, power }) => ({ at, aim, power })), held, packs, ...flashAt(after),
  };
}
/** The light of the lamp that one sees with a pose: from the middle of its glass, along its axis. */
function lightOf({ bones:all }, standing) {
  const [ahead, from] = [6, 9].map(i => all.slice(12*bones.lamp+i, 12*bones.lamp+i+3));
  return { at:plus(from, ahead, standing ? lampFront : glassAhead), aim:unit(ahead) };
}
/**
 * Every pose has its own lamp with it, so that `moved` can take the light along with whatever carries it. A lamp that is turned down still blinds whoever looks into it: only one that is off is dark.
 */
function withTheirLamps({ people, lamps, ...rest }) {
  const lights = people.map(({ pose }) => lightOf(pose, rest.place === 'case'));
  return {
    ...rest, lamps:lamps.map((lamp, n) => ({ ...lamp, ...lights[n] })),
    people:people.map(({ pose, ...one }, n) => ({ ...one, pose:{ ...pose, lamp:{ power:Math.min(1, 8*lamps[n].power), ...pose.lamp, ...lights[n] } } })),
  };
}
/** The moments that somebody has asked for last, so that each is made only once. Nobody may change what is in them. */
const known = new Map();
/** Everything AFTER so many seconds, counted from the first of these shots: { people:[{ pose, wears }], lamps, held, packs, gold, rises, place }, hers first, where `place` is ground, lock, hall or case. */
export function stagedAt(after) {
  let one = known.get(after);
  if (!one) {
    // Where bodies have been worked out from forces, theirs are taken instead of the staged ones.
    one = moved(after, withTheirLamps({ after, ...after >= lock && after < dark ? inTheLock(after) : everywhereElse(after) }));
    // Straps and dust also ask for moments that have just been. The oldest one is forgotten.
    if (known.size > 23) known.delete(known.keys().next().value);
    known.set(after, one);
  }
  return one;
}
/** The plate that she takes, as ways and a place of three.js: { right, up, front, middle }. It stands on the shelf, comes out into the light and turns slowly there, and hands, plate and letters all follow this. */
export function plateAt(after) {
  const [right, up, front, middle] = (stagedAt(after).held?.frame ?? plateInHall(after)).map(there);
  return { right, up, front, middle };
}
