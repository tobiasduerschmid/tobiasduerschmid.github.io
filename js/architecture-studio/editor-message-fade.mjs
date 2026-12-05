/**
 * Passing messages fade from sight a few seconds after they appear: the status line ("Draft saved in this browser.")
 * and the gesture strip ("Moved component12."). A faded message stays in its live region, unseen, so a screen reader
 * has heard it and can still read it. A message holds while the pointer is over it or focus is inside its panel, and an
 * instruction for a gesture in progress (the strip shows Cancel gesture or Create connected element) never fades.
 * Problems are an alert elsewhere and are not touched here.
 */
export const messageFadeDelay = 5000;

/** The fade-out's length: the transition the stylesheet gives, 0 with reduced motion. */
function fadeDuration() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400;
}

export function mountStudioMessageFade(root, { delay = messageFadeDelay } = {}) {
  const watch = [
    { panel: root.querySelector('.studio-status-panel'), message: root.querySelector('.studio-status-line') },
    { panel: root.querySelector('.studio-gesture-panel'), message: root.querySelector('[data-studio-diagram-status]') },
  ].filter(({ panel, message }) => panel && message);

  for (const entry of watch) {
    const { panel, message } = entry;
    let timer;
    const held = () => panel.matches(':hover, :focus-within') ||
      [...panel.querySelectorAll('.studio-gesture-actions button')].some(button => !button.hidden);
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (held()) return;
        // Fade out first (CSS opacity transition, none with reduced motion), then leave sight.
        message.classList.add('is-fading');
        timer = setTimeout(() => {
          message.classList.remove('is-fading');
          message.classList.add('is-faded');
        }, fadeDuration());
      }, delay);
    };
    const show = () => {
      message.classList.remove('is-faded', 'is-fading');
      if (message.textContent.trim()) schedule();
      else clearTimeout(timer);
    };
    new MutationObserver(show).observe(message, { childList: true, characterData: true, subtree: true });
    // A gesture ending (its buttons hide) or the pointer or focus leaving lets the message fade from then on.
    new MutationObserver(() => { if (!message.classList.contains('is-faded') && message.textContent.trim()) schedule(); })
      .observe(panel, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    panel.addEventListener('pointerenter', () => {
      if (message.classList.contains('is-fading')) { clearTimeout(timer); message.classList.remove('is-fading'); }
    });
    panel.addEventListener('pointerleave', () => { if (!message.classList.contains('is-faded')) schedule(); });
    panel.addEventListener('focusout', event => {
      if (!panel.contains(event.relatedTarget) && !message.classList.contains('is-faded')) schedule();
    });
    if (message.textContent.trim()) schedule();
  }
}
