// Where a speaker means to look, on the recording's clock: at the listener, or away for a thought.
// The eyes themselves (their leaps and blinks) are in portrait-eyes.mjs.
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const hold = (t, span, enter, leave) => ease(t/enter) * ease((span-t)/leave);

/** Eye contact brackets each answer. On a memory, look away once, then
 * check back with the listener. The eyes return before the chin does. */
export function addressAt(phrases, time, duration, side) {
  const ending = Number.isFinite(duration) ? ease((time-duration+1.18)/.7) : 0;
  let contact = Math.max(1-ease((time-.52)/.55), ending);
  let look = 0, dip = 0;
  for (const {start,end,focus,strength} of phrases) {
    if (!focus || time < start-.28 || time > end+.62) continue;
    const t = time-start;
    contact = Math.max(contact,hold(t+.28,end-start+.9,.28,.62));
    if (focus !== 'recall') continue;
    // Save time to meet the listener's eyes again. A fleeting last word
    // can carry the feeling without a second look away.
    const room = Number.isFinite(duration) ? duration-start-.32 : Infinity;
    const span = Math.min(1.18,room,(end-start)*.7);
    if (span < .42) continue;
    const weight = Math.min(1,.64+.26*strength);
    look = Math.max(look,weight*hold(t+.13,span,.18,.19));
    dip = Math.max(dip,weight*hold(t+.015,span+.3,.42,.51));
  }
  return {contact, look:side*.44*look, down:.45*look, nod:.59*dip, turn:side*.21*dip};
}

/**
 * The moments a speaker looks away to think, preferring the short silences between phrases.
 * `gaze` is how readily this speaker does (0 steady, 1 often). A glance ends before the next
 * stressed word and before the reply does, because a point is made to the listener.
 */
export function attentionTrack(words, duration, seed, stresses = [], {gaze = .5} = {}) {
  const glances = [];
  let next = 1.2 + .9 * hash(seed);
  let i = 1;
  while (next < duration && i < words.length) {
    while (i < words.length && words[i][0] < next - .54) i++;
    let gap;
    for (let j=i; j<words.length && words[j][0]<next+.65; j++) {
      if (words[j][0] - words[j-1][1] > .13) {
        gap = words[j-1][1];
        break;
      }
    }
    // Settle just inside the pause, and never rewind to the beginning of a long one.
    let at = gap === undefined ? next : Math.max(next - .54,gap+.035);
    const emphasis = stresses.find(b => b.accent && b.at > at-.2 && b.at < at+.36);
    if (emphasis) at = emphasis.at+.28;
    const reach = hash(at + seed);
    const nextAccent = stresses.find(b => b.accent && b.at > at);
    const span = Math.min(.6 + reach*.65, (nextAccent?.at ?? duration) - at - .36, duration-at-.54);
    // A thought is gathered in a silence far more often than in the middle of a phrase.
    const away = span > .5 && reach > (gap === undefined ? .78 : .36) + .6 * (.5 - gaze);
    if (away) {
      // Most glances drop to one side. Some search upward for a word.
      glances.push({at, side:hash(i + seed) < .5 ? -1 : 1, span, lift:hash(at*1.7 + seed) < .28 ? -.62 : 1});
    }
    next = at + (away ? span + .5 : 0) + (1.5 + 1.7 * hash(at * 3 + seed)) * (1.25 - .5 * gaze);
  }
  return glances;
}

/** Where a thought takes the eyes at `time`, and how the head follows: later and less far. */
export function attentionAt(glances, time) {
  let look = 0, down = 0, turn = 0, tilt = 0;
  for (const {at, side, span, lift} of glances) {
    const t = time - at;
    if (t < -.21) break;
    if (t > span + .35) continue;
    const glance = hold(t+.14, span, .155, .18);
    const head = hold(t+.018, span+.125, .34, .42);
    look += side * .46 * glance;
    down += .26 * lift * glance;
    turn += side * .245 * head;
    tilt += side * .93 * head;
  }
  return {look,down,turn,tilt};
}
