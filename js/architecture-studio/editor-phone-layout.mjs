/**
 * The moves of the phone layout (spec section 9, css/architecture-studio-phone.css). On a phone a few controls change
 * places, so each keeps one place in the reading order and needs no copy:
 * - the design name heads the Menu, then its *Find*, the Version control, *Run readiness*, the simulation help and
 *   *Auto-run simulation*;
 * - the design path goes below the top bar;
 * - the canvas panel keeps *Undo*, *Redo*, *Fit* and *More canvas actions*, under which go the zoom, *Overlays*, the
 *   canvas help and *Hide panels*.
 * Each returns to its place on a wider window. A moved control that had focus keeps it. editor-top-row.mjs owns the
 * sequence: it calls `arrange` at the start of every layout pass, before it measures the top row.
 */
export function createStudioPhoneLayout(root) {
  const document = root.ownerDocument;
  const get = selector => root.querySelector(selector);
  const menuHead = get('[data-studio-menu-head]');
  const topRow = get('.studio-float-row-top');
  const more = get('[data-studio-canvas-more] > .studio-popover-body');
  const moves = [
    [get('[data-studio-title]'), element => menuHead.prepend(element)],
    [get('[data-studio-version]'), element => menuHead.append(element)],
    [get('[data-studio-readiness]'), element => menuHead.append(element)],
    [get('[data-studio-hint="run"]'), element => menuHead.append(element)],
    // Auto-run (on by default, so it shows from the start) joins them: the phone's top bar has room for Run only.
    [get('[data-studio-auto-run]'), element => menuHead.append(element)],
    [get('[data-studio-guide]'), element => topRow.after(element)],
    [get('[data-studio-canvas-controls] .studio-zoom'), element => more.prepend(element)],
    [get('[data-studio-overlays]'), element => more.append(element)],
    [get('[data-studio-hint="diagram"]'), element => more.append(element)],
    [get('[data-studio-hide-panels]'), element => more.append(element)],
  ].map(([element, place]) => {
    // A marker holds each control's place on a wider window.
    const home = document.createComment(' phone layout: home ');
    element.before(home);
    return { element, place, home };
  });
  let arranged = false;

  return {
    /** Put each control in its phone place (`phone`) or back home; nothing moves while that is where they are. */
    arrange(phone) {
      if (phone === arranged) return;
      arranged = phone;
      const focused = document.activeElement;
      for (const { element, place, home } of moves) {
        if (phone) place(element);
        else home.after(element);
      }
      if (focused !== document.activeElement && focused?.isConnected && focused.getClientRects().length) {
        focused.focus({ preventScroll: true });
      }
    },
  };
}
