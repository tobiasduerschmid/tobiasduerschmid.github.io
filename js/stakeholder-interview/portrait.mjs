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

const smooth = u => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

/**
 * A living body under every pose, as additive fields: unhurried breathing
 * (about 0.2 Hz, its pace wandering a little) lifts the shoulders and
 * chest; the weight shifts in a slow sway made of two unrelated periods, so
 * it never visibly repeats; the hands drift a little at the sides; and now
 * and then (every 6-11 s, on a schedule fixed by the stakeholder's phase)
 * a small acknowledging nod, or only a tilt. `arms` (0-1) scales the hand
 * drift, so it yields to an authored gesture.
 */
function idleBody(t, phase, nods, arms = 1) {
  const breath = Math.sin(2 * Math.PI * .2 * t + .6 * Math.sin(2 * Math.PI * t / 23 + phase) + phase);
  const period = 7 + 2 * hash(phase + 1);
  const wave = (scale, offset) => Math.sin(2 * Math.PI * t / (period * scale) + phase + offset);
  const sway = .8 * wave(1, 0) + .35 * wave(1.73, 1.9);
  let nod = 0, tilt = 0;
  for (const [at, side, nodding] of nods) {
    if (at > t) break;
    const lean = smooth((t - at) / 1.9);
    nod += .33 * nodding * lean;
    tilt += .3 * side * lean;
  }
  const drift = k => .5 * arms * Math.sin(2 * Math.PI * t / (10.3 + 2.7 * k) + phase * (k + 2));
  return {
    rise: .22 * breath, sway: .13 * sway, shift: .27 * (.8 * wave(1, .7) + .3 * wave(2.31, 2.6)),
    lift: .02 * (1 + breath), nod, tilt,
    right: [4 + 1.4 * drift(0), -6 + 2 * drift(1)], left: [4 + 1.4 * drift(2), -6 + 2 * drift(3)],
    rightHand: -8 + 3 * drift(1), leftHand: -8 + 3 * drift(0),
  };
}

/** Acknowledgements every 6-11 s, each a nod with a tilt or (one in three) a tilt alone, the same for every visit. */
function nodSchedule(phase) {
  const nods = [];
  for (let k = 0, at = 3 + 4 * hash(phase); k < 120; k++, at += 6 + 5 * hash(phase + k * 1.7)) {
    nods.push([at, hash(phase * 3 + k) < .5 ? -1 : 1, hash(phase * 5 + k * 2.3) < .33 ? 0 : 1]);
  }
  return nods;
}

/**
 * Beats of speech from the word marks: on every second or third stressed
 * word a small, slow nod with a touch of shoulder and wrist, and the
 * brows lifting at a sentence's start (the first word, or one after a
 * pause long enough for a full stop).
 */
function speechBeats(words, time) {
  let i = words.findIndex(([start]) => start > time) - 1;
  if (i < -1) i = words.length - 1;
  const beat = { nod: 0, lift: 0, brow: 0, wrist: 0 };
  for (let j = Math.max(0, i - 6); j <= i; j++) {
    const [start, end] = words[j];
    if (j === 0 || start - words[j - 1][1] > .3) beat.brow += .2 * smooth((time - start) / 1.5);
    const stressed = end - start > .3 || hash(j + start) > .62;
    if (stressed && hash(j * 3.3 + 1) < .42) {
      const b = smooth((time - start) / .8) * (.7 + .3 * hash(j));
      beat.nod += .25 * b;
      beat.lift += .015 * b;
      beat.wrist += (hash(j * 2.1) < .5 ? -2 : 2) * b;
    }
  }
  return beat;
}

/** How far an arm has left its resting pose (0 at rest, 1 well into a gesture). */
const armActivity = (pose, side) => Math.min(1, (Math.abs(pose[side][0] - cast.REST[side][0]) + Math.abs(pose[side][1] - cast.REST[side][1])) / 18);

