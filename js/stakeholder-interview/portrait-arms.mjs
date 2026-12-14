import { pulse } from './portrait-phrasing.mjs';
import { countSequences, selectGestures } from './gesture-selection.mjs';
import { armFor, gestureFor, gestureLibrary, placement } from './portrait-gestures.mjs';
import { traitsOf } from './persona.mjs';
import { indexTip } from '../song-video/hand-rig.mjs';

/**
 * A speaker's arms on the recording's clock.
 *
 * The plan is a list of actions: a gesture (portrait-gestures.mjs), when its stroke lands and how
 * long the hand stays up. Each gesture names a place for the wrist. Planning solves the cast's
 * two-bone arm for that place once, with the elbow low and no further bent than an elbow bends
 * in conversation. Playing an action then turns the shoulder and the elbow smoothly toward that
 * solution while the forearm comes forward at the listener, so the hand rises in front of the
 * body, and there is always exactly one arm for every moment. Everything is a function of time
 * alone: a pause, a seek or a replay gives the same arm.
 */

// A song's stage figure plays the cast's own broad gestures. Strip their face and head cues.
export function armGesture(cast, name) {
  const keys = cast.MOVES[name]({pats:0, taps:1});
  const [start, attack, first] = keys[0];
  const sides = ['left','right'].filter(side => first[side]);
  const release = attack + .1;
  const track = [];
  for (const [at, span, fields] of keys) {
    const joints = {}, shapes = {};
    for (const [key,value] of Object.entries(fields)) {
      if (!/^(right|left)/.test(key)) continue;
      if (key.endsWith('Shape')) {
        shapes[key] = value;
        joints[key.replace('Shape','Roll')] = value === 'rest' ? 0 : 1;
      } else joints[key] = value;
    }
    if (!Object.keys(joints).length) continue;
    const t = at === start ? 0 : at-start;
    const lowering = Object.values(shapes).includes('rest');
    const length = lowering ? release : at === start ? attack : span;
    track.push([t,length,joints]);
    // Select the target before rolling out of rest. Keep it through the return.
    if (Object.keys(shapes).length) track.push([lowering ? t+length-.001 : t,.001,shapes]);
  }
  return {track, name, sides, length:Math.max(...track.map(([at,span]) => at+span))};
}

// The cast's own measures: how much shorter a raised upper arm looks, and how far a wrist turns.
const LIFT = .32;
const WRIST_RANGE = [-55, 65];
// The furthest the cast folds an elbow, and the furthest a talking arm folds its own: past
// this the forearm lies back along the upper arm and no longer reads as a forearm.
const FOLDED = 150;
export const COMFORTABLE_BEND = 126;
const clamp = (n, least, most) => Math.min(most, Math.max(least, n));
const turn = ([x, y], degrees) => {
  const r = degrees * Math.PI / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};

// A reach accelerates and stops smoothly, with no jerk at either end: the
// bell-shaped speed of a hand that knows where it is going.
const glide = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 + u * (-15 + 6 * u)));

/** Where the wrist is for a shoulder and elbow turned to [up, fore] (degrees from hanging). */
function wristAt(cast, up, fore, lift = 0, depth = 0) {
  const [sx, sy] = cast.SHOULDER, [ex, ey] = cast.ELBOW, [wx, wy] = cast.WRIST;
  const [ux, uy] = turn([ex - sx, ey - sy], -up);
  const [fx, fy] = turn([wx - ex, wy - ey], -fore);
  return [sx + ux * (1 - LIFT * lift) + fx * (1 - depth), sy + uy * (1 - LIFT * lift) + fy * (1 - depth)];
}

/** The arms at rest: the joints, and where that leaves the wrist. */
function restOf(cast) {
  const [up, fore] = cast.REST.right;
  const [x, y] = wristAt(cast, up, fore);
  return { x, y, up, fore, hand: cast.REST.rightHand, depth: 0, lift: 0 };
}

/**
 * How far an elbow is really bent, in degrees (0 straight), for the bend the picture shows.
 * A bone that points at the listener looks shorter than it is, so two bones the picture shows
 * folded together may stand well apart: the part of each that points out of the picture counts.
 */
