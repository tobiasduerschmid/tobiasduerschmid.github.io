// A facial performance follows the exact voice recording it was solved from.
import { restingLevel, solvedPose } from '../face-engine/speech.mjs';
import { playable } from './meta-performance.mjs';
import { recordings } from './film-recordings.mjs';

const films = new Map(), clips = new Map();
const directory = new URL('../../assets/voidbound/film/', import.meta.url);

export const filmControls = [
  'jawOpen','mouthClose','mouthStretch','mouthFunnel','mouthPucker','mouthPress',
  'mouthUpperLipRaise','mouthLowerLipDepress','eyeBlink','jawLeft','jawRight',
  'jawBack','jawFwd','eyeWiden','eyeSquint','tongueTipUp','mouthDimple','browDown',
  'browRaiseInL','browRaiseInR','browRaiseOuterL','browRaiseOuterR',
  'mouthCornerPullL','mouthCornerPullR','mouthCornerDepressL','mouthCornerDepressR',
];

// The solver exports four decimal places. Store those exact units as
// unsigned 16-bit samples, high byte first. Unpack only the current line.
function take(id, names, duration, data) {
  const count = Math.ceil(duration*30)+1, bytes = atob(data);
  if (bytes.length !== 2*count*names.length) return;
  let cursor = 0;
  const sample = () => (256*bytes.charCodeAt(cursor++)+bytes.charCodeAt(cursor++))/10000;
  const channels = Object.fromEntries(names.map(name => [name,Array.from({ length:count },sample)]));
  const track = { version:1, clip:id, fps:30, duration, channels };
  if (playable(track,id)) return track;
}

async function readMotion(url) {
  const response = await fetch(url, { signal:AbortSignal.timeout?.(4500) });
  return response.ok ? response.json() : null;
}

async function load(film, read) {
  const source = recordings[film];
  const url = new URL(film+'-faces.json?v='+(source ?? '1'),directory);
  const bank = await read(url);
  if (bank?.version !== 1 || bank.fps !== 30 || bank.scale !== 10000 ||
      !Array.isArray(bank.channels) || bank.channels.length !== filmControls.length ||
      !filmControls.every(key => bank.channels.includes(key))) return false;
  if (source && bank.sources?.[film+'-voices'] !== source) return false;
  let ready = false;
  const { channels } = bank;
  for (const [id, entry] of Object.entries(bank.clips)) {
    if (!Number.isFinite(entry?.duration) || entry.duration <= 0 || typeof entry.data !== 'string') continue;
    const { duration, data } = entry;
    clips.set(id,{ duration, read:() => take(id,channels,duration,data) });
    ready = true;
  }
  return ready;
}

// Finish before the first frame. If a download fails the existing measured
// phonemes and directed expressions still carry the complete performance.
export function prepareFilmActing(film, read = readMotion) {
  if (!films.has(film)) {
    films.set(film, load(film,read).catch(() => false).then(ready => {
      if (!ready) films.delete(film);
      return ready;
    }));
  }
  return films.get(film);
}

function ease(value) {
  const t = Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

// Breaths, laughs and silences were marked from the dialogue. A speech
// solver often hears them as vowels. Ease back to the measured mouth for
// those events and keep the characteristic shape of sustained vowels.
function speechWeight(sounds, time, tongue) {
  let weight = 1;
  for (const { sound, at, end } of sounds ?? []) {
    if (at > time+.068) break;
    if (end < time-.068) continue;
    const distance = Math.max(at-time,time-end,0);
    let hold = 0;
    if (/^(SIL|IN|OUT|HA)$/.test(sound)) hold = 1;
    else if (/^[AEIOU]/.test(sound)) {
      // Keep the clear aperture of an open A. If the tongue still
      // touches the teeth the previous consonant is just releasing.
      hold = (/^(AA|AE)$/.test(sound) ? 1 : .57)*(1-ease((tongue-.36)/.47));
    }
    weight = Math.min(weight,1-hold*(1-ease(distance/.068)));
  }
  return weight;
}

/** Add the motion of this recording to a directed pose on its own clock. */
export function applyFilmActing(face, line, clock) {
  const time = clock-line.start;
  const part = clips.get(line.motion);
  if (!part || time <= 0 || time >= part.duration) return;
  if (part.read) {
    try { part.track = part.read(); } catch { /* A damaged take falls back to phonemes. */ }
    part.read = undefined;
  }
  if (!part.track) return;
  const weight = ease(Math.min(time,part.duration-time)/.10);
  const motion = solvedPose(part.track,time), rest = restingLevel(part.track);
  // The lips must still seal on P, B and M and touch the teeth on F and V.
  // As they release, the recording leads the jaw and the roll of both lips.
  const released = ease((face.jaw-.02)/.17)*(1-Math.max(face.dental ?? 0,face.compression ?? 0));
  const open = speechWeight(line.sounds,clock,face.tongue ?? 0)*released;
  function follow(key, share) {
    if (Number.isFinite(face[key]) && Number.isFinite(motion[key])) face[key] += weight*share*(motion[key]-face[key]);
  }
  for (const key of ['jaw','raise','depress']) follow(key,.70*open);
  for (const key of ['mandible','lateral','forward']) follow(key,.56*open);
  for (const key of ['wide','round','pucker','funnel','dimple']) follow(key,.42*open);
  follow('tongue',.19*open);
  follow('smile',.19*open);
  // Keep the scene's emotion, blink and eyeline. Only the small movements
  // around the speaker's resting expression belong to individual words.
  for (const key of ['brow','arch','tilt','squint']) {
    if (Number.isFinite(face[key]) && Number.isFinite(motion[key])) face[key] += .28*weight*(motion[key]-rest[key]);
  }
}
