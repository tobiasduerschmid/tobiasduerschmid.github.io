import { onStation } from './route-screen.mjs';
import { lowerEdge } from './bridge-handoff.mjs';
import { clipRuns } from './count.mjs';
import { orbitShutter } from './scene-sun.mjs';
import { sceneTime, timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { transmissionVoice } from './sound.mjs';
import { importPatiently } from './patient-loading.mjs';

// The moving window of the bridge, and the camera that draws it. The films borrow the camera, see story-film.mjs.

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
const bridge = document.querySelector('#bridge');
const compactStage = bridge.querySelector('.scene');
const canvas = bridge.querySelector('canvas'), ctx = canvas.getContext('2d');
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
let reduced;
let request;
let last = 0;
let resized = true;
// When the debris around the ship and the count of the star began.
let bridgeEpoch, countEpoch;

/** The player can stop motion without pausing speech. Respect later system preference changes too. */
function setReduced(value) {
  reduced = value;
  if (!reduced) loadCamera();
  page.classList.toggle('still', value);
  for (const control of document.querySelectorAll('[data-reduce-motion]')) control.setAttribute('aria-pressed', String(value));
  refresh();
}

export function motionControl(control) {
  control.setAttribute('aria-pressed', String(reduced));
  control.onclick = () => {
    setReduced(!reduced);
    control.setAttribute('aria-pressed', String(reduced));
  };
}

function fit() {
  const widthLimit = narrow.matches ? 1600 : 1920;
  const ratio = Math.min(window.devicePixelRatio, widthLimit/canvas.clientWidth, widthLimit*9/16/canvas.clientHeight);
  const width = Math.round(canvas.clientWidth*ratio), height = Math.round(canvas.clientHeight*ratio);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

function draw(now) {
  // Behind a film or a panel nobody sees the window.
  if (document.hidden || document.querySelector('dialog[open]')) return;
  if (!ctx || reduced) {
    vista?.(bridge, null);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const scene = bridge.classList.contains('contact') ? 'pioneer' : bridge.classList.contains('rescued') ? 'rescue' : 'bridge';
  const seconds = Math.max(0, now-bridgeEpoch)/1000;
  // The bridge idles at half rate. A speaking character always uses
  // the media clock and gets the full display cadence.
  const voice = transmissionVoice(), idle = !voice || voice.paused;
  // Gameplay keeps a slower count on the shared orbit clock.
  const count = scene === 'bridge' ? shutter(now) : 0;
  vista?.refresh(now);
  if (now-last >= (idle ? 30 : 12) || resized) {
    const resize = resized;
    resized = false;
    last = now;
    const target = narrow.matches ? compactStage : bridge;
    const gpu = vista?.(target, scene, seconds, scene === 'bridge' ? bridgeStar(now) : count, undefined, undefined, idle ? 1000/30 : 1000/60);
    const fallback = cameraUnavailable || vista?.needsFallback();
    if (fallback) loadSoftware();
    if (fallback && software && !softwareFailed) {
      if (scene === 'bridge') {
        software.prepareWindow(refresh);
        software.prepareShutter(scene, refresh);
      }
      if (canvas.parentElement !== target) target.prepend(canvas);
      if (resize || canvas.width === 300) fit();
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      try {
        software.lightPlate(ctx, width, height, scene, seconds, false, false, !idle, count);
      } catch {
        // Some WebViews deny auxiliary drawing surfaces as well as WebGL.
        softwareFailed = true;
        ctx.clearRect(0, 0, width, height);
      } finally { ctx.restore(); }
    } else if (resize) ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (gpu) drawTransmission(now, voice);
  }
  if (softwareFailed && (cameraUnavailable || vista?.needsFallback())) return;
  request = requestAnimationFrame(draw);
}

export function refresh() {
  cancelAnimationFrame(request);
  resized = true;
  request = requestAnimationFrame(draw);
}

const missionTitle = document.querySelector('#mission-title');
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

/** A film is over whose last SHOT stood on the bridge. There the debris flies on from where it was, and the star goes on counting. After the first clip the probe arrives at the star. */
export function arriveFromFilm(shot, clip = false) {
  const now = performance.now(), { lead, tail } = timing(shot);
  bridgeEpoch = now-1000*sceneTime(shot, (lead+tail)/1000+openingAudio[shot].duration);
  countEpoch = now;
  sinceClip = clip ? now : undefined;
  refresh();
}

// Interviews run inside the same-origin SEBook frame. Share the bridge clock
// and context so the planet, sun and debris continue along the same paths.
export function interviewView(target, scene, cadence) {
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
  refresh();
}

export function activateMotion() {
  bridgeEpoch = countEpoch = performance.now();
  setReduced(preference.matches);
  preference.addEventListener('change', event => setReduced(event.matches));
  document.addEventListener('visibilitychange', refresh);
  narrow.addEventListener('change', refresh);
  new ResizeObserver(refresh).observe(canvas);
  const observer = new MutationObserver(refresh);
  for (const room of document.querySelectorAll('dialog')) observer.observe(room, { attributes: true, attributeFilter: ['open'] });
}
