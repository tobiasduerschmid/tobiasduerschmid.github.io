import { ground } from '../crater-shape.mjs';
import { curve, mixed, run, soft, standing } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { ends, shot } from './first-word-times.mjs';
import { flashes, hovering, reachedAt, spreads } from './library-wide-parts.mjs';

// The first take, 0 to 33.7 seconds, in one way of the camera without a cut. It begins close beside the ship and draws back from her, until she is a small lantern over the abyss. Over the crater the first light
// falls. There the camera hangs for a moment like a ball at the top of its way, and then it falls, ahead of the light, into the part that is still dark, between two rows of monoliths. On the loudest chord the
// gold begins on their tops, high above us, and runs down to our feet. We glide along the row, and when Sophia speaks of physics, chemistry and engineering, the carvings that show them are the picture.

const degrees = Math.PI/180;
/** The moments on which everything hangs. The bass and the chord belong to the music, whose swell begins with the dawn. */
const dawn = shot('09-library-at-dawn').from, bass = dawn+1.45, chord = dawn+6.66, over = ends('scientific breakthroughs');

/** How a level camera at EYE has to be turned, in degrees around and up, so that something AT a place in the crater stands at [x, y] of its picture. */
function showing(at, eye, [x, y], focal) {
  const [dx, dy, dz] = at.map((v, i) => v-eye[i]), far = Math.hypot(dx, dy, dz), seen = [(x-800)/focal, (450-y)/focal, 1], long = Math.hypot(...seen), [aside, high, ahead] = seen.map(v => v/long);
  const rises = Math.asin(dy/far/Math.hypot(high, ahead))-Math.atan2(high, ahead);
  return [Math.atan2(dz, dx)/degrees-Math.asin(aside*far/Math.hypot(dx, dz))/degrees, rises/degrees];
}

// --- Drawing back from the ship ---------------------------------------------------------------------------------------------------------------------------------
/** She gets smaller by the same share every second, from the first picture on until we are over the crater. Around her we go slowly at first, and then swing out over the library. */
const back = (() => {
  const first = 1.0, last = 20.7, rests = [dawn-.8, bass+.75], long = rests[0]+(rests[1]-rests[0])/2, pace = Math.log(last/first)/long;
  return time => {
    const far = first*Math.exp(pace*(time-run(time, ...rests))), around = (-.5+3*soft(time, 0, 14)+43.7*soft(time, 12.4, bass+.6))*degrees;
    return [hovering.at[0]+far*Math.cos(around), 9.84+.16*soft(time, 0, 9)+1.4*soft(time, 13, bass+.4), hovering.at[2]+far*Math.sin(around)];
  };
})();
/** Where she stands in the picture meanwhile. She stays the point to which the eye goes. */
const herPlace = time => [951+175*soft(time, 0, 13)-486*soft(time, 13.6, bass+.2), 402-165*soft(time, 0, 10)-117*soft(time, 12.5, bass+.2)];

// --- The fall -------------------------------------------------------------------------------------------------------------------------------------------------------
/** The place at the feet of the monoliths, and how high over the ground our eyes are there. */
const feet = [-11, -3.1], eyes = .040;
/** The part of the way down that is still left, from 1 to 0. For a while what is below us comes nearer by the same share in every moment: that is what falling looks like. It begins and ends softly. */
const left = time => Math.exp(-1.92*run(time, bass+.4, bass+3.4));
/** How far we have glided along the row since then, in kilometres. */
const glided = time => .10*run(time, chord-1.2, chord+.2)+.54*run(time, chord+1.7, chord+3.1)-.60*run(time, over-1.1, over+.9);

export const camera = time => {
  const focal = 1150-430*soft(time, bass+.7, bass+4), top = back(time);
  if (time < bass) return standing({ ...named(back(time)), ...turned(showing(hovering.at, back(time), herPlace(time), focal)), focal });
  const rest = left(time), away = [top[0]-feet[0], top[2]-feet[1]], x = feet[0]+away[0]*rest**1.8, z = feet[1]+away[1]*rest-glided(time);
  const y = ground(x, z)+eyes+(top[1]-ground(top[0], top[2])-eyes)*rest;
  const [heading, rises] = showing(hovering.at, back(bass), herPlace(bass), 1150);
  return standing({ x, y, z, focal, heading:heading+25*soft(time, bass+.6, bass+3.3)-30.5*soft(time, bass+2.7, bass+5.5), rises:rises-14*soft(time, bass+.2, bass+2.1)+57*soft(time, bass+1.8, bass+5.1) });
};
const named = ([x, y, z]) => ({ x, y, z }), turned = ([heading, rises]) => ({ heading, rises });

