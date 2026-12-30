// The lantern and its room, from one small file: tools/models/lantern_kit.py writes it and says how. What stands in many places is in the file once;
// here every place gets its copy. The triangles lie in three grades one after the other, so that a slower computer can stop earlier.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { masterModel, sculptFor } from './assets.mjs';
import { carrier, worlds } from './orrery-planets.mjs';

let loaded;
/** { outside, inside }: the meshes of both by their names, and as "about" what their makers wrote down. REST lets the film go on between two steps. */
export const lanternShapes = rest => loaded ??= load(rest).then(fitPlanets).catch(error => { loaded = undefined; throw error; });

// Keep the two Blender meridians and their bearings. Replace the three
// old carriers in both editions of the room, before either camera sees it.
async function fitPlanets({ outside, inside }) {
  const room = { ...outside };
  for (const old of ['rings-3','rings-4','rings-5']) delete room[old];
  const { rings } = room.about;
  room.about = { ...room.about, rings:{ ...rings, turnOn:rings.turnOn.slice(0,2).concat(worlds.map(()=>'y')) } };
  const scale = 1.048/worlds.at(-1).radius;
  const inlay = { metal:0, light:0, ring:0, moon:51, green:170, ringed:255 };
  for (const [i,world] of worlds.entries()) {
    const fittings = carrier(world,'clockwork').map(({shape,finish}) => {
      shape.scale(scale,scale,scale);
      const {position,normal,uv} = shape.attributes, count = position.count;
      const kinds = new Uint8Array(count*4);
      for (let j=0; j<count; ++j) {
        kinds[j*4+2] = finish==='light' ? 255 : 0;
        kinds[j*4+3] = inlay[finish];
      }
      return { group:{ count, at:position.array, out:normal.array, along:uv.array, kinds,
        corners:shape.index.array, grades:Array(3).fill(shape.index.count) } };
    });
    room['rings-'+(3+i)] = await assembled(fittings,0);
  }
  return { outside:room, inside };
}

async function load(rest = async () => {}) {
  const outside = masterModel('lantern-outside');
  if (outside) return { outside:await outside, inside:await masterModel('lantern-inside') };
  const sculpt = { outside:sculptFor('lantern-outside'), inside:sculptFor('lantern-inside') };
  const answer = await fetch((fileRoot + 'models/lantern-house.bin'));
  if (!answer.ok) throw Error('The lantern answered ' + answer.status);
  const bytes = await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const length = new Uint32Array(bytes, 0, 1)[0], file = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))), start = 4 + length;
  const groups = [];
  for (const group of file.groups) { groups.push(unpacked(group, bytes, start, file.marks)); await rest(); }
  const all = {};
  for (const [set, meshes] of Object.entries(file.sets)) {
    all[set] = { about:file.about[set] };
    for (const [name, copies] of Object.entries(meshes)) all[set][name] = await assembled(copies.map(([group, place, light]) => ({ group:groups[group], place, light })), file.light, rest);
    await sculpt[set](all[set],rest);
  }
  return all;
}

/** Numbers of a group as they are needed: places in metres, normals in 127ths, the way through the material in metres. */
function unpacked({ count, low, span, uvLow, uvSpan, grades, place, normal, uv, mark, index, light }, bytes, start, marks) {
  const small = new Uint16Array(bytes, start + place, 3*count), folded = new Int8Array(bytes, start + normal, 2*count), grain = new Uint16Array(bytes, start + uv, 2*count), numbers = new Uint8Array(bytes, start + mark, count);
  const at = new Float32Array(3*count), out = new Float32Array(3*count), along = new Float32Array(2*count), kinds = new Uint8Array(4*count);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) at[3*i + k] = low[k] + small[k*count + i]/65535*span[k];
    for (let k = 0; k < 2; k++) along[2*i + k] = uvLow[k] + grain[k*count + i]/65535*uvSpan[k];
    let x = folded[i]/127, y = folded[count + i]/127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y))*(x < 0 ? -1 : 1), (1 - Math.abs(x))*(y < 0 ? -1 : 1)];
    const long = Math.hypot(x, y, z) || 1;
    out[3*i] = x/long; out[3*i + 1] = y/long; out[3*i + 2] = z/long;
    kinds.set(marks[numbers[i]], 4*i);
  }
  const steps = new Int32Array(bytes, start + index, grades[2]), corners = new Uint32Array(grades[2]);
  for (let i = 0, value = 0; i < steps.length; i++) corners[i] = value += steps[i];
  return { count, at, out, along, kinds, corners, grades, light:light === undefined ? undefined : new Uint16Array(bytes, start + light, 2*count) };
}

