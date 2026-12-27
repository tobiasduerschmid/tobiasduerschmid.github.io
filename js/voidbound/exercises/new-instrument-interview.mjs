// A New Instrument Before Dawn's crew interview: Sophia, Mara and the captain, each speaking from their own post.
// Sophia knows the science and wants her report untouched, not how the analysis is built; Mara knows both cameras'
// raw formats and that the optical camera is wearing out, and judges no design; the captain knows that every change
// is a risk, not what a module is. Nobody says which design is better or what adding the stream would edit.
//
// Every line is new and shown as text until it is recorded with the story script: each person and turn is
// `unrecorded: true` (docs/stargazer-exercises-script.md, turns T2.1 to T2.5).
import { engineer, captain } from '../voyage.mjs';

const sophia = { name: 'Sophia Ko', role: 'Astrophysicist', portrait: 'sophia' };

const person = (who, intro, turns) => ({
  id: who.portrait, name: who.name, role: who.role, cast: 'flight-crew', voice: 'text-only', intro,
  turns: turns.map(turn => ({ ...turn, unrecorded: true })),
});

// Turn ids are the facts the student's ledger names, so they never meet a recorded clip of the same name.
export const stakeholders = Object.freeze([
  person(sophia, 'I’ve watched this star for half my life, and now I can finally measure it up close.', [
    {
      id: 'heat-question', kind: 'Open', label: 'What do you want to find out?',
      evidence: 'When the plates close, they dim the star. If they soak up that light, they should warm up, and a heat camera would see it.',
      reply: 'When the plates close, they dim the star. If they soak up that light, they should warm up, and a heat camera would see it. ' +
        'I want the answer before the star starts its next count at dawn.',
    },
    {
      id: 'replay-same', kind: 'Probe', requires: ['heat-question'], label: 'What must stay the same?',
      evidence: 'With the heat camera added, last night’s replay must give exactly the same report, line for line.',
      reply: 'My optical report is our record of every dim since the jump. With the heat camera added, last night’s replay must give exactly the same report, line for line.',
    },
  ]),
  person(engineer, 'The survey probe has a heat camera next to the optical one, and I can switch it on tonight.', [
    {
      id: 'heat-connect', kind: 'Open', label: 'How does the heat camera connect?',
      evidence: 'It speaks its own raw format, nothing like the optical camera’s. Something in the analysis has to turn that into readings it understands.',
      reply: 'It speaks its own raw format, nothing like the optical camera’s. Something in the analysis has to turn that into readings it understands.',
    },
    {
      id: 'optical-wear', kind: 'Probe', requires: ['heat-connect'], label: 'Will anything else change soon?',
      reply: 'The optical camera is wearing out. I’ll swap it for a new model once we’re closer, so whatever we build tonight gets changed again.',
    },
  ]),
  person(captain, 'Sophia wants her camera, and I want tonight to go quietly.', [
    {
      id: 'fewer-parts', kind: 'Open', label: 'What matters to you here?',
      evidence: 'The fewer finished parts we touch, the fewer ways tonight can go wrong.',
      reply: 'Every change Kite makes to the analysis is a change I have to trust. The fewer finished parts we touch, the fewer ways tonight can go wrong.',
    },
  ]),
].map(Object.freeze));

/** The quotes each card part rests on, by person; the card needs `card.quotesNeeded` of them. */
const goalQuotes = { sophia: [['heat-question'], ['replay-same']], engineer: [['heat-connect']], captain: [['fewer-parts']] };

/**
 * A New Instrument's interview, in the shape of the crew's scenarios. The crew's scenario for its mission is The
 * Signal's, whose people and questions this exercise does not use, so only its id is kept.
 */
export function newInstrumentScenario(crewScenario) {
  return {
    id: crewScenario?.id ?? 'voidbound-1',
    title: 'A New Instrument Before Dawn',
    brief: 'Add the heat camera to the analysis',
    stakeholders: structuredClone(stakeholders),
    goals: stakeholders.map(item => ({
      id: item.id, label: item.name, requires: goalQuotes[item.id], feedback: 'Pin a constraint from ' + item.name + '.',
    })),
  };
}
