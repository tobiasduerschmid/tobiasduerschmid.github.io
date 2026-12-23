/**
 * The Builders' Machine's entry: its content with the probes' architecture, the measuring (the shell in the Studio,
 * the probes on the fixed trace), the probe instrument, Guard's words, the ship log and the two forms the shared steps
 * do not build. What each member supplies is the contract in docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md
 * ("Contract as built").
 */
import { buildersMachine, buildersMachineScenario } from './builders-machine.mjs';
import { flagsOf, kitePatch, normalize, options, probeDesign, recognise, startingDesign } from './builders-machine-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure } from './builders-machine-measure.mjs';
import { probeReadout } from '../probe-readout.mjs';
import { mountProbeInstrument } from '../probe-instrument.mjs';
import { TRACE, traceRun } from '../measure-trace.mjs';
import { freePlan, writtenCard } from './builders-machine-views.mjs';
import { withReview } from '../decision-record.mjs';

const onOff = on => on ? 'on' : 'off';

/** Simple controls: who holds the authority, and what a central command or a delegated plan carries. */
function simpleValues(design) {
  const flags = flagsOf(design);
  return {
    authority: flags.authority,
    versions: flags.authority === 'central' ? onOff(flags.versions) : null,
    expiry: flags.authority === 'delegated' ? onOff(flags.expiry) : null,
  };
}

/**
 * A simple control applied to the frame's design. Switching the authority gives the other design as the exercises
 * file states it: central without versions, delegated with a version and an expiry time. Versions belong to a
 * central design and the expiry to a delegated one; applied to the other, they leave the design as it is.
 */
function applySimple(design, controlId, value) {
  const flags = flagsOf(design);
  if (controlId === 'authority') {
    if (value === flags.authority) return design;
    return probeDesign(value === 'delegated' ? { authority: 'delegated', versions: true, expiry: true } : { authority: 'central', versions: false, expiry: false });
  }
  if (controlId === 'versions' && flags.authority === 'central') return probeDesign({ ...flags, versions: value === 'on' });
  if (controlId === 'expiry' && flags.authority === 'delegated') return probeDesign({ ...flags, expiry: value === 'on' });
  return design;
}

/** Every design that can reach Guard: the named options that meet the card. */
function guardedDesigns() {
  return options.map(option => option.build()).filter(design => meetsCard(measureAll(design))).map(design => ({ design, controls: {} }));
}

/** The words every Guard text is built from: the probe Kite's patch leaves on last count's plan, and when it opens. */
function guardWords(design) {
  const patched = kitePatch(design).design;
  const opened = traceRun(flagsOf(patched), 'cut-off-probe').opened.find(item => item.probe === TRACE.cutOffProbe);
  return { probe: TRACE.cutOffProbe, atMs: opened?.atMs ?? null };
}

/** The ship log's entry: the reviewed design, Guard's checks in order, and the probe instrument's sentences. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  const { model } = products.design;
  const labels = new Map(buildersMachine.guard.checks().map(check => [check.id, check.label]));
  const trace = buildersMachine.stimuli.filter(stimulus => !stimulus.further)
    .map(({ id }) => probeReadout(measure(model, { stimulusId: id })).sentence);
  return {
    design: withReview(model, { exercise: buildersMachine, record: products.decide.record, quotes, notes, measurements: trace }),
    verification: products.guard.checks.map(({ checkId, passed }) => labels.get(checkId) + ': ' +
      (passed ? 'passed' : 'failed') + (checkId === 'cut-off' && passed ? ' after Kite’s repair' : ' on Kite’s patch')),
    trace,
  };
}

export const entry = Object.freeze({
  content: buildersMachine,
  scenario: buildersMachineScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, kitePatch, guardedDesigns,
    // No coach controls: every decision is in the design itself.
    controlValues: () => ({}),
    applyControl: design => design,
    simpleValues, applySimple,
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Probe instrument', readout: probeReadout, mount: mountProbeInstrument }),
  guardWords,
  logEntry,
  views: Object.freeze({ card: writtenCard, plan: freePlan }),
  loadLedger: () => import('./builders-machine-ledger.mjs').then(module => module.ledger),
});
