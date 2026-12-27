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
 * a 10 ms equal-power crossfade, their loudness matched at every seam, and no added silence, and returns the
 * line as one audio element on the game's voice mix.
 * So stopping, the voice switch, "Hear again" and the volume work on it as on a whole clip.
 */
import { kitePieces } from './kite-pieces.mjs';

const variants = kitePieces.variants.map(variant => ({ ...variant, pattern: new RegExp(variant.pattern) }));

/**
 * The kind of unit a number needs where its slot's kind is `kind` ("ticks-mid"): exactly one tick or watt is said in
 * the singular from a unit of its own ("tick-mid", "minute-mid"), as board-units.mjs `counted` writes it.
 */
export const unitKindFor = (kind, value) => (Number(value) === 1 ? kind.replace(/^(tick|watt|minute|part)s-/, '$1-') : kind);

const unitId = (kind, token) => `kiteu-${kind}-${String(token).replace('.', 'p')}`;
/** A name's token in a unit's id: its words in lower case, joined by hyphens ("Drop damaged A" → drop-damaged-a). */
export const nameToken = text => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The units that say `n` (a whole number) where a slot of `kind` needs it: below a hundred, the number itself; above,
 * its thousands and hundreds as leading units ("two thousand", "five hundred and") and the rest with the slot's own
 * word and fall ("eighty-seven ms."). A round hundred or thousand carries the slot's word itself ("five hundred ms").
 */
export function wholeUnits(kind, n) {
  if (n < 100) return [unitId(kind, n)];
  const thousands = Math.floor(n / 1000), hundreds = Math.floor((n % 1000) / 100), rest = n % 100;
  const out = [];
  if (thousands) {
    if (!hundreds && !rest) return [unitId(`${kind}-thousand`, thousands)];
    out.push(unitId(hundreds ? 'lead-thousand' : 'lead-thousand-and', thousands));
  }
  if (hundreds) out.push(rest ? unitId('lead-hundred-and', hundreds) : unitId(`${kind}-hundred`, hundreds));
  if (rest) out.push(unitId(kind, rest));
  return out;
}

/** The leading units that say a decimal's whole part up to its point ("seven point", "five hundred and twelve point"). */
export function pointUnits(n) {
  if (n < 100) return [unitId('lead-point', n)];
  const thousands = Math.floor(n / 1000), hundreds = Math.floor((n % 1000) / 100), rest = n % 100;
  const out = [];
  if (thousands) out.push(unitId(hundreds || rest ? (hundreds ? 'lead-thousand' : 'lead-thousand-and') : 'lead-thousand-point', thousands));
  if (hundreds) out.push(unitId(rest ? 'lead-hundred-and' : 'lead-hundred-point', hundreds));
  if (rest) out.push(unitId('lead-point', rest));
  return out;
}

/**
 * The units that say `value` in a slot of `kind`: a name (kind "name-…") is one unit; a number is one unit when one
 * was recorded for it, else it is composed (wholeUnits, and for a decimal its whole part up to the point and then
 * its digits with the slot's word: "seven point" + "seven five ms").
 */
export function unitsFor(kind, value) {
  const text = String(value);
  if (kind.startsWith('name-')) return [unitId(kind, nameToken(text))];
  const own = unitId(unitKindFor(kind, text), text);
  if (kitePieces.pieces[own]) return [own];
  const number = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!number) return null;
  const whole = Number(number[1]);
  if (!number[2]) return wholeUnits(unitKindFor(kind, text), whole);
  return [...pointUnits(whole), unitId(`${kind}-dec${number[2].length}`, number[2])];
}

/** The pieces of `text` in order, or null when no variant matches or a value has no recorded unit. */
export function kitePlan(text) {
  if (!text) return null;
  for (const variant of variants) {
    const match = variant.pattern.exec(text);
    if (!match) continue;
    const values = match.slice(1);
    let slot = 0;
    const plan = [];
    for (const part of variant.parts) {
      if (typeof part === 'string') { plan.push(part); continue; }
      const value = values[slot++];
      // A unit recorded for this very value (exercise 1's way), else the units that compose it.
      const own = kitePieces.units[unitKindFor(part.kind, value)]?.[value];
      const units = own ? [own] : unitsFor(part.kind, value);
      if (!units || !units.every(id => kitePieces.pieces[id])) return null;
      plan.push(...units);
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

/**
 * The gain (dB) of each piece of a plan that brings every piece to the loudness of
 * the line it joins: each piece's vowel loudness (kitePieces.levels, the 90th percentile of its voiced 10 ms frames) is
 * moved to the line's, the mean of its pieces' weighted by their length. Each gain is held within ±12 dB.
 */
export function seamGains(ids) {
  const levels = kitePieces.levels ?? {};
  const known = ids.filter(id => typeof levels[id] === 'number');
  const weight = id => kitePieces.pieces[id] ?? 1;
  const total = known.reduce((sum, id) => sum + weight(id), 0);
  const line = total ? known.reduce((sum, id) => sum + levels[id] * weight(id), 0) / total : 0;
  return ids.map(id => (typeof levels[id] === 'number' ? Math.max(-12, Math.min(12, line - levels[id])) : 0));
}

/**
 * The pieces joined into one line: each at its gain (seamGains), overlapping by `fade` samples with an
 * equal-power crossfade. Pieces are cut at zero crossings in the quiet between words, so the fade falls in a pause.
 */
export function joinSamples(pieces, fade = kitePieces.fade, gains = pieces.map(() => 0)) {
  const total = pieces.reduce((sum, piece) => sum + piece.length, 0) - fade * (pieces.length - 1);
  const out = new Float32Array(total);
  let at = 0;
  pieces.forEach((piece, index) => {
    const overlap = index ? Math.min(fade, piece.length) : 0;
    const gain = 10 ** (gains[index] / 20);
    for (let i = 0; i < piece.length; i++) {
      const value = piece[i] * gain;
      if (i < overlap) {
        const t = (i / overlap) * Math.PI / 2;
        out[at + i] = out[at + i] * Math.cos(t) + value * Math.sin(t);
      } else out[at + i] = value;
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
  return joinSamples(await Promise.all(plan.map(pieceSamples)), kitePieces.fade, seamGains(plan));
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
  // The element lets go of the URL before it is revoked: one stopped while still loading would otherwise fail its load
  // (ERR_FILE_NOT_FOUND in the console).
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (audio.src === url) { audio.removeAttribute('src'); audio.load(); }
    URL.revokeObjectURL(url);
  };
  audio.addEventListener('ended', release, { once: true });
  audio.addEventListener('error', release, { once: true });
  audio.release = release;
  return audio;
}
