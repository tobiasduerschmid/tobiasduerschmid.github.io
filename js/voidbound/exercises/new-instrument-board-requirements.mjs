// Exercise 2 on one board, phase 2, Requirements: what the design is judged by (script "Requirements"). Two talks in
// any order (each ended once the student has asked something), Malik's word and Kite's idea once both are done, and
// three scenarios whose parts the student fills from cards. Pure: state and replies are derived from the student's acts alone.
//
// The acts (events), in order:
//   { kind: 'talk', who }               a talk opened: 'sophia' or 'mara'
//   { kind: 'ask', id }                 a question of the open talk
//   { kind: 'thanks' }                  the open talk closed
//   { kind: 'malik' }                   Malik's call taken, once both talks are done
//   { kind: 'malik-done' }              his call ended ("Thank you")
//   { kind: 'scenarios' }               the scenarios read on the deck, after Malik's call
//   { kind: 'card', scenario, part, card }  a card put into a part: scenario 'changing', or 'late-heat' for keeping up
//   { kind: 'show' }                    Show Sophia and Mara
import { SCENARIOS, SCENARIO_MEASURES, TALKS } from './new-instrument-board-script.mjs';
import { block, pagedAll, said, saidAll } from './new-instrument-board-lines.mjs';

/** Every part the student fills, as [scenario, part]. */
export const OPEN_PARTS = Object.freeze([
  ...Object.entries(SCENARIOS.changing.parts).filter(([, part]) => part.cards).map(([id]) => ['changing', id]),
  ...SCENARIOS.keeping.rows.flatMap(row => Object.entries(row.parts).filter(([, part]) => part.cards).map(([id]) => [row.id, id])),
]);
const partOf = (scenario, part) => (scenario === 'changing' ? SCENARIOS.changing.parts[part] : SCENARIOS.keeping.rows.find(row => row.id === scenario)?.parts[part]);

/** The phase's state after `events`. */
export function requirementsState(events) {
  let open = null, read = false, renamed = false, renamedAt = -1, shownMissing = 0, malik = false, malikDone = false, scenarios = false;
  const closed = new Set(), asked = new Set(), filled = {}, wrongCards = [];
  // A talk closed is opened again only for a question a measure still needs (pedagogy review, finding 4).
  let reopened = null;
  for (const [index, event] of events.entries()) {
    if (event.kind === 'talk' && !closed.has(event.who)) open = event.who;
    else if (event.kind === 'talk' && scenarios && neededAsks(asked, filled).some(ask => whoAsks(ask) === event.who)) { closed.delete(event.who); open = event.who; reopened = event.who; }
    else if (event.kind === 'ask' && open && TALKS[open].questions.some(q => q.ask === event.id)) asked.add(event.id);
    else if (event.kind === 'thanks' && open && TALKS[open].questions.some(q => asked.has(q.ask))) {
      // The formats are named once Mara's talk that answered the format question has ended, and stay named.
      if (open === 'mara' && asked.has('m-q-format') && !renamed) { renamed = true; renamedAt = index; }
      closed.add(open); open = null;
    }
    else if (event.kind === 'malik' && closed.size === 2) malik = true;
    else if (event.kind === 'malik-done' && malik) malikDone = true;
    else if (event.kind === 'scenarios' && malikDone) scenarios = true;
    else if (event.kind === 'card') {
      // A part whose answer was never heard takes no card: its cards would rest on a fact the student lacks.
      const part = partOf(event.scenario, event.part);
      if (part?.asks && !asked.has(part.asks)) continue;
      const card = part?.cards?.find(item => item.id === event.card);
      if (card?.ok) filled[`${event.scenario}/${event.part}`] = card.id;
      else if (card) wrongCards.push(card.id);
    } else if (event.kind === 'show') {
      if (OPEN_PARTS.every(([s, p]) => filled[`${s}/${p}`])) read = true; else shownMissing += 1;
    }
  }
  const talked = closed.has('sophia') && closed.has('mara');
  const missing = OPEN_PARTS.filter(([s, p]) => !filled[`${s}/${p}`]);
  // The stage's boxes take their letter once Kite has named the formats, at the act after the talk that named them
  // (play-through 5, item 16: renamed one press before he said why).
  const lettered = renamed && renamedAt < events.length - 1;
  return { renamed, lettered, open, closed, asked, talked, malik, malikDone, scenarios, filled, missing, read, done: read, wrongCards, reopened,
    needed: scenarios ? neededAsks(asked, filled) : [],
    changingFilled: OPEN_PARTS.filter(([s]) => s === 'changing').every(([s, p]) => filled[`${s}/${p}`]) };
}

