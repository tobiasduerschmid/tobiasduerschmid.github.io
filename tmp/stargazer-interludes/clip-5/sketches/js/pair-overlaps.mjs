// Finds parts of builders that cut through each other: an ear in a wing, a hand in a face, a sash in a neck. It runs the film's own vertex shader and reads back where every corner is,
// so it sees exactly what is drawn. It needs a browser; tools/overlaps.test.mjs opens lab/overlaps.html for it.
//
//   const read = reader();
//   read.within(one)          [{ parts:'ear in body', depth, at }, …] for one being, deepest first
//   read.between(one, two)    the same for two beings of createBuilder() or swimmer(): 'ear in body' is an ear of the first or the second in anything of the other
//
// Call swim() and face() first. DEPTH is in metres of the scene: how far the shorter end of a cut edge reaches through the other surface. Below .002 nobody sees it.
import * as T from '/three/three.module.js';

const PARTS = ['body', 'eye', 'ear', 'arm', 'worn'];
const WIDE = 512, CELL = .06;

function partsOf({ attributes:{ bones, held }, index, attributes }) {
  const kind = new Uint8Array(attributes.position.count);
  if (bones) for (let i = 0; i < kind.length; i++) {
    const code = bones.normalized ? Math.round(bones.getY(i)*255) : bones.getY(i), whole = held.getX(i) > .99 && bones.getX(i) < .002;
    kind[i] = whole && code >= 60 ? (code > 120 ? 2 : 1) : held.getX(i) > .5 && bones.getX(i) < .002 ? 0 : 3;
  } else kind.fill(4);
  return { kind, index:index ? index.array : Uint32Array.from({ length:kind.length }, (_, i) => i) };
}

/** Where the segment A–B goes through the triangle C, D, E, or undefined. */
function cut(P, a, Q, b, R, c, d, e) {
  const x = P[a], y = P[a + 1], z = P[a + 2], rx = Q[b] - x, ry = Q[b + 1] - y, rz = Q[b + 2] - z;
  const ux = R[d] - R[c], uy = R[d + 1] - R[c + 1], uz = R[d + 2] - R[c + 2], vx = R[e] - R[c], vy = R[e + 1] - R[c + 1], vz = R[e + 2] - R[c + 2];
  const hx = ry*vz - rz*vy, hy = rz*vx - rx*vz, hz = rx*vy - ry*vx, det = ux*hx + uy*hy + uz*hz;
  if (Math.abs(det) < 1e-14) return;
  const sx = x - R[c], sy = y - R[c + 1], sz = z - R[c + 2], k = (sx*hx + sy*hy + sz*hz)/det;
  if (k < 0 || k > 1) return;
  const qx = sy*uz - sz*uy, qy = sz*ux - sx*uz, qz = sx*uy - sy*ux, l = (rx*qx + ry*qy + rz*qz)/det;
  if (l < 0 || k + l > 1) return;
  const t = (vx*qx + vy*qy + vz*qz)/det;
  if (t <= 0 || t >= 1) return;
  // Along the normal of the triangle: the end that lies nearer to it says how deep this is.
  const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
  return { t, depth:Math.abs(rx*nx + ry*ny + rz*nz)/Math.hypot(nx, ny, nz)*Math.min(t, 1 - t), at:[x + t*rx, y + t*ry, z + t*rz] };
}

