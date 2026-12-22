/**
 * The crew interview of exercise 5, The Builders' Machine: what each crew member knows about the twelve probes from
 * their own post. Sophia knows the dim's timing can move, Malik the link, Mara the probes' clocks, the captain what a
 * shutter at the wrong moment costs. Nobody knows what the builders intended, and nobody says how the probes should be
 * commanded. Every line is new: it is on-screen text (`unrecorded: true`) until the story script is recorded.
 */
import { engineer, captain, pilot } from '../voyage.mjs';

// Sophia's portrait id is the one the opening and the bridge use for her.
const scientist = { name: 'Sophia Ko', role: 'Astrophysicist', portrait: 'hana' };

function speaker({ name, role, portrait }, intro, turns) {
  return {
    id: portrait, name, role, cast: 'flight-crew', voice: 'text-only', intro, unrecorded: true,
    turns: turns.map(turn => ({ ...turn, unrecorded: true })),
  };
}

const stakeholders = [
  speaker(scientist, 'We’ve worked out how one plate decides, and now I want to watch all of them do it.', [
    {
      id: 'bm-probes', kind: 'Open', label: 'What must the probes do?',
      evidence: 'When the next dim comes, all twelve shutters must open within twenty milliseconds of it, or the picture of the plates is smeared.',
      reply: 'Our twelve probes sit around the shell’s edge. When the next dim comes, all twelve shutters must open within twenty milliseconds of it, or the picture of the plates is smeared.',
    },
    {
      id: 'bm-change', kind: 'Probe', requires: ['bm-probes'], label: 'Can the time of the dim change?',
      evidence: 'Sometimes I learn at the last moment that the dim will come early. I’d want to move the time if I can.',
      reply: 'Sometimes I learn at the last moment that the dim will come early. I’d want to move the time if I can.',
    },
  ]),
  speaker(pilot, 'The probes are out at the edge, a long way from us.', [
    {
      id: 'bm-link', kind: 'Open', label: 'How do we reach the probes?',
      evidence: 'The link takes a tenth of a second each way. It drops whenever the shell’s edge passes between us and them, sometimes for all twelve, sometimes for one.',
      reply: 'The link takes a tenth of a second each way. It drops whenever the shell’s edge passes between us and them, ' +
        'sometimes for all twelve, sometimes for one. And a relay out there can hold a message for minutes before it passes it on.',
    },
  ]),
  speaker(engineer, 'I’ve spent the night on the probes’ clocks.', [
    {
      id: 'bm-clocks', kind: 'Open', label: 'How do the probes keep time?',
      evidence: 'Each probe has its own clock. I synced them an hour ago, and they agree within ten milliseconds.',
      reply: 'Each probe has its own clock. I synced them an hour ago, and they agree within ten milliseconds.',
    },
  ]),
  speaker(captain, 'I want that picture, but not at any price.', [
    {
      id: 'bm-worry', kind: 'Open', label: 'What worries you?',
      evidence: 'A shutter that opens at the wrong moment points its sensor into the full star. That’s worse than missing a dim, so when in doubt, a shutter stays closed.',
      reply: 'A shutter that opens at the wrong moment points its sensor into the full star. That’s worse than missing a dim, so when in doubt, a shutter stays closed.',
    },
  ]),
];

/**
 * The Builders' Machine's interview. The registry calls it with the crew scenario of the exercise's mission; this
 * exercise adds a mission the old missions never had, so it builds its own scenario and ignores the one it is given.
 */
export function buildersMachineScenario() {
  const people = structuredClone(stakeholders);
  return {
    id: 'voidbound-builders-machine', title: 'The Builders’ Machine', brief: 'Catch the next dim with all twelve probes',
    stakeholders: people,
    goals: people.map(person => ({
      id: person.id, label: person.name, requires: [person.turns.map(turn => turn.id)], feedback: 'Ask ' + person.name + '.',
    })),
  };
}
