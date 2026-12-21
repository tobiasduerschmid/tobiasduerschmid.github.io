import { dimming } from './count.mjs';
import { orbitShutter } from './scene-sun.mjs';
import { timing, blackout } from './edit.mjs';
import { soundCaptions } from './foley.mjs';
import { transmissionVoice } from './sound.mjs';
import { measureSpeakers } from './speaker-frame.mjs';
import { filmLimit } from './render-budget.mjs';

// The still player needs neither the GPU pipeline nor the software one.
// Load only the selected renderer and keep the CSS plate underneath it.
let vista;
let loading;
let cameraUnavailable = false;
let software;
let softwareLoad;
let softwareFailed;
function loadCamera() {
  loading ??= import('./vista.mjs')
    .then(module => { vista = module.createVista(refresh); })
    .catch(() => { cameraUnavailable = true; })
    .finally(refresh);
}

function loadSoftware() {
  softwareLoad ??= import('./flight-effects.mjs')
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
function drawTransmission(now, voice) {
  bridgeLoad ??= Promise.all([import('./crew-actor.mjs'), import('./performance.mjs')])
    .then(([actors, performances]) => {
      transmission = actors.createActor(portrait);
      perform = performances.createPerformance(null, null);
    }).catch(() => { /* Retain the static crew portrait. */ });
  const person = portrait.dataset.crew;
  transmission?.(person, perform(now, person, voice));
}
const frames = new Map([film, windowView].map(canvas => [canvas, canvas.getContext('2d')]));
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
let cutOnReady;
let fade;
let reveal;
let painted;
let bridgeEpoch;
// Play's count starts when play does, whatever the shared orbit clock reads.
let countEpoch;
let cameraOffset = 0;
let fadeOut;
let portraits;
let portraitLoad;
let portraitLayout;
let stills, loadingStills;

// Software and reduced-motion playback share the actor cut list. Start
// the stills only once per cut or layout change, never on a frame loop.
function showStills() {
  if (!shot?.lines) return;
  if (stills) return stills(shot,narration);
  loadingStills ??= import('./portrait-stills.mjs')
    .then(module => { stills = module.portraitStills(film,caption); refresh(); })
    .catch(() => { /* Captions and backgrounds remain usable offline. */ });
}

function release() {
  fade?.cancel();
  fade = undefined;
  hold?.remove();
  hold = undefined;
  outgoing = undefined;
}

// A manual cut can interrupt a close-up or recorder clock. Keep
// the foreground at its last spoken frame while the camera carries on.
// On phones only the camera is cropped. Keep the two layers separate so
// we can retire an interrupted speaker before the new one appears.
function heldPicture(camera) {
  if (!portraits || !narration || narration.remaining() <= 0 || !film.width || !film.height) return camera;
  const foreground = document.createElement('canvas');
  foreground.className = 'flight';
  foreground.width = film.width;
  foreground.height = film.height;
  const context = foreground.getContext('2d');
  if (!context) return camera;
  context.drawImage(film, 0, 0);
  const picture = document.createElement('div');
  picture.className = 'flight';
  picture.setAttribute('aria-hidden', 'true');
  picture.append(camera, foreground);
  return picture;
}

// Keep a complete picture even if the next shot is still loading. During
// the overlap we refresh this canvas from the same WebGL context.
export function holdFrame(darkness) {
  if (!story.open || reduced || !displayed || !vista || vista.needsFallback()) return;
  const { scene, seconds, count, receiver } = displayed;
  if (!vista(openingStage, scene, seconds, count, undefined, receiver)) return;
  const source = openingStage.querySelector('.orbital-view');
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
  release();
  hold = heldPicture(still);
  film.after(hold);
  if (!narration?.paused && darkness < 1) {
    const follow = narration?.continuation();
    const origin = cameraOffset;
    const sample = follow ? offset => origin + follow(offset) : offset => seconds + offset;
    outgoing = { scene, context, sample, receiver, count, start: performance.now() };
  }
}

function dissolve() {
  if (!hold || fade) return;
  // Begin only once both the scene and its animated light are on screen.
  if (cutOnReady) {
    release();
    return;
  }
  const duration = timing(shot.id).dissolve;
  // A manual skip can move the same narrator to the opposite corner.
  // Clear her old image while the outgoing scenery is still opaque.
  hold.querySelector('canvas.flight')?.animate({ opacity: [1, 0] },
    { duration: Math.min(180,duration*.15), easing:'ease-out', fill:'forwards' });
  fade = hold.animate({ opacity: [1, 0] },
    { duration, easing: 'ease-in-out', fill: 'forwards' });
  fade.onfinish = event => {
    if (event.target === fade) release();
  };
}

function prepareNextScene(scene) {
  const next = upcoming;
  upcoming = undefined;
  if (reduced || !vista || vista.needsFallback()) {
    // The still and software-rendered versions use CSS backgrounds.
    const folder = reduced || next === 'bridge' ? 'retina/' : next === 'lost' ? 'flight/' : '';
    const key = !reduced && next === 'orders' ? 'bridge' : next;
    if (!navigator.connection?.saveData) nextStill.src = new URL('../../assets/voidbound/' + folder + key + '.webp', import.meta.url).href;
    return;
  }
  if (navigator.connection?.saveData) return;
  requestAnimationFrame(() => {
    if (!reduced && story.open && shot.scene === scene) void vista.prepare(next);
  });
}

/** The player can stop motion without pausing speech. Respect later system preference changes too. */
function setReduced(value) {
  stills?.();
  reduced = value;
  if (reduced) {
    release();
    portraits?.park?.();
    transmission?.();
    clearTitles();
  } else if (frames.get(film) || frames.get(windowView)) loadCamera();
  page.classList.toggle('still', value);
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

function clearTitles() {
  reveal?.cancel();
  fadeOut?.cancel();
  reveal = fadeOut = undefined;
  caption.style.removeProperty('opacity');
  film.style.removeProperty('--blackout');
}

function present(waitForPortrait = false) {
  if (!painted) {
    if (waitForPortrait && portraitLoad === 'loading' && narration && !narration.paused) return;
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

function draw(now) {
  const opening = story.open;
  if (document.hidden || !opening && document.querySelector('dialog[open]')) return;
  if (!opening) {
    if (hold) release();
    displayed = undefined;
  }
  const canvas = opening ? film : windowView;
  const ctx = frames.get(canvas);
  if (!ctx || reduced || opening && !shot.id && navigator.connection?.saveData) {
    vista?.(openingStage, null);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    if (opening) {
      present();
      showStills();
      if (upcoming) prepareNextScene(shot.scene);
    }
    return;
  }
  const scene = opening ? shot.scene : bridge.classList.contains('contact') ? 'pioneer'
    : bridge.classList.contains('rescued') ? 'rescue' : 'bridge';
  const elapsed = Math.max(0,now - (opening ? started : bridgeEpoch)) / 1000;
  const seconds = opening ? cameraOffset + (narration?.seconds() ?? elapsed) : elapsed;
  // The bridge idles at half rate. A speaking character always uses
  // the media clock and gets the full display cadence.
  const voice = opening ? null : transmissionVoice();
  const idle = opening ? !shot.id : !voice || voice.paused;
  vista?.refresh(now);
  if (now - last >= (idle ? 30 : 12) || previous !== canvas) {
    const resize = previous !== canvas;
    previous = canvas;
    last = now;
    const target = opening ? openingStage : narrow.matches ? compactStage : bridge;
    if (outgoing) {
      outgoing.seconds = outgoing.sample(Math.max(0, now - outgoing.start) / 1000);
    }
    const voiceTime = opening ? narration?.voiceTime() : undefined;
    // The film follows the recording (or the silent reader's elapsed
    // time). Gameplay keeps a slower count on the shared orbit clock.
    const count = opening ? dimming(shot, voiceTime ?? elapsed)
      : scene === 'bridge' ? orbitShutter((now - countEpoch) / 1000) : 0;
    const receiver = voiceTime == null ? undefined : portraits?.receiver(shot,voiceTime);
    const gpu = vista?.(target, scene, seconds, count, outgoing, receiver, idle ? 1000 / 30 : 1000 / 60);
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
        software.lightPlate(ctx, width, height, scene, seconds, opening, false, !idle, count);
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
    if (opening && narration && gpu) portraits?.(ctx,shot,voiceTime,portraitLayout,true);
    if (!opening && gpu) drawTransmission(now, voice);
    if (opening && (gpu || fallback)) displayed = { scene, seconds, count, receiver };
    if (opening && gpu) dissolve();
    else if (fallback) release();
    // Load the actors alongside the scenery. On a cold start the camera
    // can finish after the playback deadline, even during the first line.
    if (opening && narration && vista && !fallback && !portraitLoad) {
      portraitLoad = 'loading';
      import('./closeup.mjs').then(module => module.createCloseups(shot)).then(draw => { portraits = draw; })
        .catch(() => { /* The ship camera and captions can play without a portrait. */ })
        .finally(() => { portraitLoad = 'complete'; refresh(); });
    }
    // Never let a stalled texture, optional code split or lost context
    // keep the caption transparent and the dialogue clock waiting.
    const overdue = !painted && now - started > 8500;
    if (opening && (gpu || fallback && (software || softwareFailed) || overdue || painted)) {
      if (overdue && !gpu) release();
      // Sophia is on camera from her first word, too.
      present(gpu && !overdue);
      if (upcoming && (gpu || fallback)) prepareNextScene(scene);
    }
  }
  if (opening && narration?.paused) return;
  if (softwareFailed && (cameraUnavailable || vista?.needsFallback())) return;
  request = requestAnimationFrame(draw);
}

export function refresh() {
  cancelAnimationFrame(request);
  previous = null;
  request = requestAnimationFrame(draw);
}

// Change the sound reel under a continuous camera. The room is already
// painted, so there is no new title reveal or wait for a scene load.
export function continueProjection(beat, line) {
  clearTitles();
  shot = beat;
  narration = line;
  narration.ready();
  refresh();
}

export function project(beat, line, next) {
  stills?.();
  if (beat.scene === 'bridge' || next === 'bridge') document.body.classList.remove('boarding');
  // The cover borrows the first shot's camera, never its counted light.
  const fromCover = beat.id === 'lost' && shot && !shot.id;
  // The launch shot changes location and scale. A dissolve superimposes
  // the lunar structures over Earth, so keep the old shot until the cut.
  cutOnReady = beat.id === 'preface' || shot?.id === 'preface';
  if (cutOnReady) outgoing = undefined;
  cameraOffset = fromCover ? displayed?.seconds ?? 0 : 0;
  displayed = undefined;
  shot = !beat.id && next === 'lost' ? { ...beat, scene: next } : beat;
  if (shot.scene !== beat.scene) story.dataset.scene = shot.scene;
  upcoming = next === shot.scene ? undefined : next;
  started = performance.now();
  narration = line;
  painted = false;
  clearTitles();
  if (!reduced && line && !line.paused) caption.style.opacity = 0;
  refresh();
}

export function endProjection() {
  stills?.();
  document.body.classList.remove('boarding');
  // Carry the final orbit straight into play without resetting the sun or
  // sending the debris back to the beginning of its path.
  const now = performance.now();
  const elapsed = narration?.seconds() ?? (now - started) / 1000;
  bridgeEpoch = shot.scene === 'bridge' ? now - 1000 * (cameraOffset + elapsed) : now;
  countEpoch = now;
  clearTitles();
  release();
  narration = undefined;
  portraits?.park?.();
  if (film.width > 1) film.width = film.height = 1;
}

// Interviews run inside the same-origin SEBook frame. Share the bridge clock
// and context so the planet, sun and debris continue along the same paths.
export function interviewView(target, scene, cadence) {
  const now = performance.now();
  const seconds = (now - bridgeEpoch) / 1000;
  const count = !reduced && scene === 'bridge' ? orbitShutter((now - countEpoch) / 1000) : 0;
  const gpu = vista?.(target, reduced ? null : scene, seconds, count, undefined, undefined, cadence) ?? false;
  return { seconds, count, gpu };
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
