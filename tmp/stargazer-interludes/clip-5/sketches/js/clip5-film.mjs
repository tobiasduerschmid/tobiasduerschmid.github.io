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
import { running } from '/js/light-fineness.mjs';
import { nextPicture, rests, strike } from '/js/light-prepare.mjs';
import { createSlate, scenes } from './clip5-scenes.mjs';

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
      return await make({ renderer:lensOf.renderer, rest:rests(), fineness:lensOf.best, capture, previous });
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

  let shown = 0;
  /** Draws a second of the film, or says that it is not ready. */
  function show(time) {
    const frame = frameAt(time), set = sets.get(makerOf(frame)), old = leaving(frame);
    if (old) old.set = sets.get(makerOf(old.frame));
    if (gone || !set || old && !old.set) return false;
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
  const opened = new WeakSet();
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
        opened.add(set);
        const moments = !capture && set.warmAt ? set.warmAt.map(t => frameAt(at.from + t)) : [at];
        await lensOf.warm(set, moments, rests(24), () => gone);
      }
    });
  }
  async function still(time) { await open(time); return show(time); }

  // --- What comes next ------------------------------------------------------------------------------------------------------
  /** What comes from TIME on, as runs of shots with one set after the other. */
  function runsFrom(time) {
    const runs = [];
    for (const shot of shots) if (shot.from + shot.duration > time) {
      const make = makerOf(shot);
      if (runs.at(-1)?.make === make) runs.at(-1).shots.push(shot); else runs.push({ make, shots:[shot] });
    }
    return runs;
  }
  const ready = new Set();
  async function makeReady({ make, shots:mine }) {
    const since = asked, stale = () => gone || since !== asked;
    if (running()) await nextPicture();
    if (stale() || running() && makerOf(frameAt(shown)) === make) return;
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
  function goOn(time, soon = Infinity) {
    if (gone || capture) return;
    if (next) return next;
    const runs = runsFrom(time).slice(0, [2, 3, 4][lensOf.fineness]);
    if (!roomy()) keep(new Set([...neededAt(time), ...runs.map(({ make }) => make)]));
    const run = runs.find((run, i) => (!running() || i === 1 && !sets.has(run.make)) && !ready.has(run.shots.at(-1)) && run.shots[0].from < time + soon);
    if (!run) return;
    // Whatever goes wrong here shows itself again when the set is needed.
    return next = working(() => makeReady(run)).catch(error => { ready.add(run.shots.at(-1)); console.error(error); }).finally(() => { next = undefined; });
  }
  let looked = -1;
  function anticipate(time) {
    if (Math.abs(time - looked) < .5) return;
    looked = time;
    void goOn(time, running() ? 10 : Infinity);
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
  return { get stage() { return sets.get(makerOf(frameAt(shown))); }, shots, open, show, still, anticipate, settle, rest:() => anticipate(shown), discard, dispose, lens:lensOf,
    /** Names of the shots that nobody has built yet, and [scene, reason] of those that do not work. */
    get unbuilt() { return shots.filter(shot => makerOf(shot) === createSlate).map(({ name }) => name); }, get broken() { return [...broken]; } };
}
