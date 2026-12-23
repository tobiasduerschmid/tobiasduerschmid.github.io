import { filmScore } from './film-score.mjs';
import { openingPerformances } from './speech-cues.mjs';

// Short exchanges with no change of camera. The eyes go to the source
// of the information first, then the neck follows and the reaction lands.

function travel(key) {
  if (key === 'gazeX' || key === 'gazeY') return [-.2, .14];
  if (key === 'nod' || key === 'turn') return [-.04, .51];
  if (key === 'incline' || key === 'lean') return [.02, .72];
  return [-.11, .39];
}

export function closeupReaction(clip,start) {
  const blocking = filmScore[clip]?.blocking;
  if (!blocking) return null;
  const words = openingPerformances[clip]?.[1];
  const [initial,...changes] = blocking;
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
