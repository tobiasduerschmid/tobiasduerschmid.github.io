// The film of clip 5: it gets the sets of clip5-scenes.mjs ready, one after the other, and draws the one that is on. After clip 4's film.mjs, but everything about
// this clip (shots, cuts, dissolves, moments) comes with the timeline, which clip5-script.mjs reads from one file of data.
//
//   const film = createFilm(host, timeline);
//   await film.still(61.5)      any second of the film, however long its set takes to load
//   film.show(61.5)             the same at once, or false if the set is not there yet. Then film.open(61.5) gets it ready.
//   film.anticipate(61.5)       is told in every picture where the film is, and gets the next sets ready beside it
// With CAPTURE the lens draws for a recording, see borrowed/clip-4/render/.
import * as T from '/three/three.module.js';
import { sceneAt } from '/js/voidbound/film-in-words.mjs';
// The lens of clip 4 with the water of the Listeners' ship. For every other scene it does the same.
import { lens } from '/js/whirl-lens.mjs';
import { running, atWork } from '/js/light-fineness.mjs';
import { rests, strike } from '/js/light-prepare.mjs';
import { createSlate, scenes } from './clip5-scenes.mjs';
import { firstViews, nextRun, openingViews, runsFrom, withinReach } from './clip5-playback.mjs';

// A film can use the entire GPU and leave no idle window until after
// the cut. Give the next set a short turn even on those frames.
function betweenPictures() {
  let began = performance.now();
  return async () => {
    const live = running();
    if (performance.now() - began < (live ? 3 : 24)) return false;
    await new Promise(done => setTimeout(done, live ? 4 : 0));
    atWork();
    began = performance.now();
    return true;
  };
}

// A compilation request can finish on the CPU with several full scenes
// still queued for the GPU. Yield between layouts instead of queuing all
// five back-to-back and stalling the first frames on the soundtrack.
async function finishLayout(renderer, stop) {
  const gl = renderer.getContext();
  if (stop() || gl.isContextLost()) return;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  try {
    gl.flush();
    while (!stop() && !gl.isContextLost() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      await new Promise(done => setTimeout(done, 12));
    }
  } finally {
    gl.deleteSync(fence);
  }
}

const ease = (from, to, x) => T.MathUtils.smoothstep(x, from, to);
/** What makes the set of a shot. All that have no scene yet share the empty one. */
const makerOf = ({ scene }) => scenes[scene] ?? createSlate;