async function assembled(copies, size, rest = async () => {}) {
  const count = copies.reduce((sum, { group }) => sum + group.count, 0), many = copies.reduce((sum, { group }) => sum + group.grades[2], 0), lit = copies.some(({ group }) => group.light);
  const at = new Float32Array(3*count), out = new Int8Array(4*count), along = new Float32Array(2*count), kinds = new Uint8Array(4*count), light = lit && new Uint16Array(2*count), corners = new Uint32Array(many);
  let first = 0;
  const starts = [];
  for (const { group, place, light:block } of copies) {
    const [a, b, c, x, d, e, f, y, g, h, i, z] = place ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], p = group.at, n = group.out;
    for (let j = 0; j < group.count; j++) {
      const o = 3*(first + j), q = 4*(first + j), px = p[3*j], py = p[3*j + 1], pz = p[3*j + 2], nx = n[3*j]*127, ny = n[3*j + 1]*127, nz = n[3*j + 2]*127;
      at[o] = a*px + b*py + c*pz + x; at[o + 1] = d*px + e*py + f*pz + y; at[o + 2] = g*px + h*py + i*pz + z;
      out[q] = a*nx + b*ny + c*nz; out[q + 1] = d*nx + e*ny + f*nz; out[q + 2] = g*nx + h*ny + i*nz;
    }
    along.set(group.along, 2*first); kinds.set(group.kinds, 4*first);
    if (light) for (let j = 0; j < group.count; j++) for (let k = 0; k < 2; k++) light[2*(first + j) + k] = (group.light[k*group.count + j]/8 + block[k])/size*65535;
    starts.push(first); first += group.count;
    await rest();
  }
  const grades = []; let end = 0;
  for (let grade = 0; grade < 3; grade++) {
    for (const [j, { group, place }] of copies.entries()) {
      // A mirrored copy would show its inside, so its triangles are turned.
      const turned = place && place[0]*(place[5]*place[10] - place[6]*place[9]) - place[1]*(place[4]*place[10] - place[6]*place[8]) + place[2]*(place[4]*place[9] - place[5]*place[8]) < 0;
      for (let k = grade ? group.grades[grade - 1] : 0; k < group.grades[grade]; k += 3) {
        corners[end] = group.corners[k] + starts[j]; corners[end + (turned ? 2 : 1)] = group.corners[k + 1] + starts[j]; corners[end + (turned ? 1 : 2)] = group.corners[k + 2] + starts[j]; end += 3;
      }
    }
    grades.push(end);
    await rest();
  }
  const shape = new T.BufferGeometry(), normal = new T.InterleavedBufferAttribute(new T.InterleavedBuffer(out, 4), 3, 0, true);
  shape.setAttribute('position', new T.BufferAttribute(at, 3)); shape.setAttribute('normal', normal); shape.setAttribute('uv', new T.BufferAttribute(along, 2)); shape.setAttribute('mask', new T.BufferAttribute(kinds, 4, true));
  if (light) shape.setAttribute('uv1', new T.BufferAttribute(light, 2, true));
  shape.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(corners) : corners, 1));
  shape.computeBoundingBox(); shape.computeBoundingSphere();
  /** Index at which each grade ends: for shape.setDrawRange(0, grades[fineness]). */
  shape.userData.grades = grades;
  return shape;
}

/** The same shape cut like a cake into MANY pieces round the axis of the room, so that the card need not look at what lies behind the camera. The pieces share their corners. */
export function pieces(shape, many, splitHeight = false) {
  const { array } = shape.index, { grades } = shape.userData, at = shape.attributes.position.array;
  // Keep the upper and lower caps in separate bounds. A camera looking down
  // past the lip need never submit the whole roof. Count before allocating so
  // that no per-triangle arrays or copies of the vertex buffers are needed.
  const slices = Array.from({ length:many*(splitHeight ? 2 : 1) }, () =>
    ({ grades:[0,0,0], box:new T.Box3(), end:0 }));
  const where = new Uint16Array(array.length/3);
  for (let k = 0, grade = 0; k < array.length; k += 3) {
    while (k >= grades[grade]) grade++;
    const a = 3*array[k], angle = Math.atan2(at[a], at[a + 2])/(2*Math.PI) + .5;
    const sector = Math.min(many - 1, Math.floor(angle*many));
    const piece = splitHeight && at[a+1] < 0 ? sector+many : sector;
    where[k/3] = piece;
    slices[piece].grades[grade] += 3;
  }
  for (const slice of slices) {
    slice.grades[1] += slice.grades[0];
    slice.grades[2] += slice.grades[1];
    slice.index = new array.constructor(slice.grades[2]);
  }
  const p = new T.Vector3();
  for (let k = 0; k < array.length; k += 3) {
    const slice = slices[where[k/3]];
    for (let i = k; i < k+3; i++) {
      slice.index[slice.end++] = array[i];
      slice.box.expandByPoint(p.fromArray(at, 3*array[i]));
    }
  }
  return slices.map(({ box, index, grades }) => {
    const piece = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(shape.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new T.BufferAttribute(index, 1));
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new T.Sphere());
    piece.userData.grades = grades;
    return piece;
  });
}
