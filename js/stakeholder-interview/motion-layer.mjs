/** Keep the SVG in its own document so its CSS and SVG animations have controllable clocks. */
export function mountMotionLayer(template, loaded) {
  const layer = document.createElement('span');
  layer.className = 'interview-scene-motion';
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.tabIndex = -1;
  frame.title = 'Background scenery';
  frame.src = template.dataset.sceneryLayer;

  let svg;
  let playing;
  let suspended = [];
  frame.onload = () => {
    const root = frame.contentDocument?.documentElement;
    // Use the complete still if the browser cannot align the overlay or freeze both clocks.
    if (root?.localName !== 'svg' || !root.viewBox?.baseVal.height || !root.viewBox.baseVal.width
        || !root.pauseAnimations || !root.unpauseAnimations || !root.ownerDocument.getAnimations
        || !CSS.supports('width', '1cqw') || !CSS.supports('translate', '1px')) {
      loaded(false);
      return;
    }
    svg = root;
    const {width, height} = svg.viewBox.baseVal;
    layer.style.setProperty('--scenery-aspect', width / height);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    loaded(true);
  };
  frame.onerror = () => loaded(false);
  layer.append(frame);
  template.after(layer);

  function setPlaying(next) {
    if (!svg || playing === next) return;
    playing = next;
    if (next) {
      layer.classList.add('is-ready');
      svg.unpauseAnimations();
      for (const animation of suspended) animation.play();
      suspended = [];
    } else {
      svg.pauseAnimations();
      suspended = svg.ownerDocument.getAnimations().filter(animation => animation.playState === 'running');
      for (const animation of suspended) animation.pause();
    }
  }

  return {
    setPlaying,
    get visible() { return layer.classList.contains('is-ready'); },
    remove() {
      frame.onload = frame.onerror = null;
      layer.remove();
    },
  };
}
