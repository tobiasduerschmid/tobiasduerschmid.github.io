import { phoneQuery } from './editor-panels.mjs';
import { keepTabInside, setModal } from './sheet-focus.mjs';

/**
 * The Properties card's own controls.
 *
 * Over the canvas the card floats at the right while an element is selected (css/architecture-studio-workspace.css):
 * *Collapse properties* shrinks it to its heading row and back, and *Close properties* asks the editor to `dismiss` it
 * (the editor clears the selection). On a phone (phoneQuery) the card is instead a bottom sheet opened on demand
 * (css/architecture-studio-phone.css), from the *Properties* toggle at the end of the selection toolbar, which CSS
 * shows only there. Open, the sheet is a modal dialog: focus moves to its heading, Tab stays inside it, and Esc or
 * *Close properties* closes it and returns focus to the toggle, keeping the selection.
 *
 * @param {HTMLElement} root The Studio.
 * @param {{ dismiss(): void }} host
 */
export function mountStudioPropertiesDrawer(root, host) {
  const toggle = root.querySelector('[data-studio-properties-toggle]');
  const close = root.querySelector('[data-studio-properties-close]');
  const collapse = root.querySelector('[data-studio-properties-collapse]');
  const panel = root.querySelector('[data-studio-properties-panel]');
  const body = root.querySelector(`#${collapse.getAttribute('aria-controls')}`);
  const heading = panel.querySelector('h3');
  const phone = root.ownerDocument.defaultView.matchMedia(phoneQuery);
  const isDrawer = () => phone.matches;
  const isOpen = () => root.classList.contains('studio-properties-open');

  function setOpen(open, focus) {
    toggle.setAttribute('aria-expanded', String(open));
    root.classList.toggle('studio-properties-open', open);
    setModal(panel, open && isDrawer());
    if (!focus) return;
    if (open) {
      heading.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    } else toggle.focus();
  }

  function setCollapsed(collapsed) {
    collapse.setAttribute('aria-expanded', String(!collapsed));
    body.hidden = collapsed;
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true', true));
  collapse.addEventListener('click', () => setCollapsed(collapse.getAttribute('aria-expanded') === 'true'));
  close.addEventListener('click', () => {
    if (isDrawer()) setOpen(false, true);
    else host.dismiss();
  });
  panel.addEventListener('keydown', event => {
    if (!isDrawer() || !isOpen()) return;
    keepTabInside(panel, event);
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    // The sheet is the innermost open thing: Esc closes it and nothing beneath it.
    event.preventDefault();
    setOpen(false, true);
  });
  // Across the phone boundary the card is a sheet or a floating card; a sheet left open becomes neither.
  phone.addEventListener('change', () => setOpen(false, panel.contains(root.ownerDocument.activeElement) && isDrawer()));

  return {
    close: () => setOpen(false),
    /** Whether the card shows its fields now: not hidden, not collapsed, and open where it opens on demand. */
    shown: () => !panel.hidden && panel.getClientRects().length > 0 && !body.hidden && (!isDrawer() || isOpen()),
    /**
     * Expand a collapsed card, and open it where it opens on demand, before focus moves into one of its fields; with
     * `focus`, an opened sheet takes focus on its heading.
     */
    expand({ focus = false } = {}) {
      setCollapsed(false);
      if (isDrawer() && !isOpen()) setOpen(true, focus);
    },
    update(hasSelection) {
      toggle.hidden = !hasSelection;
      if (!hasSelection) setOpen(false);
    },
  };
}
