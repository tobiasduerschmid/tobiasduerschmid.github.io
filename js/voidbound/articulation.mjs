import { performances, openingPerformances } from './speech-cues.mjs';
import { emphasis } from './emphasis.mjs';
import { seedOf } from './seed.mjs';
export { solvedPose } from '../face-engine/speech.mjs';

// Mandible travel, lip spread, rounding, upper teeth against lower lip, tongue tip.
// A small set of visible gestures covers sounds made inside the mouth.
const targets = new Map();
function shape(phones, jaw, wide = 0, round = 0, dental = 0, tongue = 0) {
  for (const phone of phones.split(' ')) targets.set(phone, [jaw, wide, round, dental, tongue]);
}
shape('SIL SP SPN P B M', 0);
shape('F V', .125, .16, 0, .94);
shape('TH DH', .19, .14, 0, .42, 1);
shape('S Z', .115, .43, 0, .36);
shape('T D N', .185, .15, 0, 0, .35);
shape('SH CH JH ZH', .17, 0, .49);
shape('K G NG HH', .27);
shape('L', .26, .19, 0, 0, .72);
shape('W', .16, 0, .95);
shape('R ER', .225, 0, .46);
shape('IY Y', .255, .82);
shape('IH', .31, .45);
// The open-mid vowel needs more room than the glide, especially
// between a tongue-tip contact and a closing lower lip.
shape('EH', .49, .56);
shape('EY', .44, .56);
shape('AA AW AY', .69, .11);
shape('AE', .62, .58);
shape('AH', .54);
shape('AO OY', .55, 0, .37);
shape('OW', .44, 0, .68);
shape('UH', .31, 0, .47);
shape('UW', .26, 0, .9);
const release = { AW:'UW', AY:'IY', EY:'IY', OY:'IY', OW:'UW' };
const cache = new Map();
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x*x*(3-2*x);
const partedForVoice = .13; // how far the lips part before the voice begins
const anticipation = 2.5; // centiseconds ahead of the recording
// What the lips, the teeth and the tongue do for a sound. Looked up once per
// sound, because every picture goes through all sounds around it.
// SP is a short pause inside a phrase. The mouth rests in it, but the person
// goes on: no new breath, no new look. SIL can end a phrase.
const manners = { bite:'F V', purse:'W UW', lateral:'L', velar:'K G NG', hush:'SH ZH CH JH',
  ridge:'N T D', hiss:'S Z', dental:'TH DH', seal:'P B M', silence:'SIL SP' };
const mannerOf = new Map(Object.entries(manners).flatMap(([manner,sounds]) =>
  sounds.split(' ').map(sound => [sound,manner])));
const madeBy = (...made) => sound => made.includes(mannerOf.get(sound));
const bilabial = madeBy('seal');
const silent = madeBy('silence');
// The tongue holds the air back in these, so the lips may meet before they
// are over. Every other sound needs air between the lips until its end.
const airless = madeBy('silence','ridge','velar','seal');

// Centiseconds on the phoneme clock. A second bilabial picks up the
// same seal at its point of full contact, as in “assembled”. A final M
// vents through the nose, so it stays closed into the following breath.
function releaseStart({ at, end, sound, release, meet }, next, maxLead = 5.2) {
  if (bilabial(next)) return end+1;
  if (silent(next) && sound === 'M') return end+anticipation;
  // Anticipate the burst into a vowel while reserving 20 ms of
  // contact. A short shared vowel already has a timed release.
  const lead = release || silent(next) ? 0 : Math.min(maxLead, Math.max(1.35, .62*(end-at-4.5)));
  // Two pictures of closed lips are the least that anybody can see.
  return Math.max(at+meet+1, at+3, end-lead);
}

// In the film recordings the B releases close to the vowel, and the M
// (as in “Minho”) vents through the nose almost until the vowel starts.
const filmLead = { M:1.35, B:3 };