function bend(shown, lift = 0, depth = 0) {
  const upper = 1 - LIFT * lift, fore = 1 - depth;
  const forward = Math.sqrt(Math.max(0, 1 - upper ** 2)) * Math.sqrt(Math.max(0, 1 - fore ** 2));
  return Math.acos(clamp(upper * fore * Math.cos(shown * Math.PI / 180) + forward, -1, 1)) * 180 / Math.PI;
}

// The bend the picture may show before the elbow is really bent past comfort.
function shownLimit(lift, depth) {
  const upper = 1 - LIFT * lift, fore = 1 - depth;
  const forward = Math.sqrt(Math.max(0, 1 - upper ** 2)) * Math.sqrt(Math.max(0, 1 - fore ** 2));
  const most = Math.acos(clamp((Math.cos(COMFORTABLE_BEND * Math.PI / 180) - forward) / (upper * fore), -1, 1)) * 180 / Math.PI;
  return Math.min(FOLDED, most);
}

/**
 * The arm that puts the wrist at a point, the forearm partly toward the listener. Two bends
 * reach any point. A person keeps the elbow low and near the ribs, so take the bend whose elbow
 * is nearer where it hangs. A hand at the head needs the elbow `out` to the side instead.
 * Also reports the elbow's real `bend` and how far `short` of the point the wrist stops.
 */
export function solve(cast, { x, y, depth, lift, dir, elbow }) {
  const [sx, sy] = cast.SHOULDER, [ex, ey] = cast.ELBOW, [wx, wy] = cast.WRIST;
  const upper = Math.hypot(ex - sx, ey - sy) * (1 - LIFT * lift);
  const fore = Math.hypot(wx - ex, wy - ey) * (1 - depth);
  const dx = x - sx, dy = y - sy;
  const far = Math.hypot(dx, dy) || 1;
  // Out of reach the arm points at the place. Closer than a comfortable bend allows, it stops short.
  const closest = Math.sqrt(upper ** 2 + fore ** 2 + 2 * upper * fore * Math.cos(shownLimit(lift, depth) * Math.PI / 180));
  const d = clamp(far, closest, upper + fore - .5);
  const along = (upper ** 2 - fore ** 2 + d ** 2) / (2 * d);
  const across = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const [ux, uy] = [dx / far, dy / far];
  const hangs = [ex + 1, ey - 16 * lift];
  // A raised elbow costs more than one that drifts across the ribs.
  const cost = ([a, b]) => (elbow === 'out' ? -a : Math.hypot(a - hangs[0], 1.6 * (b - hangs[1])));
  const [elbowX, elbowY] = [1, -1].map(side => [sx + along * ux - side * across * uy, sy + along * uy + side * across * ux])
    .sort((a, b) => cost(a) - cost(b))[0];
  const heading = (toX, toY) => Math.atan2(toY, toX) * 180 / Math.PI;
  const up = cast.raise(heading(ex - sx, ey - sy), heading(elbowX - sx, elbowY - sy));
  const bent = cast.raise(heading(wx - ex, wy - ey), heading(sx + d * ux - elbowX, sy + d * uy - elbowY));
  // Keep the elbow's bend within half a turn, so the forearm never takes the long way round.
  const forearm = up - ((((up - bent) % 360) + 540) % 360 - 180);
  const shown = Math.acos(clamp((upper ** 2 + fore ** 2 - d ** 2) / (2 * upper * fore), -1, 1)) * 180 / Math.PI;
  return { up, fore: forearm, hand: clamp(cast.aroundZero(dir - 90 + forearm), ...WRIST_RANGE), wrist: [sx + d * ux, sy + d * uy],
    elbow: [elbowX, elbowY], bend: bend(180 - shown, lift, depth), short: Math.abs(far - d) };
}

/**
 * A smaller talker's arm travels less far from where it hangs: the same gesture with each
 * joint turned a little less, which keeps the arm an arm. The fingers still point where they did.
 */
