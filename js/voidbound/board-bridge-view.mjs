/**
 * The bridge on the board (design sections 34 and 35): a small monitor at the foot of Kite's column with the film's bridge,
 * its window frame, consoles and chair, and through the window the broken world, the star in its shell and the planet,
 * the star dimming in its count as it does on the bridge.
 *
 * mountBridgeView(column, { signal, onBridge }) → { hold(on), dispose() }
 * - It ends the column: at its foot while there is room, after everything else where there is none, and the column
 *   scrolls. "Back to bridge" on it leads there (`onBridge`), as the key in the top rail does.
 * - The star stands still under the game's still setting and reduced motion, while the student pauses it ("Pause the
 *   view", WCAG 2.2.2), while the monitor is scrolled out of view, and while `hold(true)`: a replay on the strip has the
 *   student's eyes to itself.
 *
 * The pictures are the film's (assets/voidbound/retina/bridge.webp, which the bridge screen shows too, and over it
 * flight/bridge-light.webp and flight/bridge-shutter.webp, placed by scene-sun.mjs), its rhythm count.mjs's `primeCount`;
 * read only.
 */
import { element, button } from './board-dom.mjs';
import { primeCount } from './count.mjs';
import { glassOutline, shutterCrops } from './scene-sun.mjs';

const pictureOf = path => new URL('../../assets/voidbound/' + path, import.meta.url).href;
/** The film's frame: its pictures are placed in 1600 by 900. */
const FRAME = { width: 1600, height: 900 };
/** The window's glass is outlined in the painting's own 1672 by 941. */
const GLASS = { width: 1672, height: 941 };

// Paused by the student: it stays so while the page is open, also when the board is mounted again.
let paused = false;

export function mountBridgeView(column, { signal, onBridge } = {}) {
  const figure = element('figure', '', 'board-bridge-view');
  figure.setAttribute('aria-label', 'Bridge');
  const canvas = element('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'The ship’s bridge: through its front window the broken world with its ring, the star in its shell dimming in groups, and the planet below; the consoles and the captain’s chair in front.');
  const back = button('Back to bridge', onBridge, 'board-bridge-back');
  const pause = button('', () => { paused = !paused; sync(); }, 'board-bridge-pause');
  const foot = element('div', '', 'board-bridge-foot');
  foot.append(back, pause);
  figure.append(canvas, foot);
  column.append(figure);

  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => stillness.matches || document.documentElement.classList.contains('still');
  const bridge = new Image();
  const dimmed = new Image();
  const shutter = new Image();
  // The bridge at the monitor's own size: the painting is ten times as large, so it is scaled once, not at every dim.
  const scene = document.createElement('canvas');
  const glass = new Path2D(glassOutline);
  let inView = false;
  let held = false;
  let frame = 0;
  let started = null;
  let count = 0;

  /** The painting's frame on `pen`. */
  function inFrame(pen) {
    const scale = pen.canvas.width / FRAME.width;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.imageSmoothingQuality = 'high';
    return pen;
  }
  function prepare() {
    if (!canvas.width || !bridge.naturalWidth) return;
    scene.width = canvas.width;
    scene.height = canvas.height;
    inFrame(scene.getContext('2d')).drawImage(bridge, 0, 0, FRAME.width, FRAME.height);
    paint();
  }
  function paint() {
    if (!canvas.width || !bridge.naturalWidth) return;
    const pen = canvas.getContext('2d');
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.drawImage(scene, 0, 0);
    if (!count) return;
    // As the film does it: the light the star loses, in the window and on the bridge; then its shell, pose by pose.
    inFrame(pen).save();
    if (dimmed.naturalWidth) {
      pen.globalAlpha = count;
      pen.drawImage(dimmed, 0, 0, FRAME.width, FRAME.height);
      pen.globalAlpha = 1;
    }
    if (shutter.naturalWidth) {
      pen.scale(FRAME.width / GLASS.width, FRAME.height / GLASS.height);
      pen.clip(glass);
      pen.scale(GLASS.width / FRAME.width, GLASS.height / FRAME.height);
      const { x, y, width, height, grid } = shutterCrops.bridge;
      const pose = Math.round(count * (grid * grid - 1));
      pen.drawImage(shutter, pose % grid * width, Math.floor(pose / grid) * height, width, height, x, y, width, height);
    }
    pen.restore();
  }
  const running = () => inView && !paused && !held && !still() && !document.hidden;
  function tick(now) {
    if (!running()) { frame = 0; return; }
    started ??= now;
    const next = primeCount((now - started) / 1000);
    if (next !== count) { count = next; paint(); }
    frame = requestAnimationFrame(tick);
  }
  /** Runs or rests as it should now; at rest the star has its full light. */
  function sync() {
    pause.textContent = paused ? 'Play the view' : 'Pause the view';
    pause.hidden = still();
    figure.dataset.state = running() ? 'running' : 'still';
    if (running()) { if (!frame) frame = requestAnimationFrame(tick); return; }
    if (count) { count = 0; paint(); }
  }

  /** The picture at the monitor's width, sharp on a dense screen; painted again when the column's width changes. */
  const resizing = new ResizeObserver(() => {
    const width = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (!width || width === canvas.width) return;
    canvas.width = width;
    canvas.height = Math.round(width * FRAME.height / FRAME.width);
    prepare();
  });
  resizing.observe(canvas);
  const watching = new IntersectionObserver(entries => {
    inView = entries.at(-1).isIntersecting;
    if (inView && !bridge.src) {
      bridge.onload = prepare;
      bridge.src = pictureOf('retina/bridge.webp');
      dimmed.src = pictureOf('flight/bridge-light.webp');
      shutter.src = pictureOf('flight/bridge-shutter.webp');
    }
    sync();
  });
  watching.observe(canvas);
  stillness.addEventListener('change', sync, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  const settings = new MutationObserver(sync);
  settings.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  sync();
  return {
    hold(on) { held = on; sync(); },
    dispose() {
      cancelAnimationFrame(frame);
      resizing.disconnect();
      watching.disconnect();
      settings.disconnect();
      inView = false;
      figure.remove();
    },
  };
}
