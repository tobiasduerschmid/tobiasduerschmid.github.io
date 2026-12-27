import { timing } from './edit.mjs';
import { countCaptions, soundCaptions } from './foley.mjs';
import { sentenceCues } from './narration-cues.mjs';
import { pilotCues } from './flight-clock.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { readings } from './film-readings.mjs';
import { astrophysicist, captain, engineer, pilot } from './voyage.mjs';

// A film that is told in shots (narrative.mjs) and recorded shot by shot, laid out on one clock for story-film.mjs. A CUT is a stretch of it with one
// picture and one recording: { shot, scene, from, voice, camera }, where VOICE is the second of the film at which the recording begins, and CAMERA
// the one at which the clock of the picture does.

const crew = { captain, engineer, pilot, hana:astrophysicist, kite:{ name:'Kite', role:'Coding agent' } };

/**
 * The cuts of these SHOTS, one after the other. An ANSWER is a line of the next recording that is already heard over the picture before:
 * { after, holds, lead }, with the shot that it answers and the pauses before it, in seconds. Then the next picture begins as its second line needs it.
 */
export function reelOf(shots, answer) {
  const cuts = [];
  let from = 0;
  for (const [i, shot] of shots.entries()) {
    const { lead, tail } = timing(shot.id), { duration, starts } = openingAudio[shot.id], before = cuts.at(-1);
    let voice = from+lead/1000;
    if (answer && before?.shot.id === answer.after && before.shot === shots[i-1]) {
      const asked = before.voice+openingAudio[before.shot.id].duration+answer.holds;
      voice = asked+answer.lead;
      // The reply uses the next recording, but the speaker is still in the previous picture.
      // Its scene tells the portrait renderer whose face is already on screen.
      const reply = { ...shot, scene:before.scene };
      cuts.push({ shot:reply, scene:reply.scene, from:asked, voice, camera:before.camera, pictured:before.shot, runsOn:true });
      from = voice+starts[1]-lead/1000;
      cuts.push({ shot, scene:shot.scene, from, voice, camera:voice-lead/1000, pictured:shot, firstLine:1 });
    } else cuts.push({ shot, scene:shot.scene, from, voice, camera:from, pictured:shot });
    from = voice+duration+tail/1000;
  }
  return { cuts, length:from };
}

// Time the change of picture independently of the recording. An accent
// marks the handoff between pictures, halfway through a dissolve. A still
// changes on that accent. The live camera can start in the preceding pause.
// Leave the clocks of speech, camera motion and sound effects where they were.
export function onAccents(reel, accents) {
  const cuts = reel.cuts.map((cut, index) => {
    if (!index || cut.runsOn) return { ...cut, at:cut.from };
    const half = timing(cut.shot.id).dissolve/2000, accent = accents[cut.shot.id];
    // Without a musical cue the original pause determines the start.
    if (accent == null) return { ...cut, at:cut.from+half };
    return { ...cut, at:accent, from:accent-half };
  });
  return { ...reel, cuts };
}

/** The cut that is on screen at a time of the film. */
export const cutAt = ({ cuts }, time) => cuts[Math.max(0, cuts.findLastIndex(({ from }) => time >= from))];

const sentencesOf = words => words.split(/(?<=[.?!]) /);
// A caption is easier to follow if it says one sentence, but a very short one would be gone before it is read.
const shortest = 24;
// So many letters a second anybody can read.
const readable = 20;
function captionsOf(shot, i) {
  const { words } = shot.lines[i], cues = shot.id === 'crossing' && pilotCues(i, words) || sentenceCues(shot, i);
  if (!cues || shot.id === 'crossing') return cues || [{ words, start:openingAudio[shot.id].starts[i] }];
  return cues.reduce((parts, cue) => {
    const last = parts.at(-1);
    if (last && Math.min(last.words.length, cue.words.length) < shortest) last.words += ' '+cue.words;
    else parts.push({ ...cue });
    return parts;
  }, []);
}

/** Where the last word of a line ends in its recording. Kite has no lips, so nobody has noted it for him. */
function endOf(shot, i) {
  const { starts, duration } = openingAudio[shot.id], spoken = openingPerformances[shot.id+'-'+i]?.[0], next = shot.lines[i+1];
  return spoken ? starts[i]+parseInt(spoken.split(' ').at(-1), 10)/100 : next ? starts[i+1]-Math.max(0, next.pause-.32) : duration;
}

/** The captions of a film: every line under the name of its speaker, and where nobody speaks what one hears. */
export function linesOf({ cuts, length }) {
  const spoken = cuts.flatMap(({ shot, voice, runsOn, firstLine = 0 }) => shot.lines.flatMap(({ person }, i) => {
    // The answer is told with the picture that it belongs to.
    if (runsOn ? i > 0 : i < firstLine) return [];
    const parts = captionsOf(shot, i);
    return parts.map(({ words, start }, k) => ({ at:voice+start, until:voice+(parts[k+1]?.start ?? endOf(shot, i)), speaker:crew[person], words }));
  })).filter(({ words }) => words);
  const sounds = [];
  for (const { shot, voice, runsOn } of cuts) if (!runsOn) for (const [from, until, name] of [...soundCaptions[shot.id] ?? [], ...countCaptions[shot.id] ?? []]) {
    const at = Math.max(0, voice+from), next = spoken.find(line => line.until > at), closes = Math.min(voice+until, next?.at ?? length);
    // A sound that begins under a line stands beside its words, and so does one that would be gone before it is read. Others give way to the line that follows.
    if (name.length+2 <= readable*(closes-at)) sounds.push({ at, until:closes, words:`[${name}]` });
    else if (next) next.words += ` [${name}]`;
  }
  return [...spoken, ...sounds].sort((a, b) => a.at-b.at);
}

// The dub and transcript share the edit's sentence boundaries. For playback
// let the last caption of an English turn follow a sustained syllable into
// the gap, without covering the next caption (including sound effects).
export function englishCaptions({ cuts, length }, lines) {
  const captions = lines.slice();
  for (const { shot, voice, runsOn } of cuts) {
    if (runsOn) continue;
    const { starts } = openingAudio[shot.id];
    for (const [i, start] of starts.entries()) {
      const phones = readings[shot.id+'-'+i][0];
      const end = voice + start + parseInt(phones.split(' ').at(-1), 10)/100;
      const index = lines.findLastIndex(line => line.speaker && line.at >= voice+start && line.at < end);
      if (index < 0) continue;
      const until = Math.min(end, lines[index+1]?.at ?? length);
      if (until > lines[index].until) captions[index] = { ...lines[index], until };
    }
  }
  return captions;
}
