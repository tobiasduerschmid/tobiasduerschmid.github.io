// Build the next shot without taking time from the current speaker.
// Transfer the typed arrays once. WebGL resources stay on the player.
import { buildShip } from './wanderer-geometry.mjs';
import { spaceTelescope } from './space-telescope-shape.mjs';
import { receiverMesh } from './receiver-geometry.mjs';
import { surfacePixels } from './character-layers.mjs';

self.onmessage = async ({ data: { scene, compact } }) => {
  if (scene === 'ship' || scene === 'close-ship') {
    const ship = buildShip(scene === 'close-ship' ? (await import('./wanderer-detail.mjs')).closeDesign : undefined);
    self.postMessage(ship,[ship.points.buffer]);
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
