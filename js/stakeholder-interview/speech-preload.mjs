/**
 * Fetch recordings into the browser cache ahead of need, in the order given.
 * A new plan replaces whatever was still waiting. Transfers already running finish.
 */
export function createSpeechPreloader(load, concurrent = 2) {
  const done = new Set();
  let waiting = [];
  let running = 0;
  let stopped = false;

  function pump() {
    while (!stopped && running < concurrent && waiting.length) {
      const url = waiting.shift();
      if (done.has(url)) continue;
      done.add(url);
      running++;
      // A failed transfer may be tried again by a later plan. Playback reports real failures.
      Promise.resolve(load(url)).catch(() => done.delete(url)).finally(() => {
        running--;
        pump();
      });
    }
  }

  return {
    plan(urls) {
      waiting = urls.filter(Boolean);
      pump();
    },
    start() {
      stopped = false;
      pump();
    },
    stop() {
      stopped = true;
      waiting = [];
    },
  };
}
