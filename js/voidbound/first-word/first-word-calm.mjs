// "Reduce flicker" for this clip. The lens of the archive already keeps its flashes slow (light-gentle.mjs), and elsewhere the light hardly ever goes back and forth. But where the camera flies past bright stone or bright plates, and when all the lamps of the ship come on, a place on the screen
// can change between bright and dark more than three times in a second (WCAG 2.2, 2.3.1). There a dark sheet lies over the picture, which comes and goes softly.
import { gentle } from '../gentle-light.mjs';
import { inFilm } from './glass-edit.mjs';
import { soft } from './library-cameras.mjs';

// [from, to, how dark the sheet is], measured with live/tools/flash-parts.sh of the clip's workshop.
const lively = [
  [20.8, 23.3, .4], [27.6, 33.5, .5], [39.9, 41.9, .5], [45.1, 47.1, .4], [78.5, 86.7, .4], [96.5, 99.6, .5], [101, 105.7, .4], [110.4, 112.8, .45], [140.1, 142.1, .4], [156.7, 158.9, .4], [166.5, 168.8, .4],
  [178.2, 181.8, .55], [198.3, 201, .45], [205.9, 208, .3], [221.3, 226.8, .5], [244, 247.2, .55], [329.4, 332.9, .55], [383.7, 385.2, .4], [430.7, 434.4, .45], [436.9, 443.2, .6], [447.7, 453.8, .6],
  [inFilm(479.7), inFilm(484.6), .65], [inFilm(488.4), inFilm(492.1), .6],
];
/** Seconds that the sheet takes to come and to go. */
const slowly = 1.2;
/** How dark the sheet is at a TIME of the clip. */
export const veilAt = time => Math.max(...lively.map(([from, to, dark]) => dark*soft(time, from-slowly, from)*(1-soft(time, to, to+slowly))));

/** The live FILM in HOST, with that sheet over it as long as the student wants less flicker. */
export function calmed(film, host) {
  const veil = Object.assign(document.createElement('div'), { className:'clip-veil' });
  veil.style.background = '#000';
  veil.style.opacity = '0';
  host.append(veil);
  let laid = 0;
  return {
    ...film,
    show(time) {
      const complete = film.show(time), dark = complete ? gentle() ? veilAt(time) : 0 : laid;
      if (Math.abs(dark-laid) > .002 || !dark && laid) veil.style.opacity = String(laid = dark);
      return complete;
    },
    dispose() {
      veil.remove();
      film.dispose();
    },
  };
}
