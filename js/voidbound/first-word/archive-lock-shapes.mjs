import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { there } from './archive-staging.mjs';
import { around, betweenAt, lock, ring, stemAt, wall } from './glass-lock-measures.mjs';

// Where the glass of the lock stands: the plates on its shelves, the panes between its stems, those in the petals of its floor and in its ceiling, and the dust that lies on the floor. Its bronze is in archive-lock-cast.mjs. The floor of the lock is 0 in here.

const spread = (many, of) => Array.from({ length:many }, (_, i) => of(i)), mix = (a, b, share) => a+(b-a)*share;
/** No two are alike: a number from -1 to 1 that belongs to a place. */
const own = (...which) => Math.sin(which.reduce((sum, v, i) => sum+v*(12.9898+31.17*i), 4.7))*.5+Math.sin(which.reduce((sum, v, i) => sum+v*(5.31+7.7*i), 1.3))*.5;
const boardAt = row => wall.first+row*wall.row;
/** So high over the floor is the ceiling. */
export const ceiling = boardAt(wall.rows)+.045;
/** All bays of the wall, first those that one sees from within. The others are left out while our camera stands where they would be, as on the set of a film. */
export const seen = [11, 0, 1, 2, 3, 4, 5, 6], bays = [...seen, 7, 8, 9, 10];

/** Where every plate stands: a number of its own and its matrix, for a box of the size 1. Its depth points out of the room. Here and there one leans, and here and there one is missing. */
export function plateStands() {
  const stands = bays.flatMap(n => spread(wall.rows, row => spread(wall.between, i => ({ n, row, i, number:i+wall.between*(row+wall.rows*n) })))).flat().filter(({ number }) => own(number, 11) < .84), ahead = new T.Vector3(0, 0, 1);
  return stands.map(({ n, row, i, number }) => {
    // The combs of the shelves are cut for them, see `bay` in tools/lock-door/parts.py, which counts from the other side.
    const angle = stemAt(n+1)-(i+.75)/(wall.between+.5)*(stemAt(1)-stemAt(0)), leans = own(number, 3) > .80 ? .055*own(number, 5) : .006*own(number, 7), tall = wall.tall*(1-.06*Math.max(0, own(number, 13))), out = there(around(1, angle, 0));
    const turn = new T.Quaternion().setFromUnitVectors(ahead, out).multiply(new T.Quaternion().setFromAxisAngle(ahead, leans)), at = out.multiplyScalar(lock.wide+.010+wall.deep/2).add(new T.Vector3(0, boardAt(row)+tall/2, 0));
    return { n, number, matrix:new T.Matrix4().compose(at, turn, new T.Vector3(wall.thick, tall, wall.deep)) };
  });
}

/** Lies on no petal. */
const fixed = { lies:[2, 0], way:[1, 0] };
/** Nets of corners { at, out, own, lies, way } as one shape. Each net is a list of rows. */
function woven(nets) {
  const lists = { position:[], normal:[], own:[], lies:[], way:[] }, order = [];
  for (const rows of nets) {
    const first = lists.position.length/3, wide = rows[0].length;
    for (const { at, out, own:where, lies, way } of rows.flat()) { lists.position.push(...at); lists.normal.push(...out); lists.own.push(...where); lists.lies.push(...lies); lists.way.push(...way); }
    for (let i = 1; i < rows.length; i++) for (let k = 1; k < wide; k++) { const a = first+i*wide+k, b = a-wide; order.push(a, a-1, b, b, a-1, b-1); }
  }
  const shape = new T.BufferGeometry();
  for (const [name, list] of Object.entries(lists)) shape.setAttribute(name, new T.Float32BufferAttribute(list, list.length/(lists.position.length/3)));
  return shape.setIndex(order);
}
const net = (rows, columns, of) => spread(rows+1, i => spread(columns+1, k => of(i/rows, k/columns)));

/** The panes of the wall: one behind each row of plates, bent as the wall is, and a low one under the first shelf. */
export const wallPanes = () => woven(bays.flatMap((n, i) => [[.050, wall.first-.022], ...spread(wall.rows, row => [boardAt(row)+.012, boardAt(row+1)-.022])].map(([low, high], row) => net(1, 6, (v, u) => {
  const out = there(around(1, stemAt(n)+(.03+.94*u)*(stemAt(1)-stemAt(0)), 0)), at = out.clone().multiplyScalar(1.5035);
  return { at:[at.x, mix(low, high, v), at.z], out:out.negate().toArray(), own:[2*u-1, 2*v-1, 7*i+row+1], ...fixed };
}))));
/** How far aside the glass of a petal reaches, so FAR from its hinge. */
const halfOf = far => Math.max(.002, Math.tan(Math.PI/lock.stems)*(ring.inner-far)-.020);
/** Two panes in each petal, beside the rib along its middle, a little under the floor. */
export const floorPanes = () => woven(spread(lock.stems, n => [-1, 1].map(side => net(8, 2, (v, u) => {
  const far = mix(.083, .975, v), aside = side*mix(.004, halfOf(far), u), angle = betweenAt(n);
  return { at:[0, -.010, 0], out:[0, 1, 0], own:[2*u-1, 2*v-1, 2*n+(side > 0 ? 1 : 0)+90], lies:[1-far/ring.inner, aside], way:[Math.cos(angle), Math.sin(angle)] };
}))).flat());
/** Those between the ribs of the ceiling. */
export const ceilingPanes = () => woven(spread(lock.stems, n => net(3, 5, (v, u) => {
  const { x, z } = there(around(mix(.815, 1.192, v), stemAt(n)+(.03+.94*u)*(stemAt(1)-stemAt(0)), 0));
  return { at:[x, ceiling+.030, z], out:[0, -1, 0], own:[2*u-1, 2*v-1, n+140], ...fixed };
})));
/** The dust on the floor, petal by petal. */
export const dustSheet = () => woven(spread(lock.stems, n => net(7, 2, (v, u) => {
  const far = mix(.002, 1.02, v), angle = betweenAt(n), aside = (2*u-1)*Math.tan(Math.PI/lock.stems)*(ring.inner-far);
  return { at:[0, .0012, 0], out:[0, 1, 0], own:[0, 0, n], lies:[1-far/ring.inner, aside], way:[Math.cos(angle), Math.sin(angle)] };
})));
