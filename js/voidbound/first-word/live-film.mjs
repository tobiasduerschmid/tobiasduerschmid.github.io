// A film drawn live: shows the picture of any moment, and has the next shots ready before they begin.
// The same as cold-plates.mjs of clip 2, but the shots come from outside: { shots, painters, length, crew, drawCorners }. A shot that says `peopled:false` shows nobody, not even in a corner.
import { soft } from '../cold-plates-cameras.mjs';
import { betweenFrames } from '../between-pictures.mjs';
import { createFaces } from '../film-faces.mjs';
import { createFilmStage } from '../film-stage.mjs';

// So many shots are ready ahead of the picture. More would fill the graphics card, fewer would not be ready in time.
const ahead = 2;
// But some painters need long, and some shots are short: all that begin within so many seconds are made ready. From the first shot this reaches to the shell of the star, the largest of all: during the flight at the
// beginning the graphics card has room for it, and in the quiet scenes after that one would see the film falter.
const foresight = 36;

export function createLiveFilm(host, { shots, painters, length, crew, drawCorners = () => {} }, { view, small = false, adapts = true }) {
  const placeOf = time => Math.max(0, shots.findLastIndex(({ from }) => time >= from));
  if (!view) throw new Error('This computer has no camera for the film');
  const faces = createFaces({ small }), stage = createFilmStage(host, painters, { view, faces, small, adapts });
  // Shots whose programs the card has translated.
  const translated = new Set();
  // Those whose programs it has met behind the cover. The painters are made anew for the film, but then that takes only a moment.
  const met = new Set();
  // The scenes of the engine for which it has drawn already.
  const scenes = new Set();
  let held, seen, holding = false, preparing, job, settling, rehearsed = false, rehearsing = false;

  /** Shows the picture of a moment. False as long as something in it is still on its way; then the last picture stays. */
  function show(time) {
    endSettling();
    // The system takes a graphics card back, for instance after sleep. New contexts can have it again.
    if (stage.lost || faces.lost) throw Object.assign(new Error('The graphics card was taken away'), { again:true });
    const there = isThere(time), complete = there && paintAt(time);
    if (complete) holding = false;
    else if (!there && !holding) rest();
    return complete;
  }

  /** The film stands still for a while, with the picture that it showed last. That one lies over the scenery then, because what comes next is prepared on the same sheet. */
  function rest() {
    holding = true;
    if (seen === undefined || !isThere(seen) || !paintAt(seen)) return;
    stage.cover();
    held = undefined;
  }

  /** The faces take longer to get ready than everything else together, so a shot without people does not wait for them. */
  const facesFor = shot => shot.peopled === false || faces.ready(crew);
  const melts = (shot, time) => shot.melts && time < shot.from+shot.melts;
  function isThere(time) {
    const at = placeOf(time), shot = shots[at];
    return facesFor(shot) && stage.ready(shot.needs) && (!melts(shot, time) || held === shot || stage.ready(shots[at-1].needs));
  }

  function paintAt(time) {
    const at = placeOf(time), shot = shots[at], before = shots[at-1], melting = melts(shot, time);
    // The shot before stands still while it melts away. Two shots at once would be too much for many computers.
    if (melting && held !== shot) {
      // The same outgoing picture is held after a jump or a late first drawing.
      if (!stage.begin(before.name, before.fine) || !before.draw(stage, shot.from)) return false;
      stage.keep();
      held = shot;
    }
    if (!stage.begin(shot.name, shot.fine)) return false;
    if (!rehearsing) stage.beforePicture();
    const complete = shot.draw(stage, time);
    drawCorners(stage, time);
    if (complete) stage.melt(melting ? 1-soft(time, shot.from, shot.from+shot.melts) : 0);
    if (!melting) held = undefined;
    stage.end();
    if (complete && !rehearsing) {
      seen = time;
      if (!rehearsed) {
        rehearsed = rehearsing = true;
        stage.rehearse(() => paintAt(time));
        rehearsing = false;
      }
      prepareAhead(at);
    }
    return complete;
  }

  /** Has the next shots ready before they begin, and lets go of what is over. */
  function prepareAhead(at) {
    if (preparing === at) return;
    preparing = at;
    job?.abort();
    const { signal } = job = new AbortController(), soon = small ? 0 : shots.filter(({ from }, i) => i > at && from < shots[at].from+foresight).length, next = shots.slice(Math.max(0, at-1), at+1+Math.max(ahead, soon));
    stage.keepOnly(next.map(({ needs }) => needs));
    (async () => {
      // The first picture can stand before the faces are there. Then they come before everything else.
      await gathered();
      for (const shot of next) await stage.prepare(shot.needs, { signal, engine:shot === shots[at+1] });
      for (const shot of next.slice(1)) await translate(shot, signal);
    })().catch(error => console.warn('A shot of the clip is not ready ahead of time:', error));
  }

  /** Moments of a shot that may look different. A shot that goes through several worlds names its own MOMENTS, as seconds after it begins. */
  function momentsOf(shot) {
    const lasts = (shots[shots.indexOf(shot)+1]?.from ?? length)-shot.from;
    return !small && shot.moments ? shot.moments.map(after => shot.from+after) : (small ? [.5] : [.04, .5, .96]).map(share => shot.from+share*lasts);
  }
  /** Has the card do everything about a shot that it would only do with its first picture. */
  async function translate(shot, signal) {
    if (translated.has(shot) || signal.aborted || !stage.ready(shot.needs)) return;
    if (await stage.translate(shot.draw, momentsOf(shot), signal)) translated.add(shot);
  }

  /** Gets a moment ready at once, for the beginning and for somebody who jumps. */
  async function open(time, signal) {
    const at = placeOf(time), shot = shots[at];
    await Promise.all([facesFor(shot) || gathered(), stage.prepare(shot.needs, { signal, patient:false }), melts(shot, time) && stage.prepare(shots[at-1].needs, { signal, patient:false, engine:false })]);
  }
  /** Resolves when the faces are there, too. Whoever starts the clip waits for this, because getting them ready would stop it for almost a second now and then. */
  const gathered = () => faces.ready(crew) || faces.prepare(crew, betweenFrames);
  /**
   * The clip begins calmly, so nothing may stop it in its first half minute: gets the shots after the first one ready, and draws some pictures of each where nobody
   * sees them. The next picture that is shown ends that, and whoever calls this again goes on with what is left.
   */
  async function settle(signal) {
    job?.abort();
    settling?.abort();
    const own = settling = new AbortController();
    const mine = own.signal, first = seen, over = () => mine.aborted || signal?.aborted;
    signal?.addEventListener('abort', () => own.abort(), { once:true });
    if (first !== undefined && !unseen(first)) return endSettling();
    stage.hide(true);
    // The picture behind the cover can be one from the middle of the film. Then its first shot is not ready yet.
    const next = shots.slice(first !== undefined && placeOf(first) > 0 ? 0 : 1, 1+ahead);
    await gathered();
    for (const { needs } of new Set([shots[0], ...next])) scenes.add(needs.engine);
    for (const shot of next) if (!translated.has(shot)) {
      await stage.prepare(shot.needs, { signal:mine, patient:false });
      for (const time of momentsOf(shot)) for (let tries = 0; !over() && !unseen(time) && tries < 60; tries++) await betweenFrames();
      if (over()) break;
      translated.add(shot);
    }
    if (over()) return;
    const done = () => {
      if (over()) return;
      if (first !== undefined) unseen(first);
      endSettling();
    };
    if (small) return done();
    // As long as the cover stays there is time for the rest of the film. The card remembers what it has translated, also when the painters are given back.
    goThroughTheRest(mine).catch(error => console.warn('The clip was not gone through beforehand:', error)).finally(done);
  }
  async function goThroughTheRest(signal) {
    // The engine keeps its programs for the whole film. Later it would have to draw with several new ones at once.
    for (const shot of shots) if (shot.needs.engine && !scenes.has(shot.needs.engine) && !signal.aborted) {
      await stage.translateEngine(shot.needs, shot.draw, shot.from+.04, { signal });
      if (!signal.aborted) scenes.add(shot.needs.engine);
    }
    for (const [i, shot] of shots.entries()) if (!translated.has(shot) && !met.has(shot)) {
      if (!await stage.prepare(shot.needs, { signal, patient:false, engine:false }) || signal.aborted) return;
      await stage.translate(shot.draw, momentsOf(shot), signal, true);
      if (signal.aborted) return;
      met.add(shot);
      // The next shot can need the same painters.
      stage.keepOnly([...shots.slice(0, 1+ahead), ...shots.slice(i+1, i+2)].map(({ needs }) => needs));
    }
    stage.keepOnly(shots.slice(0, 1+ahead).map(({ needs }) => needs));
  }
  function unseen(time) {
    rehearsing = true;
    try { return isThere(time) && paintAt(time); }
    finally { rehearsing = false; }
  }
  function endSettling() {
    if (!settling) return;
    settling.abort();
    settling = preparing = undefined;
    stage.hide(false);
  }

  function dispose() {
    job?.abort();
    stage.dispose();
    faces.dispose();
  }
  return { show, rest, open, gathered, settle, dispose, stage };
}
