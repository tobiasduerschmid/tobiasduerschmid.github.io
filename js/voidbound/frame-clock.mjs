// Measure only the picture requested by the player. Timer queries are read
// after the GPU reports them ready. Where the browser withholds GPU timers,
// sample completion of a fence from the event loop. Neither path waits on GL.
export function frameClock(renderer, observe) {
  return gpuClock(renderer.getContext(),observe,() => {
    const { triangles, calls, points, lines } = renderer.info.render;
    return { triangles, calls, points, lines };
  });
}

const maxPending = 4;

export function gpuClock(gl, observe, counts) {
  const timer = observe && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = [], completions = [];
  let started, query, fence, check, sample = 0, eligible;
  function complete() {
    if (gl.isContextLost()) return false;
    if (!fence) return true;
    const result = gl.clientWaitSync(fence,0,0);
    if (result === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence);
    fence = undefined;
    return result !== gl.WAIT_FAILED;
  }
  function collect() {
    if (!pending.length) return;
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      for (const {query} of pending) gl.deleteQuery(query);
      pending.length = completions.length = 0;
      return;
    }
    const first = pending[0];
    if (!gl.getQueryParameter(first.query,gl.QUERY_RESULT_AVAILABLE)) return;
    const gpu = gl.getQueryParameter(first.query,gl.QUERY_RESULT)/1e6;
    gl.deleteQuery(first.query);
    pending.shift();
    if (!(gpu > 0)) return;
    // Some drivers count overlapping queue time against several draws.
    // A draw cannot take longer than its round trip. Bound the estimate
    // by sustained throughput as well, across two full queues of results.
    const now = performance.now(), elapsed = now-first.started;
    const pace = completions.length ? (now-completions[0])/completions.length : elapsed;
    if (completions.length === 2*maxPending) completions.shift();
    completions.push(now);
    observe(first.frame,Math.max(first.cpu,Math.min(elapsed,pace,gpu)));
  }
  function begin(clean) {
    clearTimeout(check);
    if (fence) { gl.deleteSync(fence); fence = undefined; }
    collect();
    started = performance.now();
    eligible = observe && clean;
    if (eligible && timer && pending.length < maxPending) {
      query = gl.createQuery();
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
    }
  }
  function end(time,level,drawn = true,width = gl.drawingBufferWidth) {
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    const cpu = performance.now()-started;
    if (!eligible || !drawn || gl.isContextLost()) {
      if (query) gl.deleteQuery(query);
      query = undefined;
      return;
    }
    const frame = { time, level, width, counts:counts?.() };
    if (query) {
      pending.push({query,frame,cpu,started});
      query = undefined;
    } else if (!timer && fence && sample++%3 === 0) {
      // The first signalled check bounds the time. Don't spin or poll after
      // the next picture starts. The cadence controller covers overruns.
      let lower = cpu;
      function poll() {
        const elapsed = performance.now()-started;
        if (elapsed > 80 || gl.isContextLost()) return;
        if (complete()) observe(frame,(lower+elapsed)/2);
        else {
          lower = elapsed;
          check = setTimeout(poll,4);
        }
      }
      check = setTimeout(poll,2);
    }
  }
  function dispose() {
    clearTimeout(check);
    if (fence) gl.deleteSync(fence);
    fence = undefined;
    for (const {query} of pending) gl.deleteQuery(query);
    pending.length = completions.length = 0;
  }
  return {begin,end,dispose,complete};
}

function browserIdle() {
  return new Promise(resolve => {
    if (document.hidden) return setTimeout(() => resolve(0),120);
    if (globalThis.requestIdleCallback) {
      requestIdleCallback(deadline => resolve(deadline.didTimeout ? 0 : deadline.timeRemaining()),{timeout:120});
    } else {
      // Give the player's animation callback the first turn on WebKit.
      requestAnimationFrame(stamp => setTimeout(() => resolve(stamp+16-performance.now())));
    }
  });
}

/** The time the browser is willing to give us before its next frame. Let a
 * timeout recheck cancellation, never authorize work in a busy interval.
 * An idle callback can arrive immediately after drawing, before the GPU
 * fence can signal. Retry within that same interval, as a new idle callback
 * may follow another draw and miss the free part of every single frame. */
export async function idleWindow(complete) {
  const left = await browserIdle();
  if (!complete || left < 4 || complete()) return left;
  const end = performance.now()+left;
  for (let check = 0; check < 2 && end-performance.now() > 4; check++) {
    const delay = Math.min(4,Math.max(1,(end-performance.now()-3)/(2-check)));
    await new Promise(done => setTimeout(done,delay));
    if (complete()) return end-performance.now();
  }
  return 0;
}
