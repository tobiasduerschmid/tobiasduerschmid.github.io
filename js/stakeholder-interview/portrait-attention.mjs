// Use the recording clock for both fixations and blinks. A replay or
// backward seek must land on the same look, even after a dropped frame.
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const hold = (t, span, enter, leave) => ease(t/enter) * ease((span-t)/leave);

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
    beats.push({at, side:hash(i + seed) < .5 ? -1 : 1, recall:reach > .41, span:.68 + reach*.55,
      speed:.88+.27*hash(at+1)});
    next = at + 2.75 + 2.26 * hash(at * 3 + seed);
  }
  return beats;
}

/** Contact, a short glance while remembering, then contact again. A
 * secondary fixation on the listener's other eye barely moves the head. */
export function attentionAt(beats, time, phase) {
  const cycle = Math.floor((time + phase * .3) / 2.37);
  const when = (time + phase * .3) % 2.37;
  const near = hold(when - .39, .72 + .63*hash(cycle), .11, .14);
  let look = (hash(cycle + phase) - .5) * .31 * near;
  let down = .039 * near, turn = 0, tilt = 0, blink = 0;
  for (const beat of beats) {
    const t = time - beat.at;
    if (t < -.21) break;
    if (t > beat.span + .35) continue;
    // Closing is quicker than reopening. Leave the lid in contact briefly.
    const lid = t * beat.speed;
    blink = Math.max(0, Math.min(1, lid/.074, (.242-lid)/.133));
    if (!beat.recall) continue;
    const glance = hold(t+.14, beat.span, .155, .18);
    const head = hold(t+.018, beat.span+.125, .34, .42);
    look += beat.side * .46 * glance;
    down += .26 * glance;
    turn = beat.side * .245 * head;
    tilt = beat.side * .93 * head;
  }
  return {look,down,turn,tilt,blink};
}