// The aligner groups the closure and the air escaping after it. Match
// the sound and both boundaries so a recut won't inherit the timing.
// [sound cue, next phone, burst, optional start of silence], in take centiseconds.
const stopBursts = {
  'lost-2': [['264P',283,266.5]],              // patterns
  'lost-5': [['117P',133,119.5]],              // prime numbers
  'shipyard-3': [['671P',702,678.5,684]],      // ship
  'preface-1': [['78P',93,84.5],['384P',395,388]], // pilot, paradise
  'crossing-1': [['161P',182,165.5,171],['292P',304,298.5]], // jump, Prime Star
  'crossing-2': [['244P',248,245]],            // jumping
  'arrival-dark-2': [['143P',159,150]],        // parking
  'arrival-dark-3': [['95P',116,104.5]],       // Prime Star
  'air-loss-0': [['52P',57,53]],              // jump
  'kite-1': [['27B',33,29.5]],                // bringing
  'cabins-open-1': [['67P',76,68.5]],         // complete
  'all-clear-1': [['135B',146,140.5]],        // but
  'far-from-home-1': [['125P',140,129.5]],    // repaired
  'plates-1': [['56P',70,58.5]],              // plates
  'theories-0': [['166P',182,174]],            // plates
  'theories-1': [ // somebody, power, planet, plugged
    ['33B',36,33.5],['130P',145,135],['191P',206,197.5],['357P',376,366],
  ],
  'theories-2': [['166P',177,168.5],['288B',292,289.5]], // primes, somebody
  'two-cameras-0': [['96P',110,103.5],['143B',153,148.5]], // probe
  'two-cameras-1': [['231P',243,236],['557P',572,565]], // plate, plate
  'two-cameras-2': [['18P',30,22.5],['226P',238,232],['265P',280,272.5]], // plate, up, plate
  'two-cameras-3': [['97P',117,102]],          // power
  'buoy-away-0': [['254B',270,263.5]],        // brand-new
  // “Probe away”: the aligner includes the entire tail of the B in
  // the closure, even beyond the point where the sound has died away.
  'buoy-away-1': [['6P',20,7],['56B',90,60.5,70]],
  'past-the-rings-1': [['80P',99,89],['131B',142,137.5]], // probe
};

// The aligner labels quiet intakes SIL. The hiss sometimes peaks well
// before the usual preparation for the next word. Match both ends of
// that pause, then follow the rise of the breath on the recording.
// [pause start, pause end, intake start, peak] in centiseconds, then lip gap.
const recordedIntakes = {
  'preface-5': [[275,321,280,290,.09]],            // Earth
  'charter-0': [[61,95,69,78,.08],[163,226,179,196,.09]], // Captain, Mara
  'air-loss-0': [[159,204,168,181,.10]],           // breaker
  'air-loss-2': [[52,113,73,85,.14],[237,288,247,260,.12]], // No, yesterday
  'kite-0': [[148,215,166,182,.10]],               // breaker
  'your-watch-1': [[188,236,203,217,.08]],         // together
  'still-turning-0': [[134,188,150,162,.06]],      // off
  'plates-1': [[304,333,305,312,.075],[412,448,414,421,.09]], // them, identical
};