/** The speaker follows the recording; a listener has their own quiet breathing and blink clock. */
export function createPortrait(host, audio) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const faces = createFaceWardrobe(host);
  // Keep the animated SVG out of the page's text/icon palette. The same actor
  // and audio clock drive the inline fallback if the frame fails to load.
  const artFrame = host.querySelector('template')?.content.querySelector('iframe');
  let surface = artFrame ? null : host;
  const surfaceReady = artFrame && new Promise(resolve => {
    function mount() {
      artFrame.onload = artFrame.onerror = null;
      surface = artFrame.contentDocument?.querySelector('.interview-portrait') ?? host;
      if (surface === host) artFrame.remove();
      resolve();
    }
    artFrame.onload = artFrame.onerror = mount;
    // Attach the configured frame once. Navigating an attached blank frame
    // can add a Firefox history entry between the interview and its chooser.
    host.replaceChildren(artFrame);
  });
  let actor;
  let body;
  let bodyTransform = '';
  let nods = [];
  let costume;
  let face;
  let appearance;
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
    const [fields, time, open, blink] = lastPose;
    actor.pose({ ...fields, ...visibleMood, brow: visibleMood.brow + (fields.browLift || 0) }, time, open, blink);
    // Breathing and weight shift move the whole figure about its feet.
    const transform = fields.sway || fields.shift || fields.rise
      ? `rotate(${(fields.sway || 0).toFixed(3)} 80 300) translate(${(fields.shift || 0).toFixed(2)} ${(-(fields.rise || 0)).toFixed(2)})` : '';
    if (transform !== bodyTransform) {
      bodyTransform = transform;
      body.setAttribute('transform', transform);
    }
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
      const idle = idleBody(t, phase, nods);
      const breath = Math.sin(t * 1.32 + phase + .13 * Math.sin(t * .57));
      const glance = Math.tanh(3 * Math.sin(t * .48 + phase)) * easeIn;
      const blinkTime = .42 + .18 * phase + t + .14 * Math.sin(.73 * t);
      pose({
        ...cast.REST,
        look: .12 * glance, down: .034 * breath * easeIn, turn: .07 * glance,
        nod: (.19 * breath + idle.nod) * easeIn,
        tilt: (.3 * Math.sin(t * .71 + phase) + .2 * glance + idle.tilt) * easeIn,
        right: idle.right, left: idle.left, rightHand: idle.rightHand, leftHand: idle.leftHand,
        rightLift: idle.lift * easeIn, leftLift: .9 * idle.lift * easeIn,
        sway: idle.sway * easeIn, shift: idle.shift * easeIn, rise: idle.rise * easeIn,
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
        const authored = cast.poseAt(gesture.track, bodyTime, false);
        // The idle body and speech beats ride under the authored gesture,
        // yielding to it arm by arm while it plays.
        const busy = { right: armActivity(authored, 'right'), left: armActivity(authored, 'left') };
        const calm = 1 - Math.max(busy.right, busy.left);
        const idle = idleBody(time, phase, nods, 0);
        const beat = words.length ? speechBeats(words, time) : { nod: 0, lift: 0, brow: 0, wrist: 0 };
        const fields = { ...authored, sway: idle.sway, shift: idle.shift, rise: idle.rise, browLift: beat.brow };
        fields.nod += beat.nod * (.4 + .6 * calm) + .5 * idle.nod;
        fields.tilt += .5 * idle.tilt;
        for (const side of ['right', 'left']) {
          const free = 1 - busy[side];
          fields[side + 'Lift'] += (idle.lift + beat.lift) * free;
          fields[side + 'Hand'] += beat.wrist * free * (side === 'right' ? 1 : -.7);
        }
        pose(fields, time, opening, cast.blinkAt(time, 3));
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

  function show(stakeholder, reply, move = 'chest', mood = 'neutral', look) {
    const recast = !actor || costume !== stakeholder.cast || face !== stakeholder.face || appearance !== look;
    if (recast) {
      pause();
      idleTime = 0;
      phase = Array.from(stakeholder.id).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 997, 0) / 997 * 5;
      costume = stakeholder.cast;
      face = stakeholder.face;
      appearance = look;
      surface.replaceChildren();
      const role = Object.hasOwn(cast.COSTUMES, costume) ? costume : 'tenor';
      const svg = window.SongKit.svg('svg', {
        class: `oc-figure oc-figure--${role} oc-art`, viewBox: '10 6 140 175',
        preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true', focusable: 'false',
      }, surface);
      body = window.SongKit.svg('g', {}, svg);
      bodyTransform = '';
      nods = nodSchedule(phase);
      actor = cast.buildFigure(svg, body, role, typeof face === 'string' ? face : undefined);
      faces.dress(actor, appearance);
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
  async function prepare(face) {
    const [, look] = await Promise.all([surfaceReady, faces.prepare(face)]);
    return look;
  }
  return { show, prepare, ready:face => surface && faces.ready(face), express, start, rest, pause, setAmbientMotion, destroy };
}
