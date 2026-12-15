import '../song-video/timeline.js';
import '../song-video/kit.js';
import '../song-video/figure-geometry.js';
import '../song-video/opera-cast.js';
import '../video-narration-marks.js';
import { interviewGestures } from './scenario.mjs';
import { createFaceWardrobe } from './faces.mjs';
import { withArtworkTimeout } from './scene-image.mjs';
import { detailWardrobe } from './wardrobe.mjs';
import { fitCollar } from './collars.mjs';
import { finishPortrait, prepareMaterial } from './portrait-materials.mjs';
import { anatomyOf, shotFrame } from './portrait-build.mjs';
import { lipTrack, lipsAt, recordedLips, voiceTrack } from './portrait-speech.mjs';
import { afterReply, expressionPose, feelingPose, listeningPose, performanceTrack } from './portrait-expression.mjs';
import { armGesture, bodyTrack, listeningAt } from './portrait-body.mjs';
import { eyeTrack } from './portrait-eyes.mjs';
import { expressionAt, expressionTrack, faceWhileReading, feelingAt } from './expression-cues.mjs';
import { traitsOf } from './persona.mjs';

const cast = window.OperaCast;
const idleInterval = 1000 / 30;
const speakingInterval = 1000 / 60;
const streamingMouthBeats = [[0, .19], [.22, .42], [.42, .67], [.71, .96]];
// How a face turns, in ms: a feeling arrives, a laugh breaks out, a listener leans in to the question,
// and after their own last word the feeling stays for a moment before the face eases back to listening.
const turns = { feeling: { lasts: 620 }, attentive: { lasts: 450 }, settling: { wait: 1300, lasts: 1100 } };
// The head and the eyes follow a feeling more slowly than the face shows it.
const postureKeys = ['nod', 'tilt', 'gaze', 'glance', 'chest', 'spine'];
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

/** Keep the speaking hand until the arm is almost back at the hip. */
function mixPose(from, to, u, opening = false) {
  const part = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a + (b - a) * u : b);
  const mixed = {};
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const a = from[key] ?? cast.REST[key] ?? (typeof to[key] === 'number' ? 0 : undefined);
    const b = to[key] ?? cast.REST[key] ?? (typeof a === 'number' ? 0 : a);
    // Keep the number legible while the hand rolls away after a cut.
    if (key.endsWith('Count') && to[key.replace('Count','Shape')] === 'rest') mixed[key] = from[key] ?? 1;
    // Planned eyes leap to where the new pose has them. They are never slid there with the body.
    else if (to.eyes && (key === 'look' || key === 'down')) mixed[key] = b;
    // A spoken reach already eases out of rest. Carry only the residual
    // listening pose into that trajectory, never ease the reach twice.
    else if (opening && /^(right|left)/.test(key) && from[key] === cast.REST[key]) mixed[key] = b;
    else if (key.endsWith('Shape') && b === 'rest' && u < .9) mixed[key] = a;
    else mixed[key] = Array.isArray(a) && Array.isArray(b) ? b.map((value, index) => part(a[index], value)) : part(a ?? b, b);
  }
  return mixed;
}
// A song's stage figure plays the cast's own gestures. A close-up names one for its own arms (portrait-arms.mjs).
const gestures = new Map(interviewGestures.map(name => [name, armGesture(cast,name)]));

const smooth = u => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
// Two feelings the face would show alike. A settle carries a fresh copy of the feeling it leaves.
const sameFeeling = (a, b) => ['face', 'strength', 'also', 'alsoStrength'].every(part => a?.[part] === b?.[part]);
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
/** A slow wander between -1 and 1 around `period` seconds, from three unrelated periods so it never visibly repeats. */
const wander = (t, period, phase) => (Math.sin(2 * Math.PI * t / period + phase)
  + .7 * Math.sin(2 * Math.PI * t / (1.618 * period) + 2.3 * phase) + .45 * Math.sin(2 * Math.PI * t / (2.71 * period) + .7 * phase)) / 2.15;

/**
 * A living body under every pose, as additive fields: unhurried breathing
 * (about 0.2 Hz, its pace wandering a little) lifts the shoulders and
 * chest; the weight shifts in a slow sway made of two unrelated periods, so
 * it never visibly repeats; the hands drift a little at the sides; and now
 * and then (every 6-11 s, on a schedule fixed by the stakeholder's phase)
 * a small acknowledging nod, or only a tilt. `arms` (0-1) scales the hand
 * drift, so it yields to an authored gesture.
 */
