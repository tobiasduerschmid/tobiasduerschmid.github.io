// During a conversation leave most display frames to the face and hands. Sample
// the existing SVG and CSS timelines together so the motion keeps its real speed.
const dialogueInterval = 1000 / 12;

function sampleScenery(svg, animations) {
  const svgStart = svg.getCurrentTime();
  const offsets = animations.map(animation => animation.currentTime);
  const start = performance.now();
  let next = start + dialogueInterval;
  let frames = 0;
  let frame = requestAnimationFrame(sample);

  function sample(now) {
    // Even on a slow device, keep at least two out of three frames free of scenery work.
    frames++;
    if (frames >= 3 && now >= next) {
      frames = 0;
      const elapsed = now - start;
      svg.setCurrentTime(svgStart + elapsed / 1000);
      for (let i = 0; i < animations.length; i++) animations[i].currentTime = offsets[i] + elapsed;
      // A busy frame skips ahead instead of replaying missed frames.
      next = (now - next >= dialogueInterval ? now : next) + dialogueInterval;
    }
    frame = requestAnimationFrame(sample);
  }

  return () => cancelAnimationFrame(frame);
}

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
  let mode;
  let suspended;
  let stopSampling;
  frame.onload = async () => {
    const root = frame.contentDocument?.documentElement;
    // Use the complete still if the browser cannot align the overlay or freeze both clocks.
    if (root?.localName !== 'svg' || !root.viewBox?.baseVal.height || !root.viewBox.baseVal.width
        || !root.pauseAnimations || !root.unpauseAnimations || !root.ownerDocument.getAnimations
        || !CSS.supports('width', '1cqw') || !CSS.supports('translate', '1px')) {
      loaded(false);
      return;
    }
    // A loaded SVG can still have a failed image. Keep the intact still if
    // the terrain that should cover the far side of an orbit is missing.
    try {
      for (const image of root.querySelectorAll('image')) await image.decode();
    } catch {
      loaded(false);
      return;
    }
    if (!layer.isConnected) return;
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

  function setPlaying(playing, dialogue) {
    if (!svg) return;
    const sample = dialogue && svg.setCurrentTime && svg.getCurrentTime;
    const next = !playing ? 'paused' : sample ? 'sampled' : 'native';
    if (mode === next) return;
    mode = next;
    stopSampling?.();
    stopSampling = null;
    if (playing) layer.classList.add('is-ready');
    if (mode === 'native') {
      if (!suspended) return;
      svg.unpauseAnimations();
      for (const animation of suspended) animation.play();
      suspended = null;
      return;
    }
    if (!suspended) {
      svg.pauseAnimations();
      suspended = svg.ownerDocument.getAnimations().filter(animation => animation.playState === 'running');
      for (const animation of suspended) animation.pause();
    }
    if (mode === 'sampled') stopSampling = sampleScenery(svg, suspended);
  }

  return {
    setPlaying,
    get visible() { return layer.classList.contains('is-ready'); },
    remove() {
      stopSampling?.();
      frame.onload = frame.onerror = null;
      layer.remove();
    },
  };
}
