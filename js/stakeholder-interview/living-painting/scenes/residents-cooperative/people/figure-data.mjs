/**
 * A sculpted figure as its file describes it: a body with hair, boots and belt, and cloth that was simulated over the
 * moving body. The file holds a line of JSON, then blocks of numbers. Points and triangles are stored as the steps from
 * one to the next, and the cloth as a few shapes that add up to each moment of the movement.
 */

const steps = value => (value >> 1) ^ -(value & 1);

/** Numbers of two bytes each, stored as all low bytes, then all high bytes. */
const pairs = (bytes, from, count) => i => bytes[from + i] | bytes[from + count + i] << 8;

function readColumns(bytes, count, columns, unit) {
  const values = new Float32Array(count * columns);
  for (let column = 0; column < columns; column++) {
    const at = pairs(bytes, column * count * 2, count);
    for (let i = 0, sum = 0; i < count; i++) values[i * columns + column] = (sum += steps(at(i))) * unit;
  }
  return values;
}

/** Bytes stored column by column, as rows. */
function readRows(bytes, count, columns) {
  const rows = new Uint8Array(count * columns);
  for (let column = 0; column < columns; column++) for (let i = 0; i < count; i++) rows[i * columns + column] = bytes[column * count + i];
  return rows;
}

function readTriangles(bytes, count) {
  const [first, second, third] = [0, 1, 2].map(k => pairs(bytes, k * count * 2, count));
  const triangles = new Uint16Array(count * 3);
  for (let i = 0, start = 0; i < count; i++) {
    start += steps(first(i));
    triangles[i * 3] = start;
    triangles[i * 3 + 1] = start + steps(second(i));
    triangles[i * 3 + 2] = start + steps(third(i));
  }
  return triangles;
}

/** Outward directions at the points of a surface: those of the triangles around each, larger ones counting more. */
function readNormals(points, triangles, count, normals) {
  normals.fill(0, 0, count * 3);
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i] * 3, b = triangles[i + 1] * 3, c = triangles[i + 2] * 3;
    if (a >= count * 3) continue;
    const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2];
    const vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const at of [a, b, c]) { normals[at] += x; normals[at + 1] += y; normals[at + 2] += z; }
  }
  for (let i = 0; i < count * 3; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length; normals[i + 1] /= length; normals[i + 2] /= length;
  }
  return normals;
}

const CLOTH_WIDTH = 128;                  // points in a row of the cloth's pictures

/** Bytes of a block as signed numbers. */
const signed = bytes => new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);

export function readFigure(buffer) {
  const view = new DataView(buffer);
  const length = view.getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const blocks = {};
  let from = 4 + length;
  for (const [name, size] of Object.entries(info.blocks)) {
    blocks[name] = new Uint8Array(buffer, from, size);
    from += size;
  }
  const {points: count, cloth, shapes, moments} = info;
  const at = readColumns(blocks.at, count, 3, info.unit);
  const triangles = readTriangles(blocks.triangles, info.triangles);
  const normals = readNormals(at, triangles, count, new Float32Array(count * 3));

  // Each shape moves the cloth, changes how much sky it sees, and tilts it. All three add up, as far as folds are small.
  const shape = signed(blocks.shapes), rows = Math.ceil(cloth / CLOTH_WIDTH), layer = CLOTH_WIDTH * rows * 4;
  const places = new Int8Array(layer * shapes), tilts = new Int8Array(layer * shapes), tilted = [];
  const moved = new Float32Array(cloth * 3), one = new Float32Array(count * 3), other = new Float32Array(count * 3);
  for (let k = 0; k < shapes; k++) {
    for (let axis = 0; axis < 4; axis++) for (let i = 0; i < cloth; i++) places[k * layer + i * 4 + axis] = shape[(k * 4 + axis) * cloth + i];
    for (const [sign, into] of [[1, one], [-1, other]]) {
      for (let i = 0; i < cloth; i++) for (let axis = 0; axis < 3; axis++) moved[i * 3 + axis] = at[i * 3 + axis] + sign * info.steps[k] * places[k * layer + i * 4 + axis];
      readNormals(moved, triangles, cloth, into);
    }
    let most = 1e-6;
    for (let i = 0; i < cloth * 3; i++) most = Math.max(most, Math.abs(one[i] - other[i]) / 2);
    for (let i = 0; i < cloth; i++) for (let axis = 0; axis < 3; axis++) tilts[k * layer + i * 4 + axis] = Math.round((one[i * 3 + axis] - other[i * 3 + axis]) / 2 / most * 127);
    tilted.push(most);
  }
  const stored = new DataView(blocks.moments.buffer, blocks.moments.byteOffset);
  const amounts = Float32Array.from({length: moments * shapes}, (_, i) => stored.getInt16(i * 2, true) / 4096);

  return {
    count, cloth, shapes, moments, at, triangles, normals, amounts,
    /** For each shape the metres that a full byte stands for, and how much of a full byte it tilts; and the share of the sky for a metre. */
    steps: info.steps.map(step => step * 127), tilted, sky: 1 / info.sky,
    rest: readColumns(blocks.rest, cloth, 3, info.unit),
    bones: readRows(blocks.bones, count, 4), weights: readRows(blocks.weights, count, 4),
    seesSky: blocks.sky, material: blocks.material, near: blocks.near,
    folds: {width: CLOTH_WIDTH, height: rows, places, tilts},
  };
}
