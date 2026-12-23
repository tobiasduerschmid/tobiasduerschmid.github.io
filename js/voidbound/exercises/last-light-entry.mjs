/**
 * Last Light's entry: its content with the architecture, the measuring adapter, the frame instrument, Guard's words,
 * the ship log and the two views the shared steps do not build (the ranked cards and the buffer plan). What each
 * member supplies is the contract in docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as
 * built"). `counts` adds the two counts Guard's checks run: whether docking knows pod air acted, and what adding the
 * bridge display edits.
 */
import { dockingPlan, lastLight, lastLightScenario } from './last-light.mjs';
import {
  bridgeDisplayEdits, dockingKnows, frameOf, guardedDesigns, kitePatch, normalize, options, recognise, startingDesign, withFrame,
} from './last-light-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure } from '../measure-frame.mjs';
import { frameReadout } from '../frame-readout.mjs';
import { mountFrameInstrument } from '../frame-instrument.mjs';
import { mountBufferPlan, mountRankedCards } from './last-light-views.mjs';
import { withReview } from '../decision-record.mjs';

/** Each Guard check run in order, with what it ran against. */
function verification(products) {
  const labels = new Map(lastLight.guard.checks().map(check => [check.id, check.label]));
  return products.guard.checks.map(({ checkId, passed }) => {
    // The patch fails the right check, so a passed run of it is Kite's repair.
    const repaired = checkId === 'style' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

/** The ship log's entry for a finished Last Light: the design with its review, the checks, the frame, and the plan the ending reads. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  const { model, controls } = products.design;
  const trace = [frameReadout(measure(model, { stimulusId: 'frame' })).sentence];
  return {
    plan: dockingPlan(controls),
    design: withReview(model, { exercise: lastLight, record: products.decide.record, quotes, notes, measurements: trace }),
    verification: verification(products),
    trace,
  };
}

export const entry = Object.freeze({
  content: lastLight,
  scenario: lastLightScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, kitePatch, guardedDesigns,
    // Every coach control is read from the design and applied to it: the connection, the scheduling, the sampling.
    controlValues: design => frameOf(design),
    applyControl: (design, controlId, value) => withFrame(design, { [controlId]: value }),
    // Every decision is a coach control, so there are no simple controls of their own.
    simpleValues: () => ({}),
    applySimple: design => design,
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Frame instrument', readout: frameReadout, mount: mountFrameInstrument }),
  counts: Object.freeze({ dockingKnows, bridgeDisplayEdits }),
  /** The words every Guard text is built from: the tick pod air finishes in Kite's patch, which keeps the timing. */
  guardWords(design) {
    return { podAir: measure(kitePatch(design).design, { stimulusId: 'frame' }).finish.podAir };
  },
  logEntry,
  loadLedger: () => import('./last-light-ledger.mjs').then(module => module.ledger),
  views: Object.freeze({ card: mountRankedCards, plan: mountBufferPlan }),
});
