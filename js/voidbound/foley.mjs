import { coreAwake } from './core-light.mjs';
import { dims } from './count.mjs';
import { collapseStart, fieldOff, hullStrike, jumpStart } from './flight-clock.mjs';
import { cueSheet, timing } from './edit.mjs';
import { prologue } from './narrative.mjs';
import { ringRuns } from './jump-drive.mjs';
import { railCut } from './rail-cut.mjs';
import { openingAudio } from './opening-cues.mjs';

// The opening has a single stereo stem.
export const foleyCues = cueSheet(prologue);
// The effects run to the end of the film.
export const stemEnd = foleyCues['your-watch'].start + (timing('your-watch').lead+timing('your-watch').tail)/1000 + openingAudio['your-watch'].duration;

// Times relative to the incoming speech. These events also supply the
// accessible transcript, including the beats where nobody speaks.
export const soundCaptions = {
  // Beside her first words.
  lost: [[openingAudio.lost.starts[0]-.3,openingAudio.lost.starts[0]+.2,'Wind, crickets']],
  shipyard: [
    [openingAudio.shipyard.starts[3]-.4,openingAudio.shipyard.starts[3]+.2,'Welding far away'],
    [openingAudio.shipyard.starts[4],openingAudio.shipyard.starts[4]+.2,'Dock arms let go, engines ignite'],
  ],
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
  'air-loss': [
    [-timing('air-loss').lead/1000,openingAudio['air-loss'].starts[0]+.2,'Sparks crackle'],
    [openingAudio['air-loss'].starts[3]-1.31,openingAudio['air-loss'].starts[3]+.2,'Heavy doors shut'],
  ],
  // The clip after the first exercise.
  'still-turning': [
    [-timing('still-turning').lead/1000,railCut,'Fans hum'],
    [railCut,openingAudio['still-turning'].starts[0]+.3,'Breaker clunks, fans falter and run on'],
  ],
  'cabins-open': [[openingAudio['cabins-open'].starts[1]-3.5,openingAudio['cabins-open'].starts[1]-.3,'Cabin seals open, one after another']],
  'far-from-home': [[-timing('far-from-home').lead/1000,.12,'Empty radio static']],
  theories: [[openingAudio.theories.starts[3]+7.8,openingAudio.theories.starts[4]-.1,'Deep thud, very far away']],
  'buoy-away': [
    [-timing('buoy-away').lead/1000,.7,'Lid closes and locks'],
    [openingAudio['buoy-away'].starts[1]-.85,openingAudio['buoy-away'].starts[1]+.1,'Arm swings out'],
    [openingAudio['buoy-away'].duration+.05,openingAudio['buoy-away'].duration+1.2,'Solar wings unfold'],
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

// The effects of the clip after the first exercise, which story-films.mjs plays. Written by scripts/render_voidbound_clip_foley.py. A new stem has a
// new address, so that no browser plays an old one to a new picture.
const clipRevision = '?mix=8653d4a07859d004';
export const clipEffects = 'clip-1-foley.mp3'+clipRevision;
// The times that the recordings of the films were put together for, as a fingerprint that the same scripts leave here. See scripts/voidbound-clip-times.mjs.
export const mixedFor = { effects:'14b9df3cc92dab16', music:'6421f34e561b0bd8', voices:'9c9d94e4335ff698', openingVoices:'a039783044c88f72', openingEffects:'1d3bd9d1ad1e5ddc', passages:'e2c12cb83d147af0' };
