import { shellParts } from './shell-grid.mjs';
import { covered } from './shell-parts.mjs';

// The one plate of the shell that we come close to, and its own coordinates. Over it lengths are heights of the camera as it glides behind the probe:
// X goes to the right, Y up, away from the star, and Z ahead, to the girder from which the plate hangs and out through the shell.
//
// Its net is that of all plates, only seen from nearer: every beam of theirs is here, and one finer one between two of them.

export const name = '2,19,-1';
/** So many beams lie along its hinge. */
export const divisions = 16;
const vane = shellParts({ heading:0, longitude:0, latitude:0 }).vanes.find(part => part.name === name), long = v => Math.hypot(...v);
/** A small triangle of the net: its base, and how high it is over it. It has the shape of the plate itself. */
export const base = 3.5, rise = base*long(vane.side)/long(vane.along);
/** How long one of these lengths is in radii of the shell. */
export const one = long(vane.along)/divisions/base;

// One family of beams runs towards the probe, whose place on the horizon is this far to the right. The hinge and all beams beside it lie across.
export const toProbe = Math.atan(8.2/40);
const across = toProbe+Math.atan(rise/(base/2)), alongHinge = [Math.sin(across), Math.cos(across)], outwards = [-Math.cos(across), Math.sin(across)];
// The middle of the plate, where the heaviest beams of all three families meet: before us, a little to the left.
const middle = [-.13, 12.57], half = divisions/2, high = divisions*rise;
/** A node of the net. The beams along the hinge are the whole numbers J, which grow towards it, those that run to the probe I, and the third ones the sums of both. */
export const nodeAt = (i, j) => { const along = (i+j/2)*base, out = j*rise; return [0, 1].map(k => middle[k]+along*alongHinge[k]+out*outwards[k]); };
/** All nodes, the outer ones on the edges of the plate: for each J from the tip to the hinge its first and its last I. */
export const rowsOfNodes = Array.from({ length:divisions+1 }, (_, n) => { const j = n-half; return { j, from:-half/2-j, to:half/2 }; });
/** A place of the plate: how far from the middle along the hinge, in widths of the plate, and how far down from the hinge to its tip. */
export const countedAt = ([x, z]) => { const p = [x-middle[0], z-middle[1]], dot = v => p[0]*v[0]+p[1]*v[1]; return [dot(alongHinge)/(divisions*base), .5-dot(outwards)/high]; };
/** The place on the plate so far ALONG the hinge from its middle, to the right, and so far DOWN from the hinge, 1 for the tip. The other way round than `countedAt`. */
export const onPlate = (along, down) => [0, 1].map(k => middle[k]+along*alongHinge[k]+(.5-down)*high*outwards[k]);
/** Cuts a polygon along the edge of the film, which ends in the middle of the girder around the plate. */
export function cutToFilm(points) {
  const [top, tip] = covered, sides = [(x, down) => down-top, (x, down) => tip-down, (x, down) => .5*(1-down)-.017-x, (x, down) => .5*(1-down)-.017+x];
  for (const side of sides) {
    const kept = [];
    points.forEach((a, n) => {
      const b = points[(n+1)%points.length], far = [a, b].map(p => side(...countedAt(p)));
      if (far[0] >= 0) kept.push(a);
      if (far[0]*far[1] < 0) { const k = far[0]/(far[0]-far[1]); kept.push(a.map((v, i) => v+k*(b[i]-v))); }
    });
    points = kept;
    if (!points.length) break;
  }
  return points;
}

const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
/** How far the outer side of the film lies over the middle of the plate. */
const thin = .0005;
/** Which way right and ahead are, if one knows which way lies along the hinge to its right, and which way out from its tip to the hinge. */
export const axesFrom = (beside, out) => ({ right:plus(scaled(beside, alongHinge[0]), out, outwards[0]), ahead:plus(scaled(beside, alongHinge[1]), out, outwards[1]) });
/** The plate in the shell, which lies as GRID says: its RIGHT, UP and AHEAD there, and how places and directions of the one become those of the other. */
export function plateIn(grid) {
  const part = shellParts(grid).vanes.find(found => found.name === name), b = scaled(part.side, 1/long(part.side)), s = Math.sin(part.turn), c = Math.cos(part.turn);
  // To its right along the hinge, away from the star, and from its tip to the hinge.
  const beside = scaled(part.along, 1/long(part.along)), up = plus(scaled(b, c), part.out, s), out = plus(scaled(part.out, c), b, -s);
  const { right, ahead } = axesFrom(beside, out);
  const heart = plus(plus(part.origin, out, -.5*long(part.side)), up, thin), origin = plus(plus(heart, right, -middle[0]*one), ahead, -middle[1]*one);
  return {
    name, right, up, ahead,
    placeInShell:([x, y, z]) => plus(plus(plus(origin, right, x*one), up, y*one), ahead, z*one), wayInShell:([x, y, z]) => plus(plus(scaled(right, x), up, y), ahead, z),
    placeOnPlate(p) { const v = plus(p, origin, -1); return [right, up, ahead].map(axis => dot(v, axis)/one); }, wayOnPlate:v => [right, up, ahead].map(axis => dot(v, axis)),
  };
}