/** Who of the crew is asked question `ask`. */
const whoAsks = ask => Object.keys(TALKS).find(who => TALKS[who].questions.some(q => q.ask === ask));
/**
 * The questions whose answers an empty part of the scenario being filled needs (`asks`: Changing it first, then
 * Keeping up) and the student has not asked yet, in the order of the talks' questions.
 */
function neededAsks(asked, filled) {
  const changingDone = OPEN_PARTS.filter(([s]) => s === 'changing').every(([s, p]) => filled[`${s}/${p}`]);
  const open = OPEN_PARTS.filter(([s, p]) => !filled[`${s}/${p}`] && (s === 'changing') !== changingDone);
  const wanted = new Set(open.map(([s, p]) => partOf(s, p).asks).filter(ask => ask && !asked.has(ask)));
  return Object.values(TALKS).flatMap(talk => talk.questions.map(q => q.ask)).filter(ask => wanted.has(ask));
}

/**
 * Kite's line that sends the student back for `needed`, by the name of who can answer (play-through 5, item 1); with
 * nothing needed in the first scenario, its task (`intro`: the scenarios were read, the first is still empty).
 */
function sendBack(needed, { intro = false } = {}) {
  if (!needed.length) return intro ? [said('sc-intro-2')] : [];
  if (needed.some(ask => whoAsks(ask) === 'sophia')) return [said('sc-p-ask')];
  const after = needed.includes('m-q-after'), time = needed.includes('m-q-time');
  return [said(after && time ? 'sc-c-ask' : after ? 'sc-c-ask-after' : 'sc-c-ask-time')];
}

/**
 * What Design's lines may lean on from Requirements: whether the formats were named, and whether Sophia's heat column
 * stands on the Facts page (asked for, or every fact shown to a student who skipped the phase).
 */
export function designWords(events) {
  const state = requirementsState(events);
  return { renamed: state.renamed, heardSee: !events.length || state.asked.has('s-q-see') };
}

/** The measures the design is judged by: the scenarios' own, the same for a student who skipped the phase. */
export const measuresOf = () => ({ ...SCENARIO_MEASURES });

const ACTS = Object.freeze({
  talk: who => ({ kind: 'talk', choices: who }),
  malik: { kind: 'call-malik', label: 'Take Malik’s call' },
  malikDone: { kind: 'malik-done', label: 'Thank you' },
  scenarios: { kind: 'look-table', label: 'Read the scenarios', event: { kind: 'scenarios' } },
  cards: { kind: 'cards' },
  show: { kind: 'show', label: 'Show Sophia and Mara' },
  next: { kind: 'next-phase', label: 'On to the design' },
});

/** What the student does next. */
function waiting(state) {
  if (state.open) {
    const questions = TALKS[state.open].questions;
    const left = questions.filter(q => !state.asked.has(q.ask)).map(q => q.ask);
    // A talk ends once the student has asked something: there is no "Thank you" for nothing.
    return { kind: 'ask', ask: left, thanks: questions.some(q => state.asked.has(q.ask)) || !left.length };
  }
  if (!state.talked) return ACTS.talk(['sophia', 'mara'].filter(who => !state.closed.has(who)));
  if (!state.malik) return ACTS.malik;
  if (!state.malikDone) return ACTS.malikDone;
  if (!state.scenarios) return ACTS.scenarios;
  // A part whose answer the student never asked for: the crew member is asked first, so no card is a guess.
  if (!state.read && state.needed.length) return ACTS.talk([...new Set(state.needed.map(whoAsks))]);
  if (!state.read && state.missing.length) return ACTS.cards;
  if (!state.read) return ACTS.show;
  return ACTS.next;
}

