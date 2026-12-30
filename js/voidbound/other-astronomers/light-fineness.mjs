// One short estimate before a set is built. Actual playback then decides how much it can afford.
import { frameBudget } from '../frame-budget.mjs';
import { frameClock } from '../frame-clock.mjs';
import { renderForecast } from '../render-forecast.mjs';
import { shotWork } from './shot-work.mjs';
import { canvas, pass } from './light-pass.mjs';

/** The fineness of the whole film now, for whatever is not told by its scene. The lens keeps it up to date. BEST: how fine it can become on this computer at all. */
export const film = { fineness:2, best:2, ultra:false, moved:-1000, worked:-1000, quiet:false, spare:null };
/** Offscreen targets shared by all shots using the same optical instrument. */
export const opticsSize = (screen, master) => film.ultra ? master : screen;
/** Says that something is being prepared beside the film. While film.quiet is set, preparation waits, because the drawing is being measured. */
export const atWork = () => { film.worked = performance.now(); };
/** Whether the film is running at this moment, so that work beside it has to be careful. */
export const running = () => performance.now() - film.moved < 300;

// Reflections, the two ship sets and their lights all use the same renderer.
// The recorder has its own clock, targets and optional off-line rendering passes.
const formats = new WeakMap();
const preview = { best:2, level:2 };
export const formatOf = renderer => formats.get(renderer) ?? preview;

const work = `
  in vec2 at; out vec4 light; uniform float shift;
  void main(){ vec3 p=vec3(at*9.,shift); float s=0.; for(int i=0;i<1400;i++){ p=abs(p)/dot(p,p)-vec3(.71,.52,.63); s+=exp(-3.*abs(p.x*p.y)); } light=vec4(s*.01); }`;

/** Milliseconds for a fixed piece of work. The best of a few, because other programs may use the card too. */
function measured(renderer) {
  const gl = renderer.getContext(), target = canvas(), labour = pass(work, { shift:0 }), pixel = new Uint16Array(4), times = [];
  // Use one quarter of the original benchmark area. The first pass also compiles the program.
  target.setSize(512, 288);
  const before = renderer.getRenderTarget();
  try {
    let total = 0;
    for (let i = 0; i < 5 && total < 48; i++) {
      const began = performance.now();
      labour.draw(renderer, target, { shift:.4 + i*.01 });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, pixel);
      if (i) {
        const duration = performance.now() - began;
        times.push(duration);
        total += duration;
      }
    }
  } finally {
    renderer.setRenderTarget(before);
    target.dispose();
    labour.dispose();
  }
  return 4*Math.min(...times);
}

function ceiling(renderer) {
  const memory = navigator.deviceMemory ?? 8;
  if (memory <= 2 || renderer.capabilities.maxTextureSize < 4096) return 0;
  if (memory <= 4 || renderer.capabilities.maxTextureSize < 8192) return 1;
  return 2;
}

export function fineness(renderer, capture, shots = []) {
  film.ultra = !!capture?.ultra;
  const asked = new URLSearchParams(globalThis.location?.search).get('fine');
  const forced = !!capture || ['0', '1', '2'].includes(asked);
  const took = forced ? 0 : measured(renderer);
  // A busy GPU at startup is a reason to begin gently, not a permanent limit.
  const best = capture ? 2 : forced ? +asked : ceiling(renderer);
  film.best = best;
  film.sculpt = best>0 && !capture?.ultra && !navigator.connection?.saveData;
  // An optional sculpt gets two frame intervals after the control mesh.
  // A fixed preview or recording can wait for the same detail on every take.
  film.sculptWait = forced ? 30000 : 80;
  const forecast = !forced && renderForecast(shots,shotWork);
  const budget = frameBudget(best,forced,forecast?.plan,took >= 24 ? 0 : took >= 10 ? 1 : 2);
  const clock = !capture && frameClock(renderer,forecast?.observe);
  let ratio = 1, previous = -Infinity, shot, level;
  const spare = () => budget.room(performance.now()) && clock.complete();
  const format = {
    took, best, capture,
    get level() { return budget.level; },
    get samples() { return Math.min(renderer.capabilities.maxSamples, [0, 2, 4][budget.level]); },
    get ease() { return ratio; },
    width(screen) {
      const width = capture ? screen : budget.width(screen);
      ratio = width / Math.max(1, screen);
      return width;
    },
    note(name, time, screen) {
      if (capture) return;
      const now = performance.now();
      budget.note(name, time, now, film.worked, document.hidden, screen);
      if (budget.playing) film.moved = now;
      film.quiet = budget.quiet;
      film.spare = spare;
      clock.begin(budget.playing && name === shot && level === budget.level && film.worked < previous);
      level = budget.level;
      shot = name;
      previous = now;
    },
    finish(time) {
      if (capture) return;
      clock.end(time,budget.level);
      budget.finished(performance.now());
    },
    dispose() {
      if (capture?.ultra) film.ultra = false;
      if (film.spare === spare) { film.spare = null; film.quiet = false; film.moved = -1000; }
      if (clock) clock.dispose();
      formats.delete(renderer);
    },
  };
  formats.set(renderer, format);
  return format;
}
