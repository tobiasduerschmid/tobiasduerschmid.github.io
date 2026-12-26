import { onStation } from './route-screen.mjs';
import { bridgeHandoff, lowerEdge } from './bridge-handoff.mjs';
import { dawnWatch, filmAngle, flight, stillLeg, portraitWeight, pulledBack } from './film-angles.mjs';
import { reactionStill } from './reaction-cues.mjs';
import { carryOver, clipRuns, dimming, lightLost, primeCount, restLeft } from './count.mjs';
import { prepareMixer } from './mixer.mjs';
import { orbitShutter } from './scene-sun.mjs';
import { sceneTime, timing, blackout } from './edit.mjs';
import { firstMoment } from './night-air.mjs';
import { aloft } from './launch.mjs';
import { soundCaptions } from './foley.mjs';
import { transmissionVoice } from './sound.mjs';
import { measureSpeakers } from './speaker-frame.mjs';
import { filmLimit } from './render-budget.mjs';
import { betweenFrames } from './between-pictures.mjs';
import { prologue } from './narrative.mjs';
import { importPatiently } from './patient-loading.mjs';
import { createStandIn } from './stand-in.mjs';
import { createStillStage } from './still-stage.mjs';

// The still player needs neither the GPU pipeline nor the software one.
// Load only the selected renderer and keep the CSS plate underneath it.
let vista;
let loading;
let cameraUnavailable = false;
let software;
let softwareLoad;
let softwareFailed;
function loadCamera() {
  loading ??= importPatiently(new URL('./vista.mjs',import.meta.url).href)
    .then(module => { vista = module.createVista(refresh); })
    .catch(() => { cameraUnavailable = true; })
    .finally(refresh);
}

function loadSoftware() {
  softwareLoad ??= importPatiently(new URL('./flight-effects.mjs',import.meta.url).href)
    .then(module => { software = module; })
    .catch(() => { softwareFailed = true; })
    .finally(refresh);
}
const narrow = matchMedia('(max-width: 41em)');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const page = document.documentElement;
const story = document.querySelector('#prologue');
const openingStage = story.querySelector('.opening');
const bridge = document.querySelector('#bridge');
const compactStage = bridge.querySelector('.scene');
const caption = story.querySelector('.opening-copy > div');
const film = story.querySelector('canvas');
const nextStill = new Image();
const windowView = bridge.querySelector('canvas');
const portrait = bridge.querySelector('.portrait');
let transmission, perform, bridgeLoad;
function loadTransmission() {
  return bridgeLoad ??= Promise.all([importPatiently(new URL('./crew-actor.mjs',import.meta.url).href), importPatiently(new URL('./performance.mjs',import.meta.url).href)])
    .then(([actors, performances]) => {
      transmission = actors.createActor(portrait);
      perform = performances.createPerformance(null, null);
    }).catch(() => { /* Retain the static crew portrait. */ });
}
function drawTransmission(now, voice) {
  loadTransmission();
  const person = portrait.dataset.crew;
  transmission?.(person, perform(now, person, voice));
}
// The bridge opens with somebody's portrait. Build it while the last shot runs,
// or the picture would stop for half a second just when play begins.
function prepareTransmission() {
  if (bridgeLoad || navigator.connection?.saveData) return;
  loadTransmission().then(() => {
    const person = portrait.dataset.crew;
    return transmission?.prepare(person, perform(performance.now(), person), betweenFrames);
  }).catch(() => { /* The bridge builds it on its first picture. */ });
}
const frames = new Map([film, windowView].map(canvas => [canvas, canvas.getContext('2d')]));
const standIn = createStandIn(openingStage,refresh);
const stillStage = createStillStage(openingStage);
// Milliseconds after a cut until a still is fetched for a camera that is not
// ready, until the film goes on with it, and until it goes on without one. The
// program of the camera can take much longer to load than one more picture.
const slow = 2000, overdueAfter = { loading:4500, drawing:8500 }, hopeless = 20000;
// How long a finished picture waits for whoever speaks in it.
const patienceForFaces = 4000;
let cutAt = 0;
// Whether the shot before had to go without the camera to its end.
let behind = false;
let shot;
let narration;
let reduced;
let started;
let request;
let last = 0;
let previous;
let upcoming;
let displayed;
let hold;
let outgoing;
let running, stopped, heldSpeaker, arrival, melting;
let cutOnReady;
let fade;
let reveal;
let painted;
let bridgeEpoch;
let finishArrival;
// Play's count starts when play does, whatever the shared orbit clock reads.
let countEpoch;
// On the cover the star counts by itself, and it goes on after the press until
// the film leads. When that count began, and how it goes over into the film's.
let counting, carried;
// How long the picture of the cover has been seen, in seconds.
let coverSeconds = 0, coverDrawn;
let stillChange;
let fadeOut;
let portraits;
let portraitLoad;
let portraitLayout;
// The layout of the shot before, if somebody stays from there into this one.
let layoutBefore;
let stills, loadingStills;

