import { frameBudget } from './frame-budget.mjs';
import { gpuClock, idleWindow } from './frame-clock.mjs';
import { renderForecast } from './render-forecast.mjs';

/** The films made with Vista or the compositing stage share a clock. CAMERA
 * supplies its own context after the first successful picture. There is no
 * capture or gameplay path through this controller. */
export function filmPlayback(camera, {shots,work}, ceiling = 2) {
  const estimate = renderForecast(shots,work);
  const quality = frameBudget(ceiling,false,estimate.plan);
  let clock, context, width, started = -Infinity, worked = -Infinity, moving = -Infinity;
  let shot, detail, released = false;

  // A restored context can be the same JS object. Its old queries,
  // extension handles and completion fences no longer belong to it.
  function releaseClock() {
    context?.canvas.removeEventListener('webglcontextlost',releaseClock);
    clock?.dispose();
    clock = context = undefined;
  }

  function show(name, time, draw) {
    const target = camera();
    if (!target) return draw(time,name);
    if (context !== target.gl) {
      releaseClock();
      context = target.gl;
      context.canvas.addEventListener('webglcontextlost',releaseClock);
      clock = gpuClock(context,estimate.observe);
    }
    const now = performance.now();
    quality.note(name,time,now,worked,document.hidden,target.width);
    const next = Math.max(640,16*Math.ceil(quality.width(target.width)/16));
    // Omit the first exposure after a cut or resize. GPU resource allocation
    // is a one-off, so its cost says little about the subsequent pictures.
    const clean = worked < started && shot === name && detail === quality.level && width === next;
    if (quality.playing) moving = now;
    started = now;
    shot = name;
    width = next;
    detail = quality.level;
    // A seek or held exposure has no next frame to schedule. Leave it out
    // of both the timing queries and the live frame's GPU fences.
    if (!quality.playing) return draw(time,name);
    clock.begin(clean);
    let done;
    try {
      done = draw(time,name);
      return done;
    } finally {
      clock.end(time,detail,done && worked < now,width);
      quality.finished(performance.now());
    }
  }

  // An early transfer is useful even if the card cannot afford an upload.
  // Delay the latter until both the picture and any preceding slice are over.
  function room() {
    return worked < started && quality.room(performance.now()) && clock?.complete();
  }
  const playing = () => quality.playing && performance.now()-moving < 300;
  async function idle(stop) {
    while (!released && !stop()) {
      const left = await idleWindow(clock?.complete);
      if (released || stop()) break;
      if (document.hidden || (playing() && (left < 4 || !room()))) continue;
      worked = performance.now();
      return true;
    }
    return false;
  }
  function dispose() {
    released = true;
    releaseClock();
  }
  return {
    show, idle, dispose,
    get playing() { return playing(); },
    get width() { return width; },
    get level() { return quality.level; },
  };
}
