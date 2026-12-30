// Seconds of the full film. The first two phrases come from the uncut
// recording. The climb then takes one extra phrase from the same take.
export const reprise = { from:108.13, to:118.29 };
const extra = reprise.to-reprise.from;
export const restored = 20.58+10.18+extra;
export const gather = 456.28;
// One pass at the shelf. The six rims on his back match the six on
// hers across the cut. The camera follows them out of the cleft.
// Let her hand clear the straps before the cut. The music and
// the two jets still start on the original beat of the climb.
export const climb = gather+10.24, cross = climb+.20;

// A beat is a second of the original swim, measured from the arch.
// Linger at the threshold, the handhold and the two swimmers turning.
// The slopes match at every join, including the cut to the lock.
function delay(beat, from, to) {
  const u = Math.min(1, Math.max(0, (beat-from)/(to-from)));
  return u*u*(3-2*u);
}
const arch = climb+5.12;
// The first swimmer appears on the ascent clock. The second clock
// starts on that beat and slows their strokes as the fingers meet.
export const apparition = 10.08, contact = 6.17;
export const fingertips = apparition+contact;
export function riseTime(beat) {
  return arch+beat+6.16*delay(beat, -5.12, .65)+2.40*delay(beat, .65, apparition)
    +(extra-8.56)*delay(beat, 12.10, fingertips);
}

// Invert the same strictly increasing curve for random access. Breaths,
// cloth and thrusters stay on real time while the bodies and eyelines
// follow the longer strokes. No integral over previous frames.
export function riseBeat(second) {
  const elapsed = second-arch;
  if (second <= climb) return elapsed;
  if (elapsed >= fingertips+extra) return elapsed-extra;
  let lo = elapsed-extra, hi = elapsed;
  for (let i = 0; i < 42; ++i) {
    const mid = (lo+hi)*.5;
    if (riseTime(mid) < second) lo = mid;
    else hi = mid;
  }
  return (lo+hi)*.5;
}

export const rendezvous = riseTime(0);
export const inFilm = second => second < gather ? second : second+restored;
export const reopen = inFilm(469.45)-3.48;
export const inTake = second => second < gather ? second : second < inFilm(gather) ? undefined : second-restored;
