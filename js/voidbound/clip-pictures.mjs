import { createCloseups } from './closeup.mjs';
import { carryOver, dimming, lightLost } from './count.mjs';
import { sceneTime, timing } from './edit.mjs';
import { dawnWatch, portraitWeight } from './film-angles.mjs';
import { filmPlayback } from './film-playback.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { reelWork } from './film-work.mjs';
import { createGuide } from './opening-guides.mjs';
import { constrainedDevice } from './render-budget.mjs';
import { cutAt } from './story-reel.mjs';

// The pictures of a film that is told in shots, drawn live for any moment of it: the scenery by the game's camera (vista.mjs), and before it whoever speaks.
// story-film.mjs plays them. It asks for the picture of a time, so a pause, a jump and a late picture need nothing of their own here.

const eased = t => { const u = Math.min(1, Math.max(0, t)); return u*u*(3-2*u); };
// The captions lie in the middle, between the speakers, who stand on the lower edge of the picture.
const layout = { floor:1, limit:.245 };
// The next scene is made ready so many seconds after a cut. In the first moments every late picture shows.
const settled = 1.4;

/** How much of the previous picture and the incoming portrait we see.
 * The private reply and the public order show Minho at different scales.
 * Clear the receiver first, then bring him back over the ship, both in
 * the pause before “All hands”. */
export function dissolve(cut, elapsed, seconds, stays) {
  if (cut.firstLine && seconds > 0) {
    const half = Math.min(seconds,timing(cut.shot.id).lead/1000)/2;
    if (half > 0) return { previous:1-eased(elapsed/half), portrait:eased((elapsed-half)/half) };
  }
  const entered = elapsed < seconds ? eased(elapsed/seconds) : 1;
  return { previous:1-entered, portrait:stays ? 1 : entered };
}

