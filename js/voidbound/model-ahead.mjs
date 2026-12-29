// These models need no canvas in their worker.
const plainMeshes = new Set(['ship', 'flight-ship', 'boarding', 'telescope']);

// Optional warm-up. The normal synchronous constructors still work for
// direct seeks, blocked module workers, and browsers without OffscreenCanvas.
// A model that a scene cannot do without gets `limit` milliseconds.
export function prepareModel(name, signal, compact, limit = 8000) {
  if (signal.aborted || !name || !window.Worker || !plainMeshes.has(name) && !window.OffscreenCanvas) return;
  return new Promise(resolve => {
    const worker = new Worker(new URL('./other-astronomers/flight/model-worker.mjs',import.meta.url),{ type:'module' });
    const cancel = () => finish();
    const timeout = limit && setTimeout(cancel, limit);
    function finish(data) {
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
      worker.terminate();
      resolve(data);
    }
    signal.addEventListener('abort',cancel,{ once:true });
    worker.onmessage = event => finish(event.data);
    worker.onmessageerror = cancel;
    worker.onerror = event => { event.preventDefault(); cancel(); };
    worker.postMessage({ scene:name, compact });
  }).catch(() => undefined);
}

/** Both editions come from the same hull. A browser that blocks module
 * workers can read either file directly. A failed download in the worker
 * is already a definitive answer, so do not request the same file twice. */
export async function prepareHull(signal, fine = false) {
  const built = await prepareModel(fine ? 'flight-ship' : 'ship',signal,false);
  if (signal.aborted) return;
  if (built === null) throw new Error('Stargazer model unavailable');
  if (built) return built;
  if (fine) {
    const { flightModel } = await import('./wanderer-flight-model.mjs');
    return flightModel(signal);
  }
  const { compactModel } = await import('./wanderer-compact.mjs');
  return compactModel(signal);
}
