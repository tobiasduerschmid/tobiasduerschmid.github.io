/**
 * Eyes do not glide. They rest on one point, leap to the next in a few hundredths of a second, and
 * blink when a look or a thought changes. A performance says where it wants the eyes
 * (portrait-attention.mjs, and the feeling on the face). This module turns that smooth intention
 * into what eyes do: fixations, leaps between them and blinks.
 *
 * The plan is laid out in order along its own clock, from draws that depend only on `seed`. The
 * same moment therefore shows the same eyes after a seek, on a replay and at any refresh rate.
 *
 * One unit of `look` or `down` turns the eyes about 23 degrees.
 */
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// The plan's own clock, so the eyes are the same on any display.
const step = 1 / 60;
// A blink can begin just before the leap it covers, so the plan stays this far ahead of the picture.
const ahead = .3;
// How far the wanted point may move before the eyes follow it (about 1.6 degrees).
const notice = .07;
// The eyes rest at least this long between two leaps.
const rest = .17;
// A leap lands where the look is heading, a little later or, on a slow turn, at its end.
const heading = [.11, .32];
// A leap this large often takes a blink with it.
const sweeping = .3;

/** A leap takes 30 to 90 ms, longer the further it goes. */
const leapTime = size => clamp(.028 + .05 * size, .032, .09);

/** How far a lid has closed `t` seconds into a blink: it falls fast, rests shut and rises more slowly. */
function lidAt(t, { close, shut, open }) {
  if (t <= 0) return 0;
  if (t < close) return t / close;
  return t < close + shut ? 1 : Math.max(0, 1 - (t - close - shut) / open);
}
const blinkLength = ({ close, shut, open }) => close + shut + open;

/**
 * The eyes of one take. `wanted(time)` is where the performance wants them: `look` and `down`,
 * and `lock` (0 to 1) while they hold the listener, on a stressed word for instance.
 *
 *   blink      how often this person blinks (1 is usual)
 *   gaze       how readily their eyes wander (0 steady, 1 often)
 *   listening  a listener watches the speaker's face, and never stares for long
 *   pauses     the silences in the recording, as [start, end]: a blink prefers one
 *   accents    the moments of the stressed words: a blink waits until one has passed
 *   heavy      how heavy the lids are at a time (0 to 1), in sorrow or weariness
 *
 * Returns the eyes at a time: `look`, `down` and `blink` (0 open to 1 shut).
 */
