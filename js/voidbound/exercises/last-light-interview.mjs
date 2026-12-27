// Last Light's crew interview: Mara and the captain with their recorded openings, and Malik and Sophia, who speak
// over the voice channel while the pods fly back. Every turn is new and shown as text until it is recorded with the
// story script (docs/stargazer-exercises-script.md, T4.1 to T4.6), so each is marked `unrecorded`.
//
// What each knows (the plan's story beats): the captain knows the people and that his daughter is in a pod, not the
// processor's numbers; Mara knows the tick budget and that docking needs an answer, and does not say who should get
// less; Malik knows what a sampled voice sounds like; Sophia knows what sampled charts lose and that silent loss would
// make every chart suspect, and does not volunteer to give hers up.
import { engineer, captain, pilot } from '../voyage.mjs';

const sophia = { name: 'Sophia Ko', role: 'Astrophysicist', portrait: 'sophia' };

// A crew member whose opening is new is marked `unrecorded` as a whole; Mara and the captain keep their recordings.
function speaker({ name, role, portrait }, intro, turns, { unrecorded = false } = {}) {
  return { id: portrait, name, role, cast: 'flight-crew', voice: 'text-only', intro, turns, ...(unrecorded && { unrecorded }) };
}

// A turn whose reply holds a quote the student can pin, with the words around it.
const turn = (id, label, reply, extra = {}) => ({ id, kind: 'Open', label, reply, unrecorded: true, ...extra });
const pinned = (quote, before = '', after = '') => ({ evidence: quote, reply: [before, quote, after].filter(Boolean).join(' ') });

/** The turn ids whose quotes back the four scenario cards, by card. */
export const CARD_QUOTES = Object.freeze({
  'crew-air': 'last-light-first', 'pod-air': 'last-light-docking', voice: 'last-light-voice', charts: 'last-light-charts',
});

// Malik's and Sophia's openings are new; Mara's and the captain's keep their recorded words.
export const NEW_INTROS = Object.freeze({
  pilot: 'I’m talking both pods in, twenty frames from here to the collar, and they need my voice.',
  sophia: 'Dad, can you hear me? We have the samples, and my charts are recording the whole way up.',
});

/**
 * Last Light's interview, built on the old Last Light's crew scenario (mission index 3) for Mara's and the captain's
 * recorded openings. A scenario of another mission is returned as it is.
 */
export function lastLightScenario(crewScenario3) {
  if (crewScenario3?.id !== 'voidbound-3') return crewScenario3;
  const intro = id => crewScenario3.stakeholders.find(person => person.id === id).intro;
  const stakeholders = [
    speaker(engineer, intro('engineer'), [
      turn('last-light-docking', 'What does docking need?', '', pinned(
        'Pod air at the collar has to act within four ticks of the report. Docking opens the hatch only when it knows pod air acted, and a message that might have arrived isn’t enough.')),
      turn('last-light-budget', 'How much time do we have?',
        'With rail B gone, one processor does everything. Crew air takes 2 ticks, pod air 2, the voice channel 3 and the charts 4. That’s eleven, and the probe slips out of sight in ten.',
        { kind: 'Probe', requires: ['last-light-docking'] }),
    ]),
    speaker(captain, intro('captain'), [
      turn('last-light-first', 'What comes first?', '', pinned('Crew air comes first, and nobody argues with that.',
        'Sixteen of us breathe the cabin air, and eight more are still in the pods.')),
      turn('last-light-less', 'Who gets less tonight?', 'Someone does. I’d rather we choose who than find out afterwards.',
        { kind: 'Probe', requires: ['last-light-first'] }),
    ]),
    speaker(pilot, NEW_INTROS.pilot, [
      turn('last-light-voice', 'What does the voice channel need?', '', pinned(
        'Sampled, it takes 1 tick and the words stay clear enough to steer by, and full takes 3.', 'The voice channel talks the teams in.')),
    ]),
    speaker(sophia, NEW_INTROS.sophia, [
      turn('last-light-charts', 'What do the charts need?', '', pinned(
        'If you sample them, tell me, because if positions vanish without a word, I can’t trust any of them.',
        'My charts map the way from the planet to the next star. Sampled they cost 2 ticks and lose fine detail, and in full they cost 4.')),
    ]),
  ];
  // One goal per card: the quote that backs it.
  const goals = Object.entries(CARD_QUOTES).map(([card, quote]) => {
    const person = stakeholders.find(item => item.turns.some(entry => entry.id === quote));
    return { id: card, label: person.name, requires: [[quote]], feedback: 'Pin a quote from ' + person.name + '.' };
  });
  return { ...crewScenario3, stakeholders, goals };
}
