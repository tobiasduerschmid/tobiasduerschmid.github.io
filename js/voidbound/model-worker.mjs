// Build the next shot without taking time from the current speaker.
// Transfer the typed arrays once. WebGL resources stay on the player.
import { spaceTelescope } from './space-telescope-shape.mjs';
import { receiverMesh } from './receiver-geometry.mjs';
import { surfacePixels } from './character-layers.mjs';

self.onmessage = async ({ data: { scene, compact } }) => {
  if (scene === 'boarding') {
    try {
      const { flightHull } = await import('./other-astronomers/boarding-hull.mjs');
      const points = flightHull();
      self.postMessage(points,[points.buffer]);
    } catch {
      // An unavailable module worker leaves the main thread to build it.
      self.postMessage(undefined);
    }
    return;
  }
  if (scene === 'flight-ship' || scene === 'ship') {
    try {
      const read = scene === 'flight-ship' ? (await import('./wanderer-flight-model.mjs')).flightModel
        : (await import('./wanderer-compact.mjs')).compactModel;
      const ship = await read();
      const buffers = [ship.points.buffer];
      if (ship.finishes) buffers.push(ship.finishes.buffer);
      self.postMessage(ship,buffers);
    } catch {
      self.postMessage(null);
    }
    return;
  }
  if (scene === 'telescope') {
    const model = spaceTelescope();
    self.postMessage(model,[model.vertices.buffer,model.indices.buffer]);
    return;
  }
  const mesh = receiverMesh(scene,compact);
  const pixels = surfacePixels(scene,new OffscreenCanvas(1,1));
  self.postMessage({ ...mesh, pixels },[mesh.points.buffer,mesh.indices.buffer,pixels.buffer]);
};
