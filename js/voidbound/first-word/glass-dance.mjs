import { smoothly } from './glass-curves.mjs';
import { anglesOf, trunkOver, turned } from './glass-suit-pose.mjs';
import { cross, dot, inFrame, plus, scaled, through, unit } from './glass-vectors.mjs';

// How bodies follow the marks of a dance, for the two in the gas of the hall. The marks say what the chest and the elbows do. Everything else comes a little later, as in water: the hips after the
// chest, the wrists after the elbows, the hands after the wrists, the feet after the hips and the toes after the feet. So nobody ever stands in a pose, and no joint moves alone.
//
// A piece of the dance goes from one cut of the film to the next one. Its STEPS are { places, attitudes, trails, limbs, heads }, each for `sophia` and `malik`, all of them curves of glass-curves.mjs
// over the seconds of glass-scenes.mjs:
// `places` where the hips are, in the coordinates of the piece; `attitudes` where the chest faces, to the right of AHEAD, how far it lies on its front and leans to the right, how far it is turned to
// the right of the hips besides, and how far the spine is bent back; `trails` how much farther to the right the hips lean; `limbs` the left and the right arm and leg, as glass-swim.mjs has them;
// `heads` how far the head is turned to the right and raised on the chest. All angles are degrees. A piece may also have `opens`, how far the fingers of the left and the right hand open, and
// `lampWays`, where a lamp in the left hand points as the own body has it: to the right, up and ahead.
//
// Where bodies turn freely before our lens, angles are a bad way to say how they lie. There a piece has `ways` instead of `attitudes` and `trails`: the way through the trunk to the head, and the way
// that the chest faces, both as we see them in the picture, see `asWeSee`; and `bends`, how far the chest is turned to the right of the hips, and how far the spine is bent back.
// Whoever swims may have `strokes`: { kind, told }, a kind of stroke as glass-swim.mjs has it, and a curve that tells how much both arms make it and where in it they are, see `strokesAt`.

const degrees = Math.PI/180;
export const both = ['sophia', 'malik'], sizes = [.95, 1.01];
const broad = [.95, .96];
/** A limit in degrees that is reached softly. */
export const atMost = (value, most) => most*Math.tanh(value/most);
/** So many seconds each comes after what leads it. */
const later = { hips:.30, wrists:.13, hands:.28, feet:.24, toes:.44 };

/**
 * How N lies in a piece at a second: the FRAME of the hips in the hall and its three angles, as `swimmer` takes them, and how the chest is turned, bent back and tipped against them, in degrees. AHEAD
 * is the way in the hall from which the piece counts, in radians.
 */
export function bodyOf({ steps, ahead }, n, after) {
  return steps.ways ? bodyBy(steps, n, after) : bodyIn(steps, ahead, n, after);
}
function bodyIn({ attitudes, trails }, ahead, n, after) {
  const who = both[n], [faces, lies, leans, turns, arches] = attitudes[who](after), [hipsFace, hipsLie, leaned] = attitudes[who](after-later.hips), hipsLean = leaned+(trails?.[who](after)[0] ?? 0);
  const heading = ahead+hipsFace*degrees, pitch = hipsLie*degrees, roll = hipsLean*degrees;
  return { heading, pitch, roll, frame:turned(heading, pitch, roll), turns:turns+atMost(faces-hipsFace, 24), arches:arches-atMost(lies-hipsLie, 14), tips:atMost(leans-hipsLean, 30) };
}
/** The frame of a chest for the six numbers of a mark: the way UP through it, and as near to it as that allows the way that it faces. */
function chestBy(six) {
  const up = unit(six.slice(0, 3)), faces = six.slice(3), ahead = unit(plus(faces, up, -dot(up, faces)));
  return [cross(up, ahead), up, ahead];
}
/** The same for a piece that tells `ways`: the hips follow the chest, and the spine is bent as `bends` says, and by as much as they are late. */
function bodyBy({ ways, bends }, n, after) {
  const who = both[n], before = after-later.hips, chest = chestBy(ways[who](after)), [turned_, bent] = bends[who](before), straight = turned(turned_*degrees, -bent*degrees), late = chestBy(ways[who](before));
  // What the spine does, taken off the chest as it was, leaves the hips.
  const frame = [0, 1, 2].map(i => through(late, straight.map(way => way[i]))), [turns, bows, tips] = anglesOf(chest.map(way => inFrame(frame, way))).map(angle => angle/degrees);
  return { frame, turns:atMost(turns, 45), arches:atMost(-bows, 45), tips:atMost(tips, 30) };
}
/**
 * Marks that say how something lies in our picture, as marks of the hall. VIEWS tells where we look: [second, how far to the right of the hall's z, how far up, in degrees]. In a mark every three
 * numbers after the second are a way: to our right, up in the picture, and towards us.
 */
