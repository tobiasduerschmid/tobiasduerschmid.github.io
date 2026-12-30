import { answered, at, inLight, inLock, page, touches } from './archive-face-moments.mjs';
import { ends, said } from './first-word-times.mjs';
import { track } from '../other-astronomers/glass-track.mjs';

// The four faces that Sophia has in the archive, so that one can tell her moments apart without a word: she is absorbed in something, she is in awe, she is surprised, and at the end there is a quiet joy. Between them she is as her take and archive-face-acting.mjs have her, and only there she smiles: when the light has come, with
// the sign and with him, and when both look up along the rays.

/** What each of them does to a face. Where a face has several, the strongest leads. RAISED is how much is left of the upper lip's way up while she speaks: the teeth show only where a sound needs it. */
const faces = {
  absorbed:{ smile:-.50, asymmetry:.02, brow:-.20, inner:.05, squint:.10, press:.20, awake:.05, jaw:.04, raised:.30 },
  awe:{ smile:-.42, asymmetry:0, brow:.50, inner:.44, squint:-.10, press:0, awake:.85, jaw:.52, raised:.40 },
  surprised:{ smile:-.10, asymmetry:.05, brow:1.0, inner:.16, squint:-.24, press:0, awake:1, jaw:.50, raised:.50 },
  quiet:{ smile:.10, asymmetry:.12, brow:.08, inner:.42, squint:.12, press:.04, awake:.12, jaw:.08, raised:.45 },
};
const names = Object.keys(faces);
/** Rows in the order of their times. No face goes over into another one in less than a quarter of a second: where two rows lie closer the later one is left out. */
const calmly = rows => rows.sort((a, b) => a[0]-b[0]).reduce((kept, row) => kept.length && row[0]-kept.at(-1)[0] < .28 ? kept : [...kept, row], []);
/** How much there is of each at a second, in the order above. */
const shares = track(calmly([
  [at.found-3, .8, 0, 0, 0], [said('found them!')-.6, .3, .5, 0, 0], [said('found them!')+.4, 0, .8, 0, 0], [ends('monoliths together')+.3, .3, .3, 0, 0], [said('There’s a door')-.8, 1, 0, 0, 0], [said('meets the mark')+1.0, .9, 0, 0, 0],
  [inLock.from+.6, .9, 0, 0, 0], [said('dust is floating')-.2, .2, .7, .3, 0], [said('gas in here')-.4, .3, .5, 0, 0], [said('gas in here')+.4, 0, .9, 0, 0], [ends('gas in here')+2, .8, .1, 0, 0], [at.dark-.5, 1, 0, 0, 0],
  [at.lampsDown, .9, 0, 0, 0], [at.glimmer+1.6, .2, .8, 0, 0], [at.light, 0, .9, 0, 0], [at.full, 0, 1, 0, 0], [at.smiles-.2, 0, 1, 0, 0], [at.smiles+1.2, 0, 0, 0, 0], [at.flies+1.4, 0, 0, 0, 0], [at.dims, 0, .5, 0, .3], [at.moonlit, 0, .2, 0, .8], [ends('see this')+.3, 0, 0, 0, 1], [at.parts+.4, 0, .5, 0, .4],
  [at.again+.3, 0, 1, 0, 0], [at.speaks-1, 0, .8, 0, 0], [at.speaks+1.2, 0, .9, 0, 0], [ends('full of plates')+.3, 0, .8, 0, .1], [answered+.7, .1, 0, 0, .9], [answered+2.2, .3, 0, 0, .7], [at.leaves+.6, .8, 0, 0, 0],
  [at.swims, 1, 0, 0, 0], [said('There aren’t any stairs')-.3, 1, 0, 0, 0], [said('They swam in here')-.4, .1, 0, .8, 0], [said('just like us')+.1, 0, .3, .2, .4], [at.glove-.2, .8, 0, 0, .1], [at.drawn+.6, 1, 0, 0, 0],
  [page-.1, .8, .1, 0, 0], [page+.4, .1, .9, 0, 0], [page+1.6, .4, .6, 0, 0], [said('on your cheek')-.2, .1, .4, .3, 0], [said('on your cheek')+.45, 0, 0, 1, 0], [inLight.shifts-.05, 0, 0, .8, 0], [inLight.shifts+.7, .8, 0, .1, 0], [inLight.inHerPalm+.15, 0, .3, .7, 0], [inLight.inHerPalm+1.0, 0, 0, .2, 0], [inLight.sees, 0, 0, 0, 0],
  [inLight.turns+.1, 0, .6, .4, 0], [inLight.turns+.8, 0, 1, 0, 0], [at.faces-.2, 0, .9, 0, 0], [at.faces+.6, 0, 0, 0, .3], [at.writes, 0, 0, 0, .3], [at.home, .5, 0, 0, .5], [touches, .1, 0, 0, .9], [at.end, 0, 0, 0, 1],
]));
/** Her POSE as this second wants it. VOICE is how far she is speaking, 0 to 1: then the mouth belongs to the recording, and only the smile is taken out of it. */
export function inHerMood(pose, time, voice) {
  const share = shares(time), all = Math.min(1, share.reduce((sum, v) => sum+v, 0)), whole = share.reduce((sum, v) => sum+v, 0) || 1, wants = key => names.reduce((sum, name, n) => sum+share[n]/whole*faces[name][key], 0);
  const to = (key, much) => { const own = pose[key] ?? 0; return own+(wants(key)-own)*all*much; }, silent = 1-voice;
  return {
    ...pose, smile:to('smile', .92-.17*voice), asymmetry:to('asymmetry', .9), brow:to('brow', .85-.2*voice), inner:to('inner', .85-.2*voice), squint:to('squint', .85), awake:to('awake', .85), press:to('press', .8*silent), jaw:to('jaw', .8*silent), raise:(pose.raise ?? 0)*(1-all*(1-wants('raised'))),
  };
}
