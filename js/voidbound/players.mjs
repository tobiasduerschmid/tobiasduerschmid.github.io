// Safari, and with it every browser on an iPhone or iPad, lets an audio element start by itself only if it was made
// during a press. The game makes most of its players later: for the next scene of the film, or for what Kite says once
// a run is over. So each press on the page also makes a few players in advance, and whoever needs one takes it here.

// More than the film has recordings, because it plays from a single press.
const ENOUGH = 24;
const ready = [];

function prepare(event) {
  // A player made while the browser does not count the press would be refused later, like any other.
  if (!(navigator.userActivation?.isActive ?? event.isTrusted)) return;
  while (ready.length < ENOUGH) ready.push(new Audio());
}
for (const kind of ['click', 'keydown']) globalThis.document?.addEventListener(kind, prepare, { capture: true });

/** An audio element for the recording at `url`. */
export function playerFor(url) {
  const audio = ready.pop() ?? new Audio();
  audio.preload = 'auto';
  audio.src = url;
  return audio;
}
