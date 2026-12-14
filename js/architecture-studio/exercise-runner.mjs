/**
 * Runs the designs of an exercise's tests in the simulator, in a worker of its own: the editor's worker, its Run, its
 * Results and Auto-run are not involved. A run is the one a version comparison makes (`compare-run`), which returns
 * what a scenario check reads and no trace.
 */

const limitMs = 60_000;
const tooLong = 'The simulation took longer than 60 seconds.';
const stopped = 'The simulation could not finish.';

/**
 * Run each of `designs` once. Resolves to one `{ result }` or `{ error: sentence }` for each, in order: a design the
 * engine gives up on (its event limit) has the engine's own sentence. Aborting `signal` stops the worker; the runs that
 * had not finished read as errors.
 */
export function runDesigns(designs, { signal } = {}) {
  if (!designs.length) return Promise.resolve([]);
  return new Promise(resolve => {
    const outcomes = [];
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module', name: 'Architecture Studio exercise tests' });
    let timeout;

    /** Settle with what has finished; the designs that have not read as `error`. */
    function finish(error) {
      window.clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
      resolve(designs.map((_, index) => outcomes[index] ?? { error }));
    }
    const abort = () => finish(stopped);

    function runNext() {
      if (outcomes.length === designs.length) return finish();
      timeout = window.setTimeout(() => finish(tooLong), limitMs);
      worker.postMessage({ action: 'compare-run', payload: { model: designs[outcomes.length] } });
    }

    worker.onmessage = ({ data }) => {
      window.clearTimeout(timeout);
      outcomes.push(data.error ? { error: data.error } : { result: data.result });
      runNext();
    };
    worker.onerror = () => finish(stopped);
    worker.onmessageerror = () => finish(stopped);
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    runNext();
  });
}