export function createFilm(host, timeline, capture) {
  const shots = timeline.scenes, { length, fade:[comes, goes] } = timeline, lensOf = lens(host, capture, shots);
  // A set by its maker, and the work of making it. BROKEN are the scenes that failed, with the reason.
  const sets = new Map(), pending = new Map(), broken = new Map();
  const preceding = new Map(), following = new Map();
  for (let i = 1; i < shots.length; i++) {
    const before = shots[i-1], after = shots[i], make = makerOf(after);
    if (!make.continues || make.continues !== before.name || make === makerOf(before)) continue;
    preceding.set(make, before);
    following.set(before.from, after);
  }
  let gone = false;

  function frameAt(time) {
    const shot = sceneAt(timeline, time), seconds = Math.min(shot.duration, time - shot.from);
    return { ...shot, seconds, time, progress:seconds/shot.duration };
  }
  /** The shot that is still fading while the next one comes. It runs on, for nothing that moves stands still in a dissolve. */
  function leaving(frame) {
    if (!(frame.seconds < frame.dissolve) || !frame.from) return;
    const before = frameAt(frame.from - .001), on = frame.seconds + .001;
    return { frame:{ ...before, seconds:before.seconds + on, time:before.time + on, progress:before.progress + on/before.duration }, mix:ease(0, frame.dissolve, frame.seconds) };
  }

  async function made(make, { scene }) {
    if (make === createSlate) return createSlate();
    try {
      // A direct seek into the continuation needs the same cast as playback.
      const frame = preceding.get(make);
      const previous = frame && { frame, set:await prepare(frame) };
      return await make({ renderer:lensOf.renderer, rest:capture ? rests() : betweenPictures(), fineness:lensOf.best, capture, previous });
    }
    catch (error) {
      // Whoever plays the film sees what is wrong and goes on. A recording stops.
      if (capture) throw error;
      console.error(error);
      broken.set(scene, error.message);
      return createSlate(`The scene “${scene}” does not work: ${error.message}`);
    }
  }
  /** Makes the set of a shot, once. During long work of its own it can say "await rest()" often, which lets the film draw a picture in between. */
  function prepare(shot) {
    const make = makerOf(shot);
    if (!pending.has(make)) pending.set(make, made(make, shot).then(set => { sets.set(make, set); return set; }));
    return pending.get(make);
  }

  // A constructed set may still have shaders and geometry in flight.
  // Keep picture and sound together if preparation runs past the cut.
  const opened = new WeakSet();
  const available = { has:make => opened.has(sets.get(make)) };
  let shown = 0;
  /** Draws a second of the film, or says that it is not ready. */
  function show(time) {
    const frame = frameAt(time), set = sets.get(makerOf(frame)), old = leaving(frame);
    if (old) old.set = sets.get(makerOf(old.frame));
    if (gone || !set || old && !old.set) return false;
    if (!capture && (!opened.has(set) || old && !opened.has(old.set))) return false;
    lensOf.project(set, frame, ease(0, comes, time)*(1 - ease(length - goes, length - .1, time)), old, time);
    shown = time;
    return true;
  }

  // Whoever ends the film waits for the work that still uses its graphics card.
  const work = new Set();
  async function working(task) {
    if (gone) return;
    const now = task();
    work.add(now);
    try { return await now; } finally { work.delete(now); }
  }
  function momentsOf(set, frame) {
    if (capture || !set.warmAt) return [frame];
    const { from, duration } = frame;
    const times = typeof set.warmAt === 'function' ? set.warmAt(frame) : set.warmAt.map(offset => from + offset);
    const views = times.filter(t => t >= from && t < from + duration).map(frameAt);
    return views.length ? views : [frame];
  }
  let asked = 0;
  /** Gets a second ready to be shown. Until then the picture before it stays. */
  function open(time) {
    asked++;
    return working(async () => {
      const frame = frameAt(time);
      const continuation = !capture && following.get(frame.from);
      const ahead = continuation && frameAt(continuation.from);
      for (const at of [leaving(frame)?.frame, frame, ahead]) if (at && !gone) {
        const set = await prepare(at);
        if (gone || opened.has(set)) continue;
        await lensOf.warm(set, momentsOf(set, at), rests(24), () => gone);
        if (!capture && set.warmAt) await finishLayout(lensOf.renderer, () => gone);
        opened.add(set);
      }
    });
  }
  async function still(time) { await open(time); return show(time); }

  // --- What comes next ------------------------------------------------------------------------------------------------------
  const rehearsed = new WeakMap();
  function due(shot) {
    const set = sets.get(makerOf(shot));
    return !set || !rehearsed.get(set)?.has(shot);
  }
  async function rehearse(views, stop, rest) {
    for (const shot of views) {
      if (stop()) return;
      const set = await prepare(shot);
      if (stop()) return;
      if (!rehearsed.has(set)) rehearsed.set(set, new Set());
      if (!due(shot)) continue;
      await lensOf.warm(set, momentsOf(set, frameAt(shot.from)), rest, stop);
      await finishLayout(lensOf.renderer, stop);
      if (!stop()) {
        opened.add(set);
        rehearsed.get(set).add(shot);
      }
    }
  }

  // Only for an interactive start or seek. The current picture is already
  // on screen. Leave the soundtrack at the same position during preparation.
  function cue(time, cancelled = () => false) {
    if (gone || capture) return;
    const runs = runsFrom(shots, makerOf, time);
    const views = openingViews(time, runs).filter(due);
    const reserve = new Set();
    if (!navigator.connection?.saveData) for (const { make, shots } of runs.slice(1)) {
      if (make.reserve && !pending.has(make) && !views.includes(shots[0]) && shots[0].from - time <= make.reserveLead) reserve.add(make);
    }
    if (!reserve.size && !views.length) return;
    return working(() => Promise.all([
      rehearse(views, () => gone || cancelled(), rests(24)),
      // Prefetching must never stop the current scene. The real load reports any failure.
      ...Array.from(reserve, make => make.reserve(lensOf.best).catch(() => {}))
    ]));
  }

  async function coming(run) {
    const since = asked;
    const stale = () => gone || since !== asked || makerOf(frameAt(shown)) === run.make;
    if (stale()) return;
    await rehearse(firstViews(run), stale, betweenPictures());
  }

  const ready = new Set();
  async function behindTitle({ shots:mine }) {
    const since = asked, stale = () => gone || since !== asked;
    if (stale() || running()) return;
    const set = await prepare(mine[0]), stop = () => stale() || running();
    // While the film runs, its card belongs to the picture. Trial pictures are for a film that stands.
    if (stop()) return;
    const moments = mine.flatMap(({ from, duration }) => Array.from({ length:Math.ceil(duration) + 1 }, (_, i) => frameAt(Math.min(from + .02 + i, from + duration - .02))));
    await lensOf.warm(set, moments, rests(), stop);
    if (!stop()) ready.add(mine.at(-1));
  }
  /** Frees the sets that are not NEEDED any more. */
  function keep(needed) {
    if (work.size) return;
    for (const make of needed) if (preceding.has(make)) needed.add(makerOf(preceding.get(make)));
    for (const [make, set] of sets) if (!needed.has(make)) {
      sets.delete(make);
      pending.delete(make);
      for (const shot of ready) if (makerOf(shot) === make) ready.delete(shot);
      lensOf.forget(set);
      strike(set, sets.values());
    }
  }
  const neededAt = time => { const frame = frameAt(time), old = leaving(frame); return new Set([frame, ...old ? [old.frame] : []].map(makerOf)); };
  const roomy = () => !capture && lensOf.fineness === 2 && navigator.deviceMemory >= 8;
  let next;
  /** Begins with the next set that is not ready, if it is needed within so many seconds. Returns the work, or nothing when there is none. */
  function goOn(time, playing = false) {
    if (gone || capture) return;
    if (next) return next;
    const runs = withinReach(runsFrom(shots, makerOf, time), time, [2, 3, 4][lensOf.fineness]);
    if (!roomy()) keep(new Set([...neededAt(time), ...runs.map(({ make }) => make)]));
    const run = playing ? nextRun(runs, time, available, due) : runs.find(item => !ready.has(item.shots.at(-1)));
    if (!run) return;
    // Whatever goes wrong here shows itself again when the set is needed.
    return next = working(() => playing ? coming(run) : behindTitle(run)).catch(error => { ready.add(run.shots.at(-1)); console.error(error); }).finally(() => { next = undefined; });
  }
  let looked = -1;
  function anticipate(time) {
    if (Math.abs(time - looked) < .5) return;
    looked = time;
    void goOn(time, true);
  }
  /** Behind the title page: gets ready what this computer has room for, until SIGNAL says that the film begins. */
  async function settle(signal) {
    while (!signal?.aborted && !gone && !running()) { const now = goOn(0); if (!now) return; await now; }
  }
  /** For a recording: lets go of a set after its last picture. */
  function discard(time) { if (capture && !gone) keep(neededAt(time)); }

  async function dispose() {
    if (gone) return;
    gone = true;
    await Promise.allSettled(work);
    for (const set of sets.values()) strike(set, []);
    sets.clear();
    pending.clear();
    lensOf.dispose();
  }
  // Tooling reads the actual set last projected by the lens, including the current pose.
  return { get stage() { return sets.get(makerOf(frameAt(shown))); }, shots, open, show, still, cue, anticipate, settle, rest:() => anticipate(shown), discard, dispose, lens:lensOf,
    /** Names of the shots that nobody has built yet, and [scene, reason] of those that do not work. */
    get unbuilt() { return shots.filter(shot => makerOf(shot) === createSlate).map(({ name }) => name); }, get broken() { return [...broken]; } };
}
