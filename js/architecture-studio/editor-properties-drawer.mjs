/**
 * The Properties drawer of a narrow full screen: the canvas keeps the screen until the student opens Properties.
 * CSS shows the toggle and close buttons only there; elsewhere Properties sits below or beside the canvas.
 */
export function mountStudioPropertiesDrawer(root) {
  const toggle = root.querySelector('[data-studio-properties-toggle]');
  const close = root.querySelector('[data-studio-properties-close]');
  const panel = root.querySelector('[data-studio-properties-panel]');
  const heading = panel.querySelector('h3');

  function setOpen(open, focus) {
    toggle.setAttribute('aria-expanded', String(open));
    root.classList.toggle('studio-properties-open', open);
    if (!focus) return;
    if (open) {
      heading.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    } else toggle.focus();
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true', true));
  close.addEventListener('click', () => setOpen(false, true));

  return {
    close: () => setOpen(false),
    update(hasSelection) {
      toggle.hidden = !hasSelection;
      if (!hasSelection) setOpen(false);
    },
  };
}