function reaching(cast, home, placed, solved, amount) {
  if (amount === 1) return solved;
  const up = home.up + (solved.up - home.up) * amount;
  const fore = home.fore + (solved.fore - home.fore) * amount;
  return { ...solved, up, fore, hand: clamp(cast.aroundZero(placed.dir - 90 + fore), ...WRIST_RANGE),
    wrist: wristAt(cast, up, fore, placed.lift, placed.depth) };
}

const other = side => (side === 'left' ? 'right' : 'left');

// The elbow bends before the shoulder lifts, and the shoulder comes down before the elbow
// opens: `lead` (0 to 1) is by how much. Returns the weights of the elbow and the shoulder for
// how far the reach has come `up` and gone `down`.
function sequence(up, down, lead) {
  const ahead = 1 + .3 * lead, behind = .23 * lead;
  return [glide(Math.min(1, up * ahead)) * (1 - glide(Math.max(0, (down - behind) / (1 - behind)))),
    glide(Math.max(0, (up - behind) / (1 - behind))) * (1 - glide(Math.min(1, down * ahead)))];
}

/**
 * How far a reach lets its elbow lead: the further the forearm has to turn, the more, so the
 * hand stays near the body on its way to the head and back. Never so far that the forearm
 * folds past what the cast can draw on the way.
 */
function leadOf(cast, home, target) {
  const [sx, sy] = cast.SHOULDER, [ex, ey] = cast.ELBOW, [wx, wy] = cast.WRIST;
  const straight = (Math.atan2(wy - ey, wx - ex) - Math.atan2(ey - sy, ex - sx)) * 180 / Math.PI;
  const folds = lead => {
    let most = 0;
    for (let up = 0; up <= 1; up += .05) {
      const [elbow, shoulder] = sequence(up, 0, lead);
      most = Math.max(most, Math.abs(home.up + (target.up - home.up) * shoulder - home.fore - (target.fore - home.fore) * elbow + straight));
    }
    return most;
  };
  let lead = Math.min(1, Math.abs(target.fore - home.fore) / 150);
  while (lead > 0 && folds(lead) > FOLDED - 3) lead = Math.max(0, lead - .1);
  return lead;
}

/**
 * Plan a reply's gestures. `beats` are the stresses and phrases of the recording
 * (portrait-phrasing.mjs). `gesture` names one the author directed. `counts` raise fingers on
 * their words. The rest follow what the words are doing, as often as the persona's hands talk.
 * `openSide` is the side of the picture with room for an open hand, and `compact` a shallow
 * frame that keeps every hand high and close. `room` is how far such a frame shows beside the
 * speaker's midline on the `left` and the `right`.
 */
