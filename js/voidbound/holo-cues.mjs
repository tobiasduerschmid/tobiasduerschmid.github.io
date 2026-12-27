import { clipCues, inShot, phrase } from './clip-clock.mjs';
import { openingPerformances } from './speech-cues.mjs';

// When the scanner on the bridge does what, in seconds of the scene. Malik has just said that
// the scan is complete. One wave runs out through the map and shows what it has found. From
// there the map only loses its light, until the one ship is left.

const shot = 'all-clear', { lines } = clipCues[shot];
const said = (line, word) => inShot(shot, lines[line]+openingPerformances[shot+'-'+line][1][word]/100);
const mix = (a, b, share) => a+(b-a)*share;
const smooth = (from, to, x) => { const t = Math.max(0, Math.min(1, (x-from)/(to-from))); return t*t*(3-2*t); };

const complete = 1.45, ours = said(1, 'ours');
// The accent just under “ours” picks out the ship. Leave a beat to
// read its name before the cut to the antenna.
const signal = inShot(shot, phrase(0,13)), named = inShot(shot, phrase(0,15));
/** The end of the shot. The picture runs on through the dissolve. */
const cut = inShot(shot, clipCues['far-from-home'].start);

const waveBegins = 0, waveEnds = complete+.55, reach = 2.35;
// What is left of the light of the map at the end. It sinks evenly for the eye, which sees roots.
const rest = Math.sqrt(.12);

/** Everything that the scanner does at a moment. */
export function scanAt(t) {
  const hush = smooth(complete+.6, ours+.1, t), share = Math.max(0, Math.min(1, (t-waveBegins)/(waveEnds-waveBegins)));
  const lit = smooth(signal-.21, signal+.21, t);
  return {
    wave:reach*share**1.35, waveLight:smooth(waveBegins, waveBegins+.5, t)*(1-smooth(complete-.4, waveEnds, t)),
    light:mix(1, rest, hush)**2, hush,
    // The ship: a speck in the map, then the only light.
    point:.26*smooth(0, .6, t)*(1-.65*hush)+1.05*lit, lit, pointAge:t-ours,
    name:smooth(ours+.18, named, t),
  };
}

/** How much light the hologram throws on whoever stands before it. 1 is its usual light. */
export function hologramLight(t) {
  const { light, waveLight } = scanAt(t);
  return light*(.55+.45*smooth(.2, complete+.3, t)+.18*waveLight);
}
/** How much of that light is the gold of the one point that is left. */
export const goldenShare = t => .8*smooth(ours-.1, ours+.9, t);

// The camera glides in at one speed, and from the last words on it hardly moves any more.
const slowsFrom = ours-2.2, slowsTo = ours+1.6, drift = .10;
function way(t) {
  const u = Math.max(0, Math.min(1, (t-slowsFrom)/(slowsTo-slowsFrom)));
  return t-(1-drift)*((slowsTo-slowsFrom)*(u**3-u**4/2)+Math.max(0, t-slowsTo));
}
/** How far the camera has gone in to the ship. 1 at the cut, and still a little on its way. */
export const glide = t => way(t)/way(cut);
