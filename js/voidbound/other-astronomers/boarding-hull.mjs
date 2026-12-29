import { buildShip } from './flight/wanderer-geometry.mjs';
import { closeDesign } from './flight/wanderer-detail.mjs';
import { keelPoint, instrumentStep } from './flight/wanderer-frame.mjs';

// Construction and flight keep this geometry in the perspective drawing.
// Convert the resting hull to metres once in the worker. The bridge and
// landing chamber already use this frame in both editions of the model.
export function flightHull() {
  const { points, resting } = buildShip(closeDesign,{ openBay:true });
  const hull = new Float32Array(resting*6);
  for (let i=0; i<resting*6; i+=6) {
    const [x,down,z] = keelPoint([points[i],points[i+1],points[i+2]]);
    hull[i] = x;
    hull[i+1] = -down;
    hull[i+2] = z;
    hull[i+3] = points[i+3]%instrumentStep;
    hull[i+4] = points[i+4];
    hull[i+5] = points[i+5];
  }
  return hull;
}
