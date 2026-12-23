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

// The brows are the first of the face to move.
const [browLead] = travel('brow');

/** The blocking of a line as a pose by the time, with its `changes`: when the face sets out. */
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
  const sample = time => {
    const pose = { ...initial };
    for (const { key, value, at, duration } of moves) {
      const t = Math.min(1,Math.max(0,(time-at)/duration));
      const from = pose[key] ?? 0;
      pose[key] = from+(value-from)*t*t*(3-2*t);
    }
    return pose;
  };
  sample.changes = changes.filter(([word]) => Number.isFinite(words?.[word]))
    .map(([word,,delay=0]) => start+words[word]/100+delay+browLead);
  return sample;
}
