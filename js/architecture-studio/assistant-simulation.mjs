/** Run the regular studio engine in a dedicated worker. The editor's active run has its own lifecycle. */
export function simulateInWorker(design, signal, action = 'simulate') {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), {
      type: 'module', name: 'Architecture Studio assistant simulation',
    });
    const stop = () => finish(reject, signal.reason);
    const timeout = setTimeout(() => finish(reject, new Error(
      'The simulation took longer than 60 seconds. Try a shorter horizon or fewer replications.',
    )), 60_000);

    function finish(settle, value) {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', stop);
      worker.terminate();
      settle(value);
    }

    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, data.result);
    };
    worker.onerror = () => finish(reject, new Error('The assistant simulation worker could not run.'));
    worker.onmessageerror = () => finish(reject, new Error('The assistant could not read its simulation result.'));
    signal?.addEventListener('abort', stop, { once: true });
    try {
      worker.postMessage({ action, model: design });
    } catch (error) {
      finish(reject, error);
    }
  });
}
