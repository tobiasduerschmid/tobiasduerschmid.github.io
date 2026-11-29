/** Keep canvas focus and the narrow Properties disclosure independent of the design. */
export function mountStudioCanvasMode(root) {
  const mode = root.querySelector('[data-studio-canvas-mode]');
  const properties = root.querySelector('[data-studio-properties-toggle]');
  const close = root.querySelector('[data-studio-properties-close]');
  const panel = root.querySelector('[data-studio-properties-panel]');
  const heading = panel.querySelector('h3');
  let active = false;

  function setProperties(open, focus) {
    properties.setAttribute('aria-expanded', String(open));
    root.classList.toggle('studio-properties-open', open);
    if (!focus) return;
    if (open) {
      heading.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    } else properties.focus();
  }

  function setActive(next) {
    active = next;
    root.classList.toggle('studio-canvas-mode', active);
    mode.textContent = active ? 'Exit canvas' : 'Canvas';
    mode.setAttribute('aria-label', active ? 'Exit canvas mode' : 'Canvas mode');
    if (!active) setProperties(false);
  }

  mode.addEventListener('click', () => {
    setActive(!active);
    if (active) root.scrollIntoView({ block: 'start' });
  });
  properties.addEventListener('click', () => setProperties(properties.getAttribute('aria-expanded') !== 'true', true));
  close.addEventListener('click', () => setProperties(false, true));

  return {
    exit: () => setActive(false),
    closeProperties: () => setProperties(false),
    update(hasSelection) {
      properties.hidden = !hasSelection;
      if (!hasSelection) setProperties(false);
    },
  };
}