export function armTrack(cast, beats, { duration = Infinity, gesture, persona, lead = 'right', openSide, compact = false, room, text, marks, counts, anatomy }) {
  const traits = traitsOf(persona);
  const pace = traits.pace;
  const home = restOf(cast);
  // A touch lands where it is aimed. Any other gesture is as large as the speaker's reach.
  const amount = clamp(.82 + .18 * traits.reach, .8, 1.04);
  const actions = [];

  // The arm that takes one side's hand to a gesture's place.
  const aim = (name, side) => {
    const placed = placement(name, anatomy, { side, compact, room: room?.[side], indexTip });
    return { ...placed, ...reaching(cast, home, placed, solve(cast, placed), placed.touch ? 1 : amount) };
  };

  function act(name, at, { sides, hold, strength = 1, counts: cues, others }) {
    const target = aim(name, sides[0]);
    const travel = Math.hypot(target.wrist[0] - home.x, target.wrist[1] - home.y);
    // How far the joints turn: a hand going to the head takes the forearm most of the way round.
    const sweep = Math.max(Math.abs(target.up - home.up), Math.abs(target.fore - home.fore));
    // A longer reach takes longer, and still lands on its word.
    const attack = Math.max(clamp(.3 + travel / 150, .46, 1.12), sweep / 185) / pace;
    let stays = Math.max(.2, Math.min(hold ?? target.hold, target.hold, duration - at - .95));
    let release = Math.min(attack * 1.18 + .12, Math.max(.6, duration - at - stays));
    if (cues) {
      // A count stays up through its numbers. A last word may have only a short tail of silence:
      // keep the number legible on the word and let the listening pose finish the return.
      const last = cues.at(-1);
      const lower = Math.max(last.at + .32, Math.min(last.until + .18, duration - .9));
      stays = lower - at;
      release = Math.min(1.25, Math.max(.9, duration - lower));
    }
    const action = { name, at, start: at - attack, end: at + stays + release, release, sides, target, strength,
      shoulders: target.shoulders ?? 0, counts: cues, beats: [], lead: leadOf(cast, home, target) };
    // A hand without room of its own does something else beside the one that has.
    if (others) action.targets = Object.fromEntries(Object.entries(others).map(([side, other]) => [side, aim(other, side)]));
    actions.push(action);
    return action;
  }

  // An authored gesture has the arm to itself. Without an early stress it opens the reply.
  if (gesture && gestureLibrary[gesture]) {
    const accent = beats.find(beat => beat.accent && beat.at < 3.5);
    const target = gestureLibrary[gesture];
    const roomy = openSide === 'left' || openSide === 'right' ? openSide : null;
    const sides = target.both ? [roomy ?? lead, other(roomy ?? lead)]
      : [armFor(gesture, anatomy) ?? (target.shape === 'open' && roomy ? roomy : lead)];
    // In a shallow frame with room on one side, only that hand makes a two-handed gesture.
    const others = target.both && target.crowded && compact && roomy ? { [other(roomy)]: target.crowded } : undefined;
    act(gesture, Math.max(.55, Math.min(accent?.at ?? .9, duration - 1.6)), { sides, others });
  }
  // A count supplies its own accents. Leave the words around it to the eyes and voice.
  const sequences = countSequences(counts, text, marks);
  if (sequences.length) {
    const side = openSide === 'left' || openSide === 'right' ? openSide : lead;
    for (const cues of sequences) {
      const free = actions.length ? actions.at(-1).end - .35 : 0;
      const spoken = cues.filter(cue => cue.at >= free && cue.at < duration);
      if (!spoken.length) continue;
      act('count', spoken[0].at, { sides: [side], counts: spoken });
    }
    return finish(actions, beats);
  }
  const after = actions.length ? actions[0].end + 1.4 : .7;
  for (const point of selectGestures(beats, { text, marks, duration, pace, gesture, after, rate: traits.gestures })) {
    const name = gestureFor[point.intent] ?? 'offer';
    const target = gestureLibrary[name];
    // A personal gesture stays on the leading hand. The second half of a comparison takes the other side.
    let side = lead;
    if (target.shape === 'open') {
      if (openSide === 'left' || openSide === 'right') side = openSide;
      else if (point.intent === 'contrast') side = other(lead);
    }
    act(name, point.at, { sides: [side], hold: Math.max(.3, point.hold ?? .5), strength: point.strength });
  }
  return finish(actions, beats);
}

// While a hand is up, the stresses that follow are small beats of that same hand. A hand that
// rests on the body stays planted there.
function finish(actions, beats) {
  actions.sort((a, b) => a.start - b.start);
  for (const action of actions) {
    if (action.counts || action.target.touch) continue;
    action.beats = beats.filter(beat => beat.at > action.at + .28 && beat.at < action.end - action.release - .05)
      .map(beat => ({ at: beat.at, size: Math.min(1, .45 + .5 * beat.strength) }));
  }
  return actions;
}

function countAt(cues, time) {
  let count = cues[0].count;
  for (let i = 1; i < cues.length; i++) {
    const change = cues[i].at;
    const lead = Math.min(.36, change - cues[i-1].at);
    if (time < change) {
      if (time > change - lead) count += (cues[i].count - count) * glide(1 + (time - change) / lead);
      break;
    }
    count = cues[i].count;
  }
  return count;
}

/**
 * Both arms at `time`. `relaxed` is the resting curl of the fingers and `drift` its slow change.
 * Also reports how far each hand is raised (0 to 1) and how much the shoulders shrug.
 */