export function asWeSee(views, marks) {
  const looks = smoothly(views, ['first', 'last']);
  return marks.map(([at, ...numbers]) => {
    const [heading, height] = looks(at), [right, up, away] = turned(heading*degrees, -height*degrees), ways = [0, 3].map(i => numbers.slice(i, i+3)).filter(three => three.length === 3);
    return [at, ...ways.flatMap(way => through([right, up, scaled(away, -1)], way)), ...numbers.slice(3*ways.length)];
  });
}
/** The frame of the chest of N in the hall, and from the hips where it begins, to the neck, the way up through it, and to the right and the left shoulder. */
export function trunkOf(n, { frame, turns, arches, tips }) {
    const { chest, from, neck, up, shoulders } = trunkOver({ bow:-arches*degrees, twist:turns*degrees, tip:tips*degrees, broad:broad[n] }), there = p => through(frame, scaled(p, sizes[n]));
    return { chest:chest.map(way => through(frame, way)), from:there(from), neck:there(neck), up:through(frame, up), shoulder:there(shoulders[1]), left:there(shoulders[0]) };
}
/** Where the hips of N have to be, so that the right shoulder is AT a place of the hall. */
export const hipsBeside = (n, body, at) => plus(at, trunkOf(n, body).shoulder, -1);
/**
 * A curve for `strokes` of a piece out of the seconds at which each stroke pulls, one after the other. Between them the arms lie along the body, and one glides.  SLOWER than 1 makes a stroke longer,
 * as far as there is time for it until the next one. Before the first one and after the last one the arms are free.
 */
export function strokesAt(seconds, slowly = 1) {
  // From the end of one glide to the end of the next one a stroke takes 2.1 seconds.
  const slower = Math.min(slowly, ...seconds.slice(1).map((at, i) => (at-seconds[i])/2.2));

  const phases = [[-1.15, -1], [-.72, 0], [-.38, 1], [-.12, 2], [.18, 3], [.52, 4], [.95, 5]];
  const all = seconds.flatMap((at, n) => phases.map(([before, phase]) => [at+before*slower, 1, 6*n+phase]));
  return smoothly([[seconds[0]-1.75*slower, 0, -1.1], ...all, [seconds.at(-1)+2.2*slower, 0, 6*seconds.length-.9]], ['first', 'last']);
}
/** Several kinds of strokes one after the other: each but the last one is valid UNTIL a second. */
export const inTurn = (...all) => ({ at:after => all.find(({ until = Infinity }) => after < until) });
/** The strokes of N, as `swimmer` takes them: the hand comes after the elbow. */
export function strokesOf({ steps:{ strokes } }, n, after) {
  const own = strokes?.[both[n]], { kind, told } = own?.at?.(after) ?? own ?? {}, share = told ? Math.min(1, Math.max(0, told(after)[0])) : 0;
  return share > 0 ? { kind, share:[share, share], at:[0, .08, .16].map(lag => told(after-lag)[1]) } : undefined;
}
/** How each arm and leg of N is held, joint by joint, as `swimmer` takes them. */
export function limbsOf({ steps:{ limbs } }, n, after) {
  const at = lag => limbs[both[n]](after-lag), [now, wrists, hands, feet, toes] = [0, later.wrists, later.hands, later.feet, later.toes].map(at);
  return { arms:[0, 1].map(i => [now[i], wrists[i], hands[i]]), legs:[2, 3].map(i => [feet[i], toes[i]]) };
}
