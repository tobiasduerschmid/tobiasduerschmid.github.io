import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { readings } from './film-readings.mjs';
import { dims, dimLength } from './count.mjs';
import { prologue } from './narrative.mjs';
import { sceneTime, timing } from './edit.mjs';

// The trace and the handwritten counts share the pulses that drive the
// star, captions and sound. Never label a group while it is still forming.
function observe(id, pace) {
  const shot = prologue.find(candidate => candidate.id === id);
  const pulses = dims(shot);
  const start = pulses[0] - .65, end = pulses.at(-1) + dimLength + .31;
  // Every record is drawn at the pace of the first, whose length is 1.
  const speed = pace ?? 1 / (end-start);
  const position = time => (time-start) * speed;
  let offset = 0;
  const groups = shot.count.map(count => {
    const group = pulses.slice(offset,offset+count);
    offset += count;
    const ending = group.at(-1)+dimLength;
    return { count, pulses:group, end:ending, centre:position((group[0]+ending)/2) };
  });
  return { shot, start, end, speed, position, groups };
}
/** What Sophia notes down of the star, over Earth and again on the bridge. */
export const firstRecord = observe('lost');
export const secondRecord = observe('arrival-dark', firstRecord.speed);
export const { start: traceStart, end: traceEnd, position: tracePosition, groups: records } = firstRecord;

// Several shots play on the bridge, and the camera of each starts at another
// time before the voice. While a shot dissolves its camera runs on without
// the voice. Undefined in a shot without a count.
export function recordOf(scene, seconds, voiceTime) {
  if (voiceTime == null) return;
  return [firstRecord, secondRecord].find(({ shot }) => {
    if (shot.scene !== scene) return false;
    const opening = timing(shot.id);
    const late = seconds - sceneTime(shot.id, opening.lead/1000 + voiceTime);
    return late > -.1 && late < (opening.tail+3000)/1000;
  });
}
const finale = openingPerformances['lost-6'][1];
export const lastNumber = openingAudio.lost.starts[6] + finale.seven/100;
export const restart = openingAudio.lost.starts[6] + finale.two/100;

// Give the question time to land, then see the same headline above
// Sophia's desk. The camera flies into the telescope photograph while she
// tells what the telescopes found, and the star acts out her two verbs.
const [, world, observation, ship] = openingAudio.shipyard.starts;
const words = openingPerformances['shipyard-1'][1];
const discovery = openingPerformances['shipyard-2'][1];
export const primes = openingPerformances['shipyard-0'][1].primes / 100;
// The cut is hidden in the photograph. Pull back from the 36.88 s
// accent to the one at 38.68 s as Sophia says "primes".
const reveal = .02, pullBackLasts = 1.8;
export function pullBack(time) {
  const t = Math.min(1, Math.max(0, (time-reveal)/pullBackLasts));
  return t*t*t*(t*(6*t-15)+10);
}
export const pullBackCurve = `
float pullBack(float time) {
  float t=clamp((time-${reveal.toFixed(3)})/${pullBackLasts.toFixed(3)},0.,1.);
  return t*t*t*(t*(6.*t-15.)+10.);
}
`;
export const question = world + words.asked / 100;
// Turn from the headline on "counting" (43.48 s), then leave the
// photograph for the yard on the downbeat before "Curious" (53.07 s).
export const study = world + words.i / 100 - .47;
export const telescopes = observation + discovery.telescopes / 100;
// Keep the photo cut on the score, but let the star follow Sophia's verbs.
const said = word => observation + readings['shipyard-2'][1][word] / 100;
export const starCues = { something:said('something'), enormously:said('enormously'), large:said('large'),
  opens:said('opens'), closes:said('closes'), front:said('front'), of:said('of'), star:said('star') };
export const boardEnd = ship - .255;
export const dissolve = .49;

const exposures = [
  { shot:'press', until:question },
  { shot:'question', until:study },
  { shot:'study', until:telescopes },
  { shot:'telescope', until:boardEnd },
];
export function reactionStill(story) {
  if (story != null) return exposures.find(exposure => story < exposure.until);
}
