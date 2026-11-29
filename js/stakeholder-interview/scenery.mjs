/** Mount only the current place's moving details. The base illustration is always present. */
export function bindScenery(button, setAmbientMotion) {
  if (!button) return () => {};
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const label = button.querySelector('span');
  const icon = button.querySelector('i');
  let region;
  let current;
  let layer;
  let art;
  let paused = false;
  let portrait = false;

  function update() {
    const reduced = document.documentElement.classList.contains('prm-reduce')
      || (window.__prefersReducedMotion?.() ?? preference.matches);
    const available = Boolean(current || portrait || art);
    const stopped = paused || reduced;
    const playing = available && !stopped && !document.hidden;
    region?.classList.toggle('is-moving', playing);
    setAmbientMotion(portrait && playing);
    if (art) {
      // Target the authored moving groups in the same SVG drawing. The plain URL is its still frame.
      const source = art.getAttribute('src').split('#')[0] + (playing ? '#in-motion' : '');
      if (art.getAttribute('src') !== source) art.setAttribute('src', source);
    }
    button.hidden = !available;
    button.disabled = reduced;
    label.textContent = reduced ? 'Scenery paused' : paused ? 'Play scenery' : 'Pause scenery';
    if (reduced) button.setAttribute('aria-description', 'Scenery is paused by the reduced motion preference.');
    else button.removeAttribute('aria-description');
    icon.classList.toggle('fa-play', stopped);
    icon.classList.toggle('fa-pause', !stopped);

    if (current && playing) {
      if (!layer) {
        layer = document.createElement('img');
        layer.className = 'interview-scene-motion';
        layer.alt = '';
        layer.decoding = 'async';
        layer.src = current.dataset.sceneryLayer;
        current.after(layer);
      }
    } else {
      layer?.remove();
      layer = null;
    }
  }

  button.addEventListener('click', () => { paused = !paused; update(); });
  preference.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new MutationObserver(update).observe(document.documentElement, {attributes:true, attributeFilter:['class']});

  return next => {
    region = next;
    portrait = region.hasAttribute('data-interview-stage');
    art = region.querySelector('[data-scenery-art]');
    const template = region.querySelector('template[data-scenery-layer]');
    if (template !== current) {
      layer?.remove();
      layer = null;
      current = template;
    }
    update();
  };
}
