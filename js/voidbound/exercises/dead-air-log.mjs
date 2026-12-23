/**
 * Dead Air's entry in the ship log: the design with its Architecture review, Kite's checks and the instrument's
 * sentences, which the log prints.
 */
import { deadAir } from './dead-air.mjs';
import { kitePatch } from './dead-air-design.mjs';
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
async function boardLogEntry({ products, quotes, notes }) {
  const [{ debrief }, { boardDesign }] = await Promise.all([import('./dead-air-board-phases.mjs'), import('./dead-air-board-design.mjs')]);
  const { history, choices, sentence } = products.board.design;
  const ending = debrief(history);
  const [decision, criterion, ...rest] = ending.record.lines.map(item => item.text);
  const record = { decision, mechanism: criterion, cost: sentence, alternatives: rest, revisitIf: [], fields: {} };
  const trace = rest.filter(text => text.startsWith('Evidence'));
  return {
    design: withReview(boardDesign(choices), { exercise: deadAir, record, quotes, notes, measurements: trace }),
    verification: ending.record.lines.map(item => item.text),
    trace,
  };
}

/** `{ design, verification, trace }` for the products of a finished Dead Air. */
export function deadAirLogEntry({ products, quotes = [], notes = '' }) {
  if (products.board?.design?.finished) return boardLogEntry({ products, quotes, notes });
  const { model } = products.design;
  const trace = deadAir.stimuli.map(({ id }) => airReadout(measure(model, { stimulusId: id }), model).sentence);
  return {
    design: withReview(model, { exercise: deadAir, record: products.decide.record, quotes, notes, measurements: trace }),
    verification: verification(products),
    trace,
  };
}
