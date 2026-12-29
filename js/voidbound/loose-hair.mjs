// The single hairs that have come loose. They break the smooth edge of the painted hair and let the light through. Places are in units of a
// portrait, on the skull that the renderer turns. How they are drawn is in hair-strands.mjs.
import { faces } from './crew-geometry.mjs';
import alongOutline from './hair-along-outline.mjs';
import { marasCurls } from './mara-curls.mjs';
import { pilotCrown } from './crew-silhouettes.mjs';

// The root [x, y], the way to the tip, how far the middle bows to the side, and how strong it is.
const loose = { hana:[
  // Start inside the painted hair, including when she turns to read the plate.
  [[540, 145], [20, 79], 8, .75], [[544, 170], [11, 90], 10, .81], [[545, 196], [-1, 78], 7, .91], [[544, 212], [2, 72], -5, .68], [[541, 226], [-6, 92], 5, .78], [[540, 205], [17, 52], 5, .46],
  [[521, 116], [39, 24], -9, .55], [[499, 94], [38, 8], -10, .51], [[472, 74], [37, -7], -8, .5], [[535, 132], [30, 44], -6, .47], [[435, 60], [32, -11], -6, .35],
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
export const hasHairStrands = person => person === 'pilot' || hasLooseHair(person);

/** A hair from its root to its tip, as points [x, y, z, how much light gets through, how much is there]. */
function bowed([[x, y], [dx, dy], bow, strong], parts) {
  const long = Math.hypot(dx, dy);
  return { width:.62, swing:.55, tone:1, points:Array.from({ length:parts+1 }, (_, k) => {
    const t = k/parts, b = 2*t*(1-t)*bow;
    return [x+dx*t-dy/long*b, y+dy*t+dx/long*b, 0, .8, strong*Math.min(1, 5*t)*(1-.75*t*t)];
  }) };
}
// Cropped curls catch the light in small groups along the crown. Both
// ends turn back into the crop, so these hairs move rigidly with the head.
function croppedCurls() {
  const curls = [];
  let group = 0;
  for (let i=1; i<pilotCrown.length; i++) {
    const [x,y] = pilotCrown[i-1].slice(-2), arc = pilotCrown[i];
    if (arc.length === 2) continue;
    const [cx,cy,u,v] = arc, count = Math.ceil(Math.hypot(u-x,v-y)/5);
    for (let k=0; k<count; k++,group++) {
      const rise = (group*.618)%1, skew = (group*.414)%1;
      const t = (k+.2+.6*skew)/count, s = 1-t;
      const a = s*s*x+2*s*t*cx+t*t*u, b = s*s*y+2*s*t*cy+t*t*v;
      const dx = s*(cx-x)+t*(u-cx), dy = s*(cy-y)+t*(v-cy);
      const length = Math.hypot(dx,dy), tx = dx/length, ty = dy/length;
      // Keep the tapered temples sparse. Avoid a repeated scalloped
      // outline by letting only some groups clear the silhouette.
      const density = Math.min(1,(a-180)/44,(556-a)/56);
      for (let j=0; j<2; j++) {
        const along = 2*j-5, depth = 3+2*skew, span = 4+5*((skew+j*.47)%1);
        const hair = bowed([[a+tx*along-ty*depth,b+ty*along+tx*depth],
          [span*tx,span*ty], -8-7*rise+2*j, density*.72], 8);
        curls.push({ ...hair, width:.60+.23*rise, swing:0, tone:.71+.43*skew });
      }
    }
  }
  return curls;
}
// The fitted layers already carry [x, y, depth, weight]. The loose
// strands were fitted to every seventh vertex of the assembled head,
// starting four vertices into its hair and continuing across layers.
// The short crop was fitted from the start of each layer independently.
function paintedHair(person) {
  const samples = [], loose = hasLooseHair(person);
  let next = 4;
  for (const { vertices } of faces[person].model.geometry(false).layers) {
    if (!loose) next = 0;
    for (; next < vertices.length/4; next += 7) {
      const i = 4*next;
      samples.push(vertices[i], vertices[i+1], vertices[i+2]);
    }
    next -= vertices.length/4;
  }
  return samples;
}

function rootDepth(samples, x, y) {
  let nearest = Infinity, depth = 0;
  for (let i = 0; i < samples.length; i += 3) {
    const distance = (samples[i]-x)**2 + (samples[i+1]-y)**2;
    if (distance < nearest) { nearest = distance; depth = samples[i+2]; }
  }
  return depth;
}

/** Everything that is drawn over the painted hair of PERSON, at the depth of the painted hair next to it. */
export function hairsOf(person) {
  const samples = paintedHair(person);
  const hairs = person === 'pilot' ? croppedCurls() : [
    ...person === 'captain' ? templeLock : [],
    ...loose[person].map(one => bowed(one, 14)),
    ...person === 'engineer' ? marasCurls() : alongOutline[person].map(([x, y, dx, dy, bow, strong]) => bowed([[x, y], [dx, dy], bow, strong], 6)),
  ];
  for (const { points:all } of hairs) {
    const depth = rootDepth(samples, all[0][0], all[0][1]);
    for (const point of all) point[2] += depth;
  }
  return hairs;
}
