import { openingPerformances } from './speech-cues.mjs';

// Short exchanges with no change of camera. The eyes go to the source
// of the information first, then the neck follows and the reaction lands.
const beats = {
  'arrival-dark-0': [
    { gazeX:.18, gazeY:.54, nod:.17, turn:.08, brow:-.16, inner:-.21, press:.32, lean:.38 },
    // Finish the shutdown check before looking out in the pause.
    ['offline', { gazeX:.46, gazeY:-.16, nod:-.12, turn:.19, brow:.14, inner:.06, lean:-.19 }, .24],
    ['lost', { gazeX:-.34, gazeY:.57, turn:-.15, nod:.2, squint:.1, lean:.35 }],
    ['antenna', { brow:.06, arch:.26, inner:.54, squint:-.19, smile:-.25, press:.48, incline:-.18 }],
  ],
  'distress-0': [
    { gazeX:.19, gazeY:.4, nod:.13, turn:.07, inner:-.14 },
    ['your', { gazeX:-.27, gazeY:.07, nod:.02, turn:-.13, brow:.16, inner:.18, smile:.15, incline:-.22 }],
    ['private', { brow:.04, smile:.045, lean:.26, press:.2 }],
  ],
};

function travel(key) {
  if (key === 'gazeX' || key === 'gazeY') return [-.2, .14];
  if (key === 'nod' || key === 'turn') return [-.04, .51];
  if (key === 'incline' || key === 'lean') return [.02, .72];
  return [-.11, .39];
}

export function closeupReaction(clip,start) {
  if (!Object.hasOwn(beats,clip)) return null;
  const words = openingPerformances[clip]?.[1];
  const [initial,...changes] = beats[clip];
  const moves = changes.flatMap(([word,pose,delay=0]) => {
    if (!Number.isFinite(words?.[word])) return [];
    return Object.entries(pose).map(([key,value]) => {
      const [lead,duration] = travel(key);
      return { key, value, at:start+words[word]/100+delay+lead, duration };
    });
  });
  return time => {
    const pose = { ...initial };
    for (const { key, value, at, duration } of moves) {
      const t = Math.min(1,Math.max(0,(time-at)/duration));
      const from = pose[key] ?? 0;
      pose[key] = from+(value-from)*t*t*(3-2*t);
    }
    return pose;
  };
}
