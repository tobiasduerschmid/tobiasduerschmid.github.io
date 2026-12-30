import { city as asBuilt, field } from '../library-telescope-places.mjs';
import { ground, stone } from '../crater-shape.mjs';

// The places of the library as clip 3 sees them, from inside. It is the library of clip 2. What the telescope could not show is that no two monoliths are alike: each has its own
// width and height and a top of its own, and stands a little to one side of its place in the grid. Kilometres and the frame of crater-shape.mjs: the middle of the crater's floor is 0,
// y is up.

export { field };
/** How many monoliths stand beside each other in a row of a block. A large picture goes over all of them. */
export const inRow = field.many[1];
const apart = field.apart[1];

/** Where row N of the grid lies, or with K = 1 place N of a row. */
const lineAt = (n, k) => n < 0 ? -lineAt(-1-n, k) : field.apart[k]*(n+.5)+field.avenue*(Math.floor(n/field.many[k])+.5);
/** The one place where nothing stands: from this row and place of the grid to that one. It is as wide as the reading wall behind it, so that nothing stands before the wall. */
const free = { from:[-7, 0], to:[-3, inRow-1] };
const isFree = ({ i, j }) => [i, j].every((n, k) => n >= free.from[k] && n <= free.to[k]);
/** Its middle, and half its size. */
export const emptyPart = [...[0, 1].map(k => (lineAt(free.from[k], k)+lineAt(free.to[k], k))/2), ...[0, 1].map(k => (free.to[k]-free.from[k]+1)*field.apart[k]/2)];

/**
 * The reading wall: the row behind the empty place. All that the crew reads is read here, and before it the pods land. Its monoliths are taller than the others, all of them are wide
 * enough for a framed picture, and they stand evenly, so that the eye can go along them like along a line of writing. TALL is given from the left, as one sees them from the empty place.
 */
export const wall = { row:-8, first:0, wide:stone.wide, tall:[1.49, 1.47, 1.53, 1.48, 1.54, 1.60, 1.50, 1.55, 1.66, 1.62, 1.72, 1.58] };
/** Whether somebody reads a monolith. */
export const isRead = ({ i, j }) => i === wall.row && j >= wall.first && j < wall.first+inRow;
/** How tall a monolith of the wall is, counted from the left: seen from the empty place, or with SIDE = -1 from behind. */
export const tallOf = (monolith, side = 1) => wall.tall[side > 0 ? monolith : inRow-1-monolith];
/** The middle of a monolith of the wall, in kilometres along it from the left, on either side. */
export const middleOf = monolith => apart*(monolith+.5);

/**
 * The last tower before the empty place, on the side that the light reaches. One of the builders is carved on it, whole, so it is as tall as those of the reading wall, and nothing of it has come off. Its NUMBER is not that
 * of its place: it has been chosen so that the stone is calm around both hands and hardly gets narrower towards the top.
 */
export const gate = { i:-5, j:12, number:42033, wide:.62, tall:1.55 };
/** Whether a monolith is that tower. */
export const isGate = ({ i, j }) => i === gate.i && j === gate.j;

const chance = (i, j, salt) => { const x = Math.sin(i*127.1+j*311.7+salt*74.7)*43758.5453; return x-Math.floor(x); };
/**
 * What makes a monolith different from its neighbours: how wide and tall it is, how far it stands beside its place, and its top. That leans (`tops`, along its width and its thickness),
 * and of some a corner has come off: `broken` says how much of the width is gone, on the left if it is less than 0, and how deep it goes, in kilometres.
 */
function uneven(one) {
  const { i, j } = one, tower = isGate(one), read = isRead(one) || tower, wide = tower ? gate.wide : read ? wall.wide : stone.wide*(.58+.78*chance(i, j, 11)), tall = tower ? gate.tall : read ? tallOf(j-wall.first, -1) : one.tall*(.84+.40*chance(i, j, 13));
  const tops = [.10, .16].map((most, k) => (read ? .35 : 1)*most*(chance(i, j, 19+k)-.5)*2), side = chance(i, j, 23) < .5 ? -1 : 1, came = chance(i, j, 29);
  // Most have lost little, a few a whole corner. On the reading wall nothing that is written has gone.
  const broken = read ? [side*(.05+.10*chance(i, j, 31)), .010+.030*chance(i, j, 37)] : came < .55 ? [side*(.04+.12*chance(i, j, 31)), .012+.045*chance(i, j, 37)] : came < .72 ? [side*(.14+.30*chance(i, j, 31)), .06+.16*chance(i, j, 37)] : [side*.05, .004];
  return { ...one, number:tower ? gate.number : one.number, wide, tall, tops, broken, aside:read ? 0 : .9*(chance(i, j, 17)-.5)*Math.max(0, .73-wide), lean:one.lean || (read ? 0 : (chance(i, j, 41)**3)*.022*side) };
}
/** Monoliths at the edge of the library, instead of those that would stand on the empty place. The grid goes on there. */
function atTheEdge(numbers) {
  const known = new Set(asBuilt.map(({ i, j }) => `${i},${j}`)), more = [];
  for (let i = -40; i < 40; i++) for (let j = -60; j < 60; j++) if (!known.has(`${i},${j}`) && !isFree({ i, j })) {
    const x = lineAt(i, 0), z = lineAt(j, 1);
    more.push({ i, j, x, z, y:ground(x, z), turn:0, lean:0, tall:stone.tall, far:Math.hypot(x, z) });
  }
  return more.sort((a, b) => a.far-b.far).slice(0, numbers.length).map((one, n) => ({ ...one, number:numbers[n] }));
}
/** All monoliths: { i, j } their place in the grid, { x, y, z } their foot, `number`, how they `turn` and `lean`, and what `uneven` adds. */
export const city = [...asBuilt.filter(one => !isFree(one)), ...atTheEdge(asBuilt.filter(isFree).map(({ number }) => number))].map(uneven);
/** So far from the middle stands the last one. */
export const reach = Math.max(...city.map(({ far }) => far));

const corner = city.find(({ i, j }) => i === wall.row && j === wall.first);
/** The face of the wall that the light reaches: how far to the right it stands in the crater, and how high its foot lies. */
export const face = { x:corner.x+stone.thick/2, foot:ground(corner.x, emptyPart[1]) };
const tower = city.find(isGate);
/** A place before the tower at the gate, as one sees it from its front, in metres: so far to the RIGHT of its middle, so far UP from its foot, and so far AWAY from the stone. */
export const onGate = (right, up, away) => [tower.x+stone.thick/2+.001*away, tower.y+.001*up, tower.z-.001*right];
/** The other side of it. */
export const back = { x:corner.x-stone.thick/2 };
/** A place on the wall as one sees it from the empty place: ALONG the row from left to right and UP from its foot. */
export const onWall = (along, up) => [face.x, face.foot+up, corner.z+(inRow-.5)*apart-along];
/** A place on the back of the wall as one sees it from behind, also from left to right. */
export const onBack = (along, up) => [back.x, face.foot+up, corner.z-.5*apart+along];
/** The carved sea goes on around the right end of the wall. Whoever follows its lines goes along the front up to END, over the narrow side, and then along the back, which begins BEHIND kilometres farther. */
const end = middleOf(inRow-1)+wall.wide/2;
export const aroundTheEnd = { end, behind:end+stone.thick-(middleOf(0)-wall.wide/2) };
