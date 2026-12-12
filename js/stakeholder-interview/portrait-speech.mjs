// Word marks locate the syllables approximately. Only distinguish sounds
// with a visible effect on the lips, such as rounded and spread vowels.
const sounds = /you|ee|ea|ey|ie|oo|ou|ow|oa|oh|sh|ch|th|[aeiouywfvmbp]/g;
const rest = Object.freeze({ open:0, width:1 });

function shape(sound) {
  if (/^[mbp]$/.test(sound)) return [0, .97];
  if (/^[fv]$/.test(sound)) return [.15, 1];
  if (/^(oo|ou|w|you)$/.test(sound)) return [.32, .80];
  if (/^(sh|ch)$/.test(sound)) return [.22, .89];
  if (/^(o|oh|oa|ow)$/.test(sound)) return [.57, .85];
  if (/^(ee|ea|ey|ie|i|y)$/.test(sound)) return [.34, 1.05];
  if (sound === 'a') return [.72, 1.01];
  if (sound === 'th') return [.23, 1.01];
  return [.49, 1];
}

function wordShapes(word) {
  // Keep the vowel in “be”, “see” and “me” but omit silent final e.
  // Doubled letters and clusters such as “mp” share a single closure.
  const spoken = word.replace(/ph/g, 'f').replace(/[mbp]{2,}/g, 'm')
    .replace(/([aeiouy].*[^aeiouy])e$/, '$1').replace(/^(b|h|m|sh|w)e$/, '$1ee')
    .replace(/^(t|d|wh)o$/, '$1oo').replace(/ew$/, 'oo')
    .replace(/^i(?=$|['’])/, 'a').replace(/^([mb])y$/, '$1a');
  return (spoken.match(sounds) || ['']).map(shape);
}

/** Trim quiet lead-in and tail for the actor only. Captions still follow
 * the original marks. Keep a short word intact even if its vowel is faint. */
export function soundedSpan(start, end, voice) {
  if (!voice) return [start, end];
  let from = start, to = end;
  while (from < start + 1.2 && to - from > .12 && voice(from) < .1) from += .04;
  while (to > end - 1.2 && to - from > .12 && voice(to) < .1) to -= .04;
  return [from, to];
}

// Aim the lips at a nearby dip for contact, or a peak for a vowel.
// Penalise distance so a stronger adjacent syllable cannot pull it away.
function soundTime([time, duration], open, voice) {
  if (!voice) return time;
  const radius = open === 0 ? Math.min(.06, .8 * duration) : Math.min(.055, .45 * duration);
  const direction = open === 0 ? -1 : 1;
  let best = time, maximum = direction * voice(time);
  for (const step of [-1, -.5, .5, 1]) {
    const candidate = time + radius * step;
    const score = direction * voice(candidate) - .18 * step * step;
    if (score > maximum) {
      best = candidate;
      maximum = score;
    }
  }
  return best;
}

// Let the vowel sustain. Even a very short “me” needs both the release
// of the lips and the following vowel, and a long “room” seals only at the end.
function durations(shapes, length) {
  const vowels = shapes.filter(([open]) => open >= .3).length;
  if (!vowels) return shapes.map(() => length / shapes.length);
  const consonants = shapes.length - vowels;
  const short = Math.min(.085, length / (consonants + 2.2 * vowels));
  const long = (length - consonants * short) / vowels;
  return shapes.map(([open]) => open < .3 ? short : long);
}

function wordKeys(shapes, [start, end], voice) {
  const spans = durations(shapes, end - start);
  const keys = [];
  let cursor = start;
  for (const [i, [open, width]] of shapes.entries()) {
    const duration = spans[i];
    const centre = cursor + duration * .5 - Math.min(.014, duration * .25);
    if (duration > .17 && open > 0) {
      const hold = (duration - .17) * .5;
      keys.push([centre - hold, open, width], [centre + hold, open, width]);
    } else {
      // A rushed “pop” must still part the lips between the two stops.
      const pressure = open === 0 ? Math.min(1, duration / .035) : 0;
      keys.push([soundTime([centre, duration], open, voice), open, width, pressure]);
    }
    cursor += duration;
  }
  return keys;
}

/** A small, seekable track, computed only when the recording changes. */
export function lipTrack(text, marks, voice) {
  const keys = [];
  let previousEnd = -Infinity;
  for (const [offset, from, to] of marks) {
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) continue;
    const [start, end] = soundedSpan(from, to, voice);
    const word = text.slice(offset).match(/^[“‘"']*([a-z][a-z’']*)/i)?.[1]?.toLowerCase() ?? '';
    if (start - previousEnd > .15) {
      if (keys.length) keys.push([Math.max(previousEnd, keys.at(-1)[0] + .09), 0, 1]);
      keys.push([start - .05, 0, 1]);
    }
    for (const key of wordKeys(wordShapes(word), [start, end], voice)) {
      if (key[0] > keys.at(-1)[0]) keys.push(key);
    }
    previousEnd = Math.max(previousEnd, end);
  }
  if (keys.length) keys.push([Math.max(keys.at(-1)[0]+.02, previousEnd), 0, 1]);
  return keys;
}

function ease(t) {
  return t*t*(3-2*t);
}

function sample(keys, time) {
  if (!keys.length || time < keys[0][0] || time >= keys.at(-1)[0]) return rest;
  let low = 0, high = keys.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (keys[mid][0] <= time) low = mid;
    else high = mid;
  }
  const [start, a, x] = keys[low];
  const [end, b, y] = keys[high];
  const weight = ease((time - start) / (end - start));
  return {open:a + (b-a)*weight, width:x + (y-x)*weight, low};
}

// The lips touch for about two frames at 60 Hz. Limit contact to this
// neighbourhood so a misaligned word cannot mute a sustained vowel.
function contact(keys, low, time) {
  if (!keys.length) return 0;
  if (low === undefined) low = time < keys[0][0] ? -1 : keys.length - 1;
  const reach = .089, hold = .015;
  let seal = 0, first = low + 1;
  while (first > 0 && time - keys[first-1][0] < reach) first--;
  for (let i = first; i < keys.length && keys[i][0] - time < reach; i++) {
    const pressure = keys[i][3];
    if (!pressure) continue;
    const distance = Math.abs(time - keys[i][0]);
    seal = Math.max(seal, pressure * ease(Math.min(1, (reach - distance) / (reach - hold))));
  }
  return seal;
}

/** Sample both sides of a syllable so the heavier jaw has time to
 * accelerate. There is no mutable smoothing state after a seek. */
function articulation(keys, time) {
  const here = sample(keys,time);
  const before = sample(keys,time-.032);
  const after = sample(keys,time+.032);
  const open = .5*here.open + .25*(before.open+after.open);
  const width = .5*here.width + .25*(before.width+after.width);
  return {open, width, seal:contact(keys,here.low,time)};
}

export function lipsAt(keys, time) {
  if (!keys.length || time <= 0 || time >= keys.at(-1)[0]) return rest;
  const {open, width, seal} = articulation(keys,time);
  const weight = ease(Math.min(1,time/.09,(keys.at(-1)[0]-time)/.085));
  return {open:weight*open*(1-seal),width:1+weight*(width-1)};
}

// Recorded by render_stakeholder_interview.py. The recording filename
// identifies the exact take. An absent or damaged track uses word timing.
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
export function voiceTrack(encoded) {
  if (typeof encoded !== 'string' || !encoded.length || /[^0-9A-Za-z_-]/.test(encoded)) return null;
  const raw = Float32Array.from(encoded, c => alphabet.indexOf(c) / 63);
  // Average each frame with its neighbours before interpolating. Otherwise
  // a single quiet consonant can make the entire jaw snap closed and back.
  const energy = raw.map((v,i) => .61*v + .195*((raw[i-1] ?? 0) + (raw[i+1] ?? 0)));
  const at = i => energy[i] ?? 0;
  return time => {
    // A cubic B-spline gives the jaw inertia without accumulating latency.
    // Lead the sound slightly as the lips prepare for the syllable.
    const frame = (time + .011) * 25;
    const i = Math.floor(frame), t = frame - i, u = 1 - t;
    return (at(i-1)*u*u*u + at(i)*(4-6*t*t+3*t*t*t)
      + at(i+1)*(4-6*u*u+3*u*u*u) + at(i+2)*t*t*t) / 6;
  };
}

/** The recording drives the jaw even when a word is missing. The lips
 * can still close on a voiced M without muting the surrounding vowels. */
export function recordedLips(keys, voice, time) {
  if (time <= 0) return rest;
  const level = voice(time);
  const {open, width, seal} = articulation(keys, time);
  const weight = ease(Math.min(1, time / .085));
  const jaw = weight * level * (.45 + .41 * open);
  // Lip rounding anticipates the vowel and outlasts the peak of its sound.
  const round = Math.min(1, voice(time - .044) + level + voice(time + .044));
  return {open:jaw * (1-seal), width:1 + weight * round * (width-1)};
}