// Software and reduced-motion playback share the actor cut list. Start
// the stills only once per cut or layout change, never on a frame loop.
function showStills() {
  if (!shot || !shot.lines && navigator.connection?.saveData) return;
  if (stills) return shot.lines && stills(shot,narration);
  loadingStills ??= importPatiently(new URL('./portrait-stills.mjs',import.meta.url).href)
    .then(module => { stills = module.portraitStills(film,caption); refresh(); })
    .catch(() => { /* Captions and backgrounds remain usable offline. */ });
}

function release() {
  fade?.cancel();
  fade = undefined;
  hold?.remove();
  heldSpeaker?.remove();
  arrival?.cancel();
  hold = heldSpeaker = arrival = melting = undefined;
  outgoing = undefined;
  stopped = undefined;
}

// A pause also stops a dissolve that is under way. A shot that opens paused
// still has to become readable, so its own dissolve runs.
function pauseDissolve(now) {
  if (narration && !narration.paused) {
    if (stopped != null) {
      if (outgoing) outgoing.start += now-stopped.at;
      for (const part of stopped.parts) part.play();
      stopped = undefined;
    }
    running = narration;
  } else if (narration && running === narration && stopped == null) {
    // The speakers fade on clocks of their own.
    const parts = [hold, heldSpeaker, film].flatMap(part => part?.getAnimations({ subtree:true }) ?? [])
      .filter(part => part.playState === 'running');
    for (const part of parts) part.pause();
    stopped = { at:now, parts };
  }
}

// A manual cut can interrupt a close-up or recorder clock. Keep
// the foreground at its last spoken frame while the camera carries on.
// On phones only the camera is cropped. Keep the two layers separate so
// we can retire an interrupted speaker before the new one appears, and so
// that the shade of the page falls on the scenery and not on the speaker.
function holdSpeaker() {
  if (!portraits || !narration || narration.remaining() <= 0 || !film.width || !film.height) return;
  heldSpeaker = film.cloneNode(false);
  heldSpeaker.classList.add('held-speaker');
  heldSpeaker.getContext('2d')?.drawImage(film, 0, 0);
  film.before(heldSpeaker);
}

// Without a voice the reader's own time drives the camera. These scenes keep the
// pace they have with voices. At real speed the walls of the jump would stream
// past more than three times as fast and flicker, and lights that count would
// do so too fast to follow.
const voicedPace = new Set(['lost', 'crossing']);
function silentClock(id) {
  if (voicedPace.has(id)) return elapsed => sceneTime(id, elapsed);
  const start = sceneTime(id, 0);
  return elapsed => start + elapsed;
}

function exposure(source, scene, darkness) {
  const still = document.createElement('canvas');
  still.width = source.width;
  still.height = source.height;
  still.className = 'last-frame';
  still.dataset.scene = scene;
  still.setAttribute('aria-hidden', 'true');
  still.style.objectPosition = getComputedStyle(source).objectPosition;
  const context = still.getContext('2d', { alpha: false });
  if (!context) return;
  context.globalAlpha = 1 - darkness;
  context.drawImage(source, 0, 0);
  return still;
}

