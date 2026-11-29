/* Whole-page browser fullscreen preserves the page's panes, overlays and controls. */
(function () {
  'use strict';
  const host = window.frameElement;
  const root = host?.matches('[data-interview-launch-frame]') ? host : document.documentElement;
  const fullscreenDocument = root.ownerDocument;
  const buttons = document.querySelectorAll('[data-browser-fullscreen]');
  if (!buttons.length) return;
  const status = document.getElementById('browser-fullscreen-status');
  let pending = false;
  let exitRequested = false;

  function synchronize() {
    const active = fullscreenDocument.fullscreenElement === root;
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('[data-fullscreen-label]').textContent = active ? 'Exit full screen' : 'Full screen';
      button.querySelector('i').className = active ? 'fa fa-compress' : 'fa fa-expand';
    });
    if (window.dismissAccessibleTooltips) window.dismissAccessibleTooltips();
  }

  async function change(active) {
    if (pending) {
      if (!active) exitRequested = true;
      return false;
    }
    if (active && fullscreenDocument.fullscreenElement === root) return true;
    if (!active && fullscreenDocument.fullscreenElement !== root) return false;
    pending = true;
    status.textContent = '';
    try {
      if (active) {
        if (!root.requestFullscreen) throw new Error('Fullscreen unavailable');
        await root.requestFullscreen();
      } else {
        await fullscreenDocument.exitFullscreen();
      }
      return true;
    } catch (error) {
      status.textContent = active
        ? 'The browser could not enter fullscreen. You can continue here or try the Full screen button.'
        : 'The browser could not exit fullscreen. Use the browser’s fullscreen exit control.';
      return false;
    } finally {
      pending = false;
      synchronize();
      if (exitRequested) {
        exitRequested = false;
        await change(false);
      }
    }
  }

  window.BrowserFullscreen = { enter: () => change(true), exit: () => change(false) };
  buttons.forEach(button => button.addEventListener('click', () => change(fullscreenDocument.fullscreenElement !== root)));
  fullscreenDocument.addEventListener('fullscreenchange', synchronize);
  if (fullscreenDocument !== document) {
    window.addEventListener('pagehide', () => fullscreenDocument.removeEventListener('fullscreenchange', synchronize), {once:true});
  }
  synchronize();
})();
