import '../song-video/timeline.js';
import '../song-video/kit.js';
import '../song-video/figure-geometry.js';
import '../song-video/opera-cast.js';
import '../video-narration-marks.js';
import { interviewGestures, interviewEmotions } from './scenario.mjs';
import { createFaceWardrobe } from './faces.mjs';
import { expressionAt, expressionTrack, faceWhileReading, feelingAt } from './expression-cues.mjs';

const cast = window.OperaCast;
const poseInterval = 1000 / 30;
const streamingMouthBeats = [[0, .19], [.22, .42], [.42, .67], [.71, .96]];
const listeningFace = { smile: .84, happy: .57, brow: .17, browBias: .08 };
const faceOf = name => (name === 'listening' ? listeningFace : interviewEmotions[name]);
// How a face turns, in ms: a feeling arrives, a laugh breaks out, a listener leans in to the question,
// and after their own last word the feeling stays for a moment before the face eases back to listening.
const turns = { feeling: { lasts: 620 }, laugh: { lasts: 260 }, attentive: { lasts: 450 }, settling: { wait: 1300, lasts: 1100 } };
// The head and the eyes follow a feeling more slowly than the face shows it.
const postureKeys = ['nod', 'tilt', 'gaze', 'glance'];
const postureLag = 1.7;
// The body eases out of the pose it held when the stakeholder starts or stops speaking.
const handoverMs = 450;

/**
 * One part of a face on its way from `from`, moving at `speed` a second, to `to`: `s` of the way
 * through `lasts` seconds. It leaves at the speed it had and arrives at rest, so a turn that begins
 * in the middle of another has no hitch. Returns the value and its speed.
 */
function along(from, speed, to, s, lasts) {
  if (s >= 1) return [to, 0];
  const reach = to - from;
  return [from + speed * lasts * (s - 2 * s * s + s * s * s) + reach * (3 * s * s - 2 * s * s * s),
    speed * (1 - 4 * s + 3 * s * s) + reach * (6 * s - 6 * s * s) / lasts];
}