// Keep a complete picture even if the next shot is still loading. During
// the overlap we refresh this canvas from the same WebGL context.
export function holdFrame(darkness) {
  if (!story.open || reduced) return;
  // The first cut can come before the camera has drawn anything.
  if (!displayed && !hold && !cameraUnavailable && standIn.ready()) showStandIn();
  if (!displayed || !vista || vista.needsFallback()) return;
  const { scene, seconds, count, receiver, voiceTime, continuation } = displayed;
  if (!vista(openingStage, scene, seconds, count, undefined, receiver, undefined, voiceTime)) return;
  const source = openingStage.querySelector('.orbital-view');
  const still = exposure(source, scene, darkness);
  if (!still) return;
  // A dock that cannot move on must not keep its Earth beside the near one.
  // Take a second picture without it, for the first one to melt into.
  const empty = scene === 'yard' && !vista.overlaps()
    && vista(openingStage, scene, seconds, count, undefined, receiver, undefined, voiceTime, true)
    && exposure(source, scene, darkness);
  release();
  hold = still;
  if (empty) melting = { empty, gone:0 };
  film.before(hold);
  holdSpeaker();
  if (!narration?.paused && darkness < 1) {
    const sample = narration?.continuation() ?? continuation;
    outgoing = { scene, context: still.getContext('2d'), sample, receiver, count, voiceTime, start: performance.now() };
  }
}

// In the Canvas player the painted dock and its tools already share one
// layer. Save that exposure at its displayed size, including the phone crop.
function holdCanvasDock() {
  const still = film.cloneNode(false);
  const ctx = still.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(film, 0, 0);
  hold = still;
}

// The picture that the camera has not drawn yet. Whatever was on screen stays
// until the still is there, and the camera later fades in over the still.
function showStandIn() {
  const still = standIn.take();
  if (!still) return;
  still.className = 'last-frame';
  still.dataset.scene = shot.scene;
  still.setAttribute('aria-hidden','true');
  release();
  hold = still;
  film.before(hold);
}

function dissolve() {
  if (!hold || fade) return;
  // Begin only once both the scene and its animated light are on screen.
  if (cutOnReady) {
    release();
    return;
  }
  // A dock that stands still beside a falling Earth should not be seen for long.
  const duration = melting ? 450 : timing(shot.id).dissolve;
  arrival?.effect.updateTiming({ duration });
  arrival?.play();
  // A manual skip can move the same narrator to the opposite corner.
  // Clear her old image while the outgoing scenery is still opaque.
  heldSpeaker?.animate({ opacity: [1, 0] },
    { duration: Math.min(180,duration*.15), easing:'ease-out', fill:'forwards' });
  fade = hold.animate({ opacity: [1, 0] },
    { duration, easing: 'ease-in-out', fill: 'forwards' });
  fade.onfinish = event => {
    if (event.target === fade) release();
  };
}

// Cover the held dock with the one without the Earth, over a fifth of a second.
function meltEarth() {
  const t = Math.min(1,fade.currentTime/200), gone = t*t*(3-2*t);
  if (gone <= melting.gone) return;
  const context = hold.getContext('2d');
  context.globalAlpha = (gone-melting.gone)/(1-melting.gone);
  context.drawImage(melting.empty,0,0);
  melting.gone = gone;
}

// The still that the players without a camera open a scene with.
// Of the scenes in the clips there is one still each, for every kind of player.
const clipScenes = new Set(['fans','hull','console','sweep','shell','orbit','hangar','launch','rings']);
function openingStill(scene) {
  if (clipScenes.has(scene)) return new URL('../../assets/voidbound/flight/clip-' + scene + '.webp', import.meta.url).href;
  const firstFrame = { orders:'vent', departure:!reduced && 'departure', yard:'press', lost:'hill',
    jump:reduced && 'jump-ready', core:reduced && 'core-standby' }[scene];
  const rendered = reduced || scene === 'bridge' || scene === 'blackout';
  const folder = firstFrame ? 'flight/' : rendered ? 'retina/' : '';
  return new URL('../../assets/voidbound/' + folder + (firstFrame || scene) + '.webp', import.meta.url).href;
}

// The stills that follow within the same shot when nothing moves.
const laterStills = {
  lost: ['wonder','retina/lost'],
  yard: ['flight/question','flight/study','flight/telescope','flight/yard','flight/launch'],
  jump: ['retina/jump','flight/jump-hit'],
  sweep: ['flight/clip-alone'],
  core: ['retina/core'],
};

