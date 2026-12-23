import {loadBitmap, loadData} from './bitmap.mjs';
import {createCamera} from './camera.mjs';
import {createPace} from './pace.mjs';
import {createStage} from './stage.mjs';

const FRAME = 11;                  // milliseconds; displays faster than 90 Hz get every second frame
const LONGEST_STEP = .1;           // seconds the scene may advance in one frame after a stall
const FADE = 450;                  // milliseconds until the picture has covered the still, see its stylesheet
const REDUCED = .6;                // resolution of a large picture on a machine that cannot keep up

let supported;

/** Whether this visitor gets living paintings: a real graphics processor, and no wish to save data. */
export function canPaint() {
  if (navigator.connection?.saveData) return false;
  if (supported === undefined) {
    const probe = document.createElement('canvas').getContext('webgl2', {failIfMajorPerformanceCaveat: true});
    supported = Boolean(probe);
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return supported;
}

const scenes = new Map();

/** Load a scene's code and images. The result waits here for the shot that mounts it. */
function loadScene(directory) {
  if (!scenes.has(directory)) {
    const loading = (async () => {
      const module = await import(`./scenes/${directory.split('/').at(-1)}/scene.mjs`);
      const load = (files, how) => Promise.all(Object.values(files).map(({file}) => how(`${directory}/${file}`)));
      const [images, files] = await Promise.all([load(module.images, loadBitmap), load(module.data ?? {}, loadData)]);
      return {module, images, data: Object.fromEntries(Object.keys(module.data ?? {}).map((name, i) => [name, files[i]]))};
    })();
    // A failure is forgotten, so a later visit can try again.
    loading.catch(() => scenes.delete(directory));
    scenes.set(directory, loading);
  }
  return scenes.get(directory);
}

/** Fetch the next shot's scene ahead of time. */
export function preloadLivingPainting(shot) {
  const directory = shot?.querySelector('template[data-living-painting]')?.dataset.livingPainting;
  if (directory && canPaint()) loadScene(directory).catch(() => { /* The still and its light motion remain. */ });
}

/**
 * Lay a shot's living painting over its still. It answers like mountMotionLayer: `loaded(true)` once its first
 * frame is on screen, `loaded(false)` when this browser cannot draw it or stops being able to.
 */
export function mountLivingPainting(template, loaded) {
  const camera = template.parentElement;
  const canvas = document.createElement('canvas');
  canvas.className = 'interview-living-painting';
  canvas.dataset.testid = 'living-painting';
  canvas.setAttribute('aria-hidden', 'true');
  template.after(canvas);

  let stage;
  let still;
  let focus;
  let playing = false;
  let frame;
  let time = 0;
  let story = 0;                   // what people have acted; it waits until the briefing has started
  let last;
  let pace;
  let quality = 1;
  let lens;                        // the camera, once the picture draws its move itself
  let fading;

  const paint = () => stage.draw(time, focus, lens?.pose(), story);

  /** The box stops moving and the picture moves within it, from one frame to the next. */
  function takeCamera() {
    if (!stage || !canvas.isConnected || !camera.dataset.move) return;
    // Read the move first: the class takes it from the box.
    lens = createCamera(camera);
    camera.classList.add('is-living');
    paint();
  }

  /** Match the canvas to the display's own pixels. The browser may know the exact count; scaled displays round it. */
  function fitCanvas(exact) {
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((length, i) => {
      const estimate = length * devicePixelRatio;
      const pixels = Math.abs((exact?.[i] ?? Infinity) - estimate) <= 2 ? exact[i] : Math.round(estimate);
      return Math.round(pixels * quality);
    });
    if (width && height) Object.assign(canvas, {width, height});
  }

  const size = new ResizeObserver(([entry]) => {
    if (!stage) return;
    const box = entry.devicePixelContentBoxSize?.[0];
    fitCanvas(box && [box.inlineSize, box.blockSize]);
    paint();
  });
  // The opening swaps in a larger copy of the painting when the window outgrows the first one.
  const upgrades = new MutationObserver(async () => {
    const image = camera.querySelector('.interview-opening__set');
    if (!stage || !image || image === still) return;
    still = image;
    const painting = await createImageBitmap(still);
    if (!stage || image !== still) return painting.close();
    stage.usePainting(painting);
    painting.close();
    paint();
  });

  function fail() {
    remove();
    loaded(false);
  }

  function run(now) {
    // A shot that has faded out takes its canvas with it.
    if (!canvas.isConnected) return remove();
    frame = requestAnimationFrame(run);
    const interval = last === undefined ? 0 : now - last;
    if (last !== undefined && interval < FRAME) return;
    last = now;
    const advice = pace.next(interval);
    if (advice === 'rest') return;
    if (advice === 'lighten') {
      if (quality < 1 || canvas.width < 2000) return fail();
      quality = REDUCED;
      fitCanvas();
    }
    const step = Math.min(LONGEST_STEP, interval / 1000);
    time += step;
    if (!camera.parentElement?.hasAttribute('data-waiting')) story += step;
    paint();
  }

  function setPlaying(next) {
    playing = next;
    if (!stage || playing === Boolean(frame)) return;
    if (playing) {
      last = undefined;
      pace = createPace();
      frame = requestAnimationFrame(run);
    } else {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  }

  function remove() {
    cancelAnimationFrame(frame);
    frame = undefined;
    size.disconnect();
    upgrades.disconnect();
    clearTimeout(fading);
    camera.classList.remove('is-living');
    canvas.removeEventListener('webglcontextlost', fail);
    canvas.remove();
    stage?.release();
    stage = undefined;
  }

  async function prepare() {
    const directory = template.dataset.livingPainting;
    still = camera.querySelector('.interview-opening__set');
    const [{module, images, data}, painting] = await Promise.all([loadScene(directory), createImageBitmap(still)]);
    scenes.delete(directory);
    if (!canvas.isConnected) return;
    const {filter, objectPosition} = getComputedStyle(still);
    // One colour grade and one framing for the still and its living copy.
    canvas.style.filter = filter;
    focus = objectPosition.split(' ').map(value => parseFloat(value) / 100);
    fitCanvas();
    const prepared = createStage(canvas, painting, module, images, data);
    for (const bitmap of [painting, ...images]) bitmap.close();
    await prepared.ready();
    if (!canvas.isConnected) return prepared.release();
    stage = prepared;
    paint();
    canvas.addEventListener('webglcontextlost', fail);
    size.observe(canvas, {box: 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype ? 'device-pixel-content-box' : 'content-box'});
    upgrades.observe(camera, {childList: true});
    canvas.classList.add('is-ready');
    fading = setTimeout(takeCamera, FADE);
    loaded(true);
    setPlaying(playing);
  }
  prepare().catch(() => { if (canvas.isConnected) fail(); });

  return {setPlaying, remove, get visible() { return canvas.classList.contains('is-ready'); }};
}