export function eyeTrack(wanted, { seed = 0, blink = 1, gaze = .5, listening = false, pauses = [], accents = [], heavy } = {}) {
  let draws = 0;
  const draw = () => hash(seed * 7.77 + ++draws * 1.618);
  const normal = () => Math.sqrt(-2 * Math.log(1 - .9999 * draw())) * Math.cos(2 * Math.PI * draw());
  // Blinks come at uneven intervals: many short ones and a few long ones. A listener never goes
  // five and a half seconds without one, whoever they are, so their eyes never fix in a stare.
  const interval = () => (listening
    ? 1.5 + 3.8 * (.3 * draw() + .7 * draw() ** (1.5 * blink))
    : clamp(3.5 * Math.exp(.45 * normal()), 1.1, 6) / blink);

  const fixations = [];
  const blinks = [];
  let scanned = 0;
  let dart = { look: 0, down: 0, until: 0, home: true };
  let side = hash(seed + .5) < .5 ? -1 : 1;
  let due = settle(.7 + 2.4 * draw(), 0);
  // Blinks since the last double one. A run of doubles would read as a tic.
  let single = 3;

  /** The stressed word a blink beginning at `at` would fall on: the eyes stay open for it. */
  function stressAt(at) {
    return accents.find(accent => at > accent - .2 && at < accent + .1);
  }

  /** Move a blink into a nearby silence and clear of a stressed word. */
  function settle(time, after) {
    const pause = pauses.find(([start, end]) => end - start > .12 && start > time - .7 && start < time + .5);
    const at = Math.max(pause ? pause[0] + .04 : time, after);
    const stress = stressAt(at);
    return stress === undefined ? at : stress + .14;
  }

  function blinkAt(at) {
    const weight = heavy ? clamp(heavy(at), 0, 1) : 0;
    const quick = .9 + .25 * draw();
    const lid = { at, close: (.07 + .025 * weight) / quick, shut: .034 + .1 * weight * draw(), open: (.15 + .1 * weight) / quick };
    blinks.push(lid);
    let end = at + blinkLength(lid);
    // Now and then a second blink follows at once. Heavy lids take their time instead.
    const again = { ...lid, at: end + .05 + .09 * draw(), close: lid.close * .9, open: lid.open * .9 };
    if (draw() < .06 && weight < .3 && single >= 3 && stressAt(again.at) === undefined) {
      blinks.push(again);
      end = again.at + blinkLength(again);
      single = 0;
    } else single++;
    due = settle(end + interval(), end + .75);
  }

  /** Where the eyes rest next while they hold the listener: mostly the eyes, then the rest of the face. */
  function nextDart(time) {
    const calm = 1.5 - gaze;
    const pick = draw();
    if (!dart.home || pick < .62 - .3 * gaze) return { look: 0, down: 0, home: true, until: time + calm * (.7 + 1.9 * draw() ** 2) };
    if (draw() < .3) side = -side;
    if (pick < .86) return { look: side * (.13 + .11 * draw()), down: .06 * (draw() - .5), until: time + calm * (.35 + .7 * draw()) };
    if (pick < .95 || !listening) return { look: .06 * (draw() - .5), down: .12 + .08 * draw(), until: time + calm * (.3 + .5 * draw()) };
    // A listener's eyes leave the speaker for a moment, now and then.
    return { look: side * (.34 + .14 * draw()), down: .05 + .1 * draw(), until: time + .5 + .6 * draw() };
  }

  function aim(time) {
    const { look = 0, down = 0, lock = 0 } = wanted(time);
    // The eyes wander over a face they are looking at, and hold still on a point being made.
    const near = (1 - ease((Math.hypot(look, down) - .1) / .2)) * (1 - clamp(lock, 0, 1));
    return [look + near * dart.look, down + near * dart.down];
  }

  function plan(until) {
    for (; scanned <= until; scanned += step) {
      const time = scanned;
      if (!fixations.length) {
        const at = aim(0);
        fixations.push({ at: 0, lasts: step, from: at, to: at });
      }
      if (time >= dart.until) dart = nextDart(time);
      const last = fixations.at(-1);
      const off = (a, b = last.to) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (time - last.at >= rest && off(aim(time)) > notice) {
        let to = aim(time + heading[0]);
        const later = aim(time + heading[1]);
        // On a slow turn, leap to where it ends instead of following it in steps.
        if (off(later) > off(to) && off(later, to) < off(later)) to = later;
        const size = off(to);
        fixations.push({ at: time, lasts: leapTime(size), from: last.to, to });
        const open = blinks.length ? time - blinks.at(-1).at : Infinity;
        if (size >= sweeping && open > .85 && time > .25 && stressAt(time - .035) === undefined && draw() < .45) blinkAt(time - .035);
      }
      if (time >= due) blinkAt(due);
      // A listener never looks back, so an endless wait keeps a short history.
      if (listening && fixations.length > 96) fixations.splice(0, 48);
      if (listening && blinks.length > 32) blinks.splice(0, 16);
    }
  }

  return at => {
    const time = Math.max(0, at);
    plan(time + ahead);
    let index = fixations.length - 1;
    while (index > 0 && fixations[index].at > time) index--;
    const { from, to, lasts, at: began } = fixations[index];
    const u = ease((time - began) / lasts);
    let shut = 0;
    for (let i = blinks.length - 1; i >= 0 && blinks[i].at + 1 > time; i--) shut = Math.max(shut, lidAt(time - blinks[i].at, blinks[i]));
    return { look: from[0] + (to[0] - from[0]) * u, down: from[1] + (to[1] - from[1]) * u, blink: shut };
  };
}
