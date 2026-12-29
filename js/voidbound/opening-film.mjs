import { coreWakes } from './core-light.mjs';
import { primeCount } from './count.mjs';
import { descriptions } from './descriptions.mjs';
import { hullStrike, jumpStart } from './flight-clock.mjs';
import { foleyCues, stemEnd } from './foley.mjs';
import { firstMoment } from './night-air.mjs';
import { prologue } from './narrative.mjs';
import { openingAudio } from './opening-cues.mjs';
import { blackout, launchAccent, timing } from './edit.mjs';
import { linesOf, onAccents, reelOf } from './story-reel.mjs';

// The opening, told for the player of the story films (story-film.mjs). Its words come from narrative.mjs, its times from the edit, and what one sees
// from descriptions.mjs.

// Minho's answer and his order share a recording, but only the order belongs over the ship. His answer is heard on the private channel.
// Accents in first-contact.mp3. The ship clears the yard on the downbeat.
// The second of the paired strikes clears Minho's private call before his
// order. Keep the blackout on the impact and lift it on the following beat.
const reel = onAccents(reelOf(prologue, { after:'distress', holds:.04, lead:.16 }), {
  preface:launchAccent, distress:104.68, crossing:118.77,
  charter:175.47, 'air-loss':182.37, kite:198.28, 'your-watch':212.98,
});
const cutOf = id => reel.cuts.findLast(({ shot }) => shot.id === id);

export const openingReel = {
  ...reel,
  fine:true,
  // Behind the cover the wind blows on the hill, and the star counts by itself. The film takes over its count.
  cover: { time:0, counts:true, waits:seconds => ({ seconds, voice:firstMoment, count:primeCount(seconds) }) },
  // After the rock the light goes out before the bridge appears.
  darkens: { until:cutOf('arrival-dark').from, lasts:blackout/1000 },
};

// The still of each shot, and the second of its recording that stands for it.
const pictures = {
  lost:['flight/hill', 6], shipyard:['flight/yard', 25.6], preface:['retina/departure', 12], distress:['retina/signal', 3], crossing:['retina/jump', jumpStart+4],
  'arrival-dark':['retina/bridge', 3.2], charter:['flight/vent', -.9], 'air-loss':['retina/blackout', 3], kite:['retina/core', coreWakes.start+4], 'your-watch':['retina/bridge', 2],
};

const lines = linesOf(reel);
// Sophia introduces the crew in one scene. Each of them is best seen in the middle of the line that is about them.
const introduces = [/father, Minho/, /Malik, our pilot/, /Mara, our chief engineer/, /our software architect/]
  .map(introduction => lines.find(({ words }) => introduction.test(words))).map(({ at, until }) => ({ at, held:(at+until)/2 }));

/** What the player needs to know of its text and its times. story-films.mjs adds the recordings and the pictures. */
export const opening = {
  length: reel.length,
  lines,
  scenes: reel.cuts.filter(({ runsOn }) => !runsOn).map(({ shot:{ id, title }, at, voice }) => ({
    at, title, picture: descriptions[id].map(([, words]) => words).join(' '),
    held: Math.max(at, voice+pictures[id][1]), still: new URL('../../assets/voidbound/' + pictures[id][0] + '.webp', import.meta.url).href,
    ...(id === 'preface' && { introduces }),
  })),
  cover: 0,
};

// Give the power cuts room to register. The bed comes back slowly under the following line. The pilot's unspoken crossing is the only swell. The music
// ducks for half a second, so that the rock hits into a quiet.
const bed = .15, crossing = cutOf('crossing').voice, dark = cutOf('arrival-dark').voice, vent = cutOf('charter').voice, watch = cutOf('your-watch').voice;
const words = id => openingAudio[id];
// The music of the film dies away under Mara's last words. The first strong note of the bridge's theme takes over right after them and carries the hold on the bridge.
const firstNote = 3.5, fades = [2.3, 4.7];
export const themeBegins = watch+words('your-watch').duration+.05-firstNote;
/** How loud the music of the opening is at a time of it, and in how many seconds it gets there. */
export function openingLevel(time) {
  const since = time-themeBegins;
  if (since > 0) return [bed*Math.cos(Math.PI/2*Math.min(1, Math.max(0, (since-fades[0])/(fades[1]-fades[0])))), .05];
  const jump = time-crossing;
  const silence = jump >= words('crossing').duration && time < dark-.68 || jump >= hullStrike-.2 && jump < hullStrike+.35
    || time >= vent-2.75 && time < vent+words('charter').duration;
  const exposed = jump >= jumpStart && jump < words('crossing').starts[3]-1.6;
  return silence ? [.052, .24] : exposed ? [.31, 2] : [bed, 1.3];
}

/**
 * The recordings that make up the two tracks of the opening, for scripts/join_voidbound_voices.py: [recording, from which second of it, until which, where it
 * begins in the film]. The stem of the effects was mixed for the shots one after the other, so behind the answer the rest of it moves up.
 */
const { voice } = cutOf('crossing'), stemVoice = foleyCues.crossing.start+timing('crossing').lead/1000, joins = voice-.16, moved = stemVoice-voice;
export const openingTracks = {
  voices: reel.cuts.filter(({ firstLine }) => !firstLine).map(({ shot, voice }) => [`speech/${shot.id}`, 0, words(shot.id).duration, voice]),
  effects: [['foley', 0, joins, 0], ['foley', joins+moved, stemEnd, joins]],
};