function gestures(track, clip) {
  const bursts = stopBursts[clip];
  const lead = Object.hasOwn(openingPerformances,clip) ? filmLead : {};
  const phones = track.split(' ').map(key => ({
    key, at: parseInt(key, 10), sound: key.replace(/^\d+/, ''),
  }));
  const keys = [];
  for (let i = 0; i < phones.length; i++) {
    const { at, sound } = phones[i];
    const end = phones[i+1]?.at ?? (silent(sound) ? Infinity : at+12);
    if (end <= at) continue;
    // Some alignments split one breath across adjacent silence markers.
    if (sound === 'SIL' && keys.at(-1)?.sound === 'SIL') {
      keys.at(-1).end = end;
      continue;
    }
    // The released air has the same opening as a soft H. Keep the original
    // phone and word timing for stress, pauses and the rest of the acting.
    const burst = bursts?.find(([cue,to]) => cue === phones[i].key && to === end);
    if (burst) {
      const [,,releaseAt,quietAt=end] = burst;
      keys.push({ at, end:releaseAt, phoneEnd:end, sound, manner:'seal', shape:targets.get(sound), releaseAt });
      keys.push({ at:releaseAt, end:quietAt, shape:targets.get('HH') });
      if (quietAt < end) keys.push({ at:quietAt, end, manner:'silence', shape:targets.get('SP') });
      continue;
    }
    const tail = release[sound];
    const split = tail && end-at > 8 ? Math.round(at+.6*(end-at)) : end;
    keys.push({ at, end:split, phoneEnd:end, sound, manner:mannerOf.get(sound), vowel:/^[AEIOU]/.test(sound), shape:targets.get(sound) ?? targets.get('AH') });
    if (split < end) keys.push({ at:split, end, shape:targets.get(tail) });
  }
  // Prepare a seal over a longer interval after a sustained vowel.
  // When stops come in quick succession, reserve part of the interval
  // for the previous release even if several phones fall in between.
  let previousEnd = -Infinity;
  for (const [i,key] of keys.entries()) {
    if (!bilabial(key.sound)) continue;
    // An unstressed vowel may only last 50 ms. Beginning a full
    // 125 ms closure there would erase the vowel and the end of
    // the preceding word. Leave the onsets of held vowels alone.
    const prev = keys[i-1];
    // Before a pause the lips can gather a little earlier. Inside
    // a phrase leave the short vowel room to open.
    const minimum = silent(keys[i+1]?.sound) ? 8 : 5;
    const approach = prev && !airless(prev.sound)
      ? Math.max(minimum,.75*(key.at-prev.at)) : 12.5;
    key.attack = Math.max(4,Math.min(12.5,approach,.55*(key.at-previousEnd)));
    key.meet = prev && !airless(prev.sound) ? 4 : 1;
    previousEnd = key.end;
  }
  // Two seals can swallow a short vowel or hiss between words.
  // Share its duration between release and preparation for the next stop.
  for (let i=1; i<keys.length-1; i++) {
    const { at, end, sound } = keys[i];
    if (!bilabial(keys[i-1].sound) || !bilabial(keys[i+1].sound) ||
        airless(sound) || end-at >= 14) continue;
    const ramp = Math.max(3,(end-at)/2);
    keys[i-1].release = keys[i+1].attack = ramp;
  }
  for (const [i,key] of keys.entries()) {
    if (bilabial(key.sound)) key.releaseAt ??= releaseStart(key,keys[i+1]?.sound,lead[key.sound]);
  }
  for (const [at,end,begin,peak,gap] of recordedIntakes[clip] ?? []) {
    const pause = keys.find(key => key.sound === 'SIL' && key.at === at && key.end === end);
    if (pause) pause.intake = t => gap*ease((t-begin)/(peak-begin))*ease((end-t)/(end-peak));
  }
  return keys;
}

function keysFor(clip) {
  if (!cache.has(clip)) {
    // A new reading has its own breath breaks. Manually indexed bursts
    // and vowel accents only belong to the recording they came from.
    const reading = Array.isArray(clip);
    const take = reading ? clip : performances[clip] ?? openingPerformances[clip];
    cache.set(clip, take ? gestures(take[0],reading ? undefined : clip) : []);
  }
  return cache.get(clip);
}

export function speechPauses(clip, start, end) {
  return keysFor(clip).filter(key => key.sound === 'SIL' && start+key.at/100 < end)
    .map(key => ({ from:start+key.at/100, to:Math.min(end,start+key.end/100), last:key.end === Infinity }));
}

/** The short pauses inside the phrases, as [from,to]. The word after one begins at its end. */
export function shortPauses(clip, start, end) {
  return keysFor(clip).filter(key => key.sound === 'SP' && start+key.at/100 < end)
    .map(key => [start+key.at/100,start+key.end/100]);
}