export function armsAt(cast, actions, time, { relaxed, drift = 0, accent = 0 }) {
  const home = restOf(cast);
  const pose = { ...cast.REST, rightRoll: 0, leftRoll: 0, rightGrip: relaxed + drift, leftGrip: relaxed - drift, raised: { right: 0, left: 0 }, shrug: 0 };
  for (const side of ['right', 'left']) {
    const arm = { ...home, grip: pose[side + 'Grip'] };
    let weight = 0, roll = 0, shown = null, count = 1;
    for (const action of actions) {
      const order = action.sides.indexOf(side);
      if (order < 0) continue;
      // The second hand of a pair trails the first by a moment.
      const lag = .075 * order;
      if (time <= action.start + lag || time >= action.end + lag) continue;
      const { at, end, release } = action;
      const target = action.targets?.[side] ?? action.target;
      const up = (time - action.start - lag) / (at - action.start);
      const down = (time - (end - release) - lag) / release;
      const w = glide(up) * (1 - glide(down));
      // Mid-flight the forearm comes toward the listener, the more the further it has to
      // turn: a hand on its way to the head folds in past the shoulder instead of sweeping
      // wide of it. A short turn keeps the forearm at nearly its full length.
      const flight = 4 * w * (1 - w);
      const sweep = Math.min(1, Math.abs(target.fore - home.fore) / 150);
      // Small beats of the raised hand on the stresses that follow, each a quick dip and a slower lift.
      let beat = 0;
      for (const { at: stress, size } of action.beats) beat += size * pulse(time - stress + .04, .13, .36);
      if (action.counts) for (const cue of action.counts) beat += .7 * pulse(time - cue.at - .03, .12, .3);
      const lowering = Math.sign(target.fore - home.fore) || 1;
      const [elbow, shoulder] = sequence(up, down, action.lead);
      arm.up += (target.up - arm.up) * shoulder;
      arm.fore += (target.fore - arm.fore) * elbow - lowering * 5 * beat * w;
      arm.hand += (target.hand - arm.hand) * elbow + 6 * beat * w;
      arm.depth += (target.depth - arm.depth) * w + (.04 + .4 * sweep * sweep) * flight;
      arm.lift += (target.lift - arm.lift) * w + .05 * flight;
      // The fingers open as the hand arrives and close again on the way down, before they relax:
      // loosely for a hand drawn in to the body, more for one that made a point.
      const curl = pulse(down - .69, .49, .31);
      const tuck = target.shape === 'flat' ? .28 : .48 + .17 * Math.min(1, action.strength);
      arm.grip += (target.grip - arm.grip) * glide((up - .14) / .86) * (1 - glide(down / .68)) + tuck * (1 - arm.grip) * curl;
      if (w > weight) {
        weight = w;
        shown = target;
        // In conversation the forearm lands on the stress and an offered palm finishes
        // turning just after it. A count or a touch needs its whole pose right on the mark.
        roll = target.turn === undefined ? glide((up - .19) / .8) * (1 - glide((down - .08) / .78))
          : target.turn * glide((up - .17) / .96) * (1 - glide((down - .06) / .89));
      } else roll *= 1 - w;
      if (action.counts) count = countAt(action.counts, time);
      pose.shrug = Math.max(pose.shrug, action.shoulders * w);
    }
    if (!shown || weight < 1e-4) continue;
    pose[side] = [arm.up, arm.fore];
    pose[side + 'Hand'] = clamp(arm.hand, ...WRIST_RANGE);
    pose[side + 'Lift'] = arm.lift;
    pose[side + 'Depth'] = clamp(arm.depth, 0, .42);
    pose[side + 'Grip'] = clamp(arm.grip - .05 * accent * weight, 0, 1);
    pose[side + 'Roll'] = roll;
    pose[side + 'Shape'] = roll > 0 ? shown.shape : 'rest';
    pose[side + 'Count'] = count;
    pose.raised[side] = clamp((home.y - wristAt(cast, arm.up, arm.fore, arm.lift, arm.depth)[1]) / 55, 0, 1);
  }
  return pose;
}
