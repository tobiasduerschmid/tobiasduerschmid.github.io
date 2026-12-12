export const supportsPopovers = typeof HTMLElement.prototype.showPopover === 'function'
  && typeof HTMLElement.prototype.hidePopover === 'function'
  && 'popoverTargetElement' in HTMLButtonElement.prototype && CSS.supports('selector(:popover-open)');

export const openOverlay = supportsPopovers ? '.interview-overlay:popover-open' : '.interview-overlay[open]';

export function showOverlay(panel) {
  if (supportsPopovers) panel.showPopover();
  else {
    // The debrief takes the notebook's place. Restore focus to its opener first.
    panel.parentElement.querySelector(openOverlay)?.close();
    panel.showModal();
  }
}

export function closeOverlay(panel) {
  if (supportsPopovers) panel.hidePopover();
  else panel.close();
}

/** Older browsers can provide focus management and Escape through a native dialog. */
export function bindOverlayFallback(root) {
  if (supportsPopovers) return;
  for (const panel of root.querySelectorAll('.interview-overlay[popover]')) {
    const dialog = document.createElement('dialog');
    panel.removeAttribute('popover');
    for (const {name, value} of panel.attributes) dialog.setAttribute(name, value);
    dialog.append(...panel.childNodes);
    panel.replaceWith(dialog);
  }
  for (const button of root.querySelectorAll('[popovertarget]')) {
    const panel = document.getElementById(button.getAttribute('popovertarget'));
    button.removeAttribute('popovertarget');
    if (button.getAttribute('popovertargetaction') === 'hide') {
      button.addEventListener('click', () => closeOverlay(panel));
    } else {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', panel.id);
      button.addEventListener('click', () => {
        // Safari does not focus a tapped button. Give the dialog a place to return to.
        button.focus({preventScroll:true});
        showOverlay(panel);
      });
    }
  }
}
