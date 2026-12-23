// Media keys, headsets and the sound controls of the system act on the whole
// film. Without handlers a browser would pause only some of its sounds.
const session = navigator.mediaSession;

function handle(action, handler) {
  try { session?.setActionHandler(action, handler); } catch { /* This browser does not know the action. */ }
}

/** `setPaused` is called with true or false whenever somebody outside the page asks for it. */
export function takeMediaKeys(setPaused) {
  handle('play', () => setPaused(false));
  handle('pause', () => setPaused(true));
  handle('stop', () => setPaused(true));
}

/** Says what the film does now, so that the next key asks for the opposite. */
export function tellMediaKeys(state) {
  if (session) session.playbackState = state;
}

export function returnMediaKeys() {
  for (const action of ['play', 'pause', 'stop']) handle(action, null);
  tellMediaKeys('none');
}
