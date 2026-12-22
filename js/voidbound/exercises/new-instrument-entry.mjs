/**
 * A New Instrument Before Dawn's entry: its content with the architecture, the change count, the change instrument,
 * Guard's words, the ship log and its own card and plan views, as the shared modules reach them through
 * exercise-registry.mjs. What each member supplies is the contract in
 * docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as built").
 */
import { newInstrument, newInstrumentScenario } from './new-instrument.mjs';
import {
  heatJoined, kitePatch, normalize, options, recognise, startingDesign, styleOf, withStyle,
} from './new-instrument-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure, replayLines } from '../measure-change.mjs';
import { changeReadout } from '../change-readout.mjs';
import { mountChangeInstrument } from '../change-instrument.mjs';
import { withReview } from '../decision-record.mjs';
import { renderCard, renderPlan } from './new-instrument-views.mjs';

/** Every design that can reach Guard: a named option that meets the card, with the style its control reads. */
function guardedDesigns() {
  return options.map(option => option.build(startingDesign()))
    .filter(design => meetsCard(measureAll(design)))
    .map(design => ({ design, controls: { style: styleOf(design) } }));
}

const styleValue = design => ({ style: heatJoined(design) ? styleOf(design) : null });
const applyStyle = (design, controlId, value) => (controlId === 'style' ? withStyle(design, value) : design);

/** The words every Guard text is built from: the student's style, the matcher Kite patches and what it skips. */
function guardWords(design) {
  const { design: patched, ...named } = kitePatch(design);
  return { ...named, style: styleOf(design), replayLines: replayLines(design), patchedReplayLines: replayLines(patched) };
}

/** Each Guard check run in order, with what it ran against, for the ship log. */
function verification(products) {
  const labels = new Map(newInstrument.guard.checks().map(check => [check.id, check.label]));
  return products.guard.checks.map(({ checkId, passed }) => {
    const repaired = checkId === 'rules' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

/** The ship log's entry for a finished exercise: the design with its review, Kite's checks and the counts. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  const { model } = products.design;
  const trace = newInstrument.stimuli.map(({ id }) => changeReadout(measure(model, { stimulusId: id })).sentence);
  return {
    design: withReview(model, { exercise: newInstrument, record: products.decide.record, quotes, notes, measurements: trace }),
    verification: verification(products),
    trace,
  };
}

export const entry = Object.freeze({
  content: newInstrument,
  scenario: newInstrumentScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, kitePatch, guardedDesigns,
    // The coach's style control: the design's module list says which style it follows.
    controlValues: styleValue,
    applyControl: applyStyle,
    // Simple controls: the same style choice, as one radio group.
    simpleValues: styleValue,
    applySimple: applyStyle,
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Change count', readout: changeReadout, mount: mountChangeInstrument }),
  guardWords,
  logEntry,
  // The student's ledger (design section 23), loaded only by the tests and the walk script.
  loadLedger: () => import('./new-instrument-ledger.mjs').then(module => module.ledger),
  views: Object.freeze({ card: renderCard, plan: renderPlan }),
});