function prepareNextScene(scene) {
  const next = upcoming;
  upcoming = undefined;
  if (reduced || !vista || vista.needsFallback()) {
    // The still and software-rendered versions use CSS backgrounds.
    if (navigator.connection?.saveData) return;
    if (reduced) {
      for (const name of laterStills[scene] ?? []) {
        void stillStage.fetch(new URL('../../assets/voidbound/' + name + '.webp', import.meta.url).href);
      }
      void stillStage.fetch(openingStill(next));
    } else nextStill.src = openingStill(next);
    return;
  }
  if (navigator.connection?.saveData) return;
  // Not in the first moments after a cut, where every late picture shows.
  setTimeout(() => {
    if (!reduced && story.open && shot.scene === scene) void vista.prepare(next);
  }, timing(shot.id).dissolve+500);
}

/** The player can stop motion without pausing speech. Respect later system preference changes too. */
function setReduced(value) {
  stills?.();
  reduced = value;
  if (reduced) {
    finishArrival?.();
    release();
    portraits?.park?.();
    transmission?.();
    clearFades();
  } else if (frames.get(film) || frames.get(windowView)) loadCamera();
  page.classList.toggle('still', value);
  if (!reduced) stillStage.release();
  for (const control of document.querySelectorAll('[data-reduce-motion]')) {
    control.setAttribute('aria-pressed', String(value));
  }
  refresh();
}

export function motionControl(control) {
  control.setAttribute('aria-pressed', String(reduced));
  control.onclick = () => {
    setReduced(!reduced);
    control.setAttribute('aria-pressed', String(reduced));
  };
}

function fit(canvas) {
  // The longest subtitle and wrapped controls set the space available
  // for each shot. Measure on layout changes, never on the speech clock.
  if (canvas === film && canvas.clientHeight) {
    portraitLayout = measureSpeakers(canvas,caption);
  }
  // Keep the background at full resolution. The transparent effects layer is fill-rate limited.
  const widthLimit = Math.min(filmLimit(),narrow.matches || shot?.scene === 'jump' && !portraits ? 1600
    : canvas === film && portraits ? Infinity : 1920);
  // The portrait layer follows the screen, unlike the 16:9 space camera.
  // Turn its pixel budget upright on phones so fine lashes and lip edges
  // survive compositing without increasing the maximum buffer area.
  const upright = canvas === film && portraits && canvas.clientHeight > canvas.clientWidth;
  const across = upright ? canvas.clientHeight : canvas.clientWidth;
  const down = upright ? canvas.clientWidth : canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio, widthLimit / across, widthLimit * 9 / 16 / down);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function clearFades() {
  reveal?.cancel();
  fadeOut?.cancel();
  reveal = fadeOut = undefined;
  caption.style.removeProperty('opacity');
  film.style.removeProperty('--blackout');
}

function present(waitForPortrait = false) {
  if (!painted) {
    if (waitForPortrait && portraitLoad === 'loading' && narration && !narration.paused
      && performance.now()-cutAt < patienceForFaces) return;
    painted = true;
    narration?.ready();
    if (!reduced && !narration?.paused && shot.id) {
      const soundStart = Math.min(0,soundCaptions[shot.id]?.[0][0] ?? 0);
      const lead = narration ? timing(shot.id).lead + 1000*soundStart : 0;
      const duration = Math.min(850, Math.max(480, lead*.63));
      reveal = caption.animate([{ opacity:0 }, { opacity:1 }],
        { delay: Math.max(0, lead-duration-80), duration, easing:'ease-in-out', fill:'backwards' });
    }
    caption.style.removeProperty('opacity');
  }
  if (!narration || reduced) return;
  const remaining = narration.remaining();
  if (remaining < Math.min(780, timing(shot.id).tail*.8) && !fadeOut) {
    fadeOut = caption.animate([{opacity:1},{opacity:0}],
      { duration:remaining, easing:'ease-in', fill:'forwards' });
  }
  if (narration.paused) {
    // A paused or manually advanced scene must always be readable.
    reveal?.cancel();
    fadeOut?.cancel();
    fadeOut = undefined;
  }
  if (shot.id === 'crossing' && remaining <= blackout) {
    film.style.setProperty('--blackout', 1-remaining/blackout);
  }
}

