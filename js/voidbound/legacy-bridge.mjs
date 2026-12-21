/**
 * Dead Air's products in the shape the rest of the voyage still reads: the
 * `deployed[0]` entry of the four-mission game. Mission 4 takes the air plan
 * and the air design from it, and the ship log prints its review, Kite's
 * checks and the instrument's sentences. Removed once mission 4 is rebuilt.
 */
import { deadAir } from './exercises/dead-air.mjs';
import { kitePatch } from './exercises/dead-air-design.mjs';
import { measure } from './measure.mjs';
import { airReadout } from './air-instrument.mjs';
import { withReview } from './decision-record.mjs';
import { missionDesign } from './studio-model.mjs';

/** Each Guard check run in order, with what it ran against. */
function verification(products) {
  const labels = new Map(deadAir.guard.checks(kitePatch(products.design.model)).map(check => [check.id, check.label]));
  return products.guard.checks.map(({ checkId, passed }) => {
    // The patch fails the right check, so a passed run of it is Kite's repair.
    const repaired = checkId === 'each-rail' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

export function legacyDeployment({ products, quotes = [], notes = '' }) {
  const { model, readiness } = products.design;
  // A design that meets the card has its controllers on different rails, whichever rail the primary uses.
  const plan = { replication: readiness === 'active' ? 'active' : 'replicated', placement: 'isolated' };
  const trace = ['rail-a', 'rail-b'].map(stimulusId => airReadout(measure(model, { stimulusId, readiness }), model).sentence);
  return {
    plan,
    design: withReview(model, { exercise: deadAir, record: products.decide.record, quotes, notes, measurements: trace }),
    airDesign: missionDesign(0, plan),
    verification: verification(products),
    trace,
  };
}
