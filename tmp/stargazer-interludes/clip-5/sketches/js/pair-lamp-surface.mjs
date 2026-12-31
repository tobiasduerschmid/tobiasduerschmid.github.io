// How large a light can sit on the resting body, including its coarser meshes.
// Share the projection across all the swimmers that use the same geometry.
import * as T from '/three/three.module.js';

const { floor, min, max, cos, sin } = Math;
const cell = .02;
const at = value => floor(value / cell);
const key = (x, z) => x*4096 + z;  // The entire body spans fewer than 256 cells.

// Orient projected faces consistently. Opposite edges between neighbours
// cancel. The remaining edges bound the outline, holes and overlapping folds.
// Keep all cells along those edges on the exact triangle test.
function outline(position) {
  const edges = new Map(), size = position.count;
  function edge(a, b) {
    const id = min(a, b)*size + max(a, b);
    const balance = (edges.get(id) ?? 0) + (a < b ? 1 : -1);
    if (balance) edges.set(id, balance);
    else edges.delete(id);
  }
  function triangle(a, b, c) {
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  function boundaryCells() {
    const cells = new Set();
    for (const id of edges.keys()) {
      const a = floor(id/size), b = id%size;
      const x = at(position.getX(a)), u = at(position.getX(b));
      const z = at(position.getZ(a)), v = at(position.getZ(b));
      for (let i = min(x, u); i <= max(x, u); i++)
        for (let j = min(z, v); j <= max(z, v); j++) cells.add(key(i, j));
    }
    return cells;
  }
  return { triangle, boundaryCells };
}

// The uppermost surface wins where two folds overlap. For a painted glow
// we need only know if any triangle covers the point.
function intersection(triangles, x, z, flat, tolerance = 1e-4) {
  if (!triangles) return;
  let high;
  for (const t of triangles) {
    const dx = x - t.x, dz = z - t.z;
    const v = (dx*t.cz - t.cx*dz)/t.area;
    if (v < -tolerance) continue;
    const w = (t.bx*dz - dx*t.bz)/t.area;
    if (w < -tolerance || v + w > 1 + tolerance) continue;
    if (flat) return 0;
    const y = t.y + v*t.by + w*t.cy;
    if (high === undefined || y > high) high = y;
  }
  return high;
}

function projection({ attributes:{ position:p, normal:n }, index:{ array:index } }) {
  const rim = outline(p), cells = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t+1], c = index[t+2];
    if (n.getY(a) + n.getY(b) + n.getY(c) <= 0) continue;
    const x = p.getX(a), z = p.getZ(a), y = p.getY(a);
    const bx = p.getX(b) - x, bz = p.getZ(b) - z, cx = p.getX(c) - x, cz = p.getZ(c) - z;
    const area = bx*cz - cx*bz;
    if (!area) continue;
    if (area > 0) rim.triangle(a, b, c);
    else rim.triangle(a, c, b);
    const tri = { x, z, y, bx, bz, cx, cz, area, by:p.getY(b) - y, cy:p.getY(c) - y };
    const x0 = at(min(x, p.getX(b), p.getX(c))), x1 = at(max(x, p.getX(b), p.getX(c)));
    const z0 = at(min(z, p.getZ(b), p.getZ(c))), z1 = at(max(z, p.getZ(b), p.getZ(c)));
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const id = key(i, j), bucket = cells.get(id);
      if (bucket) bucket.push(tri);
      else cells.set(id, [tri]);
    }
  }

  // Away from the rim, coverage is constant throughout a cell. Establish
  // that coverage at its centre without a tolerance that could fill a hole.
  const edge = rim.boundaryCells(), filled = new Set();
  for (const [id, triangles] of cells) {
    if (edge.has(id)) continue;
    const i = Math.round(id/4096), j = id - i*4096;
    if (intersection(triangles, (i+.5)*cell, (j+.5)*cell, true, 0) !== undefined) filled.add(id);
  }
  function height(x, z, flat) {
    const id = key(at(x), at(z));
    if (flat && filled.has(id)) return 0;
    return intersection(cells.get(id), x, z, flat);
  }
  function covers(x, z, radius) {
    for (let i = at(x - radius); i <= at(x + radius); i++)
      for (let j = at(z - radius); j <= at(z + radius); j++) if (!filled.has(key(i, j))) return false;
    return true;
  }
  return { height, covers };
}

const skins = new WeakMap();
function surface(shape) {
  if (!skins.has(shape)) skins.set(shape, projection(shape));
  return skins.get(shape);
}

const least = .0007, most = .064, steps = 28;
const radii = Array.from({ length:steps + 1 }, (_, i) => least*(most/least)**(i/steps));
const inward = (least/most)**(1/steps);
const spokes = Array.from({ length:12 }, (_, i) => [cos(i*Math.PI/6), sin(i*Math.PI/6)]);

/** The head is rounded and has no exposed edge. Well inside the back a
 * shallow fold is fine. At the wing rim a raised cup must follow the slope. */
export function cupRadius({ x, z, out }, bodies) {
  if (z < -.64) return most;
  if (out) {
    const inside = cupRadius({ x, z }, bodies);
    if (inside > .025) return inside;
  }
  const u = out && new T.Vector3(1, 0, 0).addScaledVector(out, -out.x).normalize();
  const v = out && u.clone().cross(out);
  let wide = most;
  for (const shape of bodies) {
    const { height, covers } = surface(shape);
    if (!out && covers(x, z, wide)) continue;
    const y = height(x, z, !out);
    if (y === undefined) return 0;
    for (const [c, s] of spokes) {
      const dx = out ? c*u.x + s*v.x : c, dz = out ? c*u.z + s*v.z : s, dy = out ? c*u.y + s*v.y : 0;
      for (let i = 0; i < radii.length; i++) {
        const r = radii[i];
        if (r > wide) break;
        const h = height(x + r*dx, z + r*dz, !out);
        if (h !== undefined) {
          if (!out) continue;
          const limit = .16*r + .0013;
          if ((y + r*dy - h)*out.y <= limit) continue;
          // The skin can return on the far side of a shallow groove.
          const next = r + .004, ahead = height(x + next*dx, z + next*dz, false);
          if (ahead !== undefined && (y + next*dy - ahead)*out.y <= limit) continue;
        }
        if (!i) return 0;
        wide = r*inward;
        break;
      }
    }
  }
  return wide;
}
