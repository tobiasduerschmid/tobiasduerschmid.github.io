import { coreAwake } from './core-light.mjs';
import { dims } from './count.mjs';
import { collapseStart, fieldOff, hullStrike, jumpStart } from './flight-clock.mjs';
import { cueSheet, timing } from './edit.mjs';
import { clipCues, clipEnd } from './clip-clock.mjs';
import { prologue } from './narrative.mjs';
import { ringRuns } from './jump-drive.mjs';
import { railCut } from './rail-cut.mjs';
import { openingAudio } from './opening-cues.mjs';
import { music, soundDelay } from './mixer.mjs';
import { retryTwice } from './patient-loading.mjs';
import { playerFor } from './players.mjs';

// The opening has a single stereo stem, and the clip after the first exercise has its own.
export const foleyCues = cueSheet(prologue);
// The last effect is the core coming on. It has died away when the agent speaks.
export const stemEnd = foleyCues.kite.lines.at(-1);

// The score opens the film and runs on the same clock as the stem, in the opening as in
// the clip. See scripts/cut_voidbound_clip_music.py.
export function scorePosition(id, elapsed = 0) {
  const cue = foleyCues[id] ?? clipCues[id];
  return cue ? cue.start + elapsed : -1;
}
// Times relative to the incoming speech. These events also supply the
// accessible transcript, including the beats where nobody speaks.
export const soundCaptions = {
  distress: [[openingAudio.distress.starts[1]-.94,openingAudio.distress.starts[1]+.2,'Radio crackles']],
  crossing: [
    // Under the captain's order, so it stands beside his words.
    [openingAudio.crossing.starts[1],ringRuns[1].locked,'Drive rings close and lock'],
    [jumpStart,jumpStart+3.62,'Jump drive surges'],
    // The score has the rest of the flight to itself. See scoreScene in score.mjs.
    [jumpStart+3.62,openingAudio.crossing.starts[3],'Music swells'],
    [collapseStart,fieldOff,'Drive cuts out'],
    [hullStrike,openingAudio.crossing.starts[4]+.2,'Impact'],
    // The first plate gives way just before the recording ends.
    [openingAudio.crossing.duration-.17,openingAudio.crossing.duration+1.35,'Hull groans, music fades'],
  ],
  // The fans wind down in the shot's opening silence, before Mara calls.
  charter: [[.12 - timing('charter').lead/1000,-.05,'Fans wind down']],
  // Mara says that she brings it online, and it comes on within her sentence.
  kite: [[openingAudio.kite.starts[1],coreAwake,'Core powers up']],
  // Too short to be read before Mara speaks, so it stands beside her words.
  'air-loss': [[-timing('air-loss').lead/1000,openingAudio['air-loss'].starts[0]+.2,'Sparks crackle']],
  // The clip after the first exercise.
  'still-turning': [
    [-timing('still-turning').lead/1000,railCut,'Fans hum'],
    [railCut,openingAudio['still-turning'].starts[0]+.3,'Breaker clunks, fans falter and run on'],
  ],
  'cabins-open': [[openingAudio['cabins-open'].starts[1]-3.5,openingAudio['cabins-open'].starts[1]-.3,'Cabin seals open, one after another']],
  'far-from-home': [[-timing('far-from-home').lead/1000,.12,'Empty radio static']],
  'buoy-away': [
    [-timing('buoy-away').lead/1000,.7,'Lid closes and locks'],
    [openingAudio['buoy-away'].starts[1]-.85,openingAudio['buoy-away'].starts[1]+.1,'Arm swings out'],
    [openingAudio['buoy-away'].duration+1.2,openingAudio['buoy-away'].duration+4.4,'Engines light, music swells'],
  ],
  'past-the-rings': [[openingAudio['past-the-rings'].starts[1]-1.1,openingAudio['past-the-rings'].starts[1]+.2,'Static, with a slow pulse in it']],
  'before-dawn': [[openingAudio['before-dawn'].duration+.2,openingAudio['before-dawn'].duration+2.4,'One deep note']],
};

const times = ['once', 'twice', 'three times', 'four times', 'five times', 'six times',
  'seven times', 'eight times', 'nine times', 'ten times', 'eleven times'];

