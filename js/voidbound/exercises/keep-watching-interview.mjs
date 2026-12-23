/**
 * Keep Watching the Star's crew interview: Malik, who steers by the beam; Sophia, whose archive must hold every
 * reading; and Mara, who keeps the old archive drive running. Every line is new and on screen as text until the
 * story script is recorded (`unrecorded: true`), so the recordings test lists each one as silent.
 *
 * The student's ledger reads these turns through `keepWatchingScenario`; the facts each answer adds are in
 * keep-watching-ledger.mjs.
 */
import { engineer, pilot } from '../voyage.mjs';

const sophia = { name: 'Sophia Ko', role: 'Astrophysicist', portrait: 'sophia' };

function speaker({ name, role, portrait }, intro, turns) {
  return { id: portrait, name, role, cast: 'flight-crew', voice: 'text-only', intro, turns };
}

// Pin the exact words that establish a constraint, leaving the surrounding context in the transcript.
const evidence = (quote, context = '') => ({ evidence: quote, reply: context ? quote + ' ' + context : quote });
const turn = fields => ({ unrecorded: true, ...fields });

export const stakeholders = [
  speaker(pilot, 'The mirrors are throwing the light somewhere, and I want to see where it goes. Guidance steers the ship by that beam.', [
    turn({
      id: 'kw-light-need', kind: 'Open', label: 'What does guidance need from the light?',
      ...evidence('If the reading I steer by is older than a fifth of a second, or nothing new arrives for a fifth of a second, I’m flying blind.',
        'I steer by the newest reading, not by every old one.'),
    }),
    turn({
      id: 'kw-froze', kind: 'Probe', requires: ['kw-light-need'], label: 'Has guidance ever let you down?',
      reply: 'Yesterday the display froze for a couple of seconds, then jumped ahead. I thought the display was acting up.',
    }),
  ]),
  speaker(sophia, 'The collector takes twenty readings a second of that beam, and every one of them is evidence. I can’t afford gaps.', [
    turn({
      id: 'kw-every-reading', kind: 'Open', label: 'What does the archive need from the light?',
      ...evidence('I need every reading in the archive within five seconds of capture, none missing.',
        'It can arrive late. Later than that, my time stamps stop lining up.'),
    }),
  ]),
  speaker(engineer, 'The archive drive is old, and it shows.', [
    turn({
      id: 'kw-archive-stops', kind: 'Open', label: 'Does the archive ever stop?',
      ...evidence('The archive drive recalibrates now and then. It stops for about two seconds, then stores readings twice as fast as they come until it has caught up.'),
    }),
    turn({
      id: 'kw-memory', kind: 'Probe', requires: ['kw-archive-stops'], label: 'What can we spare on the ship’s computer?',
      ...evidence('Memory is tight. Any queue you add needs a size I can write on the plate.'),
    }),
  ]),
];

/** The quotes each crew member's card part rests on; one pinned quote is enough to start the card. */
const goals = [
  { id: 'pilot', label: 'Malik Wright', requires: [['kw-light-need']], feedback: 'Pin what Malik needs from the light.' },
  { id: 'sophia', label: 'Sophia Ko', requires: [['kw-every-reading']], feedback: 'Pin what Sophia needs from the light.' },
  { id: 'engineer', label: 'Mara Chawla', requires: [['kw-archive-stops']], feedback: 'Pin what Mara says about the archive drive.' },
];

/** Keep Watching the Star's interview, in the shape of the crew's scenario it replaces. */
export function keepWatchingScenario(crewScenario2) {
  return { ...crewScenario2, stakeholders: structuredClone(stakeholders), goals: structuredClone(goals) };
}
