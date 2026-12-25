// Frames, as nine numbers: where its axes x, y and z point, one after the other.

/** Takes V, given in the frame M, out of it. */
export const outOf = (m, v) => [0, 1, 2].map(i => m[i]*v[0]+m[3+i]*v[1]+m[6+i]*v[2]);
/** The other way: V as the frame M sees it. */
export const into = (m, v) => [0, 3, 6].map(i => m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
/** The frame INNER, given in the frame OUTER, as it is outside of both. */
export const within = (outer, inner) => [0, 3, 6].flatMap(axis => outOf(outer, inner.slice(axis, axis+3)));
/** The frame that undoes M. */
export const undone = m => [0, 1, 2].flatMap(i => [m[i], m[3+i], m[6+i]]);

/** The frame that has gone SHARE of the way from A to B, in one turn about one axis. */
export function between(a, b, share) {
  if (share <= 0) return a;
  if (share >= 1) return b;
  const turn = within(b, undone(a)), angle = Math.acos(Math.max(-1, Math.min(1, (turn[0]+turn[4]+turn[8]-1)/2)));
  if (angle < 1e-6) return b;
  const [x, y, z] = [turn[5]-turn[7], turn[6]-turn[2], turn[1]-turn[3]].map(v => v/(2*Math.sin(angle)));
  const c = Math.cos(share*angle), s = Math.sin(share*angle), k = 1-c;
  return within([c+k*x*x, k*x*y+s*z, k*x*z-s*y, k*x*y-s*z, c+k*y*y, k*y*z+s*x, k*x*z+s*y, k*y*z-s*x, c+k*z*z], a);
}
