// What jaw, lips and tongue do while somebody speaks, as paths of least jerk.
//
// Every sound asks each of them for a place, urgently or hardly at all, and each goes the smoothest way that gives
// all sounds their due. So a hurried vowel opens less than a long one, a quick S still brings the teeth together, the
// lips are round for the "oo" of "two" before the tongue has let go of the T, and nobody goes from pose to pose.
// How much each sound asks for is learned from real performances (mouth-sounds.mjs).
//
// Only the contacts are exact. The lips meet and part at the very moments that the recording shows, and they meet at
// full speed: a P does not aim at closed lips, it aims through them, and what is left of the way presses them.
//
// Paths are worked out once for a take. A pose depends only on the time asked for.

import { asks, manners } from './mouth-sounds.mjs';
import { hash } from './draw.mjs';

const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
const clamp = (x, low = 0, high = 1) => Math.max(low,Math.min(high,x));
/** Nobody's mouth stops dead at its widest: beyond three quarters it opens less and less. */
const bounded = x => x <= .75 ? Math.max(0,x) : .75+.25*Math.tanh((x-.75)/.25);
/** 1 from FROM to TO, with a soft edge of BEFORE seconds ahead of it and AFTER seconds behind. */
const held = (t, from, to, before, after) => ease((t-from+before)/before)*ease((to+after-t)/after);

const step = .01; // seconds between two points of a path
// Seconds by which the parts of a mouth are ahead of the sound they make: a vowel is only heard once the jaw is
// already on its way. Contacts are not ahead, one hears them when they happen.
const ahead = .032;
// No sound takes less time to make.
const least = .045;
// Before the first and after the last sound a path goes on for so many seconds.
const around = 1.2;

// How unwillingly each part changes its way. The jaw has weight. The lips are quick, and so is the gap between them.
const stiffness = { gap:600, mandible:4200, wide:9000, purse:5200, funnel:9000, raise:14000, depress:8000 };
const parts = Object.keys(stiffness);
// What a stronger or weaker vowel changes: how far it opens, and by half how clear the shape of the lips is. The loudest
// "oo" stays a small ring, so a close vowel opens hardly any further.
const swells = { gap:1, mandible:1, raise:.8, depress:.8, wide:.45, purse:.35, funnel:.35 };
const opens = place => clamp((place-.2)/.35,.12,1);
// Lips that will be round begin to gather this many seconds ahead, through any sound that does not need them.
const gathering = .13, shapeOfLips = new Set(['wide','purse','funnel']);

/**
 * The path that stays close to what is asked of it and has the least jerk: it makes the sum of
 * weight*(path-place)^2 and stiff*(third difference)^2 as small as it can be. `pulls` are weight*place, `ties` what
 * a point and the one before it have in common: a wish for a place between the two. `tense` pulls the path straight
 * where nobody asks for anything. Without it, a long pause would let the path swing far past its neighbours.
 */
export function leastJerk(weights, pulls, stiff, ties, tense = stiff*8e-5) {
  const n = weights.length, d0 = Float64Array.from(weights), d1 = ties ? Float64Array.from(ties) : new Float64Array(n), d2 = new Float64Array(n), d3 = new Float64Array(n);
  // The squares of the third differences as a band matrix: -1, 3, -3, 1.
  const third = [-1,3,-3,1];
  for (let i = 0; i+3 < n; i++) {
    for (let a = 0; a < 4; a++) {
      d0[i+a] += stiff*third[a]*third[a];
      if (a < 3) d1[i+a+1] += stiff*third[a]*third[a+1];
      if (a < 2) d2[i+a+2] += stiff*third[a]*third[a+2];
    }
    d3[i+3] += stiff*third[0]*third[3];
  }
  for (let i = 1; i < n; i++) { d0[i-1] += tense; d0[i] += tense; d1[i] -= tense; }
  // A band matrix like this one is split into L D L' in one go.
  const x = Float64Array.from(pulls);
  for (let i = 0; i < n; i++) {
    const a3 = i > 2 ? d3[i] : 0;
    let a2 = i > 1 ? d2[i] : 0, a1 = i > 0 ? d1[i] : 0;
    if (i > 2) { a2 -= a3*d1[i-2]; a1 -= a3*d2[i-1]; }
    const l3 = i > 2 ? a3/d0[i-3] : 0;
    if (i > 1) a1 -= a2*d1[i-1];
    const l2 = i > 1 ? a2/d0[i-2] : 0, l1 = i > 0 ? a1/d0[i-1] : 0;
    d0[i] -= l3*a3+l2*a2+l1*a1;
    if (i > 0) x[i] -= l1*x[i-1];
    if (i > 1) x[i] -= l2*x[i-2];
    if (i > 2) x[i] -= l3*x[i-3];
    d1[i] = l1; d2[i] = l2; d3[i] = l3;
  }
  for (let i = 0; i < n; i++) x[i] /= d0[i];
  for (let i = n-1; i >= 0; i--) {
    if (i+1 < n) x[i] -= d1[i+1]*x[i+1];
    if (i+2 < n) x[i] -= d2[i+2]*x[i+2];
    if (i+3 < n) x[i] -= d3[i+3]*x[i+3];
  }
  return x;
}

