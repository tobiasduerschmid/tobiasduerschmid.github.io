/**
 * Which open thing an Escape closes (spec section 8). Escape closes the innermost open thing first: the one that holds
 * focus, else in order a nested parts box, its parts box, the Menu or a popover, and in the window-covering full screen
 * the full screen last. Each closer listens on the document, so it hears Escape wherever focus is in the Studio, and
 * asks `studioEscape` whether this Escape is the Studio's and `focusedOpen` whether another open thing holds focus,
 * which then closes first.
 */

/** Everything open that Escape closes before it leaves full screen. */
export const openThings = [
  '[data-studio-parts-box]:not([hidden])',
  '[data-studio-menu]:not([hidden])',
  '[data-studio-view-fold][aria-expanded="true"]',
  '[data-studio-view-fold][aria-expanded="true"] + .studio-view-switch',
  'details.studio-popover[open]',
  'details.studio-guide-overview[open]',
  '[data-studio-component-menu]:not([hidden])',
].join(', ');

/**
 * Whether the Escape keydown `event` is for the Studio `root` to use: nothing used it, no dialog is open, and focus is
 * inside the Studio or on nothing (the page's body), so an Escape pressed in the rest of the page never pulls focus in.
 */
export function studioEscape(root, event) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || root.classList.contains('studio-proposal-open')) return false;
  const document = root.ownerDocument;
  if (document.querySelector('dialog[open]')) return false;
  const active = document.activeElement;
  return !active || active === document.body || root.contains(active);
}

/** The open thing (see openThings) that holds focus inside `root`, or null. */
export function focusedOpen(root) {
  const active = root.ownerDocument.activeElement;
  return active && root.contains(active) ? active.closest(openThings) : null;
}

/** Whether `own`, an element of the open thing a closer owns, may close: no other open thing holds focus. */
export function closesFirst(root, own) {
  const holder = focusedOpen(root);
  return !holder || own.contains(holder) || holder.contains(own);
}
