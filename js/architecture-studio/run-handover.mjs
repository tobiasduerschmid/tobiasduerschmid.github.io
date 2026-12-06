// The handover of a design from the Studio to the page where the student writes and runs it in Python
// (/SEBook/tools/architecture-studio-run). The Studio opens the page in a new tab and offers the design until the
// page says it has it; the page announces that it is ready, takes the design from the first message of its opener's
// origin, and keeps it in its tab for a reload. Only the design document travels; the page generates the rest.

import { printDesignDsl } from './studio-dsl.mjs';

/** The messages of the handover, all of them `postMessage`d to the same origin only. */
export const runMessages = Object.freeze({
  design: 'architecture-studio-run-design',
  ready: 'architecture-studio-run-ready',
  received: 'architecture-studio-run-received',
  error: 'architecture-studio-run-error',
});

/** Where the page keeps the design for a reload of its tab (sessionStorage), and the window name that seeds it. */
export const runPayloadKey = 'architecture-studio-run-payload';
export const runPayloadWindowPrefix = 'architecture-studio-run-payload:';

/** How often, and how many times, the Studio offers the design while the page loads. */
const offerEveryMs = 250;
const offers = 80;

/**
 * Open the run page for `model` in a new tab, with the Studio's theme, and hand the design over.
 * @param {object} model The design document.
 * @param {{ url: string, dark: boolean, onError: (message: string) => void }} options `url`: the run page's address.
 * @returns {boolean} False when the browser blocked the new tab.
 */
export function openRunPage(model, { url, dark, onError }) {
  const address = new URL(url, window.location.href);
  address.searchParams.set('dark', dark ? '1' : '0');
  const source = printDesignDsl(model);
  const payload = { type: runMessages.design, source };
  const opened = window.open('about:blank', '_blank');
  if (!opened) return false;
  // A cross-origin-isolation reload of the page can detach it from its opener; the window name survives it.
  try {
    opened.name = runPayloadWindowPrefix + source;
  } catch {
    // The name is a fallback; the message below is the handover.
  }
  opened.location.href = address.href;

  let delivered = false;
  let attempts = 0;
  const offer = () => {
    if (delivered || opened.closed) return;
    try {
      opened.postMessage(payload, window.location.origin);
    } catch {
      // Not loaded yet, or another origin while it navigates: the next offer tries again.
    }
  };
  const stop = () => {
    delivered = true;
    window.removeEventListener('message', listen);
    window.clearInterval(timer);
  };
  function listen(event) {
    if (event.origin !== window.location.origin || event.source !== opened) return;
    const type = event.data?.type;
    if (type === runMessages.ready) offer();
    else if (type === runMessages.received) stop();
    else if (type === runMessages.error) {
      stop();
      onError(String(event.data.message ?? 'The run page could not start.'));
    }
  }
  window.addEventListener('message', listen);
  const timer = window.setInterval(() => {
    attempts += 1;
    if (attempts >= offers || opened.closed) stop();
    else offer();
  }, offerEveryMs);
  return true;
}
