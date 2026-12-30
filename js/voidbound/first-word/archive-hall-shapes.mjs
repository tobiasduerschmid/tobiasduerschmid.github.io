// The forms of the hall as shapes for three.js. hall-forms.mjs describes them in plain numbers: tubes along lines of places, balls and pearls. Its z goes ahead and that of three comes towards us, so every place is mirrored here, once,
// before anything is built from it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const round = 2*Math.PI;
/** A place of hall-measures.mjs and hall-forms.mjs as three has it. */
export const inThree = ([x, y, z]) => [x, y, -z];

/** Collects corners and triangles of many pieces that become one shape. */
function heap() {
  const places = [], looks = [], order = [], thicks = [];
  return {
    /** THICK is the radius of the tube or ball it belongs to, see `neverThinner` in archive-hall-light.mjs. */
    corner(place, look, thick) { places.push(...place); looks.push(...look); if (thick) thicks.push(thick); return places.length/3-1; },
    triangle(...corners) { order.push(...corners); },
    shape() {
      const shape = new T.BufferGeometry();
      shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
      shape.setAttribute('normal', new T.Float32BufferAttribute(looks, 3));
      if (thicks.length) shape.setAttribute('thick', new T.Float32BufferAttribute(thicks, 1));
      shape.setIndex(places.length/3 > 65535 ? new T.Uint32BufferAttribute(order, 1) : new T.Uint16BufferAttribute(order, 1));
      shape.computeBoundingSphere();
      return shape;
    },
  };
}
const minus = (a, b) => a.map((v, i) => v-b[i]), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], unit = v => { const long = Math.hypot(...v) || 1; return v.map(x => x/long); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

/** How many sides a tube of this radius needs. Thin ones are never seen as more than a line. */
const sidesOf = (thick, coarse) => Math.max(3, Math.round((thick < .012 ? 4 : thick < .03 ? 6 : thick < .07 ? 9 : thick < .12 ? 14 : 20)*(coarse ? .5 : 1)));
function addTube(all, { path:places, thick:radii, closed }, coarse, every) {
  // Far away every second or fourth place of a line is enough, with its last one.
  const kept = every < 2 || places.length < 4*every ? places.map((_, i) => i) : places.map((_, i) => i).filter(i => i%every === 0 || !closed && i === places.length-1), thick = Array.isArray(radii) ? kept.map(i => radii[i]) : radii, line = kept.map(i => inThree(places[i])), many = line.length, radius = i => Array.isArray(thick) ? thick[i%many] : thick, sides = sidesOf(Array.isArray(thick) ? Math.max(...thick) : thick, coarse);
  const way = i => unit(minus(line[closed ? (i+1)%many : Math.min(many-1, i+1)], line[closed ? (i+many-1)%many : Math.max(0, i-1)]));
  // One side of the tube is carried along the line without turning about it.
  let along = way(0), up = unit(cross(along, Math.abs(along[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
  const rings = [], last = closed ? many : many-1;
  for (let i = 0; i <= last; i++) {
    along = way(i%many);
    up = unit(minus(up, along.map(v => v*dot(up, along))));
    const side = cross(along, up), place = line[i%many], r = radius(i);
    rings.push(Array.from({ length:sides+1 }, (_, k) => { const a = k/sides*round, look = up.map((v, c) => v*Math.cos(a)+side[c]*Math.sin(a)); return all.corner(place.map((v, c) => v+r*look[c]), look, r); }));
    if (i) for (let k = 0; k < sides; k++) { const [a, b] = rings.slice(-2); all.triangle(a[k], b[k+1], b[k], a[k], a[k+1], b[k+1]); }
  }
  if (closed) return;
  // The ends are closed with a flat dome.
  for (const [ring, i, turned] of [[rings[0], 0, -1], [rings.at(-1), last, 1]]) {
    const look = way(i).map(v => v*turned), tip = all.corner(line[i].map((v, c) => v+look[c]*radius(i)*.6), look, radius(i));
    for (let k = 0; k < sides; k++) turned > 0 ? all.triangle(tip, ring[k], ring[k+1]) : all.triangle(tip, ring[k+1], ring[k]);
  }
}
const balls = [0, 1, 2, 3].map(detail => { const ball = new T.IcosahedronGeometry(1, [1, 2, 4, 7][detail]), { array } = ball.getAttribute('position'); return Array.from({ length:array.length/3 }, (_, i) => [...array.slice(3*i, 3*i+3)]); });
function addBall(all, { at, size }) {
  const middle = inThree(at), corners = balls[size < .03 ? 0 : size < .08 ? 1 : size < .2 ? 2 : 3].map(look => all.corner(middle.map((v, c) => v+size*look[c]), unit(look), size));
  for (let i = 0; i < corners.length; i += 3) all.triangle(corners[i], corners[i+1], corners[i+2]);
}
/** Forms { tubes, balls } as two shapes, { bronze, pearl }, or nothing where there is none. COARSE is for whatever is only seen from far away, EVERY how many places of a line are kept, and LEAST the radius under which a tube is left out. */
export function shapesOf({ tubes = [], balls:round_ = [] }, { coarse = false, least = 0, every = 1 } = {}) {
  const bronze = heap(), pearl = heap(), pearls = round_.filter(ball => ball.pearl);
  for (const tube of tubes) if ((Array.isArray(tube.thick) ? Math.max(...tube.thick) : tube.thick) >= least) addTube(bronze, tube, coarse, every);
  for (const ball of round_) if (!ball.pearl && ball.size >= least) addBall(bronze, ball);
  for (const ball of pearls) addBall(pearl, ball);
  return { bronze:bronze.shape(), pearl:pearls.length ? pearl.shape() : undefined };
}
/** A net between ROWS of places of the hall, seen from the side on which TOWARDS lies. */
export function netsOf(nets, towards) {
  const all = heap();
  for (const rows of nets) {
    const net = rows.map(row => row.map(inThree)), way = (a, b) => minus(b, a);
    const corners = net.map((row, i) => row.map((place, j) => {
      const look = unit(cross(way(row[Math.max(0, j-1)], row[Math.min(row.length-1, j+1)]), way(net[Math.max(0, i-1)][j], net[Math.min(net.length-1, i+1)][j])));
      return all.corner(place, dot(look, minus(inThree(towards), place)) < 0 ? look.map(v => -v) : look);
    }));
    for (let i = 1; i < net.length; i++) for (let j = 1; j < net[i].length; j++) {
      const [a, b, c, d] = [corners[i-1][j-1], corners[i-1][j], corners[i][j], corners[i][j-1]], at = net[i-1][j-1], look = cross(minus(net[i-1][j], at), minus(net[i][j-1], at));
      dot(look, minus(inThree(towards), at)) > 0 ? all.triangle(a, b, c, a, c, d) : all.triangle(a, c, b, a, d, c);
    }
  }
  return all.shape();
}
