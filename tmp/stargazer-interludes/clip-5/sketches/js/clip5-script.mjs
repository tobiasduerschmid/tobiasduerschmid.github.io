// The script of clip 5 as the film needs it: what is said and when, and which shot hangs on which words. All of that is data, so a new script,
// another order or other pictures need no change of the code.
//
// assets/clip5/script.json
//   title, about   for the title page
//   lines          the file with the recorded lines and their times: voices/board.json, which voices/build.py writes. For a script that nobody has recorded
//                  yet the lines themselves can stand here, [{ scene, speaker, text, pause }]. They get the time that it takes to say them.
//   sound          the recording of all lines. Without it the film runs on a clock of its own.
//   tail, fade     seconds that the film goes on after the lines, and [seconds] in which it comes out of the dark and goes back into it
//   cover          the name of the shot whose best picture stands behind the title
//   captionBreaks  by line number, the words that start a new caption where the picture needs shorter phrases
//   shots          { name, title, picture, scene, … }. Each of them hangs on words:
//     at:"Every way!"     it begins when these words are said          at:21         … when line 21 begins
//     after:"Every way!"  it begins when they are over                 offset:-.4    that many seconds later, or earlier with a minus
//     at:"#drums"         it begins at a moment that the file with the lines names among its `moments`, { drums:130.2 }, for the music or a silence
//     scene               a name in clip5-scenes.mjs. What has no scene there yet is an empty shot with its title and with what one will see.
//     cues                moments inside the shot, { dark:{ at:"at the same moment" } }. The scene gets them in seconds of the film, as frame.cues.dark.
//     dissolve            seconds in which it comes out of the shot before it. Without them it is a cut.
//     held                the share of the shot at which its best picture lies, for those who want no motion
//     anything else goes to the scene as it is, frame.view for instance
//
// A shot that hangs on words that nobody says (any more), or that are said twice, is left out and named in `problems`. A scene of the script on whose words
// no shot hangs gets an empty one. So a new script can be played from its first to its last second at once.

// Both the workshop and the offline recorder follow this edit by default.
export const currentCut = 'film-ember-dialogue-v3';

