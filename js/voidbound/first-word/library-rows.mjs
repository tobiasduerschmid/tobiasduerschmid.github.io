import { stone } from '../crater-shape.mjs';
import { looking } from './library-cameras.mjs';
import { asPicture } from './library-valley-contents.mjs';
import { face, field, inRow, onWall } from './library-valley-places.mjs';
import { bigInRows, sceneLayer } from './library-valley-scenes.mjs';

// Rows of the library as they hang in the hall of the bridge, one strip for every flash. Each is a moment for the painter of the library, with stones of its own, and the part of its picture that is the
// strip. All are seen straight from the front, from the same distance and with their feet at the same height, so one can lie over another. In five of them the same big one swims by, each time one
// step farther along, before another landscape. Nothing moves within a row.

const long = inRow*field.apart[1], away = 12, wide = 9.2, focal = 1600*away/wide, eyeUp = .52, high = .205;
const perUnit = focal/(away*900);
/** The part of the painted picture that is the strip: left, top, width and height, from 0 to 1. */
const region = [0, .5+eyeUp*perUnit-high, 1, high];
const [, foot, middle] = onWall(long/2, 0);
/** The front of the stones stands a little before the reading wall, so that no shadow of that falls on them. */
const before = .16, camera = looking([face.x+before+away, foot+eyeUp, middle], [-1, 0, 0], focal);

const chance = (a, b) => { const x = Math.sin(a*91.3+b*47.7+3.1)*24634.6345; return x-Math.floor(x); };
/** Stones from the left to the right. HOW gives widths and gaps, from the least to the most, and heights. FIXED are stones that stand in any case, as [middle, width]. */
function stonesOf(seed, { widths, gaps, talls }, fixed = []) {
  const between = ([a, b], n) => a+(b-a)*chance(seed, n), stones = [], marks = [...fixed].sort((a, b) => a[0]-b[0]);
  let at = .02+.2*chance(seed, 0), n = 1;
  while (at < long-.25) {
    const next = marks[0], w = between(widths, n), gap = between(gaps, n+50);
    if (next && at+w+.10 > next[0]-next[1]/2) { stones.push(next); at = next[0]+next[1]/2+gap; marks.shift(); }
    else { stones.push([at+w/2, w]); at += w+gap; }
    n++;
  }
  return stones.map(([along, w], k) => ({
    i:-8, j:k, place:(long-along)/field.apart[1]-.5, x:face.x+before-stone.thick/2, y:foot, z:onWall(along, 0)[2], number:3000+100*seed+k, read:false, wide:w, tall:fixed.some(([middle]) => middle === along) ? 1.16 : between(talls, k+100), aside:0, turn:0, lean:0,
    tops:[.14*(chance(seed, k+150)-.5), .1*(chance(seed, k+160)-.5)], broken:[(chance(seed, k+170) < .5 ? -1 : 1)*(.05+.2*chance(seed, k+180)), .01+.09*chance(seed, k+190)**2],
  }));
}
const light = { plates:[.62, 0, 1], returned:.4, night:.2, golden:.8, rake:[.32, .52, -.78], deep:2.3, falls:0, shines:.12, stars:0 };
const momentOf = (stones, shows, bright = 1) => ({ camera, ...light, plates:[light.plates[0]*bright, 0, 1], stones, contents:stones.map((_, k) => [...shows(k), -1, 0]) });

/** Every row has a character of its own: few broad blocks, many narrow ones, wide gaps, tall next to low. */
const characters = [
  { widths:[.55, .80], gaps:[.10, .22], talls:[.86, 1.02] }, { widths:[.26, .42], gaps:[.08, .16], talls:[.70, 1.20] }, { widths:[.40, .70], gaps:[.25, .44], talls:[.92, 1.12] },
  { widths:[.30, .85], gaps:[.09, .40], talls:[.62, 1.18] }, { widths:[.36, .52], gaps:[.16, .30], talls:[1.02, 1.24] },
];
const landscapes = ['underTheSun', 'tallForest', 'bubbles', 'gates', 'bells'], brightness = [1, .95, 1.10, 1.05, 1];
/** Five rows that follow each other: { now, bare, region, shape }. BARE is the same moment without the big one, and SHAPE is where that is in the strip: left, top, width, height, from 0 to 1. */
export const fiveRows = landscapes.map((name, row) => {
  const { at:[x, y], size } = bigInRows(row), stones = stonesOf(11+row, characters[row], [[x+.06*size, 2.3*size]]), inStrip = v => .5+(v-long/2)/wide;
  // The big one stands whole on one stone, with its nose, and that stone is equally tall in all five.
  const shape = [inStrip(x-.95*size), Math.max(0, 1-(y+size)*perUnit/high), 2.02*size/wide, Math.min(1, 2*size*perUnit/high)];
  return { now:momentOf(stones, () => [sceneLayer(name+'WithBig'), 0], brightness[row]), bare:momentOf(stones, () => [sceneLayer(name), 0], brightness[row]), region, shape };
});

const alone = [
  ['smallest parts', 'wave', 'colours', 'lens', 'hanging', 'triangle', 'spiral', 'worlds around light', 'ringed world', 'wheels'], ['three joined', 'six joined', 'chain', 'grows', 'smallest parts', 'water', 'five', 'three joined'],
  ['shell 1', 'shell 2', 'shell 3', 'shell 4', 'shell 5', 'wheels', 'ringed world', 'triangle'], ['big', 'little in the egg', 'two little', 'big and little', 'big under water', 'little', 'five monoliths', 'grows'],
];
const goesOver = [['strands', 0], ['twoSwim', 1], ['waysOfWorlds', 0], ['town', 0], ['manySwim', 0], ['sunAndSea', 1], ['starsJoined', 0], ['forest', 1], ['waveTrain', 0], ['twoMeet', 0], ['ringedWorld', 1], ['storm', 0], ['spiral', 0], ['town', 1]];
/** Eighteen more rows, of which no two are alike: { now, region }. */
export const shelfRows = Array.from({ length:18 }, (_, n) => {
  const single = n%5 === 2 ? alone[Math.floor(n/5)] : undefined, scene = goesOver[n-Math.floor((n+2)/5)], stones = stonesOf(31+n, characters[(2*n+1)%5]);
  return { now:momentOf(stones, single ? k => [asPicture(single[k%single.length]), 0] : () => [sceneLayer(...scene), 0]), region };
});
