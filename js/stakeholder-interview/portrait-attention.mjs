// Use the recording clock for both fixations and blinks. A replay or
// backward seek must land on the same look, even after a dropped frame.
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
    const span = Math.min(1.18,Math.max(.47,(end-start)*.7));
    const weight = Math.min(1,.64+.26*strength);
    look += weight*hold(t+.13,span,.18,.19);
    dip += weight*hold(t+.015,span+.3,.33,.44);
  }
  return {contact, look:side*.56*look, down:.48*look, nod:.84*dip, turn:side*.26*dip};
}

/** Prefer the short silences between phrases for a change of focus. */
export function attentionTrack(words, duration, seed, stresses = []) {
  const beats = [];
  let next = 1.65 + .88 * hash(seed);
  let i = 1;
  while (next < duration && beats.length < words.length) {
    while (i < words.length && words[i][0] < next - .54) i++;
    let gap;
    for (let j=i; j<words.length && words[j][0]<next+.65; j++) {
      if (words[j][0] - words[j-1][1] > .13) {
        gap = words[j-1][1];
        break;
      }
    }
    // Settle just inside the pause. A long silence may already contain a
    // blink, so never rewind the clock to its beginning on the next pass.
    let at = gap === undefined ? next : Math.max(next - .54,gap+.035);
    const emphasis = stresses.find(b => b.accent && b.at > at-.2 && b.at < at+.36);
    if (emphasis) at = emphasis.at+.28;
    const reach = hash(at + seed);
    // Give the listener eye contact through a point and at the end of
    // the answer. An incidental blink needn't take the eyes off them.
    const nextAccent = stresses.find(b => b.accent && b.at > at);
    const span = Math.min(.68 + reach*.55, (nextAccent?.at ?? duration) - at - .36, duration-at-.54);
    const recall = span > .63 && reach > (gap === undefined ? .78 : .36);
    beats.push({at, side:hash(i + seed) < .5 ? -1 : 1, recall, span:recall ? span : 0,
      speed:.89+.23*hash(at+1)});
    next = at + 2.75 + 2.26 * hash(at * 3 + seed);
  }
  return beats;
}

/** Contact, a short glance while remembering, then contact again. A
 * secondary fixation on the listener's other eye barely moves the head. */
export function attentionAt(beats, time, phase) {
  // Choose one fixation per window. Leave room for the head to settle
  // before the next window, including on a seek across its boundary.
  const clock = time + phase * .3;
  const cycle = Math.floor(clock / 2.7);
  const seed = cycle + phase;
  const when = clock - cycle * 2.7 - .13 - .88 * hash(seed+3.4);
  const span = .52 + .87*hash(seed+1.9);
  const near = hold(when, span, .09, .14);
  const side = (hash(seed) - .5) * .43;
  let look = side * near;
  let down = (.114*hash(seed+2.8)-.036)*near, tilt = 0, blink = 0;
  let turn = side * .36 * hold(when - .12, span+.16, .37, .39);
  for (const beat of beats) {
    const t = time - beat.at;
    if (t < -.21) break;
    if (t > beat.span + .35) continue;
    // Closing is quicker than reopening. Leave the lid in contact briefly.
    const lid = t * beat.speed;
    blink = Math.max(0, Math.min(1, lid/.083, (.232-lid)/.122));
    if (!beat.recall) continue;
    const glance = hold(t+.14, beat.span, .155, .18);
    const head = hold(t+.018, beat.span+.125, .34, .42);
    look += beat.side * .46 * glance;
    down += .26 * glance;
    turn += beat.side * .245 * head;
    tilt = beat.side * .93 * head;
  }
  return {look,down,turn,tilt,blink};
}