/** A pose `u` of the way from one to another. Numbers and joint angles move, anything else changes at once. */
function mixPose(from, to, u) {
  const part = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a + (b - a) * u : b);
  const mixed = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const a = from[key] ?? cast.REST[key];
    const b = to[key] ?? cast.REST[key] ?? (typeof a === 'number' ? 0 : a);
    mixed[key] = Array.isArray(a) && Array.isArray(b) ? b.map((value, index) => part(a[index], value)) : part(a ?? b, b);
  }
  return mixed;
}
// A song gesture also tips the head and sets a face. Here both belong to the feeling being spoken,
// so a gesture keeps only the arms, hands and shoulders.
const headAndFace = ['tilt', 'nod', 'turn', 'look', 'down', 'brow', 'frown', 'smile', 'wide', 'happy', 'round', 'misery'];
const gestures = new Map(interviewGestures.map(name => {
  const keys = cast.MOVES[name]({ pats: 0, taps: 1 });
  // Song gestures anticipate a lyric. An interview starts from rest at the first word.
  const start = Math.min(...keys.map(([at]) => at));
  const track = keys.map(([at, span, fields]) => [at - start, span,
    Object.fromEntries(Object.entries(fields).filter(([key]) => !headAndFace.includes(key)))]);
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
    if (j === 0 || start - words[j - 1][1] > .3) beat.brow += .1 * smooth((time - start) / 1.5);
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

  // The feeling at the place the reply has got to, and how strongly it shows: where the reply opens,
  // the phrase being read, or where the voice is.
  let feeling = { face: 'neutral', strength: 1 };
  // The reply's cues at caption offsets, the recording's timings, and both joined once the clock is known.
  let expression = { cues: [{ at: 0, face: 'neutral' }], marks: [], sentences: [] };
  let track = null;
  let acting = false;

  let targetFace = 'listening';
  let targetStrength = 1;
  // The face on screen and how fast each part of it is moving, the turn in progress, and the turn
  // that starts next (at once, or after a feeling has lingered).
  let shownMood = { ...interviewEmotions.neutral, ...listeningFace };
  let moodSpeed = {};
  let turn = null;
  let queued = null;
  let moodFrame = 0;
  let lastPose = [cast.REST, 0, 0, 0];
  let handover = null;

  function paint() {
    const [fields, time, open, blink] = lastPose;
    // A feeling also sits in the head and the eyes, on top of whatever the body is doing, and a laugh
    // keeps the lips parted. With reduced motion the face still changes, and the head and eyes hold still.
    const { nod, tilt, gaze, glance, open: parted, ...face } = shownMood;
    const posture = reduced ? 0 : 1;
    actor.pose({
      ...fields, ...face, brow: face.brow + (fields.browLift || 0),
      nod: (fields.nod || 0) + posture * nod, tilt: (fields.tilt || 0) + posture * tilt,
      down: (fields.down || 0) + posture * gaze, look: (fields.look || 0) + posture * glance,
    }, time, Math.max(open, parted), blink);
    // Breathing and weight shift move the whole figure about its feet.
    const transform = fields.sway || fields.shift || fields.rise
      ? `rotate(${(fields.sway || 0).toFixed(3)} 80 300) translate(${(fields.shift || 0).toFixed(2)} ${(-(fields.rise || 0)).toFixed(2)})` : '';
    if (transform !== bodyTransform) {
      bodyTransform = transform;
      body.setAttribute('transform', transform);
    }
  }

  function pose(body, time, open, blink) {
    if (handover) {
      const u = (performance.now() - handover.began) / handoverMs;
      if (u >= 1) handover = null;
      else body = mixPose(handover.from, body, u * u * (3 - 2 * u));
    }
    lastPose = [body, time, open, blink];
    paint();
  }

  // Remember the pose on screen, so the next one is eased into. A figure that will hold still changes at once.
  function handOver(animated) {
    handover = animated && !reduced && !document.hidden ? { from: lastPose[0], began: performance.now() } : null;
  }

  /**
   * Turn the face to `name`, shown at `strength` of the way from a neutral face, over `lasts` ms,
   * after holding the present one for `wait` ms.
   */
  function turnFace(name, { strength = 1, immediate = false, lasts = turns.feeling.lasts, wait = 0 } = {}) {
    // A face already turning this way carries on, unless it was still waiting and is now wanted at once.
    const waiting = queued && queued.at > performance.now();
    const same = name === targetFace && strength === targetStrength;
    if (!actor || (same && !immediate && !(waiting && !wait))) return;
    targetFace = name;
    targetStrength = strength;
    const { neutral } = interviewEmotions;
    const goal = { ...neutral };
    for (const [key, value] of Object.entries(faceOf(name))) goal[key] = neutral[key] + (value - neutral[key]) * strength;
    if (immediate || reduced || document.hidden) {
      cancelAnimationFrame(moodFrame);
      moodFrame = 0;
      turn = queued = null;
      shownMood = goal;
      moodSpeed = {};
      host.dataset.expression = name;
      paint();
      return;
    }
    queued = { name, goal, lasts: lasts / 1000, at: performance.now() + wait };
    // Name the face when it starts to show, so a lingering feeling is still reported as itself.
    if (!wait) host.dataset.expression = name;
    if (!moodFrame) moodFrame = requestAnimationFrame(easeFace);
  }

  function easeFace(now) {
    moodFrame = 0;
    if (queued && now >= queued.at) {
      // Start from the face on screen and from the way it is moving.
      turn = { ...queued, from: { ...shownMood }, speed: moodSpeed, began: now };
      moodSpeed = {};
      host.dataset.expression = turn.name;
      queued = null;
    }
    if (turn) {
      let arrived = true;
      for (const key of Object.keys(turn.goal)) {
        const lasts = turn.lasts * (postureKeys.includes(key) ? postureLag : 1);
        const s = (now - turn.began) / 1000 / lasts;
        [shownMood[key], moodSpeed[key]] = along(turn.from[key], turn.speed[key] || 0, turn.goal[key], s, lasts);
        arrived &&= s >= 1;
      }
      if (arrived) turn = null;
      paint();
    }
    if (turn || queued) moodFrame = requestAnimationFrame(easeFace);
  }

  /**
   * Act the reply's feeling, or listen. Listening starts at once for the student's question, and
   * after a moment (`settle`) when the stakeholder's own reply has just ended.
   */
  function express(enabled, { settle = false } = {}) {
    acting = enabled;
    // A playing reply already has the face following the recording, and a paused one holds its picture.
    if (enabled && mode === 'listening') turnFace(feeling.face, feeling);
    else if (!enabled) {
      turnFace('listening', settle ? turns.settling : turns.attentive);
      // A reply heard again starts from the feeling it opens on.
      feeling = feelingAt(expression.cues, 0);
    }
  }

  // Follow the reply's cues on the recording's clock: the feeling of this sentence, or the sound being made.
  function follow(time) {
    track ??= expressionTrack(expression.cues, { ...expression, duration, length: text.length });
    const now = expressionAt(track, time);
    feeling = now.feeling;
    turnFace(now.face, { strength: now.strength, ...(now.face === 'laughing' ? turns.laugh : turns.feeling) });
    return now;
  }

  /**
   * Without sound, the face follows the phrase being read. `range` is that phrase's place in the
   * reply, or null while other words are on screen.
   */
  function read(range) {
    if (mode === 'speaking') return;
    feeling = range ? faceWhileReading(expression.cues, ...range) : feelingAt(expression.cues, 0);
    if (range || acting) turnFace(feeling.face, feeling);
    else turnFace('listening');
  }

  function still() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = -1;
    lastSpeechFrame = -Infinity;
    idlePaint = null;
    // A pose being handed over is eased out of by the animation that follows.
    if (actor && !resting && !handover) pose(cast.REST, 0, 0, 0);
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
        track = null;
        const starts = Object.values(window.VideoNarrationMarks.wordMarks(text, 0, duration)).sort((a, b) => a - b);
        // Lips follow the words as they were heard. A rough count stands in where too few were recognized.
        words = expression.marks.length >= .8 * starts.length ? expression.marks.map(([, start, end]) => [start, end])
          : starts.map((start, i) => [start, starts[i + 1] ?? duration]);
      }
      const moment = follow(time);
      const sound = moment.sound ?? { level: 0 };
      // A laugh opens the mouth in bursts, about five a second, each swelling and fading. A sigh lets the breath out.
      const burst = .5 - .5 * Math.cos(time * 10 * Math.PI);
      const voiced = sound.kind === 'laugh' ? sound.level * (.3 + .4 * burst) : sound.kind === 'sigh' ? .22 * sound.level
        : sound.kind === 'breath' ? .14 * sound.level : 0;
      // A streamed clip can play before it has a finite duration. Follow its
      // clock with gentle syllable motion until word timings can be estimated.
      const opening = Math.max(voiced, words.length ? cast.mouthAt(words, time, reduced)
        : .8 * cast.mouthAt(streamingMouthBeats, time % 1, reduced));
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
        // A stressed word lifts the brows and dips the head. A laugh shakes the shoulders, a sigh drops
        // them, a shaky breath lifts them, and in a pause the eyes fall.
        fields.browLift += .16 * moment.stress;
        fields.nod += .45 * moment.stress;
        if (sound.kind === 'laugh') {
          fields.rise += 1.1 * sound.level * burst;
          fields.rightLift += .04 * sound.level * burst;
          fields.leftLift += .04 * sound.level * burst;
        } else if (sound.kind === 'sigh') fields.rise -= 1.1 * sound.level;
        else if (sound.kind === 'breath') fields.rise += .7 * sound.level;
        else if (sound.kind === 'pause') fields.down += .3 * sound.level;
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
    if (mode !== 'speaking') {
      handOver(true);
      pause();
    }
    mode = 'speaking';
    updateMotion();
  }

  function rest() {
    if (mode !== 'listening') {
      handOver(ambient);
      still();
    }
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
    // A pause holds the whole picture, a turning face included. The next turn carries on from where it stopped.
    if (moodFrame) {
      cancelAnimationFrame(moodFrame);
      moodFrame = 0;
      turn = queued = null;
      moodSpeed = {};
      targetFace = null;
    }
  }

  function show(stakeholder, reply, move = 'chest', mood = 'neutral', look, cues) {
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
    expression = { cues: [{ at: 0, face: mood }], marks: [], sentences: [], ...cues };
    track = null;
    // Before the reply plays, the face shows the feeling it opens on.
    feeling = feelingAt(expression.cues, 0);
    if (recast) {
      lastPose = [cast.REST, 0, 0, 0];
      turnFace('listening', { immediate: true });
    }
    express(true);
    // A new reply starts from rest. The same person eases there from the pose they are in.
    if (recast) handover = null;
    else if (!handover) handOver(ambient);
    pose(cast.REST, 0, 0, 0);
    text = reply;
    gesture = gestures.get(move);
    duration = undefined;
    words = [];
    rest();
  }

  function updateMotion() {
    if (!actor) return;
    if (moodFrame && targetFace && (reduced || document.hidden)) turnFace(targetFace, { strength: targetStrength, immediate: true });
    if (document.hidden || (mode === 'listening' && (reduced || !ambient))) {
      handover = null;
      still();
    }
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
  return { show, prepare, ready:face => surface && faces.ready(face), express, read, start, rest, pause, setAmbientMotion, destroy };
}
