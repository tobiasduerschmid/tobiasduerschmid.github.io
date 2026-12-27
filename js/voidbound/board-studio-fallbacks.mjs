/**
 * What the board does for Architecture Studio where the Studio's mission mode cannot do it yet (design section 25).
 * Each fallback is one small function, so that it can go when mission mode learns the thing itself:
 *
 * - hideStudioChrome(frameDocument): the mission's own keys hide the site's bar, undo and redo, Overlays, More, the
 *   help buttons, the ports and the toasts, and fill the frame with the canvas (dead-air-board.mjs). No key hides the
 *   zoom row, the views' switch, the save status, a card's corner icon or the context menu; the board hides those with
 *   a stylesheet in the frame, which also lets presses fall through the tactic's row and a line's labels.
 * - studioShowsTimeout(): the heartbeat timeout lives on the watchdog's component type, which Properties does not
 *   offer in a mission; the board's dial sets it.
 * - watchRefusals(frameDocument, onRefusal): the Studio says why it refused an edit only in its own problems panel,
 *   which the board's frame hides; the board hears the sentence there and says it in Kite's column.
 * - fitIfCut(frameDocument): the Studio keeps its camera after an edit; the board fits again when a part is cut off.
 * - hostBox(frameDocument, hostId): where the Studio draws a computer in the open view, for Mara's pins (the Studio
 *   has no badge of the page's own on a part).
 */

const CHROME_STYLE_ID = 'board-studio-chrome';
const ALWAYS_HIDDEN = [
  // The zoom row (zoom, Fit, undo and redo): with `fill` it lies over the canvas and Fit keeps the drawing clear of it,
  // which costs the diagram about 85 px of height. The board fits the diagram itself, and its own Undo presses the
  // Studio's (board-view.mjs `ctx.studio.undo`).
  '.studio-float-row-bottom',
  // The views' switch: the board shows its own in the phases' row (board-view.mjs), which gives the diagram its height.
  '.studio-views-panel',
  // The save status ("Kept in this exercise until you reload"), which `toasts: false` leaves.
  '.studio-status-line',
  // Each card's corner icon, which opens a part's behaviour sheet, and the context menu (Open behavior, Code, Rename,
  // Delete): ways into the full Studio that no line of Kite's introduces and no board key brings the student back from.
  '.studio-diagram-open',
  '.studio-context-menu',
];
// Text on the diagram that reads as a key but opens nothing the board offers: the tactic's row on a card and the
// labels on a line («queued»). A press on them falls through to the part or the canvas under them.
const NOT_PRESSED = ['.studio-diagram-overlay-link', '.studio-diagram-edge-caption', '.studio-diagram-edge-tags'];

/**
 * Hides the Studio's controls that the board does not need. A pipeline stage (exercise 2, `pipeline: true`) keeps the
 * fold's Open and Fold controls (`.studio-diagram-open`), the build bar with its palette and Pause, and the zoom row is
 * the mission's own to hide (`show.canvas: false`); only the views' switch and the save status go (studio-interface.md
 * section 6a).
 */
const PIPELINE_HIDDEN = ['.studio-views-panel', '.studio-status-line', '.studio-context-menu'];
export function hideStudioChrome(frameDocument, { pipeline = false } = {}) {
  if (!frameDocument?.head) return;
  let style = frameDocument.getElementById(CHROME_STYLE_ID);
  if (!style) {
    style = frameDocument.createElement('style');
    style.id = CHROME_STYLE_ID;
    frameDocument.head.append(style);
  }
  style.textContent = pipeline ? `${PIPELINE_HIDDEN.join(', ')} { display: none !important; }`
    : `${ALWAYS_HIDDEN.join(', ')} { display: none !important; } ${NOT_PRESSED.join(', ')} { pointer-events: none !important; }`;
}

/** Whether the Studio itself offers the heartbeat timeout in a mission. */
export const studioShowsTimeout = () => false;

/** The box of the computer `hostId` in the Studio's open view, in the frame's own coordinates, or null. */
export function hostBox(frameDocument, hostId) {
  const label = frameDocument?.querySelector(`[data-diagram-select-node="host:${hostId}"]`);
  const node = label?.closest('[data-diagram-node], g, .studio-diagram-node') ?? label;
  const box = node?.getBoundingClientRect();
  return box && box.width ? box : null;
}

/**
 * Fits the open diagram again when a part of it lies outside the canvas (the Studio keeps its camera after an edit, so
 * a computer that grew can be cut off). Returns whether it fitted. With the zoom row hidden, its Fit is still the
 * Studio's own.
 */
export function fitIfCut(frameDocument) {
  const viewport = frameDocument?.querySelector('.studio-diagram-viewport')?.getBoundingClientRect();
  if (!viewport?.width) return false;
  const cut = [...frameDocument.querySelectorAll('.studio-diagram-node')].some(node => {
    const box = node.getBoundingClientRect();
    return box.width && (box.left < viewport.left - 1 || box.top < viewport.top - 1 || box.right > viewport.right + 1 || box.bottom > viewport.bottom + 1);
  });
  if (cut) frameDocument.querySelector('[data-studio-diagram-fit]')?.click();
  return cut;
}

/**
 * Calls `onRefusal(sentence)` each time the Studio shows a new notice that it refused an edit (its problems panel's
 * edit notice: a given part, or an edit that leaves the design invalid). Returns a function that stops listening.
 */
export function watchRefusals(frameDocument, onRefusal) {
  if (!frameDocument?.body) return () => {};
  let last = '';
  const observer = new frameDocument.defaultView.MutationObserver(() => {
    const notice = frameDocument.getElementById('architecture-studio-edit-notice');
    const sentence = notice?.textContent.trim() ?? '';
    if (sentence && sentence !== last) onRefusal(sentence);
    last = sentence;
  });
  observer.observe(frameDocument.body, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
