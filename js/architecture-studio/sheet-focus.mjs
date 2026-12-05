/**
 * Focus inside a phone's bottom sheet (the Add sheet, the Properties sheet), which acts as a modal dialog: Tab and
 * Shift+Tab cycle among the sheet's shown controls and never leave it while it is open.
 */
const focusable = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Keep a Tab keydown `event` inside `sheet`: past its last control focus wraps to its first, and back. */
export function keepTabInside(sheet, event) {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  const controls = [...sheet.querySelectorAll(focusable)].filter(control => control.getClientRects().length > 0);
  const active = sheet.ownerDocument.activeElement;
  const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  // The next control in the direction of travel, inside the sheet; none means the browser would leave it.
  const next = event.shiftKey
    ? controls.filter(control => control !== active && precedes(control, active)).at(-1)
    : controls.find(control => control !== active && precedes(active, control));
  if (next && sheet.contains(active)) return;
  event.preventDefault();
  (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
}

/** Mark `sheet` as a modal dialog while `modal`, and as the labelled region it otherwise is. */
export function setModal(sheet, modal) {
  if (modal) {
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
  } else {
    sheet.removeAttribute('role');
    sheet.removeAttribute('aria-modal');
  }
}