// The sounds of each phrase. A shorter silence belongs to a stop
// consonant or to the seam between two words.
const phraseBreak = 14; // centiseconds
function spokenPhrases(clip) {
  const phrases = [[]];
  for (const key of keysFor(clip)) {
    if (key.sound !== 'SIL') phrases.at(-1).push(key);
    else if (key.end-key.at >= phraseBreak) phrases.push([]);
  }
  return phrases.filter(keys => keys.length);
}

// The stretches {from,to} in which this line is spoken, on the host clock.
// `sealed` says that the lips close for the first sound. `seed` belongs to the
// recording: what is left to chance in it falls the same way whoever plays it.
// Without an alignment the whole line counts as one phrase.
export function spokenStretches(clip, start, end) {
  if (!keysFor(clip).length) return [{ from:start, to:end, sealed:false, seed:0 }];
  const seed = seedOf(Array.isArray(clip) ? clip[0] : clip);
  return spokenPhrases(clip).map((keys,i) => ({
    from:start+keys[0].at/100, to:Math.min(end,start+keys.at(-1).end/100),
    sealed:bilabial(keys[0].sound), seed:seed+2.9*i,
  })).filter(({ from, to }) => from < to);
}

/** The same stretches as [from,to]. */
export function speechPhrases(clip, start, end) {
  return spokenStretches(clip,start,end).map(({ from, to }) => [from,to]);
}

// How open and how full each vowel is. A reduced vowel carries no stress.
const fullness = {
  AA:1, AE:1, AO:.95, AW:1, AY:1, EH:.85, EY:.95, OW:.95, OY:1,
  IY:.8, UW:.75, ER:.7, UH:.55, IH:.5, AH:.42,
};
const stressSpacing = 75; // centiseconds
const prominence = ({ at, phoneEnd, sound }) =>
  fullness[sound]*Math.min(.26,(phoneEnd-at)/100)**.6;
const tickOf = ({ at, phoneEnd }) => at+.35*(phoneEnd-at);

// The vowels a listener hears as stressed in one phrase: the longest and
// fullest ones, far enough apart for the head to mark each of them.
function stressedVowels(keys) {
  const vowels = keys.filter(key => key.vowel)
    .map(key => ({ tick:tickOf(key), score:prominence(key) }))
    .sort((a,b) => b.score-a.score);
  const taken = [];
  for (const { tick, score } of vowels) {
    const size = score/vowels[0].score;
    if (size < .62) break;
    if (taken.every(other => Math.abs(other.tick-tick) >= stressSpacing)) taken.push({ tick, size });
  }
  return taken;
}

// Stressed words as {at,size}, in order, on the host clock. The strongest
// in each phrase has size 1. Which words the head marks, and how, belongs to
// the acting of a recording and is kept in emphasis.mjs with a `draw` and a
// `gesture`. New times of the sounds only move the marks along.
export function speechStresses(clip, start, end) {
  const kept = Array.isArray(clip) ? undefined : emphasis[clip];
  const marks = kept ? keptStresses(clip,kept[1]) : spokenPhrases(clip).flatMap(stressedVowels);
  return marks.map(({ tick, ...mark }) => ({ at:start+tick/100, ...mark }))
    .filter(({ at }) => at < end)
    .sort((a,b) => a.at-b.at);
}

function keptStresses(clip, kept) {
  const vowels = keysFor(clip).filter(key => key.vowel);
  return kept.split(' ').map(mark => {
    const [vowel,size,draw,gesture] = mark.split(':');
    return { tick:tickOf(vowels[vowel]), size:+size, ...draw ? { draw:+draw, gesture } : { accented:true } };
  });
}

// A short break between voiced sounds releases the lips toward a
// slightly open breathing posture. Reserve a full rest for longer gaps.
// Use the centre of the available silence for the reversal so the lips
// can anticipate the next sound even when the jaw is still settling.
function breathRelease(t, at, end) {
  if (!at || !Number.isFinite(end)) return 0;
  const span = end-at;
  const settle = ease((t-at+2)/Math.min(15,span/2+2));
  const prepare = ease((end-t+4)/Math.min(20,span/2+4));
  return settle*prepare*ease((span-8)/7)*(1-ease((span-24)/12));
}

