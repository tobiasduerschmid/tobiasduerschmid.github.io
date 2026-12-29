import { exterior, unpack } from './other-astronomers/ship-bytes.mjs';
import { shipSection } from './ship-columns.mjs';
import { finishes } from './wanderer-fit.mjs';
import { drawingPoint } from './other-astronomers/flight/wanderer-frame.mjs';
import { closeDesign } from './other-astronomers/flight/wanderer-detail.mjs';
import { buildShip } from './other-astronomers/flight/wanderer-geometry.mjs';

// Keep the fourth film's baked normals and light in three packed RGBA
// attributes. Only the position has to return to the dock perspective.
function part(read, { corners, indices, ...batch }) {
  const position = read.words(corners,3,3,Int16Array);
  const normal = read.bytes(corners,3,4,Int8Array);
  const uv = read.words(corners,2,2,Uint16Array);
  const marks = read.bytes(corners,4,4,Uint8Array);
  const lamps = read.bytes(corners,4,4,Uint8Array);
  const order = read.indices(indices,corners);
  return { ...batch, position, normal, uv, marks, lamps, order };
}

function writePart({ surface, position, middle, half, uv, reach, normal, marks, lamps, order }, ship, start) {
  const { points, paint } = ship;
  const normals = new Uint32Array(normal.buffer);
  const colours = new Uint32Array(marks.buffer), lights = new Uint32Array(lamps.buffer);
  const material = finishes[surface], scale = half/32767;
  for (let i=0; i<order.length; i++) {
    const v = order[i], at = start+i;
    const [x,y,z] = drawingPoint([
      middle[0]+scale*position[v*3],
      middle[1]+scale*position[v*3+1],
      middle[2]+scale*position[v*3+2],
    ]);
    points[at*6] = x;
    points[at*6+1] = y;
    points[at*6+2] = z;
    points[at*6+3] = material;
    points[at*6+4] = uv[v*2]*reach/65535;
    points[at*6+5] = uv[v*2+1]*reach/65535;
    paint[at*3] = normals[v];
    paint[at*3+1] = colours[v];
    paint[at*3+2] = lights[v];
  }
}

// The bridge file uses the same column encoding as ship.bin, preceded
// by just the descriptions of the seven retained batches.
export function decodeFlightModel(bytes,berth) {
  const { meshes, read } = shipSection(bytes);
  const corners = meshes.reduce((total,m) => total+m.indices,0);
  const ship = buildShip(closeDesign,{ fittingCorners:corners+berth.length/6 });
  const paint = new Uint32Array(ship.points.length/2);
  let offset = 0;
  for (const mesh of meshes) {
    const batch = part(read,mesh);
    writePart(batch,{ points:ship.points, paint },offset);
    offset += mesh.indices;
  }
  // The landing lights, outer door track and coil mounts belong to the hull.
  // The shutters cover the inner deck until the pods return in Clip 4.
  ship.points.set(berth,offset*6);
  for (let i=0; i<berth.length; i+=6) {
    const at = drawingPoint([berth[i],berth[i+1],berth[i+2]]);
    ship.points.set(at,offset*6+i);
  }
  return { ...ship, finishes:new Uint8Array(paint.buffer) };
}

/** One lazy load shared by all earlier views, on a worker when available. */
export async function flightModel(signal) {
  const [bridge,berth] = await Promise.all([unpack('ship-bridge',signal),exterior('ship-berth',signal)]);
  signal?.throwIfAborted();
  return decodeFlightModel(bridge,berth);
}
