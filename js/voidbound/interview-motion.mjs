import { createActor } from './crew-actor.mjs';
import { createPerformance } from './performance.mjs';
import { preloadPerformances } from './meta-performance.mjs';

function overlay(scene, name) {
  const canvas = document.createElement('canvas');
  canvas.className = name;
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  scene.append(canvas);
  return canvas;
}

function loadConversation(tracks, { index, session }, more = []) {
  const clips = new Set([...more, ...session.scenario.stakeholders.flatMap(person =>
    ['intro-' + index + '-' + person.id, ...person.turns.map(turn => turn.id)])]);
  return preloadPerformances(tracks, undefined, clip => clips.has(clip));
}

// `acting` (board-crew-acting.mjs) has a face act the audio of another player: its `audio`, its `clips` for their
// solves and `loading(promise)` for when they are in, `perform` in place of the plain performance, and `still(person)`,
// the pose under reduced motion.
export function animateInterview(root, sceneName, motionControl, view, acting = null) {
  const stage = root.querySelector('[data-interview-stage]');
  const scene = stage.querySelector('.interview-stage__scene');
  const portrait = scene.querySelector('.interview-stage__still');
  const audio = acting?.audio ?? stage.querySelector('[data-stage-audio]');
  const lights = overlay(scene, 'crew-lighting');
  const context = lights.getContext('2d');
  if (!context || !motionControl) return;
  const meter = overlay(stage.querySelector('.crew-speaker'), 'crew-meter');
  const tracks = new Map();
  const perform = acting ? acting.perform(createPerformance, stage, tracks) : createPerformance(stage, meter, tracks);
  const actor = createActor(portrait, resume);
  const control = document.createElement('button');
  control.type = 'button';
  control.dataset.reduceMotion = '';
  control.textContent = 'Reduce motion';
  root.querySelector('.interview-header').append(control);
  motionControl(control);

  const frame = window.frameElement;
  const ship = frame.ownerDocument.documentElement;
  const aloud = stage.querySelector('[data-sound]');
  let request, tracksRequested = false;
  let lighting, lightingLoad;
  let inView = true, faceInView = true;
  let last = 0;
  let backdropWidth, backdropHeight, lastBackdrop = 0;
  let recoverAt = 0, nextPose = 0;
  let painted = false;

  // Under reduced motion an acted face holds its feeling: one picture for each line.
  function holdStill() {
    const { person } = stage.dataset;
    if (acting && person && ship.classList.contains('still') && !document.hidden) actor(person, acting.still(person));
  }

  function resume() {
    holdStill();
    if (request || document.hidden || !inView || ship.classList.contains('still')) return;
    request = requestAnimationFrame(draw);
  }

  function draw(now) {
    request = undefined;
    const active = !audio.paused && !audio.ended;
    const held = audio.paused && !audio.ended && !audio.error && audio.hasAttribute('src') && audio.currentTime > 0;
    // On pause hold the entire composition. Media events, resizes and a
    // return to the scene each request a single fresh frame.
    if (!held) resume();
    if (!tracksRequested && (acting || aloud.checked || active)) {
      tracksRequested = true;
      const loading = loadConversation(tracks, frame.voidboundInterview, acting?.clips);
      if (acting) acting.loading(loading);
    }
    if (!held && now-last < (active ? 12 : 30)) return;
    const width = scene.clientWidth, height = scene.clientHeight;
    if (!width || !height) return;
    const elapsed = last ? now-last : 0;
    last = now;
    // The two stages share the GPU. Hold the full-resolution planet until
    // the face has had several smooth frames. A timer since the previous
    // planet draw would let a stalled renderer queue another one immediately.
    if (elapsed > 48 && painted) {
      recoverAt = Math.max(recoverAt, now + Math.min(2000, 10*elapsed));
      // Only a resting portrait can afford to skip an extra frame.
      // During speech one lost frame may swallow an entire lip closure.
      nextPose = active ? now : now + Math.min(60, elapsed * .5);
    }
    painted = false;
    if (!held && !active && now < nextPose) return;
    if (faceInView) {
      actor(stage.dataset.person, perform(now));
      painted = !held;
    } else meter.hidden = true;
    // The planet moves much more slowly than a speaking face.
    // While the hardware scene is still warming up, keep retrying at a
    // modest cadence even if software WebGL needs a recovery interval.
    const cooling = now < recoverAt && (lights.hidden || now-lastBackdrop < 250);
    if (width === backdropWidth && height === backdropHeight &&
        (held || cooling || now-lastBackdrop < (active ? 30 : 63))) return;
    const { seconds, count, gpu } = view(scene, sceneName, 1000 / (active ? 30 : 15));
    lastBackdrop = now;
    backdropWidth = width;
    backdropHeight = height;
    lights.hidden = gpu;
    if (!gpu) {
      if (!lighting) {
        lightingLoad ??= import('./flight-effects.mjs').then(module => { lighting = module.lightPlate; })
          .catch(() => { /* Keep the existing bridge image. */ });
        return;
      }
      const ratio = Math.min(devicePixelRatio,1600/width,900/height);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (lights.width !== w || lights.height !== h) {
        lights.width = w;
        lights.height = h;
      }
      context.clearRect(0, 0, lights.width, lights.height);
      context.save();
      lighting(context, lights.width, lights.height, sceneName, seconds, false, false, true, count);
      context.restore();
    }
  }

  function syncMotion() {
    cancelAnimationFrame(request);
    request = undefined;
    last = lastBackdrop = recoverAt = nextPose = 0;
    painted = false;
    backdropWidth = backdropHeight = undefined;
    const reduced = ship.classList.contains('still');
    control.setAttribute('aria-pressed', String(reduced));
    lights.hidden = reduced || document.hidden;
    if (lights.hidden) {
      if (reduced) view(scene, sceneName);
      actor();
      meter.hidden = true;
      holdStill();
    } else resume();
  }

  const preferences = new MutationObserver(syncMotion);
  preferences.observe(ship, { attributes:true, attributeFilter:['class'] });
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target === scene) inView = entry.isIntersecting;
      else faceInView = entry.isIntersecting;
    }
    syncMotion();
  });
  visibility.observe(scene);
  visibility.observe(portrait);
  const size = new ResizeObserver(resume);
  size.observe(scene);
  size.observe(portrait);
  const events = new AbortController();
  for (const event of ['play','pause','ended','emptied','seeked','error']) {
    audio.addEventListener(event, resume, { signal:events.signal });
  }
  document.addEventListener('visibilitychange', syncMotion, { signal:events.signal });
  const forget = acting?.onChange(holdStill);
  syncMotion();
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    cancelAnimationFrame(request);
    events.abort();
    forget?.();
    preferences.disconnect();
    size.disconnect();
    visibility.disconnect();
    actor.dispose();
  });
}
