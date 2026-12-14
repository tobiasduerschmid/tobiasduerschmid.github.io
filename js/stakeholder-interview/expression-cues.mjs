import {findLast} from './reverse-search.mjs';

/**
 * The portrait takes its cues from the same directions as the voice.
 * A reply's `delivery` and `phrasing` say how each stretch is spoken. This module reads
 * them as a face for each stretch, sounds such as a laugh, and stressed words, and
 * places every cue on the recording's clock.
 */

// The feelings a direction may name, and the face each one puts on. The first feeling named leads,
// and a second one colours it: "earnest, warm" is an earnest face with warmth in it.
const feelings = Object.entries({
  hurt: 'hurt heartbroken raw',
  sad: 'sad guilty homesick lonely deflated',
  wistful: 'wistful',
  tender: 'tender sympathetic aching touched gentle',
  sheepish: 'sheepish embarrassed',
  concerned: 'concerned worried uneasy anxious dismayed wincing torn haunted',
  surprised: 'surprised startled thrown alarmed',
  exasperated: 'exasperated frustrated long-suffering',
  weary: 'weary tired',
  firm: 'firm steely stern decided decisive blunt protective certain',
  skeptical: 'skeptical doubtful',
  thoughtful: 'thoughtful hesitating puzzled searching',
  earnest: 'earnest sincere honest serious sober pleading',
  relieved: 'relieved',
  excited: 'excited upbeat bright lively',
  confident: 'confident',
  amused: 'amused playful teasing grinning',
  wry: 'wry dry mock',
  warm: 'warm fond smiling affectionate content friendly kind generous happy easygoing proud understanding',
  neutral: 'matter-of-fact plain level brisk practical methodical exact precise calm measured patient clear candid prompt careful teacherly unhurried',
}).flatMap(([face, words]) => words.split(' ').map(word => [word, face]));
const faceOfWord = new Map(feelings);
const feelingWord = new RegExp('(?:^|[^\\w-])(' + feelings.map(([word]) => word).join('|') + ')', 'g');

// Words that turn a feeling down. The face then shows it at a little over half its strength.
const softened = /(?:^|[^\w-])(?:a little|a touch|slightly|mildly|faintly)(?![\w-])/;
const faint = .55;
// Small physical directions can accompany a feeling in the same phrase.
function faceCue(at, direction) {
  const action = /\bshaking (?:his|her|their) head\b/i.test(direction) ? 'shake'
    : /\bshrugging\b/i.test(direction) ? 'shrug' : /\bwincing\b/i.test(direction) ? 'wince' : null;
  const [first, second] = feelingsOf(direction);
  return { at, face: first?.face, ...(first?.soft && { strength: faint }),
    ...(second && { also: second.face }), ...(second?.soft && { alsoStrength: faint }), ...(action && {action}) };
}

// A sound is a tag of its own, written where it happens: its kind, and how big it is.
const sounds = new Map([
  ['laughs', ['laugh', 1]], ['small laugh', ['laugh', .6]], ['sighs', ['sigh', 1]], ['groans', ['sigh', .8]],
  ['shaky breath', ['breath', 1]], ['pause', ['pause', .6]], ['long pause', ['pause', 1]],
  // Heard, not seen.
  ['whispering', null],
]);
// The face a sound brings while it lasts. Other sounds leave the feeling on the face.
const soundFaces = { laugh: 'laughing', sigh: 'sighing' };
// How long a sound can last on a face, in seconds: at least, and at most.
const soundSpan = { laugh: [.35, 1.1], sigh: [.4, 1], breath: [.3, .7], pause: [.3, 1.8] };
const accents = { stress: 1, forceful: 1.3, emphasis: .6 };
const tag = /\[([^\]]*)\]\s*|<(\/?)([a-z]+)>/g;

export const expressionFaces = [...new Set(feelings.map(([, face]) => face))];

/**
 * The faces a direction names, in order and once each, as `{ face, soft }`: its feelings, or a neutral
 * face when it names only a manner. A softening word belongs to the feeling it stands with, so
 * "wry, a little exasperated" is wry in full with a hint of exasperation.
 */
function feelingsOf(direction) {
  const named = [];
  for (const part of String(direction ?? '').split(/[,;]/)) {
    const soft = softened.test(part);
    for (const [, word] of part.matchAll(feelingWord)) named.push({ face: faceOfWord.get(word), soft });
  }
  const felt = named.filter(({ face }, index) => face !== 'neutral' && named.findIndex(other => other.face === face) === index);
  return felt.length ? felt : named.slice(0, 1);
}

/** The face a direction calls for: its first feeling, or a neutral face when it names only a manner. */
export function feelingOf(direction) {
  return feelingsOf(direction)[0]?.face;
}