// Building the portraits stops the page for a moment. The star of the cover, or
// of a film that still loads, should stand in full light then.
async function quiet() {
  while (counting != null && !carried && restLeft((performance.now()-counting)/1000) < .6)
    await new Promise(resolve => setTimeout(resolve,50));
}

// Load the actors alongside the scenery. On a cold start the camera
// can finish after the playback deadline, even during the first line.
let portraitsLoaded;
function loadPortraits() {
  if (portraitLoad) return;
  portraitLoad = 'loading';
  portraitsLoaded = importPatiently(new URL('./closeup.mjs',import.meta.url).href).then(module => module.createCloseups(shot,quiet)).then(draw => {
      portraits = draw;
      // Whoever comes in the middle of a shot must not pop up.
      if (painted && narration && !arrival) film.animate({ opacity:[0,1] }, { duration:500, easing:'ease-in-out' });
    })
    .catch(() => { /* The ship camera and captions can play without a portrait. */ })
    .finally(() => { portraitLoad = 'complete'; refresh(); });
}

// What the shots behind this cover need from the graphics card, see vista.warm. It
// gives way as soon as somebody presses play.
let warming, filmReady = false;
function warmFilm() {
  const onCover = async () => {
    // Not when the browser is idle: it never is while the card compiles.
    await new Promise(resolve => setTimeout(resolve,2));
    return !shot.id && story.open;
  };
  return vista.warm(shot.film, onCover)
    .then(() => portraitsLoaded).then(onCover).then(still => { if (still) prepareTransmission(); })
    .finally(() => { filmReady = true; });
}

// Whatever would stop the page after the press happens on the cover, before its
// star begins to count. That takes up to ten seconds on a first visit, and one
// on every other. A slow connection does not hold up the star for long.
function prepareFilm(now) {
  loadPortraits();
  warming ??= warmFilm();
  const patience = portraitLoad === 'complete' ? 14000 : 6000;
  if (counting == null && (filmReady || now-started > patience)) {
    prepareMixer();
    counting = performance.now();
  }
}

// How far the star has dimmed. The film follows the recording, or the time of
// the silent reader.
function starlight(now, cover, told) {
  const seconds = counting == null ? 0 : (now-counting)/1000;
  if (cover) return primeCount(seconds);
  if (counting == null) return dimming(shot,told);
  if (!painted) return primeCount(seconds);
  carried ??= carryOver(seconds,shot,told);
  return carried(told);
}

// The menu holds the first exposure, but the wind goes on in it. Time that
// nobody sees, in a hidden tab or a stopped page, does not count.
function coverTime(now) {
  if (painted) coverSeconds += Math.min(.1,(now-(coverDrawn ?? now))/1000);
  coverDrawn = now;
  return coverSeconds;
}

// The untimed transcript opens on the count so the star stays in view while
// the reader works through it.
function pictureTime() {
  return shot.id ? narration?.voiceTime() : firstMoment;
}

// Stills only change at a cut. Find the next one.
function nextStillCut(memory, time) {
  const still = memory ?? stillLeg(shot,time);
  if (still) return still.until;
  return shot.id === 'shipyard' && time < aloft ? aloft : Infinity;
}

function backdrop(time) {
  const memory = filmAngle(shot,time);
  const angle = memory?.shot;
  if (story.dataset.memory !== angle) {
    if (angle) story.dataset.memory = angle;
    else delete story.dataset.memory;
  }
  story.style.setProperty('--flight', flight(shot,time));
  story.style.setProperty('--pull-back', pulledBack(shot,time));
  const leg = stillLeg(shot,time)?.shot;
  if (leg) story.dataset.leg = leg;
  else delete story.dataset.leg;
  story.toggleAttribute('data-aloft', shot.id === 'shipyard' && time >= aloft);
  if (reduced) stillStage.update();
  return memory;
}

