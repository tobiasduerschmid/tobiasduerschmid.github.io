// Dedicated boarding and library worker. Leave other scenes on their original worker.
self.onmessage = async ({ data:{ scene } }) => {
  if (scene === 'boarding') {
    try {
      const { flightHull } = await import('../boarding-hull.mjs');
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
      const read = scene === 'flight-ship' ? (await import('../../wanderer-flight-model.mjs')).flightModel
        : (await import('../../wanderer-compact.mjs')).compactModel;
      const ship = await read();
      const buffers = [ship.points.buffer];
      if (ship.finishes) buffers.push(ship.finishes.buffer);
      self.postMessage(ship,buffers);
    } catch {
      self.postMessage(null);
    }
    return;
  }
};
