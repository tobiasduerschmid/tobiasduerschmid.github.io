// The shell around the star as a structure that one can fly along: the same rows,
// columns and turns as in `shell()` of planet.mjs. Lengths are in radii of the shell,
// with the star in the middle. Every row line of the far view is a chain of straight
// trusses from node to node. From each of them two vanes hang towards the star, like the
// two sides of a roof. Shut, the sides spread and hide the star. Open, they hang steeply.

const rows = 5, columns = 10/Math.PI; // tiles in a radian, as in planet.mjs
const lastLine = 6, around = 20;
/** The radius of the star: 80 of the 158 that the shell has in the far view. */
export const starSize = 80/158;

const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const scaled = (a, k) => a.map(v => v*k);
const unit = a => scaled(a, 1/Math.hypot(...a));
const odd = n => ((n%2)+2)%2;
const chance = (a, b) => { const x = Math.sin(a*127.1+b*311.7)*43758.5453; return x-Math.floor(x); };

// The way of the camera leads over the middle of the shell, where the rows are widest.
// HEADING turns the grid under it, so that the trusses cross the picture aslant.
function standing(heading, longitude, latitude) {
  const c = Math.cos(heading), s = Math.sin(heading);
  return ([lon, lat]) => {
    const a = lon-longitude, flat = [Math.sin(a)*Math.cos(lat), Math.sin(lat), Math.cos(a)*Math.cos(lat)];
    // Tip the middle of the grid up to the top of the world.
    const ahead = Math.cos(latitude)*flat[1]-Math.sin(latitude)*flat[2], high = Math.sin(latitude)*flat[1]+Math.cos(latitude)*flat[2];
    return [c*flat[0]+s*ahead, high, c*ahead-s*flat[0]];
  };
}

/**
 * All parts, each as { origin, along, side, out, seed, turn, middle }: a frame whose three
 * axes span a vane or a truss. TURN is the angle of an open vane from the way to the star.
 */
export function shellParts({ heading, longitude, latitude }) {
  const place = standing(heading, longitude, latitude);
  const node = (line, column) => place([(column-.5*odd(line))/columns, line/rows]);
  const vanes = [], ridges = [], struts = [], hubs = [];
  const beam = (a, b, seed) => {
    const middle = scaled(plus(a, b), .5), along = plus(b, a, -1), out = unit(middle);
    return { origin:a, along, side:unit(cross(out, along)), out, seed, middle };
  };
  for (let line=-lastLine; line<=lastLine; line++) for (let column=0; column<around; column++) {
    const a = node(line, column), b = node(line, column+1), seed = chance(line, column);
    hubs.push({ origin:a, along:unit(plus(b, a, -1)), side:unit(cross(a, plus(b, a, -1))), out:a, seed, middle:a });
    const ridge = beam(a, b, seed);
    ridges.push(ridge);
    for (const way of [1,-1]) {
      const row = way > 0 ? line : line-1;
      if (row < -lastLine || row >= lastLine) continue;
      // The node of the next line that a flat vane would touch.
      const across = node(line+way, column+(odd(line) ? 0 : 1));
      const reach = plus(across, ridge.middle, -1), length = Math.hypot(...plus(reach, ridge.out, -dot(reach, ridge.out)));
      const index = Math.floor((column-.5*odd(line)+.5)+.5*odd(row));
      const series = Math.cos(index*1.884956+row*1.43);
      const side = unit(plus(reach, ridge.out, -dot(reach, ridge.out)));
      vanes.push({ origin:ridge.middle, along:scaled(ridge.along, dot(cross(ridge.along, side), ridge.out) > 0 ? 1 : -1), side:scaled(side, length), out:ridge.out,
        seed:chance(index+.3, row+.7), turn:.37+.055*series, middle:ridge.middle, name:[line, column, way].join() });
    }
    if (line < lastLine) for (const next of [0, 1]) {
      const c = node(line+1, column+next-(odd(line) ? 1 : 0));
      struts.push(beam(a, c, chance(line+.5, column+.37*next)));
    }
  }
  // The rows end before the poles. A ring goes around each opening.
  const right = place([Math.PI/2, 0]), front = place([0, 0]), pole = place([0, Math.PI/2]);
  const collars = [1,-1].map(way => ({ origin:scaled(pole, way*.936), along:right, side:scaled(front, -way), out:scaled(pole, way), seed:.5, middle:scaled(pole, way) }));
  return { vanes, ridges, struts, hubs, collars };
}

