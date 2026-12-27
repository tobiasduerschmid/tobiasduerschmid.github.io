/**
 * The times that the effects and the music of the clip after the first exercise are mixed to.
 * Both recordings are mixed ahead, so a cut that moves later leaves them behind.
 *
 *     node scripts/voidbound-clip-times.mjs effects          prints the times, for the script that mixes
 *     node scripts/voidbound-clip-times.mjs effects --sign   notes in foley.mjs that the recording fits them
 *
 * scripts/tests/voidbound-clip.test.js compares the note with the times of the present edit.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { runsOn } from '../js/voidbound/air-vent.mjs';
import { placeOfHer } from '../js/voidbound/buoy-chase.mjs';
import { buoyAt, launchBeats, lidShuts, onBuoy } from '../js/voidbound/buoy-motion.mjs';
import { closeFrom, closeTo } from '../js/voidbound/cathedral-telescope.mjs';
import { blows, clipCues, clipEnd, joins, phrase, pieceBegins, strike } from '../js/voidbound/clip-clock.mjs';
import { dimming } from '../js/voidbound/count.mjs';
import { timing } from '../js/voidbound/edit.mjs';
import { interludes } from '../js/voidbound/narrative.mjs';
import { leftAlone, orbitCamera } from '../js/voidbound/orbit-shots.mjs';
import { railCut } from '../js/voidbound/rail-cut.mjs';
import { opening, openingTracks } from '../js/voidbound/opening-film.mjs';
import { passageFilms } from '../js/voidbound/passage-films.mjs';
import { openingAudio } from '../js/voidbound/opening-cues.mjs';
import { openingPerformances } from '../js/voidbound/speech-cues.mjs';

const clip = interludes['dead-air'];
const word = (id, line, name) => clipCues[id].lines[line] + openingPerformances[id+'-'+line][1][name]/100;

// What the sounds outside follow: every dim as [begins, deepest], how near the camera is to her hull, how hard the probe burns and how far it is away, ten times a second.
const perSecond = 10;
function ofThePicture() {
  const dims = [], times = Array.from({ length:Math.ceil(clipEnd*perSecond) }, (_, i) => i/perSecond), shotAt = time => clip.findLast(({ id }) => time >= clipCues[id].start);
  let deepest = 0, begins;
  for (let time = 0; time < clipEnd; time += .01) {
    const shot = shotAt(time), shut = dimming(shot, time-clipCues[shot.id].start-timing(shot.id).lead/1000);
    if (shut > .02 && begins === undefined) [begins, deepest] = [time, 0];
    deepest = Math.max(deepest, shut);
    if (shut <= .02 && begins !== undefined) {
      dims.push([begins, deepest]);
      begins = undefined;
    }
  }
  const seen = (scenes, tell) => times.map(time => {
    const { id, scene } = shotAt(time);
    return scenes.includes(scene) ? tell(scene, time-clipCues[id].start) : null;
  });
  const hull = seen(['hull', 'orbit'], (scene, seconds) => {
    const [x, y, z] = orbitCamera(scene, seconds).from;
    return Math.hypot(x, y, z-Math.max(-1150, Math.min(1250, z)));
  });
  const thrust = seen(['launch', 'rings'], (scene, seconds) => buoyAt(scene, seconds).thrust);
  const away = seen(['launch', 'rings'], (scene, seconds) => {
    const { from } = orbitCamera(scene, seconds);
    return Math.hypot(...scene === 'rings' ? placeOfHer(seconds) : onBuoy(scene, seconds).map((v, i) => v-from[i]));
  });
  const telescope = [closeFrom, closeTo].map(at => clipCues.plates.start+at);
  const speaks = clip.flatMap(({ id, lines }) => lines.map((_, i) => { const at = clipCues[id].lines[i]; return [at, at+parseInt(openingPerformances[id+'-'+i][0].split(' ').at(-1), 10)/100]; }));
  return { dims, hull, thrust, away, speaks, perSecond, telescope, music:pieceBegins, unfolds:launchBeats.unfolds.map(at => clipCues['buoy-away'].start+at) };
}

function effects() {
  const first = clipCues['still-turning'].lines[0], out = clipCues['cabins-open'].start, launch = clipCues['buoy-away'].start;
  // The fan is as fast as the blades in the picture, sampled every 10 ms.
  const speed = [];
  for (let t = 0; t < out+.4; t += .01) speed.push(runsOn(t-first).speed);
  return {
    cues:clipCues, clipEnd, speed, breaker:first+railCut,
    opened:word('cabins-open', 0, 'cabins'), scanned:clipCues['all-clear'].start+1.9,
    alone:clipCues['far-from-home'].start+leftAlone,
    lid:lidShuts.map(at => launch+at), swings:launchBeats.swings.map(at => launch+Math.max(0, at)),
    grip:launch+launchBeats.opens[0], free:launch+launchBeats.free, burns:launch+launchBeats.burns,
    ours:word('all-clear', 1, 'ours'), beat:phrase(13), pulse:word('past-the-rings', 1, 'breakfast'),
    ...ofThePicture(),
  };
}

// While Sophia explains the two cameras, the piece is at its fullest and as loud as she is. There it
// steps back to half as loud, as [time, decibels]: in one long fade that nobody notices, which begins
// before the scene and is only half way at the accent on “two cameras”. It comes back after
// her last word, while the piece itself falls into its hush: so that fall gets softer, and nobody
// hears a rise.
// Its last climax is the loudest of all, and four lines fall into it, two of them with a number that
// the next exercise needs. The engine, the three blows and the hit on the cut to the bridge keep
// all their weight. In between the piece steps back while they still ring, it swells again into
// the next hit, and at the end it comes back while it dies away by itself.
function quieter() {
  const { start, lines } = clipCues['two-cameras'], hush = clipCues['buoy-away'].start;
  const bridge = clipCues['before-dawn'].start, eaten = word('past-the-rings', 1, 'breakfast');
  return [[start-1.2, 0], [lines[1]+2, -6], [hush-.6, -6], [hush+2.6, 0],
    [blows[2]+.2, 0], [word('past-the-rings', 0, 'for')-.6, -5], [eaten+1, -5], [bridge-.05, 0],
    [bridge+.3, 0], [word('before-dawn', 0, 'one'), -4.5], [bridge+6, -4.5], [word('before-dawn', 2, 'before'), 0]];
}

/** What the joined recordings are made of: [recording, from which second of it, until which, where it begins in the film]. */
const joined = (end, parts) => () => ({ end, parts });
const voices = joined(clipEnd, Object.entries(clipCues).map(([id, { lines }]) => [`speech/${id}`, 0, openingAudio[id].duration, lines[0]-openingAudio[id].starts[0]]));
const passages = () => Object.fromEntries(Object.entries(passageFilms).map(([name, { length, track }]) => [name, { end:length, parts:track }]));
const openingVoices = joined(opening.length, openingTracks.voices), openingEffects = joined(opening.length, openingTracks.effects);

export const clipTimes = { effects, voices, passages, openingVoices, openingEffects, music:() => ({
  begins:pieceBegins, end:clipEnd, joins, strike, star:phrase(2), quieter:quieter(),
}) };

/** Changes with every time that moves by a millisecond or more. */
export function fingerprint(times) {
  const rounded = JSON.stringify(times, (_, value) => typeof value === 'number' ? Math.round(value*1000) : value);
  return createHash('sha256').update(rounded).digest('hex').slice(0, 16);
}

async function sign(recording) {
  const player = new URL('../js/voidbound/foley.mjs', import.meta.url), source = await readFile(player, 'utf8');
  const note = new RegExp(`(mixedFor = \\{[^}]*\\b${recording}:')\\w*'`);
  if (!note.test(source)) throw new Error('foley.mjs has no note for the ' + recording);
  await writeFile(player, source.replace(note, `$1${fingerprint(clipTimes[recording]())}'`));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [recording, option] = process.argv.slice(2);
  if (!Object.hasOwn(clipTimes, recording ?? '')) throw new Error('Name one of ' + Object.keys(clipTimes).join(', '));
  if (option === '--sign') await sign(recording);
  else console.log(JSON.stringify(clipTimes[recording]()));
}
