import {openOverlay} from './overlays.mjs';

export function plainActivation(event) {
  return event.isTrusted && !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Enter on the first deliberate interaction with a directly opened interview. */
export function bindInterviewFullscreen(root) {
  const host = window.frameElement;
  if (host?.matches('[data-interview-launch-frame]')) {
    const returnToList = () => host.dispatchEvent(new Event('interview-exit'));
    root.querySelector('.interview-exit').addEventListener('click', event => {
      if (!plainActivation(event)) return;
      event.preventDefault();
      returnToList();
    });
    root.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || host.ownerDocument.fullscreenElement) return;
      if (root.querySelector('dialog[open], ' + openOverlay) || event.target.closest('input, select, textarea, [contenteditable]')) return;
      event.preventDefault();
      returnToList();
    });
    return;
  }

  const starts = '[data-opening-play], [data-opening-next], [data-opening-skip], [data-watch-opening], [data-person], [data-turn], [data-stage-play], [data-repeat]';
  function enterFullscreen(event) {
    if (!plainActivation(event)) return;
    const manual = event.target.closest('[data-browser-fullscreen]');
    if (!manual && !event.target.closest(starts)) return;
    root.removeEventListener('click', enterFullscreen, true);
    if (!manual && document.fullscreenEnabled) void window.BrowserFullscreen?.enter();
  }
  root.addEventListener('click', enterFullscreen, true);
}