/** What is said when the phase opens. */
export const requirementsOpening = () => [block(saidAll(['r-open', 'r-open-2']), ACTS.talk(['sophia', 'mara']))];

/** The crew's and Kite's reply to the last of `events`, as blocks. */
export function requirementsLinesAfter(events) {
  if (!events.length) return requirementsOpening();
  const event = events.at(-1);
  const before = requirementsState(events.slice(0, -1));
  const state = requirementsState(events);
  return pagedAll(reply(event, before, state));
}

function reply(event, before, state) {
  const act = waiting(state);
  switch (event.kind) {
    case 'talk': {
      if (!state.open || state.open === before.open) return [];
      // Opened again for a measure: straight to the questions left.
      return [block(state.reopened === state.open && before.closed.has(state.open) ? [said(TALKS[state.open].again)] : saidAll(TALKS[state.open].opening), act)];
    }
    case 'ask': {
      if (!before.open || before.asked.has(event.id)) return [];
      const question = TALKS[before.open].questions.find(q => q.ask === event.id);
      return question ? [block(saidAll([question.ask, ...question.answer]), act)] : [];
    }
    case 'thanks': {
      if (!before.open || state.open) return [];
      // Once both talks are done, Malik calls; his word, Kite's idea and the card come one act at a time (review C1).
      // Mara has said the heat camera writes its own format: Kite names the formats, and the A filters take their letter.
      const rename = before.open === 'mara' && state.renamed && !before.renamed ? ['k-rename', 'k-rename-2'] : [];
      // A talk opened again for a measure closes without its goodbye: it was said. Kite names what is still missing.
      if (before.reopened === before.open) return [block([...saidAll(rename), ...sendBack(state.needed, { intro: !state.changingFilled })], act)];
      return [block(saidAll([...TALKS[before.open].closing, ...rename]), act)];
    }
    case 'malik': return state.malik && !before.malik ? [block(saidAll(['k-malik-0', 'k-malik-2']), act)] : [];
    case 'malik-done': return state.malikDone && !before.malikDone ? [block(saidAll(['k-idea']), act)] : [];
    case 'scenarios': return state.scenarios && !before.scenarios ? [block([said('sc-intro-1'), ...sendBack(state.needed, { intro: true })], act)] : [];
    case 'card': {
      const part = partOf(event.scenario, event.part);
      const card = part?.cards?.find(item => item.id === event.card);
      if (!card || !state.scenarios || before.filled[`${event.scenario}/${event.part}`] || (part.asks && !state.asked.has(part.asks))) return [];
      const lines = [said(card.line)];
      if (state.changingFilled && !before.changingFilled) lines.push(said('sc-p-parts'), ...sendBack(state.needed));
      return [block(lines, act)];
    }
    case 'show': {
      if (before.read || !state.malikDone) return [];
      if (!state.read) return [block([said('sc-read-missing', { count: state.missing.length })], act)];
      return [block(saidAll(['sc-read-ok', 'sc-read-ok-mara']), act)];
    }
    default: return [];
  }
}

/**
 * The scenarios' sentences as the bench shows them now: each part's words, or, while it is empty, what belongs there
 * and that it is still the student's to pick (play-through 3, item 6: "When [Source and stimulus], tonight" read as
 * broken text).
 */
export function scenarioSentences(state) {
  const words = (scenario, id, part) => (part.given ?? part.cards.find(card => card.id === state.filled[`${scenario}/${id}`])?.text ?? `(${part.name.toLowerCase()}: still to pick)`);
  const fillIn = (sentence, scenario, parts) => sentence.replace(/\{(\w+)\}/g, (_, id) => words(scenario, id, parts[id]));
  return {
    changing: fillIn(SCENARIOS.changing.sentence, 'changing', SCENARIOS.changing.parts),
    keeping: SCENARIOS.keeping.rows.map(row => fillIn(row.sentence, row.id, row.parts)),
  };
}
