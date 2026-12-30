// The Stargazer as clip 4 has built her (js/voidbound/other-astronomers/ship.mjs), for painters that see her from many kilometres away. Her file is read where clip 4 keeps it, so she is the same ship in
// both clips. It is squeezed: every number is stored as its difference from the one before it, column by column, and of larger numbers all low bytes come before all high ones.
//
// Metres. x runs along the keel from the stern (0) to the bow (1655), y up, z to starboard, where the hangar is.
import { bitByBit } from './library-valley-passes.mjs';

const file = name => new URL(`../../../assets/voidbound/other-astronomers/models/${name}`, import.meta.url).href;
/** Her surfaces, by the number that each corner carries. Letters on the hull and everything smaller than a hatch cannot be seen from so far away and are left out. */
export const surfaces = ['plates', 'works', 'bronze', 'glass', 'lamp', 'deck'];
/** Corners are stored as shares of HALF around MIDDLE. */
export const frame = { middle:[830, 40, 0], half:900 };
/** The box that holds all of her. */
export const hold = { low:[-5, -95, -130], high:[1660, 222, 130] };

const bytesOfACorner = 24;
async function fetched(name) {
  const answer = await fetch(file(name));
  if (!answer.ok) throw new Error(`The ship has no file ${name}`);
  return answer;
}
async function load() {
  const [about, squeezed] = await Promise.all([fetched('ship.json').then(one => one.json()), fetched('ship.bin')]);
  return { about, data:new Uint8Array(await new Response(squeezed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) };
}

/** Goes through DATA. Each reader hands on the numbers of one column, `put(number of the corner, value)`. */
function reader(data) {
  let at = 0;
  return {
    bytes(count, put) { for (let i = 0, v = 0; i < count; i++) put(i, v = v+data[at++] & 255); },
    /** COLUMNS of words that belong together, because their high bytes stand behind all of their low ones. */
    words(count, columns, put) {
      const high = count*columns;
      for (let c = 0; c < columns; c++) for (let i = 0, v = 0; i < count; i++, at++) put(c, i, v = v+data[at]+(data[at+high]<<8) & 65535);
      at += high;
    },
    /** An index is stored as its distance from the next corner that nobody has used yet. */
    indices(count, put) {
      for (let i = 0, fresh = 0; i < count; i++, at++) {
        const back = data[at]+(data[at+count]<<8);
        put(i, fresh-back);
        if (!back) fresh++;
      }
      at += count;
    },
  };
}
const signed = v => v > 32767 ? v-65536 : v;

/** One of her meshes as the card wants it: place and surface, normal, place on the flat picture, wear, light. */
function* unpacked(read, { corners, indices, middle, half, surface }, first) {
  const room = new ArrayBuffer(corners*bytesOfACorner), words = new Int16Array(room), flat = new Uint16Array(room), bytes = new Uint8Array(room), kind = surfaces.indexOf(surface);
  const every = bytesOfACorner/2, shift = middle.map((v, c) => (v-frame.middle[c])/frame.half*32767), size = half/frame.half;
  read.words(corners, 3, (c, i, v) => { words[i*every+c] = Math.round(shift[c]+size*signed(v)); });
  for (let i = 0; i < corners; i++) words[i*every+3] = kind;
  yield;
  for (let c = 0; c < 3; c++) read.bytes(corners, (i, v) => { bytes[i*bytesOfACorner+8+c] = v; });
  read.words(corners, 2, (c, i, v) => { flat[i*every+6+c] = v; });
  yield;
  for (let c = 0; c < 8; c++) {
    read.bytes(corners, (i, v) => { bytes[i*bytesOfACorner+16+c] = v; });
    if (c%4 === 3) yield;
  }
  const order = new Uint32Array(indices);
  read.indices(indices, (i, v) => { order[i] = first+v; });
  return { room, order };
}

export function createShipModel(gl, store) {
  let loaded, failed, array, manyOnBothSides = 0, many = 0;
  /** Lays out room for all of her, then brings her in mesh by mesh. What only port can see comes last, so from starboard one can leave it out. */
  function* upload() {
    const { about:{ meshes }, data } = loaded, read = reader(data), kept = mesh => !mesh.small && surfaces.includes(mesh.surface), all = meshes.filter(kept);
    const sum = (list, what) => list.reduce((total, mesh) => total+mesh[what], 0);
    manyOnBothSides = sum(all.filter(mesh => !mesh.port), 'indices');
    many = sum(all, 'indices');
    array = store.array();
    gl.bindVertexArray(array);
    const corners = store.buffer(gl.ARRAY_BUFFER, sum(all, 'corners')*bytesOfACorner), order = store.buffer(gl.ELEMENT_ARRAY_BUFFER, 4*many);
    [[4, gl.SHORT, false, 0], [4, gl.BYTE, true, 8], [2, gl.UNSIGNED_SHORT, true, 12], [4, gl.UNSIGNED_BYTE, true, 16], [4, gl.UNSIGNED_BYTE, true, 20]].forEach(([size, kind, share, offset], place) => {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, kind, share, bytesOfACorner, offset);
    });
    gl.bindVertexArray(null);
    let first = 0, next = { starboard:0, port:manyOnBothSides };
    for (const mesh of meshes) {
      const { room, order:own } = yield* unpacked(read, mesh, first);
      if (!kept(mesh)) continue;
      const side = mesh.port ? 'port' : 'starboard';
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.bufferSubData(gl.ARRAY_BUFFER, first*bytesOfACorner, room);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, order);
      gl.bufferSubData(gl.COPY_WRITE_BUFFER, 4*next[side], own);
      first += mesh.corners;
      next[side] += mesh.indices;
      yield;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    loaded = undefined;
  }
  load().then(one => { loaded = one; }, error => { failed = error; });
  return {
    jobs:[
      () => {
        if (failed) throw failed;
        return loaded ? undefined : 'again';
      },
      bitByBit(upload),
    ],
    /** Draws her with the program that is in use. */
    draw(fromStarboard) {
      gl.bindVertexArray(array);
      gl.drawElements(gl.TRIANGLES, fromStarboard ? manyOnBothSides : many, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
  };
}
