/**
 * Dead Air's entry in the ship log: the design with its Architecture review, Kite's checks and the instrument's
 * sentences, which the log prints.
 */
import { deadAir } from './dead-air.mjs';
import { kitePatch, options, startingDesign } from './dead-air-design.mjs';
import { acceptedAirDesign } from './dead-air-board-consequence.mjs';
import { CONDITIONS, FAILURES, currentCriterion, debrief, finishedChoices } from './dead-air-board-phases.mjs';
import { measure } from '../measure.mjs';
import { airReadout } from '../air-instrument.mjs';
import { withReview } from '../decision-record.mjs';

/** Each Guard check run in order, with what it ran against. */
function verification(products) {
  const labels = new Map(deadAir.guard.checks(kitePatch(products.design.model)).map(check => [check.id, check.label]));
  return products.guard.checks.map(({ checkId, passed }) => {
    // The patch fails the right check, so a passed run of it is Kite's repair.
    const repaired = checkId === 'each-rail' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

/**
 * The entry of Dead Air finished on the board (design section 25): the student's own design, their criterion's runs and
 * the decision record they completed. The board keeps its products in `products.board`.
 */
function boardLogEntry(accepted, { products, quotes, notes }) {
  const { history, sentence } = products.board.design;
  if (!history?.criterion || !Array.isArray(history.events) || !finishedChoices(history)) {
    return incompleteBoard(accepted, { quotes, notes, sentence });
  }
  const { lines, powerW, longestWait } = debrief(history).record;
  const texts = (...ids) => lines.filter(item => ids.includes(item.id)).map(item => item.text);
  const criterion = currentCriterion(history);
  const given = [
    { id: 'source', text: 'The ship' }, { id: 'artifact', text: 'The cabin air loop' }, { id: 'quality', text: 'Availability' },
    { id: 'environment', text: criterion.conditions.map(id => CONDITIONS[id].said).join(' or ') },
    { id: 'stimulus', text: criterion.failures.map(id => FAILURES[id].said).join(' or ') },
    { id: 'response', text: 'Keep sending commands to the fans.' },
    { id: 'measure', text: `At most ${criterion.limitTicks} ticks between fan commands.` },
  ];
  const statement = texts('rec-criterion', 'rec-criterion-crew')[0];
  const revisit = [{ id: 'rec-decide-again', label: texts('rec-decide-again')[0].replace(/^Decide again if: /, '') }];
  const exercise = { ...deadAir, card: { given, statement }, revisit };
  const record = {
    decision: texts('rec-decision', 'rec-decision-active')[0],
    mechanism: texts('rec-limits', 'rec-limits-active', 'rec-no-margin', 'rec-not-covered', 'rec-risk-program').join(' '),
    cost: sentence, alternatives: texts('rec-chosen'), revisitIf: ['rec-decide-again'],
  };
  const trace = texts('rec-evidence');
  const option = deadAir.options.find(item => item.separateRails && item.readiness === accepted.readiness);
  const source = { exercise: deadAir.title, optionId: option.id, decision: option.label, evidence: 'measured' };
  return {
    sheetEntries: [
      { ...source, quality: 'Availability', scenario: 'Longest wait across the drills', value: longestWait + ' ticks' },
      { ...source, quality: 'Power use', scenario: 'Power drawn before a failure', value: powerW + ' W' },
    ],
    design: withReview(accepted.design, { exercise, record, quotes, notes, measurements: trace }),
    verification: lines.map(item => item.text),
    trace,
  };
}

/** A save without the original runs supplies no evidence. Identify a reference model explicitly if wiring is lost. */
function incompleteBoard(accepted, { quotes, notes, sentence }) {
  const reference = options.find(option => option.id === deadAir.calledIn[0].referenceOptionId);
  const model = accepted?.design ?? reference.build(startingDesign());
  const decision = accepted ? deadAir.options.find(option => option.separateRails && option.readiness === accepted.readiness).label
    : 'Reference design · ' + deadAir.options.find(option => option.id === reference.id).label;
  const trace = ['This save does not contain the original runs.'];
  const record = { decision, cost: sentence, alternatives: [], revisitIf: ['missing'] };
  const exercise = { ...deadAir, card: { given: [], statement: trace[0] }, revisit: [{ id: 'missing', label: 'The original runs become available.' }] };
  return { design: withReview(model, { exercise, record, quotes, notes }), verification: trace, trace };
}
/** `{ design, verification, trace }` for the products of a finished Dead Air. */
export function deadAirLogEntry({ products = {}, quotes = [], notes = '' }) {
  const accepted = acceptedAirDesign(products);
  if (accepted) return boardLogEntry(accepted, { products, quotes, notes });
  if (!products.design?.model) return incompleteBoard(null, { quotes, notes });
  const { model } = products.design;
  const trace = deadAir.stimuli.map(({ id }) => airReadout(measure(model, { stimulusId: id }), model).sentence);
  return {
    design: withReview(model, { exercise: deadAir, record: products.decide.record, quotes, notes, measurements: trace }),
    verification: verification(products),
    trace,
  };
}
