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
    label.textContent = active ? 'Exit full screen' : 'Full screen';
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

  // Over the window, Escape leaves full screen once nothing open inside the Studio has used it.
  document.addEventListener('keydown', event => {
    if (!active || browserFullScreen || event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (event.target instanceof Element && event.target.closest('dialog[open], details.studio-popover[open]')) return;
    event.preventDefault();
    leave();
  });
}
