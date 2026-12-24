// Writes js/voidbound/emphasis.mjs: which words the head and the brows mark in each recording, and how.
// node scripts/plan-voidbound-emphasis.mjs [clip ...]
// A recording that is in the file keeps its marks, because they were approved with the rest of its acting. A new take
// under an old name has another hash and is planned again. Name a clip to plan it again anyway.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { performances, openingPerformances } from '../js/voidbound/speech-cues.mjs';
import { prologue, laterShots } from '../js/voidbound/narrative.mjs';
import { openingTracks, portraitCuts } from '../js/voidbound/opening-acting.mjs';
import { planReply, unaccentedStresses } from '../js/voidbound/delivery.mjs';
import { recordingHash } from './voidbound-recording-hash.mjs';
import { emphasis } from '../js/voidbound/emphasis.mjs';
import { recordings } from './tools/voidbound-audition/catalog.mjs';

const root = new URL('../',import.meta.url);
const read = file => JSON.parse(readFileSync(new URL('assets/voidbound/'+file,root)));
// The marks of a line that is gone go with it.
const spoken = clip => clip in openingPerformances || clip in performances;
const again = [...new Set([...process.argv.slice(2),
  ...Object.keys(emphasis).filter(clip => !spoken(clip) || emphasis[clip][0] !== recordingHash(clip))])];
for (const clip of again) delete emphasis[clip];

const vowelsOf = clip => {
  const sounds = (performances[clip] ?? openingPerformances[clip])[0].split(' ')
    .map(key => ({ at:parseInt(key,10)/100, vowel:/^\d+[AEIOU]/.test(key) }));
  return sounds.map((sound,i) => ({ ...sound, end:sounds[i+1]?.at ?? Infinity })).filter(({ vowel }) => vowel);
};

// The marks of one person through consecutive lines, as { clip: [mark, ...] }.
function marksOf(lines, body) {
  const beats = lines.flatMap(unaccentedStresses), strokes = new Map(body.strokes.map(stroke => [stroke.place,stroke]));
  return lines.map(line => [line.clip,line.stresses.map(({ at, size }) => {
    const vowel = vowelsOf(line.clip).findIndex(({ at:from, end }) => at-line.start >= from-1e-9 && at-line.start < end);
    const place = beats.findIndex(beat => beat.at === at), stroke = strokes.get(place);
    const mark = [vowel,+size.toFixed(5)];
    if (place >= 0) mark.push(stroke?.draw ?? place,stroke?.gesture ?? 'none');
    return mark.join(':');
  }).join(' ')]);
}

const planned = [];
const tracks = { ...read('opening-cutaways.json'), ...read('opening-performances.json') };
for (const shot of [...prologue,...laterShots].filter(({ lines }) => lines)) {
  for (const cut of portraitCuts(shot,openingTracks(shot,tracks))) if (!cut.listening) planned.push(...marksOf(cut.lines,cut.body));
}
for (const clip of Object.keys(performances)) {
  const file = 'metahuman/'+clip+'.json';
  const track = existsSync(new URL('assets/voidbound/'+file,root)) ? read(file) : null;
  // Not every kept performance still has a line in the game.
  if (!track || !recordings.has(clip)) continue;
  const { line, body } = planReply(recordings.get(clip).person,clip,track.duration,track);
  planned.push(...marksOf([line],body));
}
const marks = { ...Object.fromEntries(planned.filter(([,mark]) => mark).map(([clip,mark]) => [clip,[recordingHash(clip),mark]])), ...emphasis };
writeFileSync(new URL('js/voidbound/emphasis.mjs',root),`// Written by scripts/plan-voidbound-emphasis.mjs. The words that the head and the brows mark in each recording.
// First comes the start of the recording's hash.
// A mark is the number of a vowel in the recording and its weight. Where an authored accent does not take its place,
// the number that decides what is left to chance and the gesture follow.
export const emphasis = {
${Object.entries(marks).map(([clip,mark]) => `  ${JSON.stringify(clip)}: ${JSON.stringify(mark)},`).join('\n')}
};
`);
console.log(Object.keys(marks).length+' recordings, '+again.length+' planned again');
