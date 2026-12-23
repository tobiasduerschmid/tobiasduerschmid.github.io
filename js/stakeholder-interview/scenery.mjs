import {canPaint, mountLivingPainting} from './living-painting/index.mjs';
import {mountMotionLayer} from './motion-layer.mjs';

/**
 * Mount only the current place's moving details. The base illustration is always present.
 * Showing a place returns a promise that settles once its moving layer is painted, has failed,
 * or is not wanted, so a caller can reveal a still and its motion together.
 */
export function bindScenery(button, setAmbientMotion) {
  if (!button) return () => Promise.resolve();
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
  let settle = () => {};

  // Both a question and a reply animate the portrait. Change only the scenery
  // clock on a speaker transition, leaving the artwork and controls untouched.
  function syncMotion() {
    layer?.setPlaying(region.classList.contains('is-moving'), region.hasAttribute('data-speaking'));
  }
  const dialogue = new MutationObserver(syncMotion);

  function useMotionFrame(artwork, moving) {
    if (!artwork) return;
    // Only hide the authored still details once their moving counterparts can be painted.
    const source = artwork.getAttribute('src').split('#')[0] + (moving ? '#in-motion' : '');
    if (artwork.getAttribute('src') !== source) artwork.setAttribute('src', source);
  }

  function startLayer(template) {
    const living = template.dataset.livingPainting && canPaint();
    const mount = living ? mountLivingPainting : mountMotionLayer;
    const pending = mount(template, ready => {
      // The learner may already have moved on, even to another copy of the same shot.
      if (layer !== pending) return;
      if (!ready) {
        pending.remove();
        layer = null;
        // Where the living painting cannot run, the still keeps its light SVG motion.
        if (living) delete template.dataset.livingPainting;
        else failed = template;
      }
      update();
      settle();
    });
    layer = pending;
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
      startLayer(current);
    }
    syncMotion();
    useMotionFrame(art, layer?.visible);
    if (!playing || !layer || layer.visible) settle();
  }

  button.addEventListener('click', () => {
    paused = !paused;
    if (!paused) failed = null;
    update();
  });
  preference.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new MutationObserver(update).observe(document.documentElement, {attributes:true, attributeFilter:['class']});

  return (next, {keepPrevious = false} = {}) => {
    if (region !== next) {
      region = next;
      portrait = region.hasAttribute('data-interview-stage');
      dialogue.disconnect();
      if (portrait) dialogue.observe(region, {attributes:true, attributeFilter:['data-speaking']});
    }
    const artwork = region.querySelector('[data-scenery-art]');
    if (art !== artwork) useMotionFrame(art, false);
    art = artwork;
    const template = region.querySelector('template[data-scenery-layer]');
    if (template !== current) {
      // A shot that is fading out keeps its own motion until that shot is removed.
      if (!keepPrevious || !layer?.visible) layer?.remove();
      layer = null;
      failed = null;
      current = template;
    }
    settle();
    const painted = new Promise(resolve => { settle = resolve; });
    update();
    return painted;
  };
}
