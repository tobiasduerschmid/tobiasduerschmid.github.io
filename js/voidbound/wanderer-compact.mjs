import { modelFile } from './other-astronomers/ship-bytes.mjs';
import { buildShip } from './other-astronomers/flight/wanderer-geometry.mjs';
import { drawingPoint } from './other-astronomers/flight/wanderer-frame.mjs';
import { ceramic, shaded, windows } from './other-astronomers/flight/wanderer-mesh.mjs';

// See scripts/voidbound-other-astronomers/flight-bridge.mjs. Use the same
// grid throughout so that adjacent panels keep meeting at the same edge.
export const bridgeGrid = { version:0x5301, forward:32, across:128, panes:64, firstTone:64 };

/** Two indexed meshes. Only glass needs UVs. The other faces carry
 * one material or ceramic tone apiece, with no lighting baked in. */
export function decodeCompactModel(bytes) {
  const { version, forward, across, panes, firstTone } = bridgeGrid;
  const data = new DataView(bytes.buffer ?? bytes,bytes.byteOffset ?? 0,bytes.byteLength);
  const word = i => data.getUint16(i*2,true);
  if (data.byteLength<10 || word(0)!==version) throw Error('Unknown bridge');
  const metal = word(1), glass = word(2), faces = word(3), panesCount = word(4);
  const corners = (faces+panesCount)*3;
  const index = 5+3*metal+5*glass, paint = 2*(index+corners);
  if (!metal || !glass || !faces || !panesCount || paint+faces!==data.byteLength) {
    throw Error('Incomplete bridge');
  }
  const locations = new Float32Array((metal+glass)*3);
  let offset = 5;
  for (let i=0; i<metal+glass; i++) {
    const x = word(offset)/forward-128;
    const y = word(offset+1)/across-256, z = word(offset+2)/across-256;
    locations.set(drawingPoint([x,y,z]),i*3);
    offset += i<metal ? 3 : 5;
  }
  const ship = buildShip(undefined,{ fittingCorners:corners });
  const { points } = ship;
  let out = 0;
  for (let i=0; i<faces+panesCount; i++) {
    const pane = i>=faces;
    const code = pane ? windows : data.getUint8(paint+i);
    const finish = code<firstTone ? code : shaded(ceramic,(code-firstTone)/(255-firstTone));
    for (let k=0; k<3; k++) {
      const v = word(index+i*3+k);
      if (v>=(pane ? glass : metal)) throw Error('Invalid bridge index');
      const from = 3*(pane ? metal+v : v);
      const uv = 5+metal*3+v*5+3;
      points[out++] = locations[from];
      points[out++] = locations[from+1];
      points[out++] = locations[from+2];
      points[out++] = finish;
      points[out++] = pane ? word(uv)/panes : .5;
      points[out++] = pane ? word(uv+1)/panes : .5;
    }
  }
  return ship;
}

/** One small file, no full ship, texture set or decompressor required. */
export async function compactModel(signal) {
  const response = await modelFile('ship-bridge-small.bin',signal);
  const data = await response.arrayBuffer();
  signal?.throwIfAborted();
  return decodeCompactModel(data);
}
