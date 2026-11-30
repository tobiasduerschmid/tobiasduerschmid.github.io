import {mountMotionLayer} from './motion-layer.mjs';

/** Mount only the current place's moving details. The base illustration is always present. */
export function bindScenery(button, setAmbientMotion) {
  if (!button) return () => {};
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const label = button.querySelector('span');
  const icon = button.querySelector('i');
  let region;
  let current;
  let layer;
  let failed;
  let art;
  let paused = false;
  let portrait = false;

  function useMotionFrame(artwork, moving) {
    if (!artwork) return;
    // Only hide the authored still details once their moving counterparts can be painted.
    const source = artwork.getAttribute('src').split('#')[0] + (moving ? '#in-motion' : '');
    if (artwork.getAttribute('src') !== source) artwork.setAttribute('src', source);
  }

  function update() {
    const reduced = document.documentElement.classList.contains('prm-reduce')
      || (window.__prefersReducedMotion?.() ?? preference.matches);
    const available = Boolean(current || portrait || art);
    const stopped = paused || reduced;
    const playing = available && !stopped && !document.hidden;
    region?.classList.toggle('is-moving', playing);
    setAmbientMotion(portrait && playing);
    button.hidden = !available;
    button.disabled = reduced;
    label.textContent = reduced ? 'Scenery paused' : paused ? 'Play scenery' : 'Pause scenery';
    if (reduced) button.setAttribute('aria-description', 'Scenery is paused by the reduced motion preference.');
    else button.removeAttribute('aria-description');
    icon.classList.toggle('fa-play', playing);
    icon.classList.toggle('fa-pause', !playing);

    if (reduced) {
      layer?.remove();
      layer = null;
      failed = null;
    } else if (current && playing && !layer && failed !== current) {
      layer = mountMotionLayer(current, ready => {
        if (!ready) {
          failed = current;
          layer.remove();
          layer = null;
        }
        update();
      });
    }
    layer?.setPlaying(playing);
    useMotionFrame(art, layer?.visible);
  }

  button.addEventListener('click', () => {
    paused = !paused;
    if (!paused) failed = null;
    update();
  });
  preference.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new MutationObserver(update).observe(document.documentElement, {attributes:true, attributeFilter:['class']});

  return next => {
    region = next;
    portrait = region.hasAttribute('data-interview-stage');
    const artwork = region.querySelector('[data-scenery-art]');
    if (art !== artwork) useMotionFrame(art, false);
    art = artwork;
    const template = region.querySelector('template[data-scenery-layer]');
    if (template !== current) {
      layer?.remove();
      layer = null;
      failed = null;
      current = template;
    }
    update();
  };
}