// --- The light ------------------------------------------------------------------------------------------------------------------------------------------------------
/** The light comes nearly along the faces of the monoliths. So these stay dark, and every edge of what is carved in them blazes. */
const flat = [.21, .50, -.84], flatter = [.175, .50, -.84], fromAbove = [.42, .48, -.77];
/** Before it comes, the stars show the edges and the tops of the monoliths, so that one sees how large they are. */
const waits = time => soft(time, bass+2.4, bass+3.4)*(1-soft(time, chord-.2, chord+.25));
/** On the loudest chord the tops catch fire: there is more light than afterwards, it comes in flatter, so that crests and broken edges turn nearly white, and its border is crisper. That is over when it reaches our feet. */
const blazes = time => soft(time, chord-.32, chord+.08)*(1-soft(time, chord+.55, chord+2));
/** How far the light of the dawn has come after so many flashes, as one sees it from above. It only reaches the first blocks. */
const reaches = curve([[0, -62], [1, -21], [3, -13], [5, -11.5]]);
/** How far it has come while we stand at the feet of the monoliths: it still waits above the highest top, begins with the chord, and has run down to the ground when Sophia begins to speak. Then it goes on over the
 * valley. The tallest monoliths stand in the rows behind, so their tops are first, and those of our row follow at once. */
const comes = curve([[chord-.30, -27], [chord-.04, -18.8], [chord+.32, -13.9], [chord+2.3, -.6], [chord+3.6, 8], [chord+6.5, 26]]);
/** With the last word it goes out, from us into the distance. */
const away = [.79, .61], goesOut = time => Math.min(1, Math.max(0, (time-over+.14)/.68));

export const firstTake = lazily(() => ({
  moment:time => {
    const [first] = reaches(flashes(time, dawn+.12)), [below] = comes(time), out = goesOut(time), blaze = blazes(time), waiting = waits(time);
    // First as one sees it from above, with a wide border. While we fall, the law of the light changes to that at the feet of the monoliths, where it runs down their faces.
    const begins = soft(time, dawn-1, dawn+1), low = soft(time, bass+2.1, chord-.9), come = mixed(first, below, low), border = mixed(mixed(spreads.soft, 1.1, low), .7, blaze);
    const strong = mixed(mixed(.44, .66, low), .47, soft(time, chord+1.6, chord+5))*(1+.75*blaze), rake = mixed(mixed(fromAbove, flat, low), flatter, blaze);
    // The eye gets used to the dark, on the way out from the ship and once more while we fall into it. Before the dawn it is a night in which only the edges on the tops of the monoliths catch the stars, cold and blue: one
    // begins to guess how many there are, but what is carved in them stays hidden until the gold comes.
    const inTheDark = soft(time, bass+1, bass+2.8)*(1-soft(time, chord-1.2, chord+.6)), night = mixed(mixed(.48+.50*soft(time, 3.4, 12.5), .8, begins), .66, low)*(1+.35*inTheDark)*(1+.22*waiting)*(1-.3*out);
    return {
      camera:camera(time), dawn:out > 0 ? [...away, 20-122*out, 18] : [...spreads.way, come, border], slant:mixed(4.2, 11, low), plates:[0, strong, 1], rake, night,
      returned:mixed(.3*soft(first, -40, 20), .10, low)*(1-out), deep:2.3, golden:mixed(.8, 1.35, low), faint:low*(1-.5*waiting), hidden:.9*(1-begins), star:mixed(.085, .22, begins), stars:mixed(1, 2.2, soft(time, over-.2, over+.5)),
      shines:mixed(.36, .24, begins), falls:mixed(.55, .4, begins), shown:soft(time, -.3, 1.2),
      ship:{ ...hovering, awake:1, gold:mixed(.16, .9*reachedAt(hovering.at, come)+.16, begins)*(1-.8*out) },
    };
  },
}));
