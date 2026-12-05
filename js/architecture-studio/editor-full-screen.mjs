import { openThings } from './escape-order.mjs';
import { setTooltip } from './editor-tooltip.mjs';


/**
 * Full screen for the whole workspace, in every view. The Studio asks the browser for element full screen; where the
 * browser has none or refuses (Safari on iPhone), the same layout covers the window instead and Escape leaves it.
 * `onChange(active)` runs after every change.
 */
export function mountStudioFullScreen(root, { onChange = () => {} } = {}) {
  const document = root.ownerDocument;
  const toggle = root.querySelector('[data-studio-full-screen]');
  const label = toggle.querySelector('[data-studio-full-screen-label]');
  let active = false;
  let browserFullScreen = false;

  function show(next) {
    if (next === active) return;
    active = next;
    root.classList.toggle('studio-full-screen', active);
    // The toggle shows only its icon in the run panel; its tooltip names it as its label does.
    label.textContent = active ? 'Exit full screen' : 'Full screen';
    setTooltip(toggle, label.textContent);
    onChange(active);
  }

  async function enter() {
    show(true);
    if (!document.fullscreenEnabled || typeof root.requestFullscreen !== 'function') return;
    try {
      await root.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      // The browser refused: the window-filling layout already shown stays.
    }
  }

  function leave() {
    show(false);
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
  }

  toggle.addEventListener('click', () => (active ? leave() : enter()));

  // The browser leaves its own full screen on Escape or from its own controls; follow it.
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === root) {
      browserFullScreen = true;
      return;
    }
    if (!browserFullScreen) return;
    browserFullScreen = false;
    show(false);
  });

  // Over the window, Escape leaves full screen last (spec section 8): on the window, so it runs after every handler on
  // the document and below that closes a box, the Menu, a popover or a dialog first. Anything such still open (focus
  // elsewhere, nothing closed it) keeps the full screen too.
  document.defaultView.addEventListener('keydown', event => {
    if (!active || browserFullScreen || event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (document.querySelector('dialog[open]') || root.querySelector(openThings)) return;
    event.preventDefault();
    leave();
  });
}