/** A path between its points, smooth and without overshoot of its own. */
function along(path, at) {
  const last = path.length-1, x = clamp(at,0,last), i = Math.min(last-1,Math.floor(x)), t = x-i;
  const a = path[Math.max(0,i-1)], b = path[i], c = path[i+1], d = path[Math.min(last,i+2)];
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}

/**
 * Reads a sheet such as "0SIL 53DH 75EH*1.12 440SIL": the beginning of each sound in thousandths of a second, its name,
 * and for a vowel how strongly it is said. A stop is two sounds, its closure "1433B." and its release "1584B".
 * "IN" is a breath that one hears being drawn. `start` is when the sheet begins, in seconds.
 */
export function readSounds(sheet, start = 0, end = Infinity) {
  const sounds = sheet.split(' ').map(key => {
    const [, at, sound, strength] = /^(\d+)([A-Z]+\.?)(?:\*([\d.]+))?$/.exec(key) ?? [];
    if (!at) throw new SyntaxError('Unreadable sound '+key);
    return { at:start+at/1000, sound, strength:strength ? +strength : 1 };
  });
  // A breath can run into the pause beyond the line's original end. A
  // negative final silence would delay lip contact on the following word.
  return sounds.map((one,i) => ({ ...one, end:sounds[i+1]?.at ?? Math.max(one.at,end) }));
}

// The two halves of a sound that changes on its way.
const halves = { AY:['AY1','AY2'], AW:['AW1','AW2'], OY:['OY1','OY2'], EY:['EY1','EY2'], OW:['OW1','OW2'] };
/** The name in the table of what number I of the sounds asks for. An R has the lips for itself, and for what leads up to it. */
function askedBy(sounds, i) {
  const { sound } = sounds[i], after = sounds[i+1]?.sound ?? 'SIL';
  if (sound === 'R') return vowel(after) ? 'RV' : 'R';
  if (/^[TD]\.?$/.test(sound)) return after === 'R' || /^[TD]$/.test(after) && sounds[i+2]?.sound === 'R' ? 'TR' : sound;
  if (sound === 'S' && /^T/.test(after)) return askedBy(sounds,i+1) === 'TR' ? 'SR' : sound;
  return sound;
}
const seals = manners.seal, bites = manners.bite, vowel = sound => /^[AEIOU]/.test(sound) && sound !== 'IN' && sound !== 'OUT';

// The stretches with lips together. Neighbours such as the M and the B of "somebody" are one of them.
function contacts(sounds) {
  const found = [];
  for (const [i,{ at, end, sound }] of sounds.entries()) {
    if (!seals.has(sound)) continue;
    const last = found.at(-1), before = sounds[i-1], after = sounds[i+1];
    if (last && at-last.to < .012) { last.to = end; last.sound = sound; last.next = after; }
    else {
      // Nobody hears when the lips meet behind a tongue that already holds the air, or in a silence.
      const hidden = before && (manners.held.has(before.sound) || before.sound === 'SIL' || before.sound === 'IN');
      const early = !hidden ? 0 : before.sound === 'SIL' || before.sound === 'IN' ? Math.min(.09,.5*(before.end-before.at)) : Math.min(.035,.5*(before.end-before.at));
      found.push({ from:at-early, to:end, sound, next:after });
    }
  }
  // A picture lasts a thirtieth of a second. Lips that touch for less than that might never be seen together.
  for (const seal of found) {
    const short = .042-(seal.to-seal.from);
    if (short > 0) { seal.from -= .6*short; seal.to += .4*short; }
  }
  return found;
}