function idleBody(t, phase, nods, arms = 1, closeUp = false) {
  const cycle = 2 * Math.PI * .2 * t + .6 * Math.sin(2 * Math.PI * t / 23 + phase) + phase;
  // A quicker intake followed by a longer release.
  const breath = Math.sin(cycle + (closeUp ? .19 * Math.sin(cycle) : 0));
  let nod = 0, tilt = 0;
  for (const [at, side, nodding] of nods) {
    if (at > t) break;
    const lean = smooth((t - at) / 1.9);
    nod += .33 * nodding * lean;
    tilt += .3 * side * lean;
  }
  const period = 7 + 2 * hash(phase + 1);
  const wave = (scale, offset) => Math.sin(2 * Math.PI * t / (period * scale) + phase + offset);
  const sway = .8 * wave(1, 0) + .35 * wave(1.73, 1.9);
  // The camera sees the torso move with each breath. Keep the elbows at
  // rest between accents so both sleeves can reuse their posed geometry.
  if (closeUp) return {
    breath, rise: .22 * breath, sway: .15 * sway, shift: .4 * wave(1.41,.6),
    lift: 0, nod, tilt, right: cast.REST.right, left: cast.REST.left,
    rightHand: cast.REST.rightHand, leftHand: cast.REST.leftHand,
  };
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
const armActivity = (pose, side, travel = 18) => Math.min(1, (Math.abs(pose[side][0] - cast.REST[side][0]) + Math.abs(pose[side][1] - cast.REST[side][1])) / travel);

/**
 * How far the picture shows on each side of the speaker's midline, in the figure's own units:
 * out to the portrait's own edge, or to the scene's where the scene cuts the portrait first.
 */
function roomBeside(host, art) {
  const scene = host.closest('.interview-stage__scene')?.getBoundingClientRect();
  const frame = host.getBoundingClientRect();
  const toFrame = art?.getScreenCTM?.();
  if (!scene || !toFrame?.a || !frame.width) return null;
  // The art may sit in a frame of its own, which the stage can scale.
  const framed = art.ownerDocument !== host.ownerDocument;
  const zoom = framed && host.offsetWidth ? frame.width / host.offsetWidth : 1;
  const middle = (framed ? frame.left : 0) + (toFrame.a * 80 + toFrame.e) * zoom;
  const unit = toFrame.a * zoom;
  return { left: (middle - Math.max(frame.left, scene.left)) / unit, right: (Math.min(frame.right, scene.right) - middle) / unit };
}

/** The speaker follows the recording; a listener has their own quiet breathing and blink clock. */
export function createPortrait(host, audio) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const faces = createFaceWardrobe(host);
  // Keep the animated SVG out of the page's text/icon palette. The same actor
  // and audio clock drive the inline fallback if the frame fails to load.
  const artFrame = host.querySelector('template')?.content.querySelector('iframe');
  let surface = artFrame ? null : host;
  const surfaceReady = artFrame && withArtworkTimeout(new Promise(resolve => {
    artFrame.onload = () => resolve(artFrame.contentDocument?.querySelector('.interview-portrait'));
    artFrame.onerror = () => resolve();
    // Attach the configured frame once. Navigating an attached blank frame
    // can add a Firefox history entry between the interview and its chooser.
    host.replaceChildren(artFrame);
  })).then(loaded => {
    artFrame.onload = artFrame.onerror = null;
    surface = loaded ?? host;
    if (!loaded) artFrame.remove();
  });
  let figure;
  let closeUp;
  let anatomy;
  let shot;
  let headPose;
  let articulate;
  let body;
  let bodyTransform = '';
  let nods = [];
  let currentActor;
  let appearance;
  let gesture;
  let text = '';
  let duration;
  let words = [];
  let speech = [];
  let voice;
  let spokenBodyAt;
  // A listener's eyes on their own clock: they rest on the student, wander over the face and blink.
  let watching;
  let frame = 0;
  let lastPaint = -1;
  let nextFrame = -Infinity;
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
  let expressionStyle;
  let spokenMoodAt;
  let openingMood;
  let anticipatedReply;
  let questionAt;
  let acting = false;

  // The feeling the face is turning to, or null while a pause holds the picture.
  const listeningFace = { face: 'listening', strength: 1 };
  let target = listeningFace;
  // The face on screen and how fast each part of it is moving, the turn in progress, and the turn
  // that starts next (at once, or after a feeling has lingered).
  let shownMood = expressionPose(expressionStyle, 'listening');
  let moodSpeed = {};
  let turn = null;
  let queued = null;
  let moodFrame = 0;
  let lastPose = [cast.REST, 0, 0, 0];
  let handover = null;

  // A stress accent leads with the eyes. The heavier head follows with a
  // critically damped response, independent of screen refresh rate. Only
  // small chin dips should translate the entire skull above a fixed neck.
  function followGaze(nod, tilt, yaw, now) {
    // Spoken turns already have independent ease and follow-through on
    // the recording clock. Never carry a spring across a seek or a pause.
    if (!headPose || reduced || document.hidden || mode !== 'listening' || !ambient) {
      headPose = { nod, tilt, yaw, pitchSpeed:0, rollSpeed:0, yawSpeed:0, at:now };
    }
    const dt = Math.min(.08, (now - headPose.at) / 1000);
    headPose.at = now;
    function settle(angle, velocity, goal, rate) {
      const delta = headPose[angle] - goal;
      const v = headPose[velocity] + rate * delta;
      const decay = Math.exp(-rate * dt);
      headPose[angle] = goal + (delta + v * dt) * decay;
      headPose[velocity] = (headPose[velocity] - rate * v * dt) * decay;
    }
    settle('nod', 'pitchSpeed', nod, 18);
    settle('tilt', 'rollSpeed', tilt, 13);
    settle('yaw', 'yawSpeed', yaw, 16);
    return headPose;
  }

  function paint() {
    const [fields, time, open, blink, width = 1, jaw = open] = lastPose;
    // A feeling also sits in the head and the eyes, on top of whatever the body is doing, and a laugh
    // keeps the lips parted. With reduced motion the face still changes, and the head and eyes hold still.
    const current = listeningPose(shownMood, anticipatedReply, fields.anticipation);
    const { nod, tilt, gaze, glance, open: parted, chest, spine, squeeze, ...face } = current;
    const posture = reduced ? 0 : 1;
    const incline = closeUp ? posture * (spine + (fields.incline || 0)) : 0;
    const rise = closeUp ? posture * (chest + (fields.rise || 0)) : 0;
    const intensity = 1 + (fields.inflection || 0);
    const squint = Math.min(1,squeeze + (fields.squint || 0));
    if (closeUp) {
      // A close camera picks up much smaller shifts in the lip corners
      // and inner brow than a stage audience would.
      face.smile *= intensity * (face.smile < 0 ? .28 : .54);
      // A passing smile adds to whatever the mouth already shows.
      face.smile = (face.smile + (fields.corners || 0)) * (1 - .44 * open);
      face.brow *= .66;
      face.browBias = .62 * (face.browBias + (fields.asymmetry || 0));
      face.wide = face.wide * intensity + (fields.widen || 0) - .35 * squint;
      face.misery *= .7;
      face.frown *= .72;
    }
    // The chin yields to a rising shoulder. Counter some of the rib
    // cage's rotation so the gaze stays level as weight transfers.
    const pitch = (fields.nod || 0) + posture * nod + .29 * rise;
    const roll = (fields.tilt || 0) + posture * tilt - .67 * incline;
    const yaw = (fields.turn || 0) + posture * glance * .4;
    const neck = closeUp ? followGaze(pitch * .39, roll * .76, yaw, performance.now()) : {nod:pitch, tilt:roll};
    // Planned eyes already hold their whole direction, the feeling's share included.
    const pose = {
      ...fields, ...face, brow: face.brow + (fields.browLift || 0),
      nod: neck.nod, tilt: neck.tilt,
      down: fields.eyes ? fields.down : (fields.down || 0) + posture * gaze,
      look: fields.eyes ? fields.look : (fields.look || 0) + posture * glance,
    };
    if (closeUp) {
      pose.spine = incline;
      pose.chest = rise;
      // The stage rig normally couples gaze to yaw. In close-up the eyes
      // can refocus independently while the heavier skull is settling.
      pose.look = Math.max(-.82, Math.min(.82,pose.look));
      // Counter-rotate the eyes through a nod to keep contact with the
      // student. Preserve a deliberate look down on a vulnerable line.
      pose.down = Math.max(-.4, Math.min(.74,pose.down - .18*neck.nod*(1-Math.abs(pose.down))));
      pose.turn = neck.yaw - .45 * pose.look;
      // Rest one elbow forward with the hand loose at the hip. Release
      // the resting bend before an authored gesture reaches its contact.
      const side = phase > 2 ? 'left' : 'right';
      // Unwind the bend over enough travel that the resting elbow
      // cannot reverse a forearm which has already started its reach.
      const travel = armActivity(pose, side, 45);
      const free = 1 - travel * travel * (3 - 2 * travel);
      const [upper, forearm] = pose[side];
      const bend = (1 + .18 * Math.sin(phase)) * free;
      pose[side] = [upper + 3.8 * bend, forearm - 9.4 * bend];
      pose[side + 'Lift'] += .12 * bend;
      pose[side + 'Hand'] -= 3.4 * bend;
    }
    figure.pose(pose, time, Math.max(open, parted), blink);
    if (articulate) {
      // A warm reply ebbs between stresses. Keep the corners and lower
      // lids engaged together even when a word has closed the mouth.
      const mood = {...current, ...neck, look:pose.look, down:pose.down,
        squeeze:squint,
        brow:current.brow + (fields.browLift || 0),
        browBias:current.browBias + (fields.asymmetry || 0),
        happy:current.happy * intensity + (fields.cheek || 0), smile:current.smile * intensity + 1.85 * (fields.corners || 0),
        wide:current.wide * intensity + (fields.widen || 0), misery:current.misery * intensity,
        frown:current.frown * intensity};
      articulate(reduced ? 0 : blink, Math.max(open, parted), width, mood, Math.max(jaw, parted));
    }
    // The leg rig absorbs the rise in close-up, keeping the feet planted.
    const height = closeUp ? 0 : fields.rise || 0;
    const transform = fields.sway || fields.shift || height
      ? `rotate(${(fields.sway || 0).toFixed(3)} 80 300) translate(${(fields.shift || 0).toFixed(2)} ${(-height).toFixed(2)})` : '';
    if (transform !== bodyTransform) {
      bodyTransform = transform;
      body.setAttribute('transform', transform);
    }
  }

  function pose(body, time, open, blink, width, jaw) {
    if (handover) {
      // A pause during the first word must also pause the transition.
      const elapsed = handover.recorded ? time * 1000 : performance.now() - handover.began;
      const u = Math.min(1,Math.max(0,elapsed / handoverMs));
      blink = Math.max(blink, handover.blink * Math.max(0,1-elapsed/145));
      if (u < 1) body = mixPose(handover.from, body, u * u * (3 - 2 * u), closeUp && handover.recorded);
      else if (!handover.recorded) handover = null;
    }
    lastPose = [body, time, open, blink, width, jaw];
    paint();
  }

  // Remember the pose on screen, so the next one is eased into. A figure that will hold still changes at once.
  function handOver(animated, recorded = false) {
    handover = animated && !reduced && !document.hidden
      ? {from:lastPose[0], blink:lastPose[3], began:performance.now(), recorded} : null;
  }

  /**
   * Turn the face to a feeling (`face` at `strength`, coloured by `also` if it names a second one)
   * over `lasts` ms, after holding the present one for `wait` ms.
   */
  function turnFace(feeling, { immediate = false, lasts = turns.feeling.lasts, wait = 0 } = {}) {
    const name = feeling.face;
    // A face already turning this way carries on, unless it was still waiting and is now wanted at once.
    const waiting = queued && queued.at > performance.now();
    const same = target && sameFeeling(feeling, target) && sameFeeling(feeling.after, target.after);
    if (!figure || (same && !immediate && !(waiting && !wait))) return;
    target = feeling;
    const goal = feeling.after ? afterReply(expressionStyle, feeling.after) : feelingPose(expressionStyle, feeling);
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
        // The eyes find the listener first. Brows lead the mouth slightly,
        // then the chin and shoulders settle into the new expression.
        let lag = postureKeys.includes(key) ? postureLag : 1;
        if (closeUp && (key === 'glance' || key === 'gaze')) lag = .52;
        if (closeUp && (key === 'brow' || key === 'browBias' || key === 'wide')) lag = .77;
        const lasts = turn.lasts * lag;
        const s = (now - turn.began) / 1000 / lasts;
        [shownMood[key], moodSpeed[key]] = along(turn.from[key], turn.speed[key] || 0, turn.goal[key], s, lasts);
        arrived &&= s >= 1;
      }
      if (arrived) turn = null;
      // A running body already paints the face on the same animation clock.
      // Keep expression-only turns working during silent, still reading.
      if (!frame || arrived) paint();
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
    if (enabled && mode === 'listening') turnFace(feeling);
    else if (!enabled) {
      // Keep the last thought with the destination, even if a hidden
      // tab or a motion preference change finishes the transition.
      const listener = settle && closeUp
        ? {...listeningFace, after:feelingAt(expression.cues, text.length - 1)} : listeningFace;
      turnFace(listener, settle ? turns.settling : turns.attentive);
      // A reply heard again starts from the feeling it opens on.
      feeling = feelingAt(expression.cues, 0);
    }
  }

  // Follow the reply's cues on the recording's clock: the feeling of this sentence, or the sound being made.
  function follow(time) {
    if (!track) {
      track = expressionTrack(expression.cues, { ...expression, duration, length: text.length });
      spokenMoodAt = performanceTrack(track.faces, expressionStyle, {opening:openingMood, sounds:track.sounds, phrases:track.phrases});
      const room = getComputedStyle(host).getPropertyValue('--open-palm-side').trim();
      const roomFor = {compact:Boolean(room), side:room === 'left' || room === 'right' ? room : null};
      if (closeUp) spokenBodyAt = bodyTrack(cast,track,{
        words, text, marks:expression.marks, counts:expression.counts, duration, voice, phase,
        seed:phase+text.length, style:expressionStyle, gesture, anatomy,
        // Choose a hand for the whole take. A resize mid-gesture must
        // never swap the raised hand or require layout on every frame.
        // A shallow phone frame names the side with room. Otherwise the scene may.
        openSide:roomFor.side || shot?.hands, compact:roomFor.compact,
        // A shallow frame can also cut close beside the speaker: measure how close, once.
        room:roomFor.compact ? roomBeside(host, surface?.querySelector('.oc-art')) : null,
        moodAt:spokenMoodAt,
      });
    }
    const now = expressionAt(track, time);
    feeling = now.feeling;
    // The audio clock owns all facial movement during playback. The
    // independent reading transition must not pull against it after a seek.
    if (moodFrame) {
      cancelAnimationFrame(moodFrame);
      moodFrame = 0;
      turn = queued = null;
      moodSpeed = {};
    }
    if (target?.face !== now.face) host.dataset.expression = now.face;
    // A laugh or a sigh takes the face over from the feeling of the words.
    target = now.face === feeling.face ? feeling : { face: now.face, strength: now.strength };
    shownMood = reduced ? feelingPose(expressionStyle, target) : spokenMoodAt(time, now.sound);
    if (voice) shownMood.open = 0;
    return now;
  }

  /**
   * Without sound, the face follows the phrase being read. `range` is that phrase's place in the
   * reply, or null while other words are on screen.
   */
  function read(range) {
    if (mode === 'speaking') return;
    feeling = range ? faceWhileReading(expression.cues, ...range) : feelingAt(expression.cues, 0);
    if (range || acting) turnFace(feeling);
    else turnFace(listeningFace);
  }

  function stopFrames() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = -1;
    nextFrame = -Infinity;
    idlePaint = null;
  }

  // Preserve the fractional interval on high-refresh displays. Skip
  // missed frames after a stall and allow for small variations at vsync.
  function frameDue(now, interval) {
    if (now < nextFrame - 2.5) return false;
    nextFrame = (now - nextFrame >= interval ? now : nextFrame) + interval;
    return true;
  }

  function still() {
    stopFrames();
    // A pose being handed over is eased out of by the animation that follows.
    if (figure && !resting && !handover) pose(cast.REST, 0, 0, 0);
    resting = true;
  }

  function listen(now) {
    frame = 0;
    if (frameDue(now, articulate ? speakingInterval : idleInterval)) {
      // Accumulate visible time only. A hidden tab or a pause cannot skip a blink.
      if (idlePaint !== null) idleTime += Math.min(now - idlePaint, 100) / 1000;
      idlePaint = now;
      const t = idleTime;
      const easeIn = Math.min(1, t * 2);
      const idle = idleBody(t, phase, anticipatedReply ? [] : nods, 1, closeUp);
      // A lively listener shifts more than a composed one.
      const vigor = closeUp ? traitsOf(expressionStyle).energy : 1;
      idle.sway *= vigor;
      idle.shift *= vigor;
      const breath = Math.sin(t * 1.32 + phase + .13 * Math.sin(t * .57));
      // The weight settles to one side for a while, then the other, at no fixed interval.
      const glance = Math.tanh(2.6 * wander(t, 13, phase)) * easeIn;
      const eyes = closeUp && watching(t);
      const blinkTime = .42 + .18 * phase + t + .14 * Math.sin(.73 * t);
      const listening = {
        ...cast.REST,
        eyes: Boolean(eyes), look: eyes ? eyes.look : .12 * glance,
        down: eyes ? eyes.down : .034 * breath * easeIn, turn: .07 * glance,
        nod: (.19 * breath + (closeUp ? 1.8 : 1) * idle.nod) * easeIn,
        incline: closeUp ? (.24 * glance + idle.tilt) * easeIn : 0,
        tilt: (.34 * wander(t, 8.9, phase + 1.3) + .2 * glance + idle.tilt) * easeIn,
        right: idle.right, left: idle.left, rightHand: idle.rightHand, leftHand: idle.leftHand,
        rightLift: idle.lift * easeIn, leftLift: .9 * idle.lift * easeIn,
        sway: idle.sway * easeIn, shift: idle.shift * easeIn, rise: idle.rise * easeIn,
      };
      if (anticipatedReply) {
        const reaction = listeningAt(audio.currentTime, audio.duration, anticipatedReply, questionAt);
        for (const [key,value] of Object.entries(reaction)) listening[key] = (listening[key] || 0) + value;
      }
      if (closeUp) {
        listening.breath = .78 * idle.breath * easeIn;
        // A small response to the question passes through the eyes and
        // cheeks. Relax the smile between acknowledgements.
        listening.inflection = (listening.inflection || 0) + (.39 * idle.nod - .13) * easeIn;
        listening.browLift = (listening.browLift || 0) + .29 * idle.nod * easeIn;
        listening.cheek = .22 * idle.nod * easeIn;
      }
      pose(listening, blinkTime, 0, eyes ? eyes.blink : cast.blinkAt(blinkTime, 0));
      resting = false;
    }
    if (mode === 'listening') frame = requestAnimationFrame(listen);
  }

  function speak(now) {
    frame = 0;
    if (mode !== 'paused' && (audio.paused || audio.ended)) return;
    const time = audio.currentTime;
    const interval = reduced || !articulate ? idleInterval : speakingInterval;
    if (time !== lastPaint && frameDue(now, interval)) {
      // Use the narration player's estimated word marks once the browser knows
      // the recorded length. The transcript is always the full authored reply.
      const length = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration : expression.marks.at(-1)?.[2];
      if (duration !== length && Number.isFinite(length) && length > 0) {
        duration = length;
        track = null;
        const starts = Object.values(window.VideoNarrationMarks.wordMarks(text, 0, duration)).sort((a, b) => a - b);
        // Lips follow the words as they were heard. A rough count stands in where too few were recognized.
        const timed = expression.marks.length >= .8 * starts.length;
        words = timed ? expression.marks.map(([, start, end]) => [start, end])
          : starts.map((start, i) => [start, starts[i + 1] ?? duration]);
      }
      const moment = follow(time);
      const sound = moment.sound ?? { level: 0 };
      // Leave room for the preceding and following consonants. The
      // emotional cue can outlast the sound by several words.
      let laugh = 0;
      if (voice && sound.kind === 'laugh') {
        const margin = words.reduce((gap,[start,end]) => Math.min(gap,Math.max(start-time,time-end)), .09);
        const free = Math.max(0,margin/.09);
        laugh = sound.level * free*free*(3-2*free);
      }
      // A streamed clip can play before it has a finite duration. Follow its
      // clock with gentle syllable motion until word timings can be estimated.
      // Begin rounding into the next sound while finishing the current one.
      // Sample both sides of the audio clock so rapid seeks have no lag.
      const lips = voice ? recordedLips(speech, voice, time, laugh) : speech.length ? lipsAt(speech, time) : null;
      const spoken = lips ? lips.open : words.length ? cast.mouthAt(words, time, reduced)
        : .8 * cast.mouthAt(streamingMouthBeats, time % 1, reduced);
      const width = lips?.width ?? 1;
      const voiced = sound.kind === 'laugh' ? sound.level * (.5 - .2 * Math.cos(time * 10 * Math.PI))
        : sound.kind === 'sigh' ? .22 * sound.level : sound.kind === 'breath' ? .14 * sound.level : 0;
      const opening = voice ? spoken : Math.max(voiced, spoken);
      if (reduced) {
        // Keep speech readable on the face with the head, eyes and body still.
        pose(cast.REST, 0, opening * .72, 0, width, (lips?.jaw ?? opening) * .72);
      } else if (closeUp) {
        // The recording already supplies the nods and changes of thought.
        const idle = idleBody(time, phase, [], 1, true);
        const {fields,blink} = spokenBodyAt(time,shownMood,sound,idle);
        pose(fields,time,opening,blink,width,lips?.jaw);
      } else {
        const bodyTime = gesture && duration > 0 ? time * Math.max(1,gesture.length/duration) : time;
        const authored = gesture ? cast.poseAt(gesture.track, bodyTime, false) : cast.REST;
        // The idle body and speech beats ride under the authored gesture,
        // yielding to it arm by arm while it plays.
        const busy = { right: armActivity(authored, 'right'), left: armActivity(authored, 'left') };
        const calm = 1 - Math.max(busy.right, busy.left);
        const idle = idleBody(time, phase, nods, gesture ? 0 : .68);
        const beat = speechBeats(words, time);
        const fields = { ...authored, sway: idle.sway, shift: idle.shift, rise: idle.rise, browLift: beat.brow };
        const blink = cast.blinkAt(time, 3);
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
          if (!gesture) {
            // An unmarked reply is conversational. A slight bend at the
            // elbow follows the voice, leaving big gestures to the script.
            const [upper, forearm] = idle[side];
            const emphasis = beat.lift * ((side === 'right') === (phase > 2) ? 105 : 46);
            fields[side] = [upper + emphasis, forearm - 1.8 * emphasis];
            fields[side + 'Hand'] = idle[side + 'Hand'];
          }
          fields[side + 'Lift'] += (idle.lift + beat.lift) * free;
          fields[side + 'Hand'] += beat.wrist * free * (side === 'right' ? 1 : -.7);
        }
        pose(fields, time, opening, blink, width);
      }
      resting = false;
      lastPaint = time;
    }
    if (mode === 'speaking') frame = requestAnimationFrame(speak);
  }

  function start() {
    if (mode !== 'speaking') {
      // Blend out of listening only at the opening, never from an old
      // position in the same recording after resuming or jumping ahead.
      if (!track) {
        const opening = audio.currentTime < .15;
        openingMood = opening && closeUp
          ? listeningPose(shownMood, anticipatedReply, lastPose[0].anticipation) : undefined;
        handOver(opening, true);
      } else if (!handover?.recorded) handover = null;
      pause();
    }
    anticipatedReply = null;
    mode = 'speaking';
    updateMotion();
  }

  function anticipate(question, lastSentence) {
    questionAt = lastSentence;
    anticipatedReply = null;
    if (question && closeUp) {
      // Replaying a question starts a new handover from this listener.
      track = null;
      const first = feelingAt(expression.cues, 0);
      anticipatedReply = feelingPose(expressionStyle, first);
    }
  }

  function rest(question = false, lastSentence) {
    anticipate(question, lastSentence);
    if (mode !== 'listening') {
      handOver(ambient);
      still();
    }
    mode = 'listening';
    updateMotion();
  }

  function pause() {
    mode = 'paused';
    stopFrames();
    // A pause holds the whole picture, a turning face included. The next turn carries on from where it stopped.
    if (moodFrame) {
      cancelAnimationFrame(moodFrame);
      moodFrame = 0;
      turn = queued = null;
      moodSpeed = {};
      target = null;
    }
  }

  // A paused jump changes the displayed instant. Sample the destination
  // once without blending from the old recording or restarting animation.
  function seekPaused(question, lastSentence) {
    pause();
    // The opening blend belongs to this take. Rewinding to the first
    // syllable must recover the same listening pose and closing blink.
    if (question || !track || !handover?.recorded) handover = null;
    anticipate(question, lastSentence);
    if (question) {
      turnFace(listeningFace, { immediate: true });
      if (ambient && !reduced) listen(performance.now());
      else still();
    } else {
      if (!track) openingMood = undefined;
      speak(performance.now());
    }
  }

  function show(actor, reply, move, mood = 'neutral', look, cues) {
    expressionStyle = actor.persona;
    const recast = currentActor !== actor || appearance !== look;
    if (recast) {
      pause();
      idleTime = 0;
      phase = Array.from(actor.key).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 997, 0) / 997 * 5;
      currentActor = actor;
      appearance = look;
      surface.replaceChildren();
      const role = Object.hasOwn(cast.COSTUMES, actor.costume) ? actor.costume : 'tenor';
      closeUp = actor.closeUp;
      // A close-up is built and framed by the person's own proportions. The song stage keeps its figure.
      anatomy = closeUp ? anatomyOf(actor) : null;
      shot = actor.shot;
      const svg = window.SongKit.svg('svg', {
        class: `oc-figure oc-figure--${role} oc-art`, viewBox: anatomy ? shotFrame(anatomy, actor.shot).join(' ') : '10 6 140 175',
        preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true', focusable: 'false',
      }, surface);
      body = window.SongKit.svg('g', {}, svg);
      bodyTransform = '';
      nods = nodSchedule(phase);
      // The feeling on the face takes the eyes with it: down on a hard line, aside on a doubt.
      watching = eyeTrack(() => ({ look: shownMood.glance, down: shownMood.gaze }),
        { seed: phase, listening: true, blink: traitsOf(expressionStyle).blink, gaze: traitsOf(expressionStyle).gaze });
      // The figure reads this mark as it is built: a painted portrait's body
      // breathes under the shirt and keeps its neck seated in the collar.
      if (actor.material) svg.dataset.portraitMaterial = actor.id;
      figure = cast.buildFigure(svg, body, role, typeof actor.face === 'string' ? actor.face : undefined);
      faces.dress(figure, appearance);
      detailWardrobe(svg, actor);
      fitCollar(svg);
      headPose = null;
      articulate = null;
      finishPortrait(svg, actor, anatomy, figure).then(animate => {
        if (!animate || !svg.isConnected) return;
        articulate = animate;
        paint();
      });
      resting = false;
    }
    expression = { cues: [{ at: 0, face: mood }], marks: [], sentences: [], ...cues };
    track = null;
    // Before the reply plays, the face shows the feeling it opens on.
    feeling = feelingAt(expression.cues, 0);
    if (recast) {
      lastPose = [cast.REST, 0, 0, 0];
      turnFace(listeningFace, { immediate: true });
    }
    express(true);
    // A new reply starts from rest. The same person eases there from the pose they are in.
    if (recast) handover = null;
    else if (!handover || handover.recorded) handOver(ambient);
    pose(cast.REST, 0, 0, 0);
    text = reply;
    // A song's stage figure plays one of its own gestures: the first one named, or else its chest.
    const named = [move].flat().map(cue => cue?.name ?? cue).find(name => gestures.has(name));
    gesture = closeUp ? move : gestures.get(named ?? 'chest');
    duration = undefined;
    words = [];
    voice = voiceTrack(expression.rhythm);
    speech = lipTrack(text, expression.marks, voice);
    spokenBodyAt = null;
    rest();
  }

  function updateMotion() {
    if (!figure) return;
    if (moodFrame && target && (reduced || document.hidden)) turnFace(target, { immediate: true });
    if (document.hidden) {
      stopFrames();
    } else if (mode === 'listening' && (reduced || !ambient)) {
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
      if (reduced) handover = null;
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
  async function prepare(actor, priority) {
    void prepareMaterial(actor, priority);
    const [, look] = await Promise.all([surfaceReady, faces.prepare(actor.face)]);
    return look;
  }
  return { show, prepare, ready:actor => surface && faces.ready(actor.face), express, read, start, rest, pause, seekPaused, setAmbientMotion, destroy };
}