/** COARSE: a smaller body to read instead of the drawn one (shape.near1 of js/pair-builder.mjs), ten times as fast. */
export function reader({ coarse } = {}) {
  const renderer = new T.WebGLRenderer(), camera = new T.Camera(), known = new Map(), kinds = new WeakMap();
  const target = new T.WebGLRenderTarget(WIDE, 256, { type:T.FloatType, magFilter:T.NearestFilter, minFilter:T.NearestFilter, depthBuffer:false });
  const bodyOf = mesh => coarse && mesh.customDepthMaterial && mesh.geometry.attributes.bones ? coarse : mesh.geometry;
  /** The places of all corners of MESH in the world, moved as they are drawn. */
  function places(mesh) {
    const geometry = bodyOf(mesh), { position } = geometry.attributes, moves = mesh.customDepthMaterial ?? (mesh.material.userData.rides && mesh.material);
    mesh.updateWorldMatrix(true, false);
    if (!moves) {
      const out = new Float32Array(3*position.count), p = new T.Vector3();
      for (let i = 0; i < position.count; i++) p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(out, 3*i);
      return out;
    }
    if (!known.has(mesh)) {
      const material = new T.ShaderMaterial({ defines:{ ...mesh.material.defines }, depthTest:false,
        vertexShader:`out vec3 seen;\nvoid main() {\n#include <begin_vertex>\nseen = (modelMatrix*vec4(transformed, 1.)).xyz;\ngl_Position = vec4((vec2(gl_VertexID % ${WIDE}, gl_VertexID/${WIDE}) + .5)/vec2(${WIDE}., 256.)*2. - 1., 0., 1.); gl_PointSize = 1.;\n}`,
        fragmentShader:'in vec3 seen;\nvoid main() { gl_FragColor = vec4(seen, 1.); }' });
      material.onBeforeCompile = (shader, by) => moves.onBeforeCompile(shader, by);
      material.customProgramCacheKey = () => mesh.uuid;
      const points = new T.Points(geometry, material); points.frustumCulled = false; points.matrixAutoUpdate = false;
      const scene = new T.Scene(); scene.add(points); known.set(mesh, { scene, points });
    }
    const { scene, points } = known.get(mesh), high = Math.ceil(position.count/WIDE), pixels = new Float32Array(4*WIDE*high), out = new Float32Array(3*position.count);
    points.geometry = geometry; points.matrix.copy(mesh.matrixWorld); points.matrixWorldNeedsUpdate = true;
    renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.readRenderTargetPixels(target, 0, 0, WIDE, high, pixels);
    for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) out[3*i + k] = pixels[4*i + k];
    return out;
  }
  /** Everything of ONE as triangles: the body with its arms, eyes and ears, and what it wears. */
  function solid(one) {
    const all = [one.mesh], lamps = new Set();
    one.root.traverse(part => { if (part.isMesh && part !== one.mesh && !part.isInstancedMesh && part.visible && !part.material.transparent && part.geometry.attributes.normal && !lamps.has(part)) all.push(part); });
    return all.map(mesh => {
      const body = bodyOf(mesh);
      if (!kinds.has(body)) kinds.set(body, partsOf(body));
      return { mesh, points:places(mesh), ...kinds.get(body) };
    });
  }
  /** Cuts of the edges of parts FROM in the triangles of parts INTO. SKIP says which pairs of corners do not count. */
  function cuts(first, from, second, into, skip = () => false, least = .002) {
    const cells = new Map(), found = new Map(), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], cell = x => Math.floor(x/CELL);
    for (const { points, kind } of first) for (let i = 0; i < kind.length; i++) if (from.includes(kind[i])) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], points[3*i + k]); high[k] = Math.max(high[k], points[3*i + k]); }
    second.forEach(({ points, kind, index }, s) => {
      for (let f = 0; f < index.length; f += 3) {
        const c = index[f], d = index[f + 1], e = index[f + 2];
        if (!into.includes(kind[c]) || !into.includes(kind[d])) continue;
        const from_ = [], to = []; let out = false;
        for (let k = 0; k < 3; k++) { const x = points[3*c + k], y = points[3*d + k], z = points[3*e + k], a = Math.min(x, y, z), b = Math.max(x, y, z); if (b < low[k] || a > high[k]) { out = true; break; } from_.push(cell(a)); to.push(cell(b)); }
        if (out) continue;
        for (let x = from_[0]; x <= to[0]; x++) for (let y = from_[1]; y <= to[1]; y++) for (let z = from_[2]; z <= to[2]; z++) { const key = (x + 512)*1048576 + (y + 512)*1024 + z + 512; let list = cells.get(key); if (!list) cells.set(key, list = []); list.push(s, f); }
      }
    });
    if (!cells.size) return [];
    for (const { points, kind, index } of first) for (let f = 0; f < index.length; f += 3) for (let side = 0; side < 3; side++) {
      const a = index[f + side], b = index[f + (side + 1) % 3];
      if (a > b || !from.includes(kind[a])) continue;
      const seen = new Set(), x0 = cell(Math.min(points[3*a], points[3*b])), x1 = cell(Math.max(points[3*a], points[3*b])), y0 = cell(Math.min(points[3*a + 1], points[3*b + 1])), y1 = cell(Math.max(points[3*a + 1], points[3*b + 1])), z0 = cell(Math.min(points[3*a + 2], points[3*b + 2])), z1 = cell(Math.max(points[3*a + 2], points[3*b + 2]));
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        const list = cells.get((x + 512)*1048576 + (y + 512)*1024 + z + 512);
        if (list) for (let n = 0; n < list.length; n += 2) {
          const other = second[list[n]], g = list[n + 1], key = list[n]*1e8 + g;
          if (seen.has(key)) continue; seen.add(key);
          const c = other.index[g], d = other.index[g + 1], e = other.index[g + 2];
          if (skip(a, b, c, kind[a], other.kind[c])) continue;
          const hit = cut(points, 3*a, points, 3*b, other.points, 3*c, 3*d, 3*e);
          if (!hit || hit.depth < least) continue;
          const name = PARTS[kind[a]] + ' in ' + PARTS[other.kind[c]], had = found.get(name);
          found.set(name, { parts:name, depth:Math.max(hit.depth, had?.depth ?? 0), at:had && had.depth >= hit.depth ? had.at : hit.at.map(v => +v.toFixed(3)), count:(had?.count ?? 0) + 1 });
        }
      }
    }
    return [...found.values()];
  }
  const deepest = list => list.sort((a, b) => b.depth - a.depth);
  function within(one, least) {
    const all = solid(one), mesh = bodyOf(one.mesh).attributes, rest = mesh.position, scale = one.root.getWorldScale(new T.Vector3()).x;
    // An ear grows out of the head: near its root the two belong together. The corners of an ear hold their own coordinates (js/pair-face-form.mjs), so the way from the root is known.
    const EAR = [.0722, .0310, -.7300], fromRoot = i => (Math.abs(rest.getX(i)) - EAR[0])/.02;
    const root = (a, b, c, ka) => ka === 2 && Math.min(fromRoot(a), fromRoot(b)) < .30;
    return deepest([...cuts(all, [2], all, [0, 3, 4], root, least*scale), ...cuts(all, [4], all.slice(0, 1), [2, 3], undefined, least*scale)]);
  }
  function between(one, two, least) {
    const a = solid(one), b = solid(two), all = [0, 1, 2, 3, 4];
    return deepest([...cuts(a, all, b, all, undefined, least), ...cuts(b, [2, 3], a, all, undefined, least)]);
  }
  return { within, between, places };
}