/**
 * The mouth of somebody through one take, as `sounds` in order: { at, end, sound, strength }, times in seconds. Silence
 * between them is "SIL". `seed` decides what is left to chance.
 *
 * Returns (seconds, { smile }) => the controls of the mouth, for the pose that already has everything else.
 */
export function createSpokenMouth(sounds, { seed = 0 } = {}) {
  const spoken = sounds.filter(({ sound }) => sound !== 'SIL');
  if (!spoken.length) throw new RangeError('Nobody speaks here');
  const from = spoken[0].at-around, to = spoken.at(-1).end+around, count = Math.ceil((to-from)/step)+1;
  const indexOf = t => (t-from)/step;
  const lipSeals = contacts(sounds);

  const weights = Object.fromEntries(parts.map(part => [part,new Float64Array(count)]));
  const pulls = Object.fromEntries(parts.map(part => [part,new Float64Array(count)]));
  /** Asks the parts for the places of a sound from A to B, with soft edges. */
  function ask(places, a, b, { strength = 1, urgency = 1, edge = .02, gather = 0 } = {}) {
    parts.forEach((part,k) => {
      const place = places[2*k], begin = shapeOfLips.has(part) ? a-gather : a;
      const swell = 1+(strength-1)*swells[part]*(part === 'gap' || part === 'mandible' ? opens(places[0]) : 1);
      const first = Math.max(0,Math.ceil(indexOf(begin-edge/2))), last = Math.min(count-1,Math.floor(indexOf(b+edge/2)));
      for (let i = first; i <= last; i++) {
        const t = from+i*step, share = held(t,begin+edge/2,b-edge/2,edge,edge)*urgency*(t < a ? .75 : 1);
        if (share <= 0) continue;
        // What is said with weight also has more of a say.
        const weight = share*places[2*k+1]*strength**1.5;
        weights[part][i] += weight;
        pulls[part][i] += weight*place*swell;
      }
    });
  }
  // Rest, before, between and after the words. The mouth gives in to it slowly: in the short pause after "There!" it
  // stays open. Once the next breath is drawn it waits, open, for the word.
  const silences = [];
  let quietFrom = -Infinity;
  for (const { at, end, sound } of [...sounds,{ at:Infinity, end:Infinity, sound:'' }]) {
    if (sound === 'SIL' || sound === 'IN') continue;
    if (at-quietFrom > .02) silences.push({ from:quietFrom, to:at, next:sound, breath:sounds.find(one => one.sound === 'IN' && one.at > quietFrom-.01 && one.at < at) });
    quietFrom = end;
  }
  for (const { from:a, to:b, breath } of silences) {
    const until = breath ? breath.at : b, first = Math.max(0,Math.ceil(indexOf(a))), last = Math.min(count-1,Math.floor(indexOf(until)));
    for (let i = first; i <= last; i++) {
      const t = from+i*step, share = .5*ease((t-a-.08)/.55)*ease((until-t)/.14);
      parts.forEach((part,k) => { const weight = share*asks.SIL[2*k+1]; weights[part][i] += weight; pulls[part][i] += weight*asks.SIL[2*k]; });
    }
  }
  // Whoever begins to speak has the lips a little apart just before the voice comes, and waits with the rest for it. It
  // would look like gaping at nothing if the mouth were open already. Only a breath that runs into the word keeps it open.
  const awaited = new Set();
  for (const { from:a, to:b, next, breath } of silences) {
    const since = Math.max(breath ? breath.end : a,b-.24);
    if (b > to || seals.has(next) || b-since < (breath ? .12 : .035)) continue;
    ask(asks.WAIT,since+.01,b-(vowel(next) ? .014 : ahead),{ urgency:vowel(next) ? 1 : .35, edge:Math.min(.06,(b-since)/2) });
    awaited.add(b);
  }
  // How long before a round sound the lips are free for it: back to the last vowel, of which it may take a part.
  function gatherBefore(i) {
    const { at } = sounds[i];
    if (!manners.round.has(askedBy(sounds,i))) return 0;
    let k = i-1;
    while (k >= 0 && !vowel(sounds[k].sound) && !manners.round.has(askedBy(sounds,k)) && !bites.has(sounds[k].sound)) k--;
    const free = k < 0 ? Infinity : at-sounds[k].end+(vowel(sounds[k].sound) ? .3*(sounds[k].end-sounds[k].at) : 0);
    return Math.min(gathering,free);
  }
  for (const [i,{ at:heard, end:over, sound, strength }] of sounds.entries()) {
    if (sound === 'SIL') continue;
    // However short a sound is heard, it takes its time to make, most of it before one hears it.
    const missing = Math.max(0,least-(over-heard)), at = heard-.7*missing, end = over+.3*missing;
    // A vowel that somebody waited for opens the mouth when it is heard, not before.
    // A hiss lasts exactly as long as its narrow place. The vowel after it may already pull, but it does not win.
    const early = sound === 'IN' ? .03 : vowel(sound) && awaited.has(heard) ? 0 : ahead, late = manners.tight.has(sound) ? .008 : ahead, gather = gatherBefore(i);
    if (halves[sound]) {
      const middle = at+.55*(end-at);
      ask(asks[halves[sound][0]],at-early,middle-late,{ strength, gather });
      ask(asks[halves[sound][1]],middle-late,end-late,{ strength });
    } else if (sound === 'W') {
      // The corners already gather ahead of a W. Moving the whole gesture
      // earlier rounds the preceding vowel and releases a quick W too soon.
      ask(asks.W,at,end,{ strength, gather });
    } else if (sound === 'IN' && sounds[i-1]?.sound === 'M') {
      // A breath straight out of M includes the tail of the nasal sound in
      // its loudness. Allow time for the jaw to open from a complete seal.
      ask(asks.IN,at,end,{ strength:Math.min(strength,(end-at)/.22) });
    } else {
      const places = asks[askedBy(sounds,i)];
      if (!places) throw new RangeError('Unknown sound '+sound);
      ask(places,at-early,end-late,{ strength, gather });
    }
  }
  // The lips go through the contact, and what is left of the way becomes pressure.
  const through = .16, ties = new Float64Array(count);
  for (const { from:a, to:b, sound, next } of lipSeals) {
    const deep = through*clamp((b-a)/.09,.45,1), pressure = 6;
    for (let i = Math.max(0,Math.ceil(indexOf(a))); i <= Math.min(count-1,Math.floor(indexOf(b))); i++) {
      weights.gap[i] = pressure; pulls.gap[i] = -pressure*deep;
    }
    // After a final M there is no burst. Relax the pressure toward closed lips
    // so the path cannot rebound into another syllable before the next breath.
    if (sound === 'M' && next?.sound === 'SIL') {
      const until = Math.min(b+.12,next.end);
      for (let i = Math.floor(indexOf(b))+1; i < indexOf(until); i++) weights.gap[i] += pressure;
    }
    for (const at of [a,b]) {
      const x = indexOf(at), i = Math.floor(x), t = x-i, hold = 4000;
      if (i < 0 || i+1 >= count) continue;
      // Between two points the path is as good as straight, so both share the pin.
      weights.gap[i] += hold*(1-t)**2; weights.gap[i+1] += hold*t**2; ties[i+1] += hold*t*(1-t);
    }
  }
  const paths = {};
  for (const part of parts) {
    // A little rest everywhere keeps a path without any wish from drifting away.
    for (let i = 0; i < count; i++) weights[part][i] += .004;
    paths[part] = leastJerk(weights[part],pulls[part],stiffness[part],part === 'gap' ? ties : undefined);
  }

  const bitten = sounds.filter(({ sound }) => bites.has(sound));
  // Blend overlapping gestures toward the highest contact last. The tongue can
  // prepare TH while the lips are still sealed, as in “keep the light”.
  const tongues = sounds.filter(({ sound }) => manners.tip.has(sound)).map(({ at, end, sound }) => ({ at, end, height:manners.tip.get(sound) }));
  tongues.sort((a,b) => a.height-b.height);
  // Pressure builds gradually through contact. The pinned gap above controls
  // when the lips actually meet and part, independently of their softness.
  const pressure = lipSeals.map(({from,to}) => ({ at:from+.02, end:to-.02 }));
  const noise = (t, k, pace) => {
    const x = t/pace, i = Math.floor(x), u = ease(x-i), draw = j => 2*hash(seed+31.7*k+7.3*j)-1;
    return draw(i)+(draw(i+1)-draw(i))*u;
  };
  function amount(list,t,edge) {
    let value = 0;
    for (const { at, end, height=1 } of list) if (t>at-edge && t<end+edge) {
      value += (height-value)*held(t,at,end,edge,edge);
    }
    return value;
  }

  function shapeAt(t) {
    const x = indexOf(t), shape = {};
    for (const part of parts) shape[part] = along(paths[part],x);
    return shape;
  }
  /** How deep somebody is in a silence, 0 while they speak. */
  function stillness(t) {
    const { from:a, to:b } = silences.find(one => t > one.from && t < one.to) ?? {};
    return a === undefined ? 0 : ease((t-a-.35)/.6)*ease((b-t-.3)/.4);
  }
  // Nobody holds a silent mouth quite still. The lips part a little and close again, and every few seconds they press.
  const pressEvery = 3.7, pressFor = .75;
  function idling(t, still) {
    if (!still) return { gap:0, mandible:0, wide:0, press:0 };
    const turn = Math.floor(t/pressEvery), begins = pressEvery*turn+.3+(pressEvery-pressFor-.6)*hash(seed+5.3*turn), u = (t-begins)/pressFor;
    const press = u > 0 && u < 1 ? (.3+.25*hash(seed+2.1*turn))*Math.sin(Math.PI*u)**2 : 0;
    return { gap:still*(1-press)*(.012+.055*ease(.5+.8*noise(t,3,1.7))), mandible:still*(.035+.03*noise(t,3,1.7)), wide:still*.035*noise(t,4,1.3), press:still*press };
  }
  const spreadOf = ({ wide, purse, funnel }) => { const round = clamp(1.03*purse+.64*funnel); return clamp(wide)*(1-round)-.48*round; };

  /** The mouth at a moment, for a face that has its feeling already: a smile changes how sounds are made. */
  function mouth(t, { smile = 0, press = 0, asymmetry = 0 } = {}) {
    const shape = shapeAt(t), joy = clamp(smile), idle = idling(t,stillness(t));
    shape.wide += idle.wide;
    // Joy speaks with a wider mouth.
    const lively = 1+.16*joy, gap = bounded(Math.hypot(lively*Math.max(0,shape.gap),idle.gap)), mandible = bounded(lively*shape.mandible+idle.mandible), open = ease((gap-.03)/.25);
    // A smile pulls the corners against every round sound. Spread sounds and the bared teeth gain from it.
    const purse = clamp(shape.purse)*(1-.3*joy), funnel = clamp(shape.funnel)*(1-.35*joy);
    const round = clamp(1.03*purse+.64*funnel), wide = clamp(clamp(shape.wide)+.25*joy*(1-round)*(.35+.65*open));
    const dental = amount(bitten,t,.075);
    const tongue = amount(tongues,t,.075);
    const compression = amount(pressure,t,.1);
    const sway = noise(t,1,.41);
    return {
      press:clamp(Math.max(press+idle.press,.45*compression)), asymmetry:clamp(asymmetry+.11*open*noise(t,2,.67),-1),
      jaw:gap, mandible, wide, round, pucker:purse, funnel, dimple:.3*wide,
      raise:clamp(clamp(shape.raise)+.12*joy*open), depress:clamp(shape.depress), dental, tongue, compression,
      lateral:.07*mandible*sway, forward:.24*round-.09*dental-.07*wide,
      // The cheek is soft and comes a little later than the corner of the mouth that pulls it.
      cheekPull:.5*spreadOf(shapeAt(t-.02))+.5*spreadOf(shapeAt(t-.05)),
    };
  }
  mouth.seals = lipSeals;
  mouth.silences = silences;
  mouth.shapeAt = shapeAt;
  mouth.from = from;
  mouth.to = to;
  return mouth;
}
