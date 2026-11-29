import '../song-video/timeline.js';
import '../song-video/kit.js';
import '../song-video/figure-geometry.js';
import '../song-video/opera-cast.js';
import '../video-narration-marks.js';
import { interviewGestures, interviewEmotions } from './scenario.mjs';
import { createFaceWardrobe } from './faces.mjs';

const cast = window.OperaCast;
const poseInterval = 1000 / 30;
const streamingMouthBeats = [[0, .19], [.22, .42], [.42, .67], [.71, .96]];
const listeningFace = { smile: .84, happy: .57, brow: .17, browBias: .08 };
const gestures = new Map(interviewGestures.map(name => {
  const keys = cast.MOVES[name]({ pats: 0, taps: 1 });
  // Song gestures anticipate a lyric. An interview starts from rest at the first word.
  const start = Math.min(...keys.map(([at]) => at));
  const track = keys.map(([at, span, fields]) => [at - start, span, fields]);
  return [name, { track, length: Math.max(...track.map(([at, span]) => at + span)) }];
}));

/** The speaker follows the recording; a listener has their own quiet breathing and blink clock. */
export function createPortrait(host, audio) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const faces = createFaceWardrobe(host);
  let actor;
  let costume;
  let face;
  let gesture;
  let text = '';
  let duration;
  let words = [];
  let frame = 0;
  let lastPaint = -1;
  let lastSpeechFrame = -Infinity;
  let resting = true;
  let mode = 'listening';
  let ambient = false;
  let idleTime = 0;
  let idlePaint = null;
  let phase = 0;
  let reduced = false;

  let emotion = 'neutral';

  let targetMood = listeningFace;
  let visibleMood = { ...interviewEmotions.neutral, ...listeningFace };
  let moodFrame = 0;
  let lastPose = [cast.REST, 0, 0, 0];

  function paint() {
    const [body, time, open, blink] = lastPose;
    actor.pose({ ...body, ...visibleMood }, time, open, blink);
  }

  function pose(body, time, open, blink) {
    lastPose = [body, time, open, blink];
    paint();
  }

  function blendMood(target, immediate = false) {
    if (!actor || (target === targetMood && !immediate)) return;
    cancelAnimationFrame(moodFrame);
    moodFrame = 0;
    targetMood = target;
    const end = { ...interviewEmotions.neutral, ...target };
    if (immediate || reduced || document.hidden) {
      visibleMood = end;
      paint();
      return;
    }
    // Retarget from the expression actually on screen, even mid-transition.
    const start = { ...visibleMood };
    const began = performance.now();
    function blend(now) {
      const t = Math.max(0, Math.min(1, (now - began) / 320));
      const eased = t * t * (3 - 2 * t);
      for (const key of Object.keys(end)) visibleMood[key] = start[key] + (end[key] - start[key]) * eased;
      paint();
      moodFrame = t < 1 ? requestAnimationFrame(blend) : 0;
    }
    moodFrame = requestAnimationFrame(blend);
  }

  function express(enabled) {
    blendMood(enabled ? interviewEmotions[emotion] : listeningFace);
  }

  function still() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = -1;
    lastSpeechFrame = -Infinity;
    idlePaint = null;
    if (actor && !resting) pose(cast.REST, 0, 0, 0);
    resting = true;
  }

  function listen(now) {
    frame = 0;
    if (idlePaint === null || now - idlePaint >= poseInterval - 1) {
      // Accumulate visible time only. A hidden tab or a pause cannot skip a blink.
      if (idlePaint !== null) idleTime += Math.min(now - idlePaint, 100) / 1000;
      idlePaint = now;
      const t = idleTime;
      const easeIn = Math.min(1, t * 2);
      const breath = Math.sin(t * 1.32 + phase + .13 * Math.sin(t * .57));
      const glance = Math.tanh(3 * Math.sin(t * .48 + phase)) * easeIn;
      const blinkTime = .42 + .18 * phase + t + .14 * Math.sin(.73 * t);
      pose({
        ...cast.REST,
        look: .12 * glance, down: .034 * breath * easeIn, turn: .07 * glance,
        nod: .19 * breath * easeIn,
        tilt: (.48 * Math.sin(t * .71 + phase) + .2 * glance) * easeIn,
        rightLift: .025 * (1 + breath) * easeIn, leftLift: .022 * (1 + breath) * easeIn,
      }, blinkTime, 0, cast.blinkAt(blinkTime, 0));
      resting = false;
    }
    frame = requestAnimationFrame(listen);
  }

  function speak(now) {
    frame = 0;
    if (audio.paused || audio.ended) return;
    const time = audio.currentTime;
    if (time !== lastPaint && now - lastSpeechFrame >= poseInterval - 1) {
      // Use the narration player's estimated word marks once the browser knows
      // the recorded length. The transcript is always the full authored reply.
      const length = audio.duration;
      if (duration !== length && Number.isFinite(length) && length > 0) {
        duration = length;
        const starts = Object.values(window.VideoNarrationMarks.wordMarks(text, 0, duration)).sort((a, b) => a - b);
        words = starts.map((start, i) => [start, starts[i + 1] ?? duration]);
      }
      // A streamed clip can play before it has a finite duration. Follow its
      // clock with gentle syllable motion until word timings can be estimated.
      const opening = words.length ? cast.mouthAt(words, time, reduced)
        : .8 * cast.mouthAt(streamingMouthBeats, time % 1, reduced);
      if (reduced) {
        // Keep speech readable on the face with the head, eyes and body still.
        pose(cast.REST, 0, opening * .72, 0);
      } else {
        // Give even a short answer time to lower the hands before the recording ends.
        const bodyTime = duration > 0 ? time * Math.max(1, gesture.length / duration) : time;
        pose(cast.poseAt(gesture.track, bodyTime, false), time, opening, cast.blinkAt(time, 3));
      }
      resting = false;
      lastPaint = time;
      lastSpeechFrame = now;
    }
    frame = requestAnimationFrame(speak);
  }

  function start() {
    if (mode !== 'speaking') pause();
    mode = 'speaking';
    updateMotion();
  }

  function rest() {
    if (mode !== 'listening') still();
    mode = 'listening';
    updateMotion();
  }

  function pause() {
    mode = 'paused';
    cancelAnimationFrame(frame);
    frame = 0;
    idlePaint = null;
    lastPaint = -1;
    lastSpeechFrame = -Infinity;
  }

  function show(stakeholder, reply, move = 'chest', mood = 'neutral') {
    const recast = !actor || costume !== stakeholder.cast || face !== stakeholder.face;
    if (recast) {
      pause();
      idleTime = 0;
      phase = Array.from(stakeholder.id).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 997, 0) / 997 * 5;
      costume = stakeholder.cast;
      face = stakeholder.face;
      host.replaceChildren();
      const role = Object.hasOwn(cast.COSTUMES, costume) ? costume : 'tenor';
      const svg = window.SongKit.svg('svg', {
        class: `oc-figure oc-figure--${role} oc-art`, viewBox: '10 6 140 175',
        preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true', focusable: 'false',
      }, host);
      actor = cast.buildFigure(svg, window.SongKit.svg('g', {}, svg), role, typeof face === 'string' ? face : undefined);
      resting = false;
    }
    emotion = mood;
    if (recast) {
      lastPose = [cast.REST, 0, 0, 0];
      blendMood(listeningFace, true);
    }
    express(true);
    pose(cast.REST, 0, 0, 0);
    text = reply;
    gesture = gestures.get(move);
    duration = undefined;
    words = [];
    rest();
    if (recast) {
      faces.dress(actor, face, () => {
        // A face can arrive while a recording or a listening pose is already active.
        resting = false;
        still();
        updateMotion();
      });
    }
  }

  function updateMotion() {
    if (!actor) return;
    if (moodFrame && (reduced || document.hidden)) blendMood(targetMood, true);
    if (document.hidden || (mode === 'listening' && (reduced || !ambient))) still();
    else if (!frame && mode === 'listening') listen(performance.now());
    else if (!frame && mode === 'speaking') speak(performance.now());
  }
  function setAmbientMotion(enabled) {
    ambient = enabled;
    updateMotion();
  }
  function updatePreference() {
    const preference = document.documentElement.classList.contains('prm-reduce')
      || (window.__prefersReducedMotion?.() ?? motion.matches);
    if (preference !== reduced) {
      reduced = preference;
      if (mode === 'speaking' || (reduced && mode === 'paused')) still();
    }
    updateMotion();
  }
  // The shared head applies the saved My Settings preference to the root.
  // Read it on changes, outside the animation loop.
  updatePreference();
  const preference = new MutationObserver(updatePreference);
  preference.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  motion.addEventListener('change', updatePreference);
  document.addEventListener('visibilitychange', updateMotion);

  function destroy() {
    pause();
    cancelAnimationFrame(moodFrame);
    faces.destroy();
    preference.disconnect();
    motion.removeEventListener('change', updatePreference);
    document.removeEventListener('visibilitychange', updateMotion);
    host.replaceChildren();
  }
  return { show, express, start, rest, pause, setAmbientMotion, destroy };
}