function sheet(host, name) {
  const canvas = document.createElement('canvas');
  canvas.className = name;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  return canvas;
}
function fit(canvas, width, height) {
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

/** Draws a REEL of story-reel.mjs into HOST. VIEW is the camera of the game, which goes back to the bridge after `dispose`. */
export async function createClipPictures(host, view, reel) {
  if (!view) throw new Error('This computer has no camera for the film');
  const { cuts, cover, darkens } = reel, shots = [...new Set(cuts.map(({ pictured }) => pictured))];
  const adjustable = !view.recordWidth && view.filmTarget;
  const small = adjustable && constrainedDevice();
  // While a seek loads, the camera canvas is hidden and reports zero
  // width. Size the first exposure from the visible film frame instead.
  const playback = adjustable
    ? filmPlayback(() => view.filmTarget(host),reelWork(reel,id => small ? 0 : timing(id).dissolve/1000),small ? 1 : 2)
    : undefined;
  const filmLevel = () => reel.fine ? playback?.level ?? 2 : 0;
  const scenery = document.createElement('div');
  scenery.className = 'clip-scenery';
  host.append(scenery);
  // The last picture of the scene before, while it melts away, the dark, and the speakers.
  const before = sheet(host, 'clip-before'), dark = document.createElement('div'), people = sheet(host, 'clip-people');
  dark.className = 'clip-dark';
  people.before(dark);
  before.style.opacity = dark.style.opacity = 0;
  const guide = createGuide(host);
  // The text goes on without its speakers if they cannot be drawn.
  const portraits = await createCloseups(shots[0]).catch(() => undefined);
  // A continuous performance can cross a hard cut in the scenery. Keep
  // it joined for the whole shot so the head and its light can settle
  // at their own pace, even after a seek past the background dissolve.
  const joined = new Set(cuts.slice(1).filter(({ shot }) => portraits?.staysThroughCut(shot)));
  let readying, shown, warmed, gone = false, carries, exposure;
  // How long the picture of the cover has been seen, if the film begins with it. And whether it still lives: it does until the film moves, however long its sound takes to load.
  let waited, waiting = false;

  /** All that the camera asks for at a TIME of the film, as CUT shows it. */
  function momentOf(cut, time) {
    const { shot, pictured, scene } = cut, voice = time-cut.voice, plates = carries && shot === cuts[0].shot ? carries(voice) : dimming(shot, voice);
    return {
      shot, scene, voice, elapsed:time-cut.from, seconds:sceneTime(pictured.id, time-cut.camera), receiver:portraits?.receiver(shot, voice),
      count:{ plates, light:lightLost(shot, plates), watch:dawnWatch(shot, voice), filmWidth:playback?.width, filmLevel:filmLevel() },
    };
  }

  function show(time) {
    if (view.needsFallback()) throw new Error('The camera of the film has stopped');
    if (waiting && time === cover.time) return true;
    waiting = false;
    const cut = cutAt(reel,time);
    return playback ? playback.show(cut,time,draw) : draw(time,cut);
  }
  function draw(time,cut) {
    // The count of the cover goes on only as long as the film simply runs on from there.
    if (shown > time+.5) carries = waited = undefined;
    const place = cuts.indexOf(cut), melts = !place || cut.runsOn ? 0 : timing(cut.shot.id).dissolve/1000;
    if (waited !== undefined && cover.counts && !carries && time < 1) carries = carryOver(waited, cut.shot, time-cut.voice);
    const now = momentOf(cut, time);
    const width = view.recordWidth ?? Math.round(host.clientWidth*Math.min(devicePixelRatio, 2)), height = Math.round(width*9/16);
    const fromDark = darkens && Math.abs(cut.from-darkens.until) < .001;
    view.refresh(performance.now());
    const previous = now.elapsed < melts && !fromDark ? cuts[place-1] : undefined;
    if (!previous || before.width !== width || before.height !== height) exposure = undefined;
    let outgoing;
    if (previous) {
      fit(before, width, height);
      const context = before.getContext('2d'), live = playback?.level !== 0 && view.overlaps();
      // A seek may have skipped the outgoing scene altogether. Load it
      // before asking for the next one. Small cards keep a single exposure
      // at the start of the dissolve, independent of the frame rate.
      if (exposure !== cut && (!live || !view.overlaps(previous.scene))) {
        const last = momentOf(previous, live ? time : cut.from);
        if (!view(scenery, last.scene, last.seconds, last.count, undefined, last.receiver, 1000/60, last.voice)) return false;
        context.globalCompositeOperation = 'copy';
        context.drawImage(scenery.querySelector('canvas'), 0, 0, width, height);
      }
      if (live) {
        const last = momentOf(previous, time);
        outgoing = { ...last, voiceTime:last.voice, context };
      }
      exposure = cut;
    }
    if (!view(scenery, now.scene, now.seconds, now.count, outgoing, now.receiver, 1000/60, now.voice)) return false;
    const stays = joined.has(cut);
    const opacity = dissolve(cut, now.elapsed, melts, stays);
    before.style.opacity = previous ? opacity.previous : 0;
    dark.style.opacity = fromDark ? opacity.previous : darkens && time < darkens.until ? Math.max(0, 1-(darkens.until-time)/darkens.lasts) : 0;
    fit(people, width, height);
    people.style.opacity = opacity.portrait;
    portraits?.(people.getContext('2d'), now.shot, now.voice, layout, true, portraitWeight(now.shot, now.voice), stays ? layout : undefined);
    guide(now.shot, now.voice);
    if (!view.recordWidth && now.elapsed > settled) readyAfter(place);
    shown = time;
    return true;
  }
  function readyAfter(place) {
    const next = cuts[place+1];
    if (!next || readying === next || next.scene === cuts[place].scene) return;
    readying = next;
    void view.prepare(next.scene,{ filmLevel:filmLevel() },playback?.idle);
  }

  /** The picture of the cover lives until the film begins. */
  function behindCover() {
    waiting = true;
    const begun = performance.now(), { scene, receiver } = momentOf(cutAt(reel, cover.time), cover.time);
    // The opening's poster is this same hillside. Only lift it when
    // the live view is in place. Other posters show later scenes.
    if (scene === 'lost' && filmLevel() === 2 && hasFilmDetail(view.filmTarget?.()?.gl)) {
      scenery.classList.add('is-live-hill');
    }
    people.style.opacity = 0;
    guide();
    (function draw() {
      if (!waiting || gone || view.needsFallback()) return;
      const seconds = (performance.now()-begun)/1000, { seconds:clock, count, voice } = cover.waits(seconds);
      if (cover.time === 0) waited = seconds;
      view.refresh(performance.now());
      const waits = typeof count === 'number' ? { plates:count, light:count } : count;
      view(scenery, scene, clock, { ...waits, filmLevel:filmLevel() }, undefined, receiver, 1000/30, voice);
      requestAnimationFrame(draw);
    })();
  }

  return {
    show,
    // The camera gets a scene ready by itself as soon as it is asked for its picture, and `show` says when it is there.
    async open() { readying = exposure = undefined; },
    rest() { /* The next scene is prepared where nobody sees it. */ },
    /** Behind the cover there is time for the graphics card to meet everything that the film draws with. SIGNAL ends that. */
    async settle(signal) {
      if (shown !== cover.time || warmed) return;
      warmed = true;
      behindCover();
      await view.warm(shots, async () => {
        // Leave room for each beat of the live star behind the cover.
        if (cover.counts && playback) return playback.idle(() => signal.aborted);
        await new Promise(resolve => setTimeout(resolve, 2));
        return !signal.aborted;
      },filmLevel());
    },
    dispose() {
      gone = true;
      playback?.dispose();
      portraits?.park?.();
      for (const one of [scenery, before, dark, people]) one.remove();
      guide.remove();
    },
  };
}