/** What is wrong with a reply's directions, as an author would want to read it. */
export function directionProblems({ delivery, phrasing = {} }, words) {
  const problems = [];
  if (delivery !== undefined && !feelingOf(delivery)) problems.push('delivery names no feeling: ' + delivery);
  for (const [phrase, said] of Object.entries(phrasing ?? {})) {
    if (words.split(phrase).length !== 2) problems.push('phrasing needs “' + phrase + '” exactly once in the words');
    for (const [, direction] of String(said).matchAll(/\[([^\]]*)\]/g)) {
      if (!sounds.has(direction) && !feelingOf(direction)) problems.push('direction names no feeling: [' + direction + ']');
    }
  }
  return problems;
}

/**
 * Cues at caption offsets, in order: `face` from a direction, `sound` from a sound tag, and
 * `accent` from a stressed word. The opening face comes from `delivery`, or else from `emotion`.
 */
export function expressionCues(text, { emotion = 'neutral', delivery, phrasing, expressions } = {}) {
  const cues = [feelingOf(delivery) ? faceCue(0, delivery) : { at: 0, face: emotion }];
  for (const [phrase, said] of Object.entries(phrasing ?? {})) {
    const base = text.indexOf(phrase);
    if (base < 0) continue;
    let spoken = 0;
    let from = 0;
    for (const found of String(said).matchAll(tag)) {
      spoken += found.index - from;
      from = found.index + found[0].length;
      const at = base + Math.min(spoken, phrase.length);
      const [, direction, closing, name] = found;
      if (direction !== undefined) {
        const sound = sounds.get(direction);
        if (sound) cues.push({ at, sound: sound[0], size: sound[1] });
        else if (!sounds.has(direction) && feelingOf(direction)) cues.push(faceCue(at, direction));
      } else if (!closing && accents[name]) {
        const end = String(said).indexOf('</' + name + '>', from);
        cues.push({ at, accent: accents[name], length: Math.max(1, (end < 0 ? said.length : end) - from) });
      }
    }
  }
  // A visual direction belongs to a particular phrase. Keep its bounds
  // separate from the continuing delivery and from any laugh or breath.
  for (const [phrase, direction] of Object.entries(expressions ?? {})) {
    const at = text.indexOf(phrase);
    if (at >= 0) cues.push({...direction, at, until:at+phrase.length});
  }
  // Keep the authored order of cues that share an offset: a sound comes before the mood it leads into.
  return cues.map((cue, order) => ({ ...cue, order })).sort((a, b) => a.at - b.at || a.order - b.order)
    .map(({ order, ...cue }) => cue);
}

/**
 * A feeling as the portrait takes it: the face and how strongly it shows, and where a second
 * feeling colours it, that feeling as `also` (with `alsoStrength` when it is only a hint).
 */
const feelingOfCue = ({ face, strength = 1, also, alsoStrength } = {}) =>
  ({ face, strength, ...(also && { also }), ...(alsoStrength && { alsoStrength }) });

/** The feeling in force at a caption offset, as `{ face, strength }`, with `also` when a second feeling colours it. */
export function feelingAt(cues, offset) {
  const local = findLast(cues, cue => cue.at <= offset && offset < cue.until);
  return feelingOfCue(local ?? findLast(cues, cue => cue.face && !cue.until && cue.at <= offset));
}

/**
 * The face for the phrase from `from` to `to`, read without sound: a laugh or a sigh inside it,
 * or else the feeling its words arrive at.
 */
export function faceWhileReading(cues, from, to) {
  const sound = cues.find(cue => soundFaces[cue.sound] && cue.at >= from && cue.at < to);
  if (sound) return { face: soundFaces[sound.sound], strength: 1 };
  const aside = findLast(cues, cue => cue.at < to && cue.until > from);
  return aside ? {face:aside.face, strength:aside.strength} : feelingAt(cues, to - 1);
}

const ramp = (time, start, end, rise, fall) =>
  Math.max(0, Math.min(1, (time - start) / rise, (end - time) / fall));

/**
 * Place cues on the recording's clock. `marks` are [caption offset, start, end] for the words
 * the recording was heard to say. Without them, sentence starts and the length give an estimate.
 */