// Coarticulation leads the audio by 25 ms. A bilabial consonant seals
// only the aperture. A genuine pause also relaxes the jaw and tongue.
function lips(keys, first, t, duration) {
  let weight = 0, jaw = 0, wide = 0, round = 0, dental = 0, tongue = 0, seal = 0, quiet = 0;
  let breath = 0, intake = 0, separation = 0, contact = 0, hiss = 0, ridge = 0, restJaw = 0;
  let prepared = 1, biteContact = 0, gather = 0, stretch = 0, raised = 0, pout = 0, hush = 0, called = 0;
  for (let i=first; i<keys.length; i++) {
    const { at, end, shape, manner, attack, meet, releaseAt, release, vowel }=keys[i];
    if (at > t+14 || at >= duration*100) break;
    if (end < t-13) continue;
    const [open, spread, pucker, bite, tip] = shape;
    // The corners anticipate a vowel and carry it through a consonant.
    // Weight intervals by their share of a 250 ms window. Both halves
    // of a diphthong then contribute to one continuous sweep.
    const corner = ease((t-at+14)/25)-ease((t-end+14)/25);
    gather += corner*pucker;
    stretch += corner*spread;
    const influence = ease((t-at+10)/12)*ease((end-t+8)/10);
    weight += influence;
    jaw += influence*open;
    wide += influence*spread;
    round += influence*pucker;
    dental += influence*bite;
    tongue += influence*tip;
    if (manner === 'bite') {
      // The lower lip tucks in before the air rushes past the incisors.
      biteContact = Math.max(biteContact, ease((t-at+5)/9)*ease((end-t+7)/10));
    } else if (manner === 'purse') {
      // W and UW are made with the lips. They draw together to a small ring,
      // however short the sound is and whatever vowel comes next to it.
      const strength = Math.min(1,(end-at+3)/9);
      pout = Math.max(pout,strength*ease((t-at+8)/12)*ease((end-t+7)/12));
    } else if (manner === 'lateral') {
      // The tip of the tongue is up behind the teeth. The jaw follows the vowel.
      const tip = ease((t-at+8)/10)*ease((end-t+6)/8);
      raised = Math.max(raised,tip);
      separation = Math.max(separation,.16*tip);
    } else if (manner === 'velar') {
      // The back of the tongue meets the palate, so the jaw cannot hang as low
      // as in the vowel after it.
      ridge += (1-ridge)*.5*ease((t-at+6)/8)*ease((end-t+4)/8);
    } else if (manner === 'hush') {
      // The teeth come together behind lips that are pushed forward.
      hush = Math.max(hush,ease((t-at+6)/8)*ease((end-t+6)/8));
    } else if (manner === 'ridge') {
      // The tongue reaches the ridge behind the incisors. A short N
      // between two vowels can be lost in the smoothed audio solve.
      // Group adjacent stops into a single gesture, with a soft release.
      const lead = Math.min(2,(end-at)*.25);
      const tip = ease((t-at+8)/10)*ease((end-t+6)/(6+lead));
      ridge += (1-ridge)*tip;
      raised = Math.max(raised,tip);
    } else if (manner === 'hiss') {
      // The incisors approach while air still passes between them.
      // Keep the lip edges apart and the tongue behind the teeth.
      hiss += (1-hiss)*ease((t-at+6)/8)*ease((end-t+6)/8);
    } else if (manner === 'dental') {
      // Only interdental consonants bring the tongue in front of the
      // incisors. Keep their brief contact distinct from a sustained L.
      contact = Math.max(contact,ease((t-at+6)/7)*ease((end-t+6)/7));
    } else if (manner === 'seal') {
      const opening = ease((t-releaseAt)/(release ?? 9.8));
      seal += (1-seal)*ease((t-at+attack)/(attack+meet))*(1-opening);
    } else if (vowel) {
      // The captured seal can start before the actual stop, particularly
      // on a quick IY. Restore a little clearance on the vowel itself.
      // The phonetic seal below still takes priority over that opening.
      separation = Math.max(separation,Math.min(.22,.8*open)*influence);
      // Whoever calls out reaches the vowel itself. The hurried ones of “the” and
      // “us” stay small, or the jaw would rattle.
      called = Math.max(called,open*ease((end-at-3)/5)*ease((t-at+10)/16)*ease((end-t+10)/16));
    }
    if (manner === 'silence' && at && end < Infinity) {
      // The lips part a little before the voice. The rest of the opening comes
      // with the voice, or the mouth would gape at nobody's sound.
      // In a very short pause they cannot set out before the last sound is over.
      const settle = ease((t-at)/Math.min(8,.6*(end-at))), lead = Math.min(10,.85*(end-at));
      prepared = Math.min(prepared,1-settle*(1-ease((t-end+lead)/17)));
    }
    if (manner === 'silence' && end-at > 8) {
      // A recording that starts in silence has no preceding vowel to
      // release. Within a phrase the heavier jaw settles more slowly.
      breath = Math.max(breath,breathRelease(t,at,end));
      if (keys[i].intake) intake = keys[i].intake(t-anticipation);
      const relax = ease((end-at-8)/14);
      const rest = (at ? ease((t-at+1)/13) : 1)*ease((end-t+7)/20);
      quiet = Math.max(quiet, rest*relax);
      const settle = (at ? ease((t-at+4)/18) : 1)*ease((end-t+7)/21);
      restJaw = Math.max(restJaw,settle*relax);
    }
  }
  const scale = 1/Math.max(.5,weight);
  return { breath, intake, jaw:jaw*scale, wide:wide*scale, round:round*scale, dental:dental*scale, tongue:tongue*scale,
    seal, quiet, restJaw, separation, prepared, contact, hiss, hush, ridge, raised, biteContact, called, pout:pout*(1-quiet),
    gather:gather*(1-quiet), spread:stretch*(1-quiet) };
}

