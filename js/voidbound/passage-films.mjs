import { openingAudio } from './opening-cues.mjs';
import { passages } from './narrative.mjs';
import { linesOf, reelOf } from './story-reel.mjs';

// The single scenes after the later missions, told for the player of the story films (story-film.mjs), by their names in narrative.mjs.

// The second of its recording that stands for each scene.
const held = { reunion:4.5, pioneer:4.3, rescue:1.4 };
export const passageFilms = Object.fromEntries(Object.entries(passages).map(([name, shot]) => {
  const reel = reelOf([shot]), [{ voice }] = reel.cuts, { scene, title, location } = shot;
  return [name, {
    reel, title, length:reel.length, lines:linesOf(reel), cover:0, called:'scene', after:location, about:'',
    track:[[`speech/${shot.id}`, 0, openingAudio[shot.id].duration, voice]],
    scenes:[{ at:0, title, picture:location.replace('  /  ', ': ')+'.', held:voice+held[scene], still:new URL(`../../assets/voidbound/retina/${scene}.webp`, import.meta.url).href }],
  }];
}));
