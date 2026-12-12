import {supportsPopovers} from './overlays.mjs';

const selector = '[data-interview-help]';
let nextDescription = 0;

/** Keep control help available to assistive technology before the control receives focus. */
export function describeControl(control, text, container = control) {
  const description = document.createElement('span');
  description.id = 'interview-control-help-' + ++nextDescription;
  description.textContent = text;
  description.hidden = true;
  container.append(description);
  control.dataset.interviewHelp = text;
  toggleControlDescription(control, description.id, true);
  return control;
}

export function toggleControlDescription(control, id, present) {
  const ids = new Set((control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
  if (present) ids.add(id);
  else ids.delete(id);
  if (ids.size) control.setAttribute('aria-describedby', [...ids].join(' '));
  else control.removeAttribute('aria-describedby');
}

export function bindControlHelp(root) {
  for (const control of root.querySelectorAll(selector)) describeControl(control, control.dataset.interviewHelp, root);
  const tip = document.createElement('div');
  tip.className = 'interview-control-help';
  if (supportsPopovers) tip.setAttribute('popover', 'manual');
  // The same text is already associated with the control through its description.
  tip.setAttribute('aria-hidden', 'true');
  let trigger;
  let showTimer;
  let hideTimer;

  function dismiss() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    tip.remove();
    trigger = undefined;
  }

  function position() {
    if (!tip.isConnected) return;
    if (!trigger.getClientRects().length) {
      dismiss();
      return;
    }
    const bounds = trigger.getBoundingClientRect();
    const {clientWidth, clientHeight} = document.documentElement;
    const inset = 8;
    if (bounds.bottom <= 0 || bounds.top >= clientHeight) {
      dismiss();
      return;
    }
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const preferredLeft = bounds.left + (bounds.width - width) / 2;
    const left = Math.max(inset, Math.min(clientWidth - width - inset, preferredLeft));
    const above = bounds.top - height - inset;
    const below = bounds.bottom + inset;
    const placeBelow = above < inset;
    const top = placeBelow ? Math.max(inset, Math.min(below, clientHeight - height - inset)) : above;
    tip.toggleAttribute('data-below', placeBelow);
    tip.style.setProperty('--interview-help-x', left + 'px');
    tip.style.setProperty('--interview-help-y', top + 'px');
  }

  function show(control) {
    if (!control.getClientRects().length) return;
    trigger = control;
    tip.textContent = control.getAttribute('aria-description') || control.dataset.interviewHelp;
    // Keep help in the active dialog or popover so it stays reachable by the pointer.
    const layer = control.closest('.interview-overlay') ?? root;
    layer.append(tip);
    if (supportsPopovers) tip.showPopover();
    position();
  }

  function leave() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    // Give the pointer time to cross the gap between the control and its tooltip.
    hideTimer = setTimeout(dismiss, 180);
  }

  root.addEventListener('pointerover', event => {
    const control = event.target.closest(selector);
    if (event.pointerType === 'touch' || !control || control.contains(event.relatedTarget)) return;
    if (control === trigger && tip.isConnected) {
      clearTimeout(hideTimer);
      return;
    }
    if (trigger?.matches(':focus-visible')) return;
    dismiss();
    trigger = control;
    showTimer = setTimeout(() => show(control), 320);
  });
  root.addEventListener('pointerout', event => {
    const control = event.target.closest(selector);
    if (!control || control !== trigger || control.contains(event.relatedTarget)
        || tip.contains(event.relatedTarget) || control.matches(':focus-visible')) return;
    leave();
  });
  tip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  tip.addEventListener('pointerleave', () => {
    if (!trigger?.matches(':hover, :focus-visible')) leave();
  });
  root.addEventListener('focusin', event => {
    dismiss();
    if (event.target.matches(selector + ':focus-visible')) show(event.target);
  });
  root.addEventListener('focusout', event => {
    if (event.target === trigger && !trigger.matches(':hover') && !tip.matches(':hover')) dismiss();
  });
  root.addEventListener('click', event => { if (!tip.contains(event.target)) dismiss(); }, true);
  root.addEventListener('beforetoggle', event => {
    if (event.target !== tip && event.newState === 'closed' && event.target.contains(trigger)) dismiss();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !trigger) return;
    if (tip.isConnected) {
      event.preventDefault();
      event.stopPropagation();
    }
    dismiss();
  }, true);
  document.addEventListener('scroll', position, true);
  window.addEventListener('resize', position);
}
