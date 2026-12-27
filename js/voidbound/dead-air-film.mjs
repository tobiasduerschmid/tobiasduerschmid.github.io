import { closeFrom } from './cathedral-telescope.mjs';
import { clipCues } from './clip-clock.mjs';
import { descriptions } from './descriptions.mjs';
import { interludes } from './narrative.mjs';
import { linesOf, reelOf } from './story-reel.mjs';

// The clip after the first exercise, told for the player of the story films (story-film.mjs). Its words come from narrative.mjs, its times
// from the edit, and what one sees from descriptions.mjs.

const shots = interludes['dead-air'];
// The still of each scene, and the second of the shot that stands for it: it tells most of what happens there, in the full light of the star.
const pictures = {
  fans:1, hull:4.6, console:2.4, sweep:7, shell:7, orbit:21, hangar:22, launch:11.4, rings:9.7, bridge:12,
};
const still = scene => new URL('../../assets/voidbound/' + (scene === 'bridge' ? 'retina/bridge' : 'flight/clip-' + scene) + '.webp', import.meta.url).href;
// Behind the cover the star shines, its plates stay open, and nobody stands before it. The camera comes to rest before it, or its shot would go on to the next picture.
const rests = .9*closeFrom, resting = seconds => rests*(1-Math.exp(-seconds/rests));

export const deadAirReel = {
  ...reelOf(shots),
  cover: { time:clipCues.plates.start, waits:seconds => ({ seconds, voice:0, count:{ plates:0, light:0, camera:resting(seconds) } }) },
};

/** What the player needs to know of its text and its times. story-films.mjs adds the recordings and the pictures. */
export const deadAir = {
  length: deadAirReel.length,
  lines: linesOf(deadAirReel),
  scenes: deadAirReel.cuts.map(({ shot:{ id, scene, title }, from }) => ({
    at: from, title, picture: descriptions[id].map(([, words]) => words).join(' '), held: from+pictures[scene], still: still(scene),
  })),
  cover: deadAirReel.cover.time,
};
