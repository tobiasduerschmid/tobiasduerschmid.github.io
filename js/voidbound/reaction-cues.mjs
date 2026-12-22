import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { dims, dimLength } from './count.mjs';
import { prologue } from './narrative.mjs';

// The trace and the handwritten counts share the pulses that drive the
// star, captions and sound. Never label a group while it is still forming.
const sky = prologue.find(shot => shot.id === 'lost');
const pulses = dims(sky);
export const traceStart = pulses[0] - .65;
export const traceEnd = pulses.at(-1) + dimLength + .31;
export function tracePosition(time) {
  return (time-traceStart)/(traceEnd-traceStart);
}

function observations() {
  let offset = 0;
  return sky.count.map(count => {
    const group = pulses.slice(offset,offset+count);
    offset += count;
    const end = group.at(-1)+dimLength;
    return { count, pulses:group, end, centre:tracePosition((group[0]+end)/2) };
  });
}
export const records = observations();
const finale = openingPerformances['lost-6'][1];
export const lastNumber = openingAudio.lost.starts[6] + finale.seven/100;
export const restart = openingAudio.lost.starts[6] + finale.two/100;

// Give the question time to land, then see the same headline above
// Sophia's desk. Her finding lands on the board during the next sentence.
const [, world, observation, ship] = openingAudio.shipyard.starts;
const words = openingPerformances['shipyard-1'][1];
const discovery = openingPerformances['shipyard-2'][1];
export const primes = openingPerformances['shipyard-0'][1].primes / 100;
export const question = world + words.asked / 100;
export const study = world + words.an / 100;
export const telescopes = observation + discovery.telescopes / 100;
export const finding = observation + discovery.large / 100;
export const boardEnd = ship - .425;
export const dissolve = .49;

const exposures = [
  { shot:'press', until:question },
  { shot:'question', until:study },
  { shot:'study', until:finding },
  { shot:'telescope', until:boardEnd },
];
export function reactionStill(story) {
  if (story != null) return exposures.find(exposure => story < exposure.until);
}