export function expressionTrack(cues, { marks = [], sentences = [], duration, length }) {
  const anchors = marks.length ? marks.map(([offset, start]) => [offset, start]) : sentenceStarts(sentences);
  if (!anchors.length || anchors[0][0] > 0) anchors.unshift([0, 0]);
  if (Number.isFinite(duration) && length > anchors.at(-1)[0]) anchors.push([length, Math.max(duration, anchors.at(-1)[1])]);
  function timeAt(offset) {
    const next = anchors.findIndex(([at]) => at > offset);
    if (next < 0) return anchors.at(-1)[1];
    const [fromAt, from] = anchors[next - 1];
    const [toAt, to] = anchors[next];
    return from + (to - from) * (offset - fromAt) / (toAt - fromAt);
  }
  // A sound fills the silence before the word it is written in front of.
  function wordAfter(offset) {
    const index = marks.findIndex(([at]) => at >= offset);
    if (index < 0) return { start: timeAt(offset), quiet: 0 };
    const start = marks[index][1] + (index ? 0 : soundBeforeFirstWord(marks, length));
    return { start, quiet: start - (index ? marks[index - 1][2] : 0) };
  }
  const track = { faces: [], sounds: [], accents: [], phrases: [] };
  for (const cue of cues) {
    if (cue.until) {
      // The following word may be on the other side of a long pause.
      // Use the last marked word's *end* and let a final thought linger.
      const last = findLast(marks, ([at]) => at >= cue.at && at < cue.until);
      const start = timeAt(cue.at);
      const end = cue.until === length && Number.isFinite(duration) ? duration : last?.[2] ?? timeAt(cue.until);
      track.phrases.push({start, end:Math.max(start,end), face:cue.face, strength:cue.strength, focus:cue.focus});
      continue;
    }
    const word = wordAfter(cue.at);
    if (cue.sound) {
      const [least, most] = soundSpan[cue.sound];
      const lasts = Math.max(least, Math.min(most, word.quiet)) * (cue.sound === 'pause' ? 1 : .6 + .4 * cue.size);
      track.sounds.push({ kind: cue.sound, size: cue.size, start: Math.max(0, word.start - lasts), end: word.start });
    } else if (cue.face) {
      // The face turns just ahead of the words. After a pause it has already turned; after a laugh it follows.
      const led = findLast(track.sounds, sound => sound.end === word.start);
      const time = !cue.at ? 0 : !led ? word.start - .12 : led.kind === 'pause' ? led.start + .1 : word.start - .04;
      track.faces.push({ time: Math.max(0, time), face: cue.face, strength: cue.strength ?? 1,
        ...(cue.also && {also:cue.also}), ...(cue.alsoStrength && {alsoStrength:cue.alsoStrength}),
        ...(cue.action && {action:cue.action}) });
    } else if (cue.accent) {
      const start = timeAt(cue.at);
      track.accents.push({ time: start, size: cue.accent, lasts: Math.max(.3, timeAt(cue.at + cue.length) - start) });
    }
  }
  track.faces.sort((a, b) => a.time - b.time);
  return track;
}

/**
 * Word times begin with the first word at the start of the recording, so a laugh or a breath before
 * it is counted as part of that word. The seconds that word takes beyond the recording's own pace
 * belong to the sound.
 */
function soundBeforeFirstWord(marks, length) {
  if (marks.length < 4) return 0;
  const [first, ...rest] = marks.map(([offset, start, end], index) =>
    ({ letters: (marks[index + 1]?.[0] ?? length) - offset, lasts: end - start }));
  const paces = rest.map(({ letters, lasts }) => lasts / letters).sort((a, b) => a - b);
  return Math.max(0, first.lasts - first.letters * paces[Math.floor(paces.length / 2)]);
}

function sentenceStarts(sentences) {
  let from = 0;
  return sentences.map(([end, time]) => {
    const anchor = [from, time];
    from = end;
    return anchor;
  });
}

/**
 * What the recording asks of the face at `time`: the `feeling` of these words as `{ face, strength }`
 * (with `also` when a second feeling colours it), the `sound` in progress with its level (0–1), the
 * `face` to show at `strength` (the feeling's own, or a laugh or a sigh while one is strong enough to
 * see), and the pull of a stressed word.
 */
export function expressionAt(track, time) {
  const local = track.phrases?.find(cue => time >= cue.start && time <= cue.end);
  const feeling = feelingOfCue(local ?? findLast(track.faces, cue => cue.time <= time) ?? track.faces[0]);
  const { face: name, strength: degree } = feeling;
  // Sounds and stresses swell and fade, so the body never jolts into them.
  const heard = track.sounds.find(({ start, end }) => time >= start - .05 && time <= end + .3);
  const sound = heard ? { kind: heard.kind, level: heard.size * ramp(time, heard.start - .05, heard.end + .3, .2, .3) } : null;
  const stress = track.accents.reduce((most, { time: at, size, lasts }) =>
    Math.max(most, size * ramp(time, at - .12, at + lasts + .3, .22, .4)), 0);
  const acted = sound?.level > .25 && soundFaces[sound.kind];
  return { feeling, face: acted || name, strength: acted ? 1 : degree, sound, stress };
}