// In a close-up the chin has mass. It follows a broad arc across a syllable,
// trailing the lips by about one frame. Do not pull the chin all the way
// up to close the lips between two open vowels.
function chin(keys, first, t) {
  let sum = 0, weight = 0, contact = 0, closure = 0;
  for (let i=first; i<keys.length; i++) {
    const { at, end, shape, manner }=keys[i];
    if (at > t+17) break;
    if (end < t-16) continue;
    const influence = ease((t-at+17)/20)*ease((end-t+16)/20);
    sum += influence*shape[0];
    if (manner === 'ridge') contact += influence;
    if (manner === 'seal') closure += (1-closure)*influence;
    weight += influence;
  }
  return { gap:sum/Math.max(.5,weight), support:contact/Math.max(1,weight), closure };
}

// Some solves put the vowel's entire jaw drop inside a preceding P.
// Ease into the clearance available under the closing lips. Scale all
// axes together on the slower chin window, so the weight of the jaw
// carries through the rapid lip contact and follows the next vowel.
function constrainJaw(mouth, gap, closure) {
  if (!closure) return;
  const clearance = .21+.75*gap;
  const scale = 1/Math.sqrt(1+closure*(mouth.mandible/clearance)**2);
  mouth.mandible *= scale;
  mouth.lateral *= scale;
  mouth.forward *= scale;
}

