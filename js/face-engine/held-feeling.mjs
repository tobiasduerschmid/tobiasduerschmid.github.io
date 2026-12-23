import { hash } from './draw.mjs';
import { arrived } from './soft-move.mjs';

// A feeling on a face is a curve, not a level. It is strongest when it has just
// come up. While it is held it eases to about two thirds, and an important word
// brings a part of it back. The face also has a small life of its own, so it
// never stands still like a photograph. A pose depends only on the time asked
// for, so a replayed line shows the same face.

const TAU = 2*Math.PI;
const ease = x => { const u = Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };

// Each part of the face lets go in its own time, the brows first and the mouth
// last. It comes up within `rise` seconds of a change, begins to let go after
// `wait` seconds, with the time constant `pace`, and keeps the share `floor`.
const parts = [
  { controls:['brow','inner','arch','tilt'], floor:.72, rise:.3, wait:.5, pace:.22 },
  { controls:['squint'], floor:.7, rise:.4, wait:.7, pace:.3 },
  { controls:['smile','press','asymmetry'], floor:.65, rise:.5, wait:.9, pace:.4 },
];

// A stressed word brings back half of what was let go. The face takes it up
// just before the word.
const beatShare = .5, beatRise = .15;

// What makes a feeling fresh again, for one part of the face: the moment it
// begins to come up, how long that takes, how fresh it gets, and when it begins
// to let go. A change comes up together with the new expression, so the old one
// does not flare up before it leaves.
function renewalsOf({ rise, wait }, changes, beats) {
  return [
    ...changes.map(at => ({ from:at, rise, height:1, until:at+wait })),
    ...beats.map(({ at, size }) => ({ from:at-beatRise, rise:beatRise, height:beatShare*size, until:at })),
  ].sort((a,b) => a.from-b.from);
}

// After this many time constants nothing is left of a renewal.
const gone = 10;

// How many of the renewals, which are in order, have begun by now.
function begunBy(t, renewals) {
  let low = 0, high = renewals.length;
  while (low<high) {
    const middle = (low+high)>>>1;
    if (renewals[middle].from<t) low = middle+1;
    else high = middle;
  }
  return low;
}

// How fresh a feeling is, from 0 to 1. Of several renewals the largest counts.
function freshness(part, changes, beats, holdFrom) {
  const renewals = renewalsOf(part,changes,beats);
  const { rise, wait, pace } = part;
  const lasting = wait+gone*pace;
  return t => {
    // Whatever is on the face before the first change has not been held yet.
    if (!(t>=changes[0]+rise)) return 1;
    const begun = begunBy(t,renewals);
    let first = begun;
    while (first && t-renewals[first-1].from<=lasting) first--;
    let fresh = 0;
    for (let i=first; i<begun; i++) {
      const { from, rise:takes, height, until } = renewals[i];
      const level = height*(1-arrived((t-until)/pace));
      if (level>fresh) fresh += (level-fresh)*ease((t-from)/takes);
    }
    return fresh+(1-fresh)*ease((t-holdFrom)/(rise+.5));
  };
}

// Slow waves that never line up, between -1 and 1.
function waves(seed, amounts) {
  const [a,b,c] = amounts, [h0,h1,h2] = [0,1,2].map(i => TAU*hash(seed+i));
  const [slow,middle,quick] = [.19,.43,.83].map(frequency => TAU*frequency);
  return t => a*Math.sin(slow*t+h0)+b*Math.sin(middle*t+h1)+c*Math.sin(quick*t+h2);
}

// The life of one control. A strong feeling moves more than a weak one. What
// sets the left side against the right moves whatever the feeling, and more
// slowly, so the two sides are seldom the same.
const sideways = new Set(['asymmetry','tilt']);
function lifeOf(key, seed) {
  if (sideways.has(key)) {
    const wave = waves(seed,[.7,.3,0]);
    return t => .03*wave(t);
  }
  const wave = waves(seed,[.4,.3,.3]);
  return (t,value) => (.022+.07*Math.abs(value))*wave(t);
}

// Lips that speak do not press on their own. They need this long before the
// first sound and after the last one, and as long again to come to rest.
const lipsReady = .22, lipsDone = .12, lipsSettle = .2;
// In a shorter silence their life would only show as a twitch.
const shortestRest = 1.2;

// The stretches in which the lips are needed, with the short silences.
function busyLips(phrases) {
  const busy = [];
  for (const [from,to] of phrases) {
    const last = busy.at(-1);
    if (last && from-last[1] < shortestRest) last[1] = to;
    else busy.push([from,to]);
  }
  return busy;
}

function restingLips(phrases) {
  const busy = busyLips(phrases);
  return t => {
    let rest = 1;
    for (const [from,to] of busy) {
      if (t>=to+lipsDone+lipsSettle) continue;
      if (t<=from-lipsReady-lipsSettle) break;
      rest = Math.min(rest,Math.max(ease((from-lipsReady-t)/lipsSettle),ease((t-to-lipsDone)/lipsSettle)));
    }
    return rest;
  };
}

// One corner of the mouth is ahead of the other while a smile grows or fades.
// It takes a quarter of what the smile has gained in the last .06 seconds.
const cornerLead = .25*.06; // seconds

/**
 * The curve of a feeling that a performance only gives as levels. Compile once per take.
 *
 * All times are seconds on one clock. `changes` are the moments at which the authored expression
 * sets out for something new, in order. `beats` are the stressed words as {at,size}, in order,
 * size from 0 to 1. `phrases` are the [from,to] stretches in which the person speaks. From
 * `holdFrom` on the feeling returns to its full strength within a second.
 *
 * Returns (seconds, pose, earlier) => pose. It moves the brows, the lids, the smile and the pressed
 * lips. Everything else passes through. `earlier` is optional: {pose, ago}, the authored pose a
 * short time before, and how many seconds before.
 */
export function createHeldFeeling({ seed, changes = [], beats = [], phrases = [], holdFrom = Infinity }) {
  const lipsRest = restingLips(phrases);
  const face = parts.map((part,i) => ({
    floor:part.floor, freshAt:freshness(part,changes,beats,holdFrom),
    controls:part.controls.map((key,j) => ({ key, life:lifeOf(key,seed*13.1+29*i+7.3*j) })),
  }));
  return function feel(seconds, pose, earlier) {
    const shown = { ...pose };
    for (const { floor, freshAt, controls } of face) {
      let share;
      for (const { key, life } of controls) {
        const value = pose[key];
        if (value === undefined) continue;
        share ??= floor+(1-floor)*freshAt(seconds);
        shown[key] = share*value+life(seconds,value)*(key === 'press' ? lipsRest(seconds) : 1);
      }
    }
    if (earlier && shown.asymmetry !== undefined) {
      shown.asymmetry += cornerLead*(pose.smile-earlier.pose.smile)/earlier.ago;
    }
    return shown;
  };
}
