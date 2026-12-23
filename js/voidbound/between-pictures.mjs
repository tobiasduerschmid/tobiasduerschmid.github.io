/** Resolves when the page has a moment to spare between two pictures. */
export function betweenFrames() {
  return new Promise(resolve => {
    if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 150 });
    else window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
}

/**
 * The same, but only once the graphics card has done everything it was given so
 * far. Work that is handed over faster piles up, and the running film waits
 * behind it. `stop` says that nobody waits any more.
 */
export async function cardIsFree(gl, stop) {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  do await betweenFrames();
  while (!stop() && gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED);
  gl.deleteSync(mark);
}
