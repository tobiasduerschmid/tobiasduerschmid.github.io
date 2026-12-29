// Unpacks the models of the Stargazer and of her pods, assets/models/ship.bin and ship-pod.bin. These files are squeezed: every number is
// stored as its difference from the one before it, column by column, and of larger numbers all low bytes come before all high ones.
// tools/models/ship_squeeze.py writes them.

// Independent sections from flight-bridge.mjs begin with one line of JSON
// describing the geometry columns. Each index is two bytes and each vertex
// contributes three coordinates, a normal, UVs and two lighting records.
export function shipSection(bytes) {
  const header = bytes.indexOf(10);
  if (header<1) throw Error('Missing ship section description');
  const meshes = JSON.parse(new TextDecoder().decode(bytes.subarray(0,header)));
  const length = meshes.reduce((total,m) => total+21*m.corners+2*m.indices,0);
  if (length!==bytes.byteLength-header-1) throw Error('Incomplete ship section');
  return { meshes, read:shipColumns(bytes.subarray(header+1)) };
}

/** A reader that goes through DATA. ROOM is how many numbers a corner takes on the card, which likes multiples of four bytes. */
export function shipColumns(data) {
  let at = 0;
  return {
    bytes(count, columns, room, Kind) {
      const out = new Kind(count*room);
      for (let c = 0; c < columns; c++) for (let i = 0, v = 0; i < count; i++) out[i*room+c] = v = v+data[at++] & 255;
      return out;
    },
    words(count, columns, room, Kind) {
      const out = new Kind(count*room), high = count*columns;
      for (let c = 0; c < columns; c++) for (let i = 0, v = 0; i < count; i++, at++) out[i*room+c] = v = v+data[at]+(data[at+high]<<8) & 65535;
      at += high;
      return out;
    },
    /** An index is stored as its distance from the next corner that nobody has used yet. */
    indices(count, corners) {
      const out = new (corners > 65535 ? Uint32Array : Uint16Array)(count);
      for (let i = 0, fresh = 0; i < count; i++, at++) {
        const back = data[at]+(data[at+count]<<8);
        out[i] = fresh-back;
        if (!back) fresh++;
      }
      at += count;
      return out;
    },
  };
}
