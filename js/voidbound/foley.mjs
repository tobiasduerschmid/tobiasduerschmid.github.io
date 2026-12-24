import { coreAwake } from './core-light.mjs';
import { dims } from './count.mjs';
import { collapseStart, fieldOff, hullStrike, jumpStart } from './flight-clock.mjs';
import { timing } from './edit.mjs';
import { prologue } from './narrative.mjs';
import { ringRuns } from './jump-drive.mjs';
import { openingAudio } from './opening-cues.mjs';
import { music, soundDelay } from './mixer.mjs';
import { retryTwice } from './patient-loading.mjs';
import { playerFor } from './players.mjs';

// The film and the game share a single stereo stem. Keep the edit in integer
// milliseconds, including the handles on both sides of the recorded dialogue.
function cueSheet() {
  let cursor = 0;
  const cues = {};
  for (const { id } of prologue) {
    const { lead, tail } = timing(id);
    const { duration, starts } = openingAudio[id];
    cues[id] = {
      start: cursor / 1000,
      lines: starts.map(at => (cursor + lead) / 1000 + at),
    };
    cursor += lead + Math.round(duration * 1000) + tail;
  }
  return cues;
}

export const foleyCues = cueSheet();
// The last effect is the core coming on. It has died away when the agent speaks.
export const stemEnd = foleyCues.kite.lines.at(-1);
// The score opens the film and runs on the same clock as the stem.
export function scorePosition(id, elapsed = 0) {
  const cue = foleyCues[id];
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

// Written by scripts/render_voidbound_foley.py. A new stem has a new address, so
// that no browser plays an old one to a new picture.
const stemRevision = '?mix=a8952d49adba59ba';

let stem;
let attempt;
// When to ask again after the browser refused to play the effects.
let refusedUntil = 0;
const refusal = 2000;

// Use elapsed shot time including the lead, before the camera speed ramp.
// Never let an unavailable effects channel block dialogue or advance a shot.
export function syncFoley(id, seconds, playing) {
  if (performance.now() < refusedUntil) return;
  const cue = foleyCues[id];
  // The picture shows what the ear hears. The stem has to be ahead of that.
  const position = cue?.start + seconds + soundDelay();
  if (!playing || !Number.isFinite(position) || position >= stemEnd) {
    if (attempt) stem.pause();
    attempt = undefined;
    return;
  }
  if (!stem) {
    stem = playerFor(new URL('../../assets/voidbound/foley.mp3' + stemRevision, import.meta.url).href);
    music.connect(stem);
    retryTwice(stem, () => !!attempt);
  }
  if (stem.error) return;
  // Something outside the page has paused the effects alone.
  if (stem.paused) attempt = undefined;
  if (!attempt || (!stem.seeking && Math.abs(stem.currentTime - position) > .12)) {
    stem.currentTime = Math.max(0, position);
  }
  if (attempt) return;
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
