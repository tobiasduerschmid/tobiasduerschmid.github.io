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

// Interpolate the solved 30 Hz motion at display time. A monotone cubic
// keeps velocity continuous between samples, stops at local extrema and
// never pulls a closed mouth open during a held consonant.
function tangent(a,b) {
  return a*b > 0 ? 2*a*b/(a+b) : 0;
}

export function sampleCurve(values,i,t) {
  if (!values) return 0;
  const a = values[i], b = values[i+1] ?? a;
  const d = b-a;
  if (i === 0 || i+2 >= values.length || d === 0) return a+t*d;
  const start = tangent(a-values[i-1],d);
  const end = tangent(d,values[i+2]-b);
  return a+t*d+t*(1-t)*((1-t)*(start-d)+t*(d-end));
}

export function facialControls(track, seconds) {
  const { channels, duration, fps } = track;
  const cursor = Math.max(0, Math.min(seconds, duration)) * fps;
  const i = Math.floor(cursor);
  const value = key => sampleCurve(channels[key],i,cursor-i);

  // A closed mouth and a raised jaw are independent. The lower lip can
  // reach up to the upper one during a B even with the jaw still lowered.
  const clamp = v => Math.min(1, Math.max(0, v));
  const mandible = value('jawOpen');
  const raise = value('mouthUpperLipRaise');
  const depress = value('mouthLowerLipDepress');
  const seal = clamp(2.65 * value('mouthClose') + .45 * value('mouthPress'));
  const jaw = clamp(mandible + .32 * depress + .46 * raise) * (1 - seal);
  const result = { jaw, mandible, raise, depress };
  if (channels.mouthStretch) result.wide = clamp(1.67 * value('mouthStretch') + .52 * value('mouthDimple'));
  if (channels.mouthPucker || channels.mouthFunnel) {
    // Both vowels project the lips. Only a pucker closes in from the sides.
    result.pucker = value('mouthPucker');
    result.funnel = value('mouthFunnel');
    result.round = clamp(1.03 * result.pucker + .64 * result.funnel);
  }
  if (channels.mouthDimple) result.dimple = value('mouthDimple');
  if (channels.mouthClose) result.compression = seal;
  if (channels.eyeBlink) result.blink = value('eyeBlink');
  if (channels.eyeWiden) result.squint = value('eyeSquint') - value('eyeWiden');
  if (channels.jawLeft) result.lateral = value('jawLeft') - value('jawRight');
  if (channels.jawFwd) result.forward = value('jawFwd') - value('jawBack');
  if (channels.tongueTipUp) result.tongue = value('tongueTipUp');
  if (channels.browRaiseInL) {
    const inner = (value('browRaiseInL') + value('browRaiseInR')) / 2;
    const outer = (value('browRaiseOuterL') + value('browRaiseOuterR')) / 2;
    result.brow = (inner + outer) / 2 - value('browDown');
    result.arch = inner - outer;
    result.tilt = value('browRaiseOuterL') - value('browRaiseOuterR');
  }
  if (channels.mouthCornerPullL) {
    const left = value('mouthCornerPullL') - value('mouthCornerDepressL');
    const right = value('mouthCornerPullR') - value('mouthCornerDepressR');
    result.smile = (left + right) / 2;
    result.asymmetry = left - right;
  }
  return result;
}