/** How far a truss reaches to each side of its middle. The far view draws it as wide. */
export const girth = .0042;

// Shapes. A corner has a point AT, which the length of its part stretches, an OFFSET from
// it, which keeps its size, a normal and a material.
export const materials = { cells:1, back:2, frame:3, rail:3.25, steel:4, pipe:5, rim:6 };

/** Collects corners: ten numbers each, and three corners a triangle. */
export function mesh() {
  const corners = [];
  const put = (at, offset, normal, material) => corners.push(...at, ...offset, ...normal, material);
  function quad(points, normal, material) {
    for (const i of [0,1,2,0,2,3]) put(points[i][0], points[i][1], normal, material);
  }
  /** A bar from FROM to TO, both [at, offset], WIDE along `across` and THICK along `up` in half lengths. */
  function bar(from, to, across, up, wide, thick, material, { steps = 1, caps = false, below = true } = {}) {
    const mix = (k, i) => from[i].map((v, j) => v+(to[i][j]-v)*k);
    const edge = (k, x, y) => [mix(k, 0), mix(k, 1).map((v, j) => v+x*wide*across[j]+y*thick*up[j])];
    for (let i=0; i<steps; i++) {
      const a = i/steps, b = (i+1)/steps;
      quad([edge(a,-1,1), edge(b,-1,1), edge(b,1,1), edge(a,1,1)], up, material);
      if (below) quad([edge(a,1,-1), edge(b,1,-1), edge(b,-1,-1), edge(a,-1,-1)], scaled(up, -1), material);
      quad([edge(a,1,1), edge(b,1,1), edge(b,1,-1), edge(a,1,-1)], across, material);
      quad([edge(a,-1,-1), edge(b,-1,-1), edge(b,-1,1), edge(a,-1,1)], scaled(across, -1), material);
    }
    if (!caps) return;
    const way = unit(cross(across, up));
    quad([edge(0,-1,-1), edge(0,-1,1), edge(0,1,1), edge(0,1,-1)], scaled(way, -1), material);
    quad([edge(1,-1,-1), edge(1,-1,1), edge(1,1,1), edge(1,1,-1)], way, material);
  }
  /** A round bar. A second radius makes it a cone. */
  function tube(from, to, across, up, radius, material, { sides = 10, caps = false, end = radius } = {}) {
    for (let i=0; i<sides; i++) {
      const [a, b] = [i, i+1].map(k => { const u = 2*Math.PI*k/sides; return [Math.cos(u), Math.sin(u)]; });
      const n = [a, b].map(([x, y]) => plus(scaled(across, x), up, y));
      const p = [[from, a, radius], [to, a, end], [to, b, end], [from, b, radius]].map(([[at, offset], [x, y], r]) =>
        [at, plus(plus(offset, across, x*r), up, y*r)]);
      for (const k of [0,1,2,0,2,3]) put(p[k][0], p[k][1], n[k < 2 ? 0 : 1], material);
      if (caps) for (const [end, r, way] of [[to, p, 1]]) {
        const normal = scaled(unit(cross(across, up)), way);
        put(end[0], end[1], normal, material);
        put(r[1][0], r[1][1], normal, material);
        put(r[2][0], r[2][1], normal, material);
      }
    }
  }
  /** A ram at X of a vane and BESIDE that, from FROM to TO of its way between the pylon and the vane. A third coordinate of 1 marks it. */
  function ramBar(x, beside, from, to, radius, material, sides) {
    const ring = [...Array(sides+1).keys()].map(k => { const u = 2*Math.PI*k/sides; return [Math.cos(u), Math.sin(u), 0]; });
    for (let i=0; i<sides; i++) {
      const p = [[from, ring[i]], [to, ring[i]], [to, ring[i+1]], [from, ring[i+1]]];
      for (const k of [0,1,2,0,2,3]) put([x,p[k][0],1], plus([beside,0,0], p[k][1], radius), p[k][1], material);
    }
  }
  return { quad, bar, tube, ramBar, done:() => new Float32Array(corners) };
}
