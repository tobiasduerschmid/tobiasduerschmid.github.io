import '../song-video/timeline.js';
import '../song-video/kit.js';
import '../song-video/figure-geometry.js';
import '../song-video/opera-cast.js';
import '../video-narration-marks.js';
import { interviewGestures, interviewEmotions } from './scenario.mjs';
import { createFaceWardrobe } from './faces.mjs';

const cast = window.OperaCast;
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
  let resting = true;
  let visible = true;
  let mode = 'listening';
  let ambient = false;
  let idleTime = 0;
  let idlePaint = null;
  let phase = 0;
  let reduced = false;

  let emotion = 'neutral';
  let expressive = false;

  function pose(body, time, open, blink) {
    const mood = expressive ? interviewEmotions[emotion] : interviewEmotions.neutral;
    actor.pose({ ...body, ...interviewEmotions.neutral, ...mood }, time, open, blink);
  }

  function express(enabled) {
    if (expressive === enabled) return;
    expressive = enabled;
    if (actor) pose(cast.REST, 0, 0, 0);
    lastPaint = -1;
  }

  function still() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = -1;
    idlePaint = null;
    if (actor && !resting) pose(cast.REST, 0, 0, 0);
    resting = true;
  }

  function listen(now) {
    frame = 0;
    if (idlePaint === null || now - idlePaint >= 1000 / 30 - 1) {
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

  function speak() {
    frame = 0;
    if (audio.paused || audio.ended) return;
    const time = audio.currentTime;
    if (time !== lastPaint) {
      // Use the narration player's estimated word marks once the browser knows
      // the recorded length. The transcript is always the full authored reply.
      if (duration !== audio.duration && Number.isFinite(audio.duration)) {
        duration = audio.duration;
        const starts = Object.values(window.VideoNarrationMarks.wordMarks(text, 0, duration)).sort((a, b) => a - b);
        words = starts.map((start, i) => [start, starts[i + 1] ?? duration]);
      }
      // Give even a short answer time to lower the hands before the recording ends.
      const bodyTime = duration > 0 ? time * Math.max(1, gesture.length / duration) : time;
      pose(cast.poseAt(gesture.track, bodyTime, false), time, cast.mouthAt(words, time, false), cast.blinkAt(time, 3));
      resting = false;
      lastPaint = time;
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
    expressive = true;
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
    if (!visible || reduced || document.hidden || (mode === 'listening' && !ambient)) still();
    else if (!frame && mode === 'listening') listen(performance.now());
    else if (!frame && mode === 'speaking') speak();
  }
  function setAmbientMotion(enabled) {
    ambient = enabled;
    updateMotion();
  }
  function updatePreference() {
    reduced = document.documentElement.classList.contains('prm-reduce')
      || (window.__prefersReducedMotion?.() ?? motion.matches);
    updateMotion();
  }
  // The shared head applies the saved My Settings preference to the root.
  // Read it on changes, outside the animation loop.
  updatePreference();
  const preference = new MutationObserver(updatePreference);
  preference.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateMotion();
  });
  visibility.observe(host);
  motion.addEventListener('change', updatePreference);
  document.addEventListener('visibilitychange', updateMotion);

  function destroy() {
    pause();
    faces.destroy();
    preference.disconnect();
    visibility.disconnect();
    motion.removeEventListener('change', updatePreference);
    document.removeEventListener('visibilitychange', updateMotion);
    host.replaceChildren();
  }
  return { show, express, start, rest, pause, setAmbientMotion, destroy };
}
