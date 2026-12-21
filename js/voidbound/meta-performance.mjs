import { recordingRevision } from './interviewer.mjs';
import { performances } from './speech-cues.mjs';

const directory = new URL('../../assets/voidbound/metahuman/', import.meta.url);

async function readJSON(file) {
  const response = await fetch(new URL(file + recordingRevision, directory));
  return response.ok ? response.json() : null;
}

// Mirror the version 1 export contract. Reject the entire take if any curve
// is incomplete so no bad sample can reach a vertex shader.
export function playable(track, clip) {
  if (track?.version !== 1 || track.clip !== clip || track.fps !== 30 ||
      !Number.isFinite(track.duration) || track.duration <= 0) return false;
  const jaw = track.channels?.jawOpen;
  const count = Math.ceil(track.duration * track.fps) + 1;
  if (!Array.isArray(jaw) || jaw.length !== count) return false;
  for (const values of Object.values(track.channels)) {
    if (!Array.isArray(values) || values.length !== count ||
        !values.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return false;
  }
  return Math.max(...jaw) - Math.min(...jaw) >= .001;
}

// Each take becomes available independently. A lost index or failed download
// leaves the built-in phoneme timing available for the affected lines.
export async function preloadPerformances(tracks, read = readJSON, include = () => true) {
  const index = await read('index.json').catch(() => null);
  if (!Array.isArray(index?.clips)) return;
  const clips = [...new Set(index.clips)].filter(id =>
    typeof id === 'string' && Object.hasOwn(performances, id) && include(id));
  await Promise.allSettled(clips.map(async clip => {
    const track = await read(clip + '.json');
    if (playable(track, clip)) tracks.set(clip, track);
  }));
}

export { facialControls, sampleCurve } from '../face-engine/speech.mjs';
