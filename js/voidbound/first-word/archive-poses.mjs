// What one can do with the pose of a body in the archive, whoever has made it: `posed` of glass-suit-pose.mjs or `swimmer` of glass-swim.mjs.
import { between as betweenForms } from './glass-fingers.mjs';

const mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share), unit = v => v.map(x => x/Math.hypot(...v));
const threes = list => Array.from({ length:list.length/3 }, (_, i) => list.slice(3*i, 3*i+3));

/** The fingers of a hand between two poses. A glove that was made for what it holds has none of its own. */
const fingersBetween = (one, other, share) => one && other ? betweenForms(one, other, share) : share > .5 ? other : one;
/** From one pose to another one of the same body, by a SHARE. */
export function between(one, other, share) {
  if (share <= 0 || share >= 1) return share <= 0 ? one : other;
  // The ways of a bone keep their length, or somebody would shrink on the way.
  function way(p, q) { const m = mixed(p, q, share), long = Math.hypot(...p)*(1-share)+Math.hypot(...q)*share; return m.map(v => v*long/(Math.hypot(...m) || 1)); }
  const each = (a, b, isWay) => { const others = threes(b); return threes(a).flatMap((p, i) => isWay(i%4) ? way(p, others[i]) : mixed(p, others[i], share)); };
  return {
    ...one, fingers:one.fingers && other.fingers && one.fingers.map((hand, i) => fingersBetween(hand, other.fingers[i], share)), bones:each(one.bones, other.bones, i => i < 3), sleeves:each(one.sleeves, other.sleeves, i => i === 3), palms:mixed(one.palms, other.palms, share), trunk:mixed(one.trunk, other.trunk, share), chest:mixed(one.chest, other.chest, share),
    head:{ frame:one.head.frame.map((axis, i) => unit(mixed(axis, other.head.frame[i], share))), origin:mixed(one.head.origin, other.head.origin, share) },
  };
}
/** A pose, so many metres deeper. */
export function lowered(pose, by) {
  const down = ([x, y, z]) => [x, y-by, z], places = (list, isPlace) => threes(list).flatMap((one, i) => isPlace(i%4) ? down(one) : one);
  return {
    ...pose, bones:places(pose.bones, i => i === 3), sleeves:places(pose.sleeves, i => i < 3), palms:places(pose.palms, () => true), trunk:places(pose.trunk, () => true),
    chest:down(pose.chest), feet:pose.feet.map(down), head:{ ...pose.head, origin:down(pose.head.origin) },
  };
}