// One caption per counted group, for viewers who cannot hear the pulse
// on each dim. It lasts until the next group or the next spoken line,
// even when that line begins with a breath before the last dim ends.
function groupCaptions(id, subject) {
  const shot = prologue.find(scene => scene.id === id);
  const { starts, duration } = openingAudio[id];
  const all = dims(shot);
  const groups = [];
  for (const size of shot.count) {
    const group = all.slice(groups.flat().length, groups.flat().length + size);
    if (group.length) groups.push(group);
  }
  return groups.map((group, i) => {
    // The last group may run into the hold after the final word.
    const close = duration + timing(id).tail/1000;
    const end = Math.min(groups[i+1]?.[0] ?? close, starts.find(at => at > group[0]) ?? close);
    return [group[0], end, subject + ' dims ' + times[group.length-1]];
  });
}
export const countCaptions = {
  lost: groupCaptions('lost', 'Star'),
  'arrival-dark': groupCaptions('arrival-dark', 'Light'),
};

// Written by scripts/render_voidbound_foley.py and scripts/render_voidbound_clip_foley.py. A
// new stem has a new address, so that no browser plays an old one to a new picture.
const stemRevision = '?mix=a8952d49adba59ba';
const clipRevision = '?mix=08b83acb24c60134';
// The times that the two recordings of the clip were mixed to, as a fingerprint that the same
// scripts leave here. See scripts/voidbound-clip-times.mjs.
export const mixedFor = { effects:'8210315ed46c97d8', music:'6421f34e561b0bd8' };
const reels = [
  { file:'foley.mp3'+stemRevision, cues:foleyCues, end:stemEnd },
  { file:'clip-1-foley.mp3'+clipRevision, cues:clipCues, end:clipEnd },
];

let reel;
let stem;
let attempt;
// When to ask again after the browser refused to play the effects.
let refusedUntil = 0;
const refusal = 2000;

// Every jump of the effects is heard as a gap. So they run a little faster or slower until they
// are with the picture again. Only when it has leapt, they leap as well. All but SWAY in seconds.
// The music never does that, see score.mjs.
const leap = .3, astray = .08, together = .02, sway = .02;

/** Keeps the effects that STEM plays at this POSITION of the picture. */
export function keepPace(stem, position) {
  if (stem.seeking) return;
  const off = position-stem.currentTime;
  if (Math.abs(off) > leap) {
    stem.currentTime = Math.max(0, position);
    stem.playbackRate = 1;
  } else if (stem.playbackRate === 1 ? Math.abs(off) > astray : off*(stem.playbackRate-1) < together*sway) {
    stem.playbackRate = stem.playbackRate === 1 ? 1+sway*Math.sign(off) : 1;
  }
}

// Use elapsed shot time including the lead, before the camera speed ramp.
// Never let an unavailable effects channel block dialogue or advance a shot.
export function syncFoley(id, seconds, playing) {
  if (performance.now() < refusedUntil) return;
  const wanted = reels.find(({ cues }) => cues[id]) ?? reel;
  if (wanted !== reel) {
    stem?.pause();
    reel = wanted;
    stem = attempt = undefined;
  }
  // The picture shows what the ear hears. The stem has to be ahead of that.
  const position = reel?.cues[id]?.start + seconds + soundDelay();
  if (!playing || !Number.isFinite(position) || position >= reel.end) {
    if (attempt) stem.pause();
    attempt = undefined;
    return;
  }
  if (!stem) {
    stem = playerFor(new URL('../../assets/voidbound/' + reel.file, import.meta.url).href);
    music.connect(stem);
    // To keep the pitch the browser would cut the sound into pieces and overlap them, and one hears that.
    stem.preservesPitch = false;
    retryTwice(stem, () => !!attempt);
  }
  if (stem.error) return;
  // Something outside the page has paused the effects alone.
  if (stem.paused) attempt = undefined;
  if (attempt) return keepPace(stem, position);
  stem.currentTime = Math.max(0, position);
  stem.playbackRate = 1;
  const play = stem.play();
  attempt = play;
  play.catch(() => {
    // An intentional pause can reject an older play request. A refusal on
    // the current one makes seeking the stem on every caption tick futile.
    if (attempt !== play || stem.error) return;
    attempt = undefined;
    refusedUntil = performance.now()+refusal;
  });
}