/** The words of a text without points and capitals. "Twenty-four" is two of them. */
const wordsIn = text => text.toLowerCase().replace(/[’‘]/g, '\'').replace(/[^\p{L}\p{N}']+/gu, ' ').trim().split(' ').filter(Boolean);

// How long somebody needs to say something, in seconds: for each letter and each word, and the rest after a comma and after a sentence.
// Fitted to the 69 lines of 28 December 2026. Nine words out of ten begin less than half a second beside the place that these numbers give them.
const pace = { letter:.033, word:.186, comma:.29, stop:.73, breath:.31 };
/** When each word of a text begins, and how long all of it takes. */
function spokenAs(text) {
  const words = [];
  let at = 0, rest = 0;
  for (const written of text.trim().split(/\s+/)) {
    for (const word of wordsIn(written)) {
      words.push({ word, at:at + rest });
      at += rest + pace.word + pace.letter*word.length;
      rest = 0;
    }
    rest = Math.max(rest, /[.!?][’”"']*$/.test(written) ? pace.stop : /[,;:][’”"']*$/.test(written) ? pace.comma : 0);
  }
  return { words, lasts:at + pace.breath };
}
/** The words of a recorded line with their times. TIMING, [[word, from, to]] as in voices/lines.json, is used where the board has it. Otherwise the words share the length of the line. */
function wordsOf({ text, timing }, lasts) {
  const heard = timing?.flatMap(([written, at]) => wordsIn(written).map(word => ({ word, at }))), guess = spokenAs(text);
  if (heard?.map(({ word }) => word).join(' ') === wordsIn(text).join(' ')) return heard;
  return guess.words.map(({ word, at }) => ({ word, at:at*lasts/guess.lasts }));
}

const pauseAfter = .7;
/** The lines with their times. Whoever has not been recorded yet speaks after the one before. */
function linesOf(spoken) {
  let next = .6;
  return spoken.map(({ n, scene, start = next, speaker, text, pause = pauseAfter, ...line }, i) => {
    const lasts = line.length ?? spokenAs(text).lasts;
    next = start + lasts + pause;
    return { n:n ?? i + 1, scene, speaker, text, at:start, until:start + lasts, words:wordsOf({ text, ...line }, lasts) };
  });
}

/** Every place at which WANTED is said, with its first word index and times in seconds of the film. */
function placesOf(wanted, lines) {
  const look = wordsIn(wanted);
  return lines.flatMap(line => line.words.flatMap((_, first) => {
    if (!look.length || !look.every((word, k) => line.words[first + k]?.word === word)) return [];
    const after = line.words[first + look.length];
    return [{ line, first, at:line.at + line.words[first].at, until:after ? line.at + after.at : line.until }];
  }));
}
/** Where a moment { at or after, offset } is: { line, second }. What cannot be found throws, in words for whoever writes the script. MOMENTS are those that have a name. */
function momentOf({ at, after, offset = 0 }, { lines, moments = {} }) {
  const mark = at ?? after, side = at === undefined ? 'until' : 'at';
  if (typeof mark === 'string' && mark.startsWith('#')) {
    const second = moments[mark.slice(1)];
    if (second === undefined) throw Error(`There is no moment “${mark}”.`);
    return { line:lines.find(({ until }) => until > second) ?? lines.at(-1), second:second + offset };
  }
  if (typeof mark === 'number') {
    const line = lines.find(({ n }) => n === mark);
    if (!line) throw Error(`There is no line ${mark}.`);
    return { line, second:line[side] + offset };
  }
  if (typeof mark !== 'string') throw Error('It hangs on no words. Give it "at" or "after".');
  const [place, ...others] = placesOf(mark, lines);
  if (!place) throw Error(`Nobody says “${mark}”.`);
  if (others.length) throw Error(`“${mark}” is said ${others.length + 1} times. Write more of the sentence, or the number of the line.`);
  return { line:place.line, second:place[side] + offset };
}

/** The scenes that the lines name, each from the middle of the silence before it: { title, from, lines }. */
function chaptersOf(lines) {
  const chapters = [];
  lines.forEach((line, i) => {
    const before = lines[i - 1];
    if (before?.scene !== line.scene || !before) chapters.push({ title:line.scene, from:before ? (before.until + line.at)/2 : 0, lines:[] });
    chapters.at(-1).lines.push(line);
  });
  return chapters;
}

/** A line becomes several captions if it is longer than so many letters: one for each sentence, or for more as long as they are short. */
const longest = 92;
function sentencesOf(text) {
  const parts = [];
  for (const sentence of text.match(/[^.!?…]+[.!?…]*[’”"']*\s*/g) ?? [text]) {
    if (parts.length && (parts.at(-1) + sentence).trim().length <= longest) parts.push(parts.pop() + sentence);
    else parts.push(sentence);
  }
  return parts;
}

/** Keep the original spelling and punctuation. A written word like
 * “twenty-four” occupies two spoken positions but cannot be split. */
function captionParts(line, breaks, problems) {
  if (!breaks?.length) return sentencesOf(line.text);
  const written = line.text.trim().split(/\s+/);
  const positions = written.flatMap((word, i) => wordsIn(word).map(() => i));
  const starts = [0];
  for (const phrase of breaks) {
    const [place, ...others] = placesOf(phrase, [line]);
    const start = positions[place?.first];
    if (!place || others.length || start <= starts.at(-1) || start === positions[place.first - 1]) {
      problems.push(`Line ${line.n} cannot start a new caption at “${phrase}”. Using sentence breaks.`);
      return sentencesOf(line.text);
    }
    starts.push(start);
  }
  return starts.map((start, i) => written.slice(start, starts[i + 1]).join(' '));
}

function captionsOf(line, breaks, problems) {
  const { at, until, speaker, words } = line;
  const parts = captionParts(line, breaks, problems);
  let first = 0;
  const captions = parts.map(part => { const from = first; first += wordsIn(part).length; return { at:from ? at + words[from].at : at, speaker, words:part.trim() }; });
  return captions.map((caption, i) => ({ ...caption, until:captions[i + 1]?.at ?? until }));
}

/** The moments inside a shot in seconds of the film. */
const cuesOf = (cues, spoken) => Object.fromEntries(Object.entries(cues).map(([name, moment]) => {
  try { return [name, momentOf(moment, spoken).second]; } catch (error) { throw Error(`Its cue “${name}”: ${error.message}`); }
}));
/** The shots of the script at their places, and an empty one for every scene on whose words none of them hangs. LEFTOUT(shot, why) hears of those that cannot be placed. */
function placedShots(shots, spoken, leftOut) {
  const { lines } = spoken, used = new Set();
  const placed = shots.flatMap(({ at, after, offset, cues = {}, ...shot }) => {
    try {
      const { line, second } = momentOf({ at, after, offset }, spoken), found = { ...shot, from:second, cues:cuesOf(cues, spoken) };
      used.add(line);
      return [found];
    } catch (error) { leftOut(shot, error.message); return []; }
  });
  const empty = chaptersOf(lines).map(({ title = 'Without a title', from, lines }, i) => ({ name:'empty ' + (i + 1), title, from, cues:{}, lines })).filter(({ lines }) => !lines.some(line => used.has(line))).map(({ lines, ...shot }) => shot);
  return [...placed, ...empty].sort((a, b) => a.from - b.from);
}

const shortest = .2;
/** Shots one after the other without a gap from 0 to LENGTH. Whatever is too short gives its time to the shot before it. */
function laidOut(shots, length, leftOut) {
  const next = (all, i) => all[i + 1]?.from ?? length;
  const kept = shots.filter((shot, i) => {
    const lasts = next(shots, i) - shot.from;
    if (lasts < shortest) leftOut(shot, `It would last ${Math.max(0, lasts).toFixed(2)} s.`);
    return lasts >= shortest;
  });
  return kept.map((shot, i) => {
    const from = i ? shot.from : 0, duration = next(kept, i) - from;
    return { ...shot, from, at:from, duration, held:from + duration*(shot.held ?? .55) };
  });
}

/**
 * The film: { title, about, cover, length, recorded, sound, fade, lines, chapters, scenes, problems }. CHAPTERS are the scenes of the script, { name, from }. SCENES are the shots, each with FROM and DURATION, and LINES the captions, both as
 * js/voidbound/film-in-words.mjs of the game reads them. The first RECORDED seconds have a sound, and COVER is the second whose picture stands behind the title.
 * BOARD is what the file under `lines` holds, if the script names one.
 */
export function timelineOf(script, board) {
  const { title, about, sound, tail = 0, fade = [1.6, 3] } = script, lines = linesOf(board?.lines ?? script.lines), problems = [];
  const leftOut = (shot, why) => problems.push(`Shot “${shot.name}” is left out. ${why}`);
  const end = board?.total ?? lines.at(-1).until + pauseAfter, length = end + tail, scenes = laidOut(placedShots(script.shots, { lines, moments:board?.moments ?? script.moments }, leftOut), length, leftOut);
  const cover = scenes.find(({ name }) => name === script.cover)?.held ?? 0;
  const captions = lines.flatMap(line => captionsOf(line, script.captionBreaks?.[line.n], problems));
  return { title, about, cover, length, sound, recorded:sound ? end : 0, fade, lines:captions, chapters:chaptersOf(lines).map(({ title:name, from, lines:[first] }, i) => ({ name, from:i ? Math.max(from, scenes.findLast(shot => shot.from <= first.at)?.from ?? 0) : from })), scenes, problems };
}

/** Reads the script in PATH, and the file with the lines that it names. */
export async function readScript(path) {
  const read = async file => {
    const answer = await fetch(file, { cache:'no-cache' });
    if (!answer.ok) throw Error(file + ' answered ' + answer.status);
    return answer.json();
  };
  const script = await read(path ?? '/assets/clip5/' + currentCut + '.json');
  return timelineOf(script, typeof script.lines === 'string' ? await read(script.lines) : undefined);
}
