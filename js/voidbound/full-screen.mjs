// The voyage plays in full screen. The whole page is shown that way, so it lasts through every dialog that follows.
const root = document.documentElement;
const change = root.requestFullscreen ? 'fullscreenchange' : 'webkitfullscreenchange';
const shown = () => document.fullscreenElement ?? document.webkitFullscreenElement;

/** Has to be called from a click or a key, or the browser refuses. */
export async function enterFullScreen() {
  if (shown()) return;
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  try {
    await request?.call(root);
  } catch {
    // A browser or embedding page may deny the request. Continue in the current viewport.
  }
}

/** Makes CONTROL a button that shows the page in full screen, or no longer. A phone that cannot do that gets no button. */
export function fullScreenControl(control) {
  if (!(root.requestFullscreen ?? root.webkitRequestFullscreen)) return control.remove();
  const name = () => { control.textContent = shown() ? 'Leave full screen' : 'Full screen'; };
  control.onclick = () => shown() ? (document.exitFullscreen ?? document.webkitExitFullscreen).call(document) : enterFullScreen();
  document.addEventListener(change, name);
  name();
}

/**
 * The browser puts the page above an open dialog when it goes to full screen. This returns ROOM, a modal dialog, to the
 * top as it was. ROOM gets a close event from this while it is open.
 */
export function keepAboveFullScreen(room) {
  document.addEventListener(change, () => {
    if (!room.open || shown() !== root) return;
    const focus = document.activeElement, scroll = room.scrollTop;
    room.close();
    // Flush the closed layout once on entry. If Chromium coalesces both
    // states, the film’s size container can lose its picture and captions.
    void room.offsetHeight;
    room.showModal();
    if (room.contains(focus)) focus.focus({ preventScroll: true });
    room.scrollTop = scroll;
  });
}
