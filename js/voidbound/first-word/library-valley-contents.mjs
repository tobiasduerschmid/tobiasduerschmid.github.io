import { city, field, inRow, isGate, isRead } from './library-valley-places.mjs';
import { pictures } from './library-valley-pictures.mjs';
import { onlyInHall, sceneCount, sceneKinds } from './library-valley-scenes.mjs';

// What every monolith shows on both of its faces. No row shows what the rows around it show, and no monolith what its neighbours do. In every second row each monolith has a picture of its own,
// in the others one scene goes over all of them.

/** What stands on a face, as a number for the shader: a layer of the scenes from 0 on, -1 for nothing but a page of small pictures, below that a picture, and `bare` if a builder fills the whole face, see library-valley-builders.mjs. */
export const nothing = -1, bare = -99, asPicture = name => -2-pictures[name].layer;
/** Pictures that stand alone on a monolith. Those on which the story hangs are not among them: nobody shall find a solution here before the crew does. */
const alone = ['big', 'little', 'big and little', 'five', 'two little', 'water', 'big under water', 'ringed world', 'little in the egg', 'five monoliths', 'worlds around light',
  'smallest parts', 'three joined', 'six joined', 'chain', 'wave', 'triangle', 'spiral', 'lens', 'wheels', 'hanging', 'colours', 'grows'];
// The landscapes of the five rows in the hall stand nowhere else.
const scenes = Array.from({ length:sceneCount }, (_, layer) => layer).filter(layer => !onlyInHall.has(sceneKinds[layer]));

const chance = (a, b, salt) => { const x = Math.sin(a*91.7+b*233.1+salt*57.3)*27183.6142; return x-Math.floor(x); };
const blockOf = (n, k) => Math.floor(n/field.many[k]), placeOf = j => ((j%inRow)+inRow)%inRow;
/** The one of ALL that stands least near to itself. NEAR lists what has been given to others around, with how much it disturbs. */
function leastNear(all, near, wins) {
  const disturbs = new Map(all.map((one, n) => [one, .5*wins(n)]));
  for (const [one, much] of near) if (disturbs.has(one)) disturbs.set(one, disturbs.get(one)+much);
  return all.reduce((best, one) => disturbs.get(one) < disturbs.get(best) ? one : best);
}

/** Rows that somebody sees from near. They are told by their row and block, and their front is given from left to right, as one sees it. */
const chosen = new Map(), chosenBehind = new Map();
const choose = (row, block, front) => chosen.set(`${row},${block}`, front.map(asPicture));
// The row at whose feet the first flight ends. The gold runs down the chain first. Then we glide past an atom, a molecule and gears while Sophia speaks of physics, chemistry and engineering, and behind them the shell is built
// around the star, step by step.
choose(-9, -1, ['lens', 'spiral', 'hanging', 'chain', 'triangle', 'smallest parts', 'six joined', 'wheels', 'shell 1', 'shell 3', 'shell 4', 'shell 5']);
/** The same for the back of a row, which one sees from the other side. */
const chooseBehind = (row, block, behind) => chosenBehind.set(`${row},${block}`, behind.map(asPicture));
// The wall along which the pods sink. On it stand things that one recognizes when one looks down along it, too.
choose(-5, 1, ['grows', 'spiral', 'lens', 'colours', 'triangle', 'shell 4', 'six joined', 'smallest parts', 'worlds around light', 'wheels', 'chain', 'ringed world']);
// The wall across from it lies in the shade. Every stone of it shows something else.
chooseBehind(-4, 1, ['spiral', 'grows', 'hanging', 'five monoliths', 'lens', 'three joined', 'wave', 'worlds around light', 'triangle', 'colours', 'water', 'light']);

function giveOut(side) {
  const given = new Map(), rows = [...new Set(city.map(({ i, j }) => `${i},${blockOf(j, 1)}`))].map(name => name.split(',').map(Number)).sort((a, b) => a[0]-b[0] || a[1]-b[1]);
  const inRows = new Map(), at = (i, j) => given.get(`${i},${j}`)?.[0];
  for (const [i, block] of rows) {
    const goesOver = ((i+block+side)%2+2)%2 === 0;
    if (goesOver) {
      const near = [...inRows].flatMap(([name, layer]) => { const [a, b] = name.split(',').map(Number), far = Math.hypot(i-a, 5*(block-b)); return far > 14 ? [] : [[layer, 9/(1+far)], ...scenes.filter(one => one !== layer && sceneKinds[one] === sceneKinds[layer]).map(one => [one, 4/(1+far)])]; });
      const layer = leastNear(scenes, near, n => chance(i, block, n+side*40)), shift = Math.floor(inRow*chance(i, block, 77+side));
      inRows.set(`${i},${block}`, layer);
      for (let place = 0; place < inRow; place++) given.set(`${i},${block*inRow+place}`, [layer, shift]);
    } else for (let place = 0; place < inRow; place++) {
      const j = block*inRow+place, near = [];
      for (let k = Math.max(0, place-6); k < place; k++) near.push([at(i, block*inRow+k), 8/(place-k)]);
      for (const back of [2, 4]) for (const k of [-2, -1, 0, 1, 2]) near.push([at(i-back, j+k), 5/(back/2+Math.abs(k))]);
      for (const k of [-1, 0, 1]) near.push([at(i-1, j+k), 5]);
      given.set(`${i},${j}`, [leastNear(alone.map(asPicture), near.filter(([one]) => one !== undefined), n => chance(i, j, n+side*40)), 0]);
    }
  }
  return given;
}
/** For each monolith of the city: what its front shows, by how many monoliths a scene is shifted there, and the same for its back. */
export const contents = (() => {
  const [front, back] = [0, 1].map(giveOut);
  return city.map(one => {
    const { i, j } = one;
    if (isRead(one)) return [nothing, 0, nothing, 0];
    const row = chosen.get(`${i},${blockOf(j, 1)}`), behind = chosenBehind.get(`${i},${blockOf(j, 1)}`), here = `${i},${j}`;
    return [...isGate({ i, j }) ? [bare, 0] : row ? [row[inRow-1-placeOf(j)], 0] : front.get(here), ...behind ? [behind[placeOf(j)], 0] : back.get(here)];
  });
})();
