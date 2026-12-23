/**
 * Kite's lines with numbers, joined from recorded pieces at runtime (scripts/render_kite_pieces.py records them).
 *
 * A wording such as "Every needle is inside your limit: the longest wait was 8 ticks." has no recording of its own.
 * `kitePlan(text)` finds the variant whose pattern it matches and names its pieces in order: the fixed pieces of
 * that sentence and, for each number, the unit of its kind ("8 ticks" at the end of a sentence). A number with no
 * unit gives no plan, and the line stays silent as an unrecorded line does.
 *
 * `joinedSpeech(text)` fetches and decodes the pieces (each once, then cached), cuts each at the sample its marker
 * pulse places it (the same sample in every decoder, whatever an MP3 decoder adds at the start), joins them with
 * a 20 ms crossfade and no added silence, and returns the line as one audio element on the game's voice mix.
 * So stopping, the voice switch, "Hear again" and the volume work on it as on a whole clip.
 */
import { kitePieces } from './kite-pieces.mjs';

const variants = kitePieces.variants.map(variant => ({ ...variant, pattern: new RegExp(variant.pattern) }));

/**
 * The kind of unit a number needs where its slot's kind is `kind` ("ticks-mid"): exactly one tick or watt is said in
 * the singular from a unit of its own ("tick-mid"), as board-units.mjs `counted` writes it.
 */
export const unitKindFor = (kind, value) => (Number(value) === 1 ? kind.replace(/^(tick|watt)s-/, '$1-') : kind);

/** The pieces of `text` in order, or null when no variant matches or a number has no unit. */
export function kitePlan(text) {
  if (!text) return null;
  for (const variant of variants) {
    const match = variant.pattern.exec(text);
    if (!match) continue;
    const numbers = match.slice(1);
    let slot = 0;
    const plan = [];
    for (const part of variant.parts) {
      if (typeof part === 'string') { plan.push(part); continue; }
      const value = numbers[slot++];
      const unit = kitePieces.units[unitKindFor(part.kind, value)]?.[value];
      if (!unit) return null;
      plan.push(unit);
    }
    return plan;
  }
  return null;
}

const pieceUrl = id => new URL('../../assets/voidbound/speech/kite-pieces/' + id + '.mp3', import.meta.url).href;
const decoded = new Map();
let decoder = null;

/** A piece's samples at the manifest's rate, cut from its file at the marker pulse. */
export function pieceSamples(id) {
  if (!decoded.has(id)) {
    decoder ??= new OfflineAudioContext(1, 1, kitePieces.rate);
    decoded.set(id, fetch(pieceUrl(id))
      .then(response => {
        if (!response.ok) throw new Error('No recording for ' + id);
        return response.arrayBuffer();
      })
      .then(data => decoder.decodeAudioData(data))
      .then(buffer => cutPiece(buffer.getChannelData(0), kitePieces.pieces[id]))
      .catch(error => { decoded.delete(id); throw error; }));
  }
  return decoded.get(id);
}

/** The piece in a decoded file: its marker pulse is the loudest sample in the first 0.15 s. */
export function cutPiece(samples, length) {
  const reach = Math.min(samples.length, Math.round(.15 * kitePieces.rate));
  let peak = 0;
  for (let i = 1; i < reach; i++) if (Math.abs(samples[i]) > Math.abs(samples[peak])) peak = i;
  const start = peak + kitePieces.lead;
  return samples.slice(start, start + length);
}

/** Pieces end to end, each overlapping the one before by `fade` samples in an equal-gain crossfade. */
export function joinSamples(pieces, fade = kitePieces.fade) {
  const total = pieces.reduce((sum, piece) => sum + piece.length, 0) - fade * (pieces.length - 1);
  const out = new Float32Array(total);
  let at = 0;
  pieces.forEach((piece, index) => {
    const overlap = index ? Math.min(fade, piece.length) : 0;
    for (let i = 0; i < piece.length; i++) {
      const gain = i < overlap ? i / overlap : 1;
      if (i < overlap) out[at + i] = out[at + i] * (1 - gain) + piece[i] * gain;
      else out[at + i] = piece[i];
    }
    at += piece.length - (index < pieces.length - 1 ? fade : 0);
  });
  return out;
}

/** A 16-bit mono WAV of `samples`. */
export function wavBlob(samples, rate = kitePieces.rate) {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((char, i) => data.setUint8(at + i, char.charCodeAt(0)));
  text(0, 'RIFF'); data.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true); data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true); text(36, 'data');
  data.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 0x7fff, true));
  return new Blob([data], { type: 'audio/wav' });
}

/** The joined samples of `text`, or null when it has no plan. */
export async function joinedSamples(text) {
  const plan = kitePlan(text);
  if (!plan) return null;
  return joinSamples(await Promise.all(plan.map(pieceSamples)));
}

/**
 * `text` as one audio element, joined from its pieces, made by `play(url)` (sound.mjs's speech-like element on the
 * voice mix). Its object URL is released when the element ends or errs, or with `release()`.
 */
export async function joinedSpeech(text, play) {
  const samples = await joinedSamples(text);
  if (!samples) throw new Error('No plan for ' + text);
  const url = URL.createObjectURL(wavBlob(samples));
  const audio = play(url);
  const release = () => URL.revokeObjectURL(url);
  audio.addEventListener('ended', release, { once: true });
  audio.addEventListener('error', release, { once: true });
  audio.release = release;
  return audio;
}