// An audio solve can begin in mid-blink or suggest several closures
// in a single glance. Keep the strongest complete beat in each cluster.
const closures = new WeakMap();
export function recordedBlinks(track) {
  if (!track?.channels.eyeBlink) return [];
  if (closures.has(track)) return closures.get(track);
  const lids = track.channels.eyeBlink;
  const peaks = [];
  for (let i = 1; i < lids.length-1; i++) {
    const at = i/track.fps;
    if (at < .13 || at > track.duration-.18 || lids[i] < .68 ||
        lids[i] <= lids[i-1] || lids[i] < lids[i+1]) continue;
    const last = peaks.at(-1);
    if (last === undefined || (i-last)/track.fps > 1.15) peaks.push(i);
    else if (lids[i] > lids[last]) peaks[peaks.length-1] = i;
  }
  // Preserve the pace of each recorded blink. A lid still down three
  // frames after contact opens more slowly than a quick glance.
  const blinks = peaks.map(i => ({
    at:i/track.fps, closing:.07+.038*lids[i-2], opening:.13+.084*lids[i+3],
  }));
  closures.set(track,blinks);
  return blinks;
}

// Only the local phones can affect this sample. Search by end so a held
// vowel or a long silence also survives a seek into the middle of it.
function firstGesture(keys, earliest) {
  let low=0, high=keys.length;
  while (low<high) {
    const mid=(low+high)>>>1;
    if (keys[mid].end<earliest) low=mid+1;
    else high=mid;
  }
  return low;
}

// How far a full effort opens the lips and the jaw for a vowel, as a multiple of
// the opening that the sound has in calm speech.
const loudVowel = 1.75, loudJaw = 1.25;

