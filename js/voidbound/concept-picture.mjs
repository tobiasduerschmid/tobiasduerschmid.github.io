// Kite's concept pictures in his panel: the host that puts the shared stage frame (games/stargazer/concepts.html)
// into the panel's picture region and moves its time. The panel (guide-view.mjs) owns the region, its name (the
// picture's description) and its buttons; this module draws nothing in the panel and adds no control of its own.
//
//   registerConceptPictures(register, pictures) registers one factory per picture with the panel's registerPicture;
//   loadConceptPictures() reads the pictures (games/stargazer/concepts.json) for it.
//   mountConceptPicture(container, { picture, reducedMotion, onDone }) → { steps, play(), pause(), pose(s), step(±1),
//     replay(), dispose() }; `steps` are the times at which each moment of the picture is complete.
//
// The frame loads only when a picture is mounted, that is when a background with a picture opens. It is hidden from
// assistive technology and cannot take focus. A picture plays once, from its start to its settled still, when it is
// mounted; with reduced motion it shows the settled still at once and never runs a frame loop. Posing it at a time
// (the panel's Previous and Next moment) pauses it there.

const STAGE_URL = new URL('../../games/stargazer/concepts.html', import.meta.url).href;
const DATA_URL = new URL('../../games/stargazer/concepts.json', import.meta.url).href;

/** The pictures, as the stage page has them: [{ id, start, end, settle, steps: [{ id, at }], description, ... }]. */
export async function loadConceptPictures(fetchData = fetch) {
  const response = await fetchData(DATA_URL);
  if (!response.ok) throw new Error(`Concept pictures: ${response.status} for ${DATA_URL}`);
  return (await response.json()).pictures;
}

/**
 * Registers each picture with the panel: `register(id, factory(container, { reduced, onDone }), { description })`. The
 * description, from the pictures' own data, names the panel's picture region.
 */
export function registerConceptPictures(register, pictures) {
  for (const picture of pictures) {
    register(picture.id, (container, { reduced = false, onDone } = {}) => mountConceptPicture(container, { picture, reducedMotion: reduced, onDone }),
      { description: picture.description });
  }
}

/** The stage page's posing API once the frame has built its stage. */
function stageOf(frame) {
  return new Promise((resolve, reject) => {
    frame.addEventListener('load', () => {
      const api = frame.contentWindow?.StargazerConcepts;
      if (!api) reject(new Error('The concept stage did not load.'));
      else api.ready.then(() => resolve(api), reject);
    }, { once: true });
  });
}

/**
 * Mounts one picture into `container`: its frame, posed by the picture's own seconds (0 is its start). Returns the
 * handle the panel drives; `steps` are the seconds where its moments begin.
 */
export function mountConceptPicture(container, { picture, reducedMotion = false, onDone = () => {} }) {
  const frame = container.ownerDocument.createElement('iframe');
  frame.className = 'sgc-frame';
  frame.src = STAGE_URL;
  frame.title = picture.heading?.name ?? picture.id;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.inert = true;
  container.append(frame);

  const win = container.ownerDocument.defaultView;
  const settle = picture.settle - picture.start;
  let stage = null;
  let time = reducedMotion ? settle : 0;
  let playing = !reducedMotion;
  let frameRequest = 0;
  let last = 0;
  let disposed = false;

  const show = () => { if (stage) stage.pose(picture.id, time); };
  function tick(now) {
    time = Math.min(settle, time + (now - last) / 1000);
    last = now;
    show();
    if (time >= settle) {
      frameRequest = 0;
      playing = false;
      onDone();
      return;
    }
    frameRequest = win.requestAnimationFrame(tick);
  }
  function run() {
    win.cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    if (!stage || !playing || disposed) return;
    last = win.performance.now();
    frameRequest = win.requestAnimationFrame(tick);
  }

  stageOf(frame).then((api) => {
    if (disposed) return;
    stage = api;
    show();
    run();
  }, () => {});

  // Each moment is shown complete: just before the next one starts, and the last one at the settled still.
  const moments = picture.steps.map((step, i) => (i + 1 < picture.steps.length ? picture.steps[i + 1].at - 0.1 : settle));
  const handle = {
    steps: moments,
    /** Plays from where it stands to its settled still; with reduced motion, shows the still. */
    play() {
      if (reducedMotion) return handle.pose(settle);
      if (time >= settle) time = 0;
      playing = true;
      return run();
    },
    pause() {
      playing = false;
      run();
    },
    /** Shows the picture `seconds` after its start, paused there. */
    pose(seconds) {
      playing = false;
      run();
      time = Math.min(Math.max(0, Number(seconds) || 0), settle);
      show();
    },
    /** Shows the next (+1) or previous (-1) moment complete, paused there. */
    step(direction) {
      const next = direction > 0 ? moments.find((at) => at > time + 0.05) : [...moments].reverse().find((at) => at < time - 0.05);
      handle.pose(next ?? (direction > 0 ? settle : moments[0]));
    },
    /** From the start again; with reduced motion, the still. */
    replay() {
      if (reducedMotion) return handle.pose(settle);
      time = 0;
      playing = true;
      show();
      return run();
    },
    dispose() {
      disposed = true;
      win.cancelAnimationFrame(frameRequest);
      frame.remove();
    },
  };
  return handle;
}
