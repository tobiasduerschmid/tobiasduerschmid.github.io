import { one, plateIn } from './one-plate.mjs';
import { net, standing } from './star-net.mjs';

// Low over the net of star-net.mjs: its coordinates there, for the flights and for the girders near us. X goes to the right, Y up, away from the star, and Z ahead, in lengths of which the ball
// has 1/ONE in its radius. The sky of the clip is laid along the same axes.

/** Where the top of the ball lies, the place where nothing of the net is bent: x and z. */
export const anchor = [-1.2, 13.4];
const [, up] = standing, { right, ahead } = plateIn({ heading:1.05, longitude:.12, latitude:.09 });
export { one };
export const axes = { right, up, ahead };
const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => scaled(v, 1/Math.hypot(...v));
/** The flight outside goes over the net at an angle: so far its ahead lies to the right of the Z that is told here. Then a hub and a girder lie under it as in the best of the first pictures. */
export const heading = 26*Math.PI/180;
const [aside, forth] = [Math.sin(heading), Math.cos(heading)];
/** A direction of that flight, and a place of it, in these coordinates. The top of the ball stays where it is. */
export const wayOnNet = ([x, y, z]) => [x*forth+z*aside, y, z*forth-x*aside];
export const placeOnNet = ([x, y, z]) => plus([anchor[0], y, anchor[1]], wayOnNet([x-anchor[0], 0, z-anchor[1]]));
export const wayInNet = ([x, y, z]) => plus(plus(scaled(right, x), up, y), ahead, z);
/** A place counted from the star, in radii of the ball. */
export const placeInNet = ([x, y, z]) => plus(up, wayInNet([x-anchor[0], y, z-anchor[1]]), one);
/** The other way round. */
export const placeLow = p => { const v = plus(p, up, -1); return [dot(v, right)/one+anchor[0], dot(v, up)/one, dot(v, ahead)/one+anchor[1]]; };
/** A direction in the ball, as one of these coordinates. */
export const wayLow = v => [dot(v, right), dot(v, up), dot(v, ahead)];
export const star = placeLow([0, 0, 0]);

// The corners of the face around the top, and a place of the ball by its numbers in the net, found step by step: the shader goes the other way.
const face = (() => {
  // As in star-net.mjs: its middle is up, and its first corner lies to the right, and the side beyond it runs ahead.
  const [e, u, a] = standing, long = Math.acos(1/Math.sqrt(5)), away = Math.acos(Math.sqrt((1+2*Math.cos(long))/3)), at = turn => unit(plus(scaled(u, Math.cos(away)), plus(scaled(a, Math.cos(turn)), e, Math.sin(turn)), Math.sin(away)));
  const corners = [at(Math.PI/2), at(7*Math.PI/6), at(-Math.PI/6)];
  return corners.map((_, i) => unit(cross(corners[(i+1)%3], corners[(i+2)%3])));
})().map((side, _, all) => dot(all[0], standing[1]) > 0 ? side : scaled(side, -1));
const numbersAt = p => { const h = face.map(side => Math.asin(dot(side, p))), all = h[0]+h[1]+h[2]; return h.map(v => v/all*net.divided); };
function placeOf(q) {
  const [e, u, a] = standing, lies = ([x, z]) => { const far = Math.hypot(x, z); return far < 1e-12 ? u : plus(scaled(u, Math.cos(far)), plus(scaled(e, x/far), a, z/far), Math.sin(far)); };
  let at = [0, 0];
  for (let i=0; i<12; i++) {
    const now = numbersAt(lies(at)), tiny = 1e-5, [dx, dz] = [[tiny, 0], [0, tiny]].map(([x, z]) => numbersAt(lies([at[0]+x, at[1]+z])).map((v, k) => (v-now[k])/tiny)), miss = [q[0]-now[0], q[1]-now[1]], det = dx[0]*dz[1]-dz[0]*dx[1];
    at = [at[0]+(miss[0]*dz[1]-dz[0]*miss[1])/det, at[1]+(dx[0]*miss[1]-miss[0]*dx[1])/det];
  }
  return at;
}
/** A node of the net around the top as x and z, laid out flat: J counts the lines across the way to the side, I along them. */
export const nodeAt = (i, j) => { const [x, z] = placeOf([18+j, 19-i-j, 18+i]), v = plus(scaled(standing[0], x), standing[2], z); return [dot(v, right)/one+anchor[0], dot(v, ahead)/one+anchor[1]]; };
const reach = 13;
/** For each line J the first and the last I. */
export const rowsOfNodes = Array.from({ length:2*reach+1 }, (_, n) => { const j = n-reach; return { j, from:Math.max(-reach, -reach-j), to:Math.min(reach, reach-j) }; });

/** A corner of the net by its first two numbers, in its real place on the ball, as X, Y and Z. */
export const cornerAt = (first, second) => { const [x, z] = placeOf([first, second, net.divided-first-second]), far = Math.hypot(x, z), [e, u, a] = standing; return placeLow(plus(scaled(u, Math.cos(far)), plus(scaled(e, x/far), a, z/far), Math.sin(far))); };
