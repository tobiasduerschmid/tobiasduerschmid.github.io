/**
 * What the board does for Architecture Studio where the Studio's mission mode cannot do it yet (design section 25).
 * Each fallback is one small function, so that it can go when mission mode learns the thing itself:
 *
 * - hideStudioChrome(frameDocument): the mission's own keys hide the site's bar, undo and redo, Overlays, More, the
 *   help buttons, the ports and the toasts, and fill the frame with the canvas (dead-air-board.mjs). No key hides the
 *   zoom row, the views' switch or the save status; the board hides those with a stylesheet in the frame.
 * - canDragPart(partId): the Studio draws a warm spare in Deployment read-only (a tactic, not the student, places it),
 *   so it can be moved only with the board's own control (Move a part), which every part also has.
 * - studioShowsTimeout(): the heartbeat timeout lives on the watchdog's component type, which Properties does not
 *   offer in a mission; the board's dial sets it.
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
];

/** Hides the Studio's controls that the board does not need. */
export function hideStudioChrome(frameDocument) {
  if (!frameDocument?.head) return;
  let style = frameDocument.getElementById(CHROME_STYLE_ID);
  if (!style) {
    style = frameDocument.createElement('style');
    style.id = CHROME_STYLE_ID;
    frameDocument.head.append(style);
  }
  style.textContent = `${ALWAYS_HIDDEN.join(', ')} { display: none !important; }`;
}

/** Whether the Studio lets the student drag this part to another computer in Deployment. */
export const canDragPart = partId => partId !== 'spare';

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