function draw(now) {
  const opening = story.open;
  if (document.hidden || !opening && document.querySelector('dialog[open]')) return;
  if (!opening) {
    if (hold) release();
    displayed = undefined;
  }
  if (opening) pauseDissolve(now);
  const canvas = opening ? film : windowView;
  const ctx = frames.get(canvas);
  const voiceTime = opening ? pictureTime() : undefined;
  const memory = opening && backdrop(voiceTime);
  if (!ctx || reduced || opening && !shot.id && navigator.connection?.saveData) {
    vista?.(openingStage, null);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    if (opening) {
      present();
      showStills();
      const change = nextStillCut(memory,voiceTime);
      if (Number.isFinite(change) && narration && !narration.paused) {
        stillChange = setTimeout(refresh,Math.max(16,1000*(change-voiceTime)));
      }
      if (upcoming) prepareNextScene(shot.scene);
    }
    return;
  }
  const scene = opening ? shot.scene : bridge.classList.contains('contact') ? 'pioneer'
    : bridge.classList.contains('rescued') ? 'rescue' : 'bridge';
  // Silent playback has no waiting audio clock. Keep the lens at the
  // dock until the first orbital frame is ready to start the dissolve.
  if (scene === 'departure' && !narration && hold && !fade) started = now;
  const elapsed = Math.max(0,now - (opening ? started : bridgeEpoch)) / 1000;
  const silent = silentClock(opening && shot.id);
  const cover = opening && !shot.id;
  const seconds = cover ? coverTime(now) : opening && narration ? narration.seconds() : silent(elapsed);
  // The bridge idles at half rate. A speaking character always uses
  // the media clock and gets the full display cadence.
  const voice = opening ? null : transmissionVoice();
  const idle = opening ? !shot.id : !voice || voice.paused;
  // Gameplay keeps a slower count on the shared orbit clock.
  const count = opening ? starlight(now, cover, voiceTime ?? elapsed)
    : scene === 'bridge' ? shutter(now) : 0;
  vista?.refresh(now);
  if (now - last >= (idle ? 30 : 12) || previous !== canvas) {
    const resize = previous !== canvas;
    previous = canvas;
    last = now;
    const target = opening ? openingStage : narrow.matches ? compactStage : bridge;
    if (outgoing) {
      outgoing.seconds = outgoing.sample(Math.max(0, (stopped?.at ?? now) - outgoing.start) / 1000);
    }
    const receiver = opening && narration ? portraits?.receiver(shot,voiceTime) : undefined;
    const star = scene === 'bridge' && !opening ? bridgeStar(now) : opening && !cover ? { plates:count, light:lightLost(shot,count), watch:dawnWatch(shot,voiceTime) } : count;
    const gpu = vista?.(target, scene, seconds, star, outgoing, receiver, idle ? 1000 / 30 : 1000 / 60, voiceTime);
    const fallback = cameraUnavailable || vista?.needsFallback();
    if (fallback) loadSoftware();
    if (opening && resize) {
      if (fallback || !narration || portraitLoad === 'complete' && !portraits) showStills();
      else stills?.();
    }
    if (fallback && software && !softwareFailed) {
      if (scene === 'bridge' || upcoming === 'bridge' && !navigator.connection?.saveData) software.prepareWindow(refresh);
      if (scene === 'jump' || upcoming === 'jump' && !navigator.connection?.saveData) software.prepareJump(refresh);
      if (opening ? shot.count : scene === 'bridge') software.prepareShutter(scene, refresh);
      if (canvas.parentElement !== target) target.prepend(canvas);
      if (resize || canvas.width === 300) fit(canvas);
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      try {
        if (!memory) software.lightPlate(ctx, width, height, scene, seconds, opening, false, !idle, count, voiceTime);
      } catch {
        // Some WebViews deny auxiliary drawing surfaces as well as WebGL.
        softwareFailed = true;
        ctx.clearRect(0, 0, width, height);
      } finally { ctx.restore(); }
      if (scene === 'jump' && narration && !softwareFailed) {
        software.jumpOverlay(ctx, voiceTime, 1 - narration.remaining() / blackout);
      }
    } else if (resize) {
      if (opening && narration && portraits) fit(canvas);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    // A face that stays through the cut does not wait for the new scenery.
    if (opening && narration && (gpu || !fallback && (layoutBefore || hold?.dataset.still))) {
      // Only the film knows whether the main camera already shows Sophia.
      // Still paint at zero weight to clear the previous speaker's pixels.
      portraits?.(ctx,shot,voiceTime,portraitLayout,true,portraitWeight(shot,voiceTime),layoutBefore);
    }
    if (!opening && gpu) drawTransmission(now, voice);
    if (opening && (gpu || fallback)) displayed = {
      scene, seconds, count:star, receiver, voiceTime, continuation: offset => silent(elapsed + offset),
    };
    if (opening && (gpu || fallback && shot.id === 'preface')) dissolve();
    else if (fallback) release();
    if (melting && fade) meltEarth();
    if (opening && narration && vista && !fallback) loadPortraits();
    // Never let a stalled texture, optional code split or lost context
    // keep the caption transparent and the dialogue clock waiting. But
    // nobody should talk over an empty screen either.
    const late = opening && !gpu && !fallback && (!vista || vista.recovering() || now-cutAt > slow);
    const covered = late && standIn.ready();
    // The camera will hardly be in time for the next shot either.
    if (covered && upcoming) standIn.fetch(openingStill(upcoming));
    const overdue = !painted && now-cutAt > (covered ? overdueAfter[vista && !behind ? 'drawing' : 'loading'] : hopeless);
    if (covered && (overdue || painted)) showStandIn();
    if (opening && (gpu || fallback && (software || softwareFailed) || overdue || painted)) {
      // Sophia is on camera from her first word, too.
      present(gpu && !overdue);
      if (upcoming && (gpu || fallback)) prepareNextScene(scene);
      if (gpu && shot.id === prologue.at(-1).id) prepareTransmission();
    }
  }
  if (cover && painted && vista && !vista.needsFallback()) prepareFilm(now);
  const still = cameraUnavailable || vista?.needsFallback();
  if (opening && (narration?.paused || cover && painted && still)) return;
  if (softwareFailed && still) return;
  request = requestAnimationFrame(draw);
}

export function refresh() {
  clearTimeout(stillChange);
  cancelAnimationFrame(request);
  previous = null;
  request = requestAnimationFrame(draw);
}

// Change the sound reel under a continuous camera. The room is already
// painted, so there is no new fade-in or wait for a scene load.
export function continueProjection(beat, line) {
  clearFades();
  shot = beat;
  narration = line;
  narration.ready();
  refresh();
}

/** `uncut` says that the film ran on into this shot, without a skip or a replay. */
export function project(beat, line, next, uncut = false) {
  finishArrival?.();
  stills?.();
  if (beat.scene === 'bridge' || next === 'bridge') document.body.classList.remove('boarding');
  // Only the lunar yard shares the launch camera. Skipping ahead from
  // the papers or replaying the orbit still calls for a clean cut.
  const launch = beat.id === 'preface' && displayed?.scene === 'yard' && !reactionStill(displayed.voiceTime);
  if (launch && !reduced && !hold && software && !softwareFailed) holdCanvasDock();
  if (launch && hold) film.before(hold);
  // The last observation is also the first full-frame newspaper photo.
  // Dissolving the old chart over the receding page doubles every mark.
  // See the moving blades before the fans start to wind down.
  cutOnReady = beat.id === 'charter' || (beat.id === 'preface' && !launch) || shot?.id === 'preface'
    || (shot?.id === 'lost' && beat.id === 'shipyard') || !timing(beat.id).dissolve;
  if (cutOnReady) outgoing = undefined;
  layoutBefore = uncut && displayed && portraits?.staysThroughCut(beat) ? portraitLayout : undefined;
  // New speakers arrive with their scenery. Whoever stays through the cut does
  // not fade, nor do the speakers at the launch: there the hull changes its
  // surroundings behind them.
  if (hold && !launch && !cutOnReady && !layoutBefore) {
    arrival = film.animate({ opacity: [0, 1] }, { duration: 1, easing: 'ease-in-out', fill: 'both' });
    arrival.pause();
  }
  // Only the film's first scene takes over the count of the cover.
  const begins = shot && !shot.id && beat.id === 'lost' && displayed;
  counting = begins ? counting ?? performance.now() : undefined;
  carried = undefined;
  coverSeconds = 0;
  coverDrawn = undefined;
  displayed = undefined;
  shot = beat;
  upcoming = next === shot.scene ? undefined : next;
  started = cutAt = performance.now();
  behind = !!hold?.dataset.still;
  narration = line;
  backdrop(pictureTime());
  painted = false;
  clearFades();
  if (!reduced && line && !line.paused) caption.style.opacity = 0;
  refresh();
}

const arrivesAfter = 'before-dawn', missionTitle = document.querySelector('#mission-title');
let sinceClip;
// The title lies over the window. Its place changes only with the window.
let edge, edgeAt = -Infinity;
function titleEdge(now) {
  const canvas = bridge.querySelector('.orbital-view');
  if (canvas && now-edgeAt > 500) {
    edgeAt = now;
    edge = lowerEdge(missionTitle, canvas);
  }
  return edge;
}
// The star on the bridge goes on counting where the opening or the clip has left it.
const shutter = now => orbitShutter((now - countEpoch) / 1000, sinceClip && clipRuns.at(-1).size);
// The survey probe is beside the star since the first clip. Right after it one sees her arrive.
function bridgeStar(now) {
  const count = shutter(now);
  if (!bridge.classList.contains('probed')) return count;
  return { plates:count, light:count, watch:onStation(sinceClip && (now-sinceClip)/1000, titleEdge(now)) };
}

export function endProjection() {
  clearTimeout(stillChange);
  stills?.();
  document.body.classList.remove('boarding');
  // Carry the final orbit straight into play without resetting the sun or
  // sending the debris back to the beginning of its path.
  const now = performance.now();
  const elapsed = narration?.seconds() ?? silentClock(shot.id)((now - started) / 1000);
  bridgeEpoch = shot.scene === 'bridge' ? now - 1000 * elapsed : now;
  countEpoch = now;
  sinceClip = shot.id === arrivesAfter ? now : undefined;
  clearFades();
  release();
  narration = undefined;
  portraits?.park?.();
  if (film.width > 1) film.width = film.height = 1;
  if (reduced || ![prologue.at(-1).id,arrivesAfter].includes(shot.id) || displayed?.scene !== 'bridge') return;
  const camera = openingStage.querySelector('.orbital-view:not([hidden])');
  const enter = bridgeHandoff(camera, () => {
    if (bridge.matches('.contact,.rescued')) return false;
    const target = narrow.matches ? compactStage : bridge;
    const time = performance.now();
    return vista(target,'bridge',(time-bridgeEpoch)/1000,bridgeStar(time));
  });
  return () => { finishArrival = enter?.(); };
}

// Interviews run inside the same-origin SEBook frame. Share the bridge clock
// and context so the planet, sun and debris continue along the same paths.
export function interviewView(target, scene, cadence) {
  finishArrival?.();
  finishArrival = undefined;
  const now = performance.now();
  const seconds = (now - bridgeEpoch) / 1000;
  const count = !reduced && scene === 'bridge' ? shutter(now) : 0;
  const gpu = vista?.(target, reduced ? null : scene, seconds, count, undefined, undefined, cadence) ?? false;
  return { seconds, count, gpu };
}

/**
 * The camera of the game, for a film that puts its pictures together itself. Undefined if this computer has none. The bridge
 * gets it back with returnView().
 */
export async function lendCamera() {
  loadCamera();
  await loading;
  return vista?.needsFallback() ? undefined : vista;
}

export function returnView() {
  vista?.park(narrow.matches ? compactStage : bridge);
}

export function activateMotion() {
  bridgeEpoch = countEpoch = started = performance.now();
  setReduced(preference.matches);
  motionControl(story.querySelector('[data-reduce-motion]'));
  preference.addEventListener('change', event => setReduced(event.matches));
  document.addEventListener('visibilitychange', refresh);
  narrow.addEventListener('change', refresh);
  const resize = new ResizeObserver(refresh);
  resize.observe(openingStage.querySelector('.opening-tools'));
  resize.observe(caption.parentElement);
  for (const canvas of frames.keys()) resize.observe(canvas);
  const observer = new MutationObserver(refresh);
  for (const room of document.querySelectorAll('dialog')) observer.observe(room, { attributes: true, attributeFilter: ['open'] });
}
