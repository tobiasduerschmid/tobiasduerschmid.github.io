// The single hairs that have come loose. They break the smooth edge of the painted hair and let the light through. Places are in units of a
// portrait, on the skull that the renderer turns. How they are drawn is in hair-strands.mjs.
import { faces } from './crew-geometry.mjs';
import alongOutline from './hair-along-outline.mjs';
import { marasCurls } from './mara-curls.mjs';
import { portraitModel, stride } from '../face-engine/portrait-model.mjs';

// The root [x, y], the way to the tip, how far the middle bows to the side, and how strong it is.
const loose = { hana:[
  [[551, 150], [9, 74], 9, .8], [[554, 172], [1, 88], 12, .9], [[553, 196], [-9, 78], 8, 1], [[550, 214], [-4, 70], -5, .75], [[545, 226], [-10, 92], 6, .85], [[547, 205], [10, 52], 7, .5],
  [[530, 118], [30, 22], -9, .6], [[507, 94], [30, 8], -10, .55], [[478, 74], [31, -7], -8, .5], [[548, 140], [17, 36], -7, .55], [[440, 60], [27, -11], -6, .35],
  [[172, 330], [-12, 40], -7, .4], [[186, 356], [-2, 48], 6, .45], [[160, 250], [-15, 26], 5, .35], [[205, 372], [10, 60], -8, .5],
], engineer:[
  // The tail of the curl beside her cheek runs out in a few hairs.
  [[591, 372], [-7, 84], -13, 1], [[593, 368], [2, 74], -9, .8], [[588, 366], [-14, 78], -15, .8], [[594, 376], [-22, 70], -13, .9], [[592, 360], [12, 58], 9, .5]], captain:[
  [[552, 236], [12, 46], 9, .8], [[560, 226], [4, 56], -8, .7], [[546, 246], [2, 50], 7, .9], [[566, 214], [12, 44], 8, .6], [[556, 240], [-6, 40], -6, .8], [[562, 180], [14, 40], 9, .5], [[540, 118], [22, 26], -8, .5],
] };
// The lock at the Captain's temple ends over his cheekbone. The painting breaks off there, so it runs out in hairs of its own colour.
const templeLock = Array.from({ length:46 }, (_, k) => {
  const u = (k*.618)%1, v = (k*.414)%1, w = (k*.732)%1;
  const hair = bowed([[541+17*u, 192+30*v], [-9+7*u-5*w, 38+26*w-12*Math.abs(2*u-1)], 3-7*v, 1], 12);
  // It comes out of the painted hair without a beginning.
  hair.points.forEach((point, i) => { point[4] = Math.min(1, i/6)*(1-(i/12)**3); });
  return { ...hair, width:.80+.35*v, swing:.25, tone:.5+.55*w };
});

export const hasLooseHair = person => Object.hasOwn(loose, person);

/** A hair from its root to its tip, as points [x, y, z, how much light gets through, how much is there]. */
function bowed([[x, y], [dx, dy], bow, strong], parts) {
  const long = Math.hypot(dx, dy);
  return { width:.62, swing:.55, tone:1, points:Array.from({ length:parts+1 }, (_, k) => {
    const t = k/parts, b = 2*t*(1-t)*bow;
    return [x+dx*t-dy/long*b, y+dy*t+dx/long*b, 0, .8, strong*Math.min(1, 5*t)*(1-.75*t*t)];
  }) };
}
/** Everything that is drawn over the painted hair of PERSON, at the depth of the painted hair next to it. */
export function hairsOf(person) {
  const painted = [], { points } = portraitModel(faces[person], false);
  for (let i = 0; i < points.length; i += 7*stride) if (points[i+3] === 8) painted.push([points[i], points[i+1], points[i+2]]);
  const depthAt = (x, y) => painted.reduce((best, [u, v, z]) => { const away = (u-x)**2+(v-y)**2; return away < best[0] ? [away, z] : best; }, [Infinity, 0])[1];
  const hairs = [...person === 'captain' ? templeLock : [], ...loose[person].map(one => bowed(one, 14)), ...person === 'engineer' ? marasCurls() : alongOutline[person].map(([x, y, dx, dy, bow, strong]) => bowed([[x, y], [dx, dy], bow, strong], 6))];
  for (const { points:all } of hairs) { const depth = depthAt(all[0][0], all[0][1]); for (const point of all) point[2] += depth; }
  return hairs;
}