// `effort` is how hard somebody speaks, 0 as recorded to 1 for a loud, urgent
// call. The audio solve hears loudness only as a tense voice and keeps the jaw
// up. People open their vowels further then, and their consonants stay as narrow.
export function articulation(clip, seconds, energy = .8, solved = null, duration = Infinity, effort = 0) {
  const keys = keysFor(clip);
  const t = seconds*100 + anticipation;
  const first = firstGesture(keys,t-3-16);
  const { jaw, wide, round, dental, tongue, seal, quiet, restJaw, breath, intake, separation, prepared,
    contact, hiss, hush, ridge, raised, biteContact, called, pout, gather, spread } = lips(keys,first,t,duration);
  const { gap:mandible, support, closure } = chin(keys,first,t-3);
  const gap = jaw*.69+mandible*.31;
  // Without captured lip motion, let the corners lead the vowel. The
  // lips gather over a longer interval than the jaw takes to open.
  const rounding = solved?.round == null ? round+.25*(1-seal)*(gather-round) : round;
  const mouth = {
    jaw:gap*(.74+.26*energy), mandible:mandible*.85,
    wide:wide*.8, round:rounding*.84, dental, tongue,
    pucker:rounding*(1-gap), funnel:rounding*gap, dimple:.28*wide, compression:seal,
    raise:gap*(.08+.42*dental+.29*wide), depress:.18*gap,
    forward:.26*rounding-.08*wide, lateral:.045*(mandible-jaw),
  };
  // A solved line keeps its own expression. Preserve the phonetic details
  // that an audio solve can miss, particularly contact with the incisors.
  for (const key in mouth) {
    if (solved?.[key] != null) {
      // The captured jaw is a single rigid transform. Mixing the
      // phonetic gap into one axis also changes the path of the chin.
      if (key === 'mandible' || key === 'forward' || key === 'lateral') mouth[key] = solved[key];
      else if (key === 'tongue') mouth[key] = Math.max(.83*tongue, solved.tongue);
      // A full solve provides both the gap and the lip shape. Keep a
      // little phonetic anticipation in it. A jaw-only take drives just
      // the recorded channels, leaving local vowel shapes intact.
      else if (solved.round != null) mouth[key] += .78*(solved[key]-mouth[key]);
      else mouth[key] = solved[key];
    }
    mouth[key] *= 1-(key === 'mandible' ? restJaw : quiet);
  }
  // The solve often holds a smile through an entire phrase. Fit the
  // vowel to the phonemes while keeping the speaker's own jaw rhythm.
  mouth.round += .65*gather*(1-mouth.round)-.62*spread*mouth.round;
  mouth.pucker += .53*gather*(1-mouth.pucker)-.52*spread*mouth.pucker;
  mouth.wide += .51*spread*(1-mouth.wide)-.86*gather*mouth.wide;
  // Keep a quiet vowel visible when the solve compresses both lips.
  // Round vowels open at the centre while the corners draw together.
  const vowel = ease((jaw-.19)/.21);
  const target = (1-quiet)*(jaw+.06*gather);
  mouth.jaw += (.54*gather+.38*vowel)*Math.max(0,target-mouth.jaw);
  // Narrow vowels stay as they are.
  const call = effort*(1-quiet)*ease((called-.2)/.2);
  mouth.jaw += call*Math.max(0,Math.min(1,loudVowel*called)-mouth.jaw);
  // The lips draw back from the teeth, the lower one more than the upper one.
  mouth.depress += .6*call*Math.max(0,called-mouth.depress);
  mouth.raise += .3*call*Math.max(0,called-mouth.raise);
  mouth.mandible += call*Math.max(0,loudJaw*called-mouth.mandible);
  // Release the rounded lip as the lower edge tucks under the teeth.
  // The upper edge lifts independently of the jaw on F and V.
  mouth.round *= 1-.38*biteContact;
  mouth.pucker *= 1-.38*biteContact;
  mouth.raise += .28*biteContact*(1-quiet-mouth.raise);
  mouth.jaw += .78*biteContact*(.275*(1-quiet)-mouth.jaw);
  mouth.dental += .82*biteContact*(1-quiet-mouth.dental);
  // Narrow an over-open vowel without forcing a breath or a lip seal
  // open. The jaw bone carries through the contact at its own pace.
  mouth.jaw -= .62*ridge*Math.max(0,mouth.jaw-.18);
  mouth.tongue = Math.max(mouth.tongue,.61*raised*(1-quiet));
  // Retain clearance behind the incisors for the tongue at an alveolar
  // contact. Anticipate it over the weight-bearing chin's longer window.
  if (solved?.mandible != null) {
    mouth.mandible += support*(1-restJaw)*.086*(1-mouth.mandible)**4;
    constrainJaw(mouth,mandible,closure);
  }
  mouth.jaw += .65*hiss*(.155*(1-quiet)-mouth.jaw);
  if (solved?.mandible == null) mouth.mandible += .14*hiss*(.10*(1-restJaw)-mouth.mandible);
  mouth.jaw += .6*hush*(.18*(1-quiet)-mouth.jaw);
  mouth.wide += .44*hiss*(.48*(1-quiet)-mouth.wide);
  mouth.dental = Math.max(mouth.dental,.43*hiss*(1-quiet));
  // The ring of a W or UW is as small as the lips can make it.
  mouth.round += pout*Math.max(0,.75-mouth.round);
  mouth.pucker += pout*Math.max(0,.72-mouth.pucker);
  mouth.wide *= 1-.85*pout;
  mouth.jaw += .8*pout*Math.min(0,.15-mouth.jaw);
  // TH briefly parts the lips around the tongue. At M, P and B the
  // corners stop pulling sideways before the middle makes contact.
  mouth.jaw += .75*contact*Math.max(0,.40*(1-quiet)-mouth.jaw);
  mouth.wide *= 1-.42*seal;
  mouth.compression = Math.max(mouth.compression,seal);
  mouth.jaw += breath*(.04-mouth.jaw);
  mouth.jaw = Math.max(mouth.jaw,separation*(1-quiet))*(1-seal);
  mouth.jaw -= (1-prepared)*Math.max(0,mouth.jaw-partedForVoice);
  mouth.depress -= (1-prepared)*Math.max(0,mouth.depress-partedForVoice);
  mouth.dental *= 1-seal;
  mouth.tongue = Math.max(Math.min(.67,mouth.tongue),contact*(1-quiet))*(1-seal);
  if (intake) {
    mouth.jaw = Math.hypot(mouth.jaw,intake);
    mouth.mandible = Math.hypot(mouth.mandible,intake/2);
  }
  return mouth;
}
