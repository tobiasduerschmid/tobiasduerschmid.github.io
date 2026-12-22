/**
 * Dead Air's entry: its content with the architecture, the measuring adapter, the air instrument, Guard's words
 * and the ship log, as the shared modules reach them through exercise-registry.mjs. What each member supplies is
 * the contract in docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as built").
 */
import { deadAir, listenScenario } from './dead-air.mjs';
import {
  TIMEOUT_RANGE, controllerHosts, kitePatch, normalize, options, readinessOf, recognise, startingDesign, timeoutOf,
  withControllerHosts, withReadiness, withTimeout,
} from './dead-air-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure } from '../measure.mjs';
import { airReadout, mountAirInstrument } from '../air-instrument.mjs';
import { deadAirLogEntry } from './dead-air-log.mjs';
import { alarmPanel, breakerPanel, loopPanel, patchPanel, rackPanel } from './dead-air-panels.mjs';
import { mountLifeSupportPanel } from '../panels/life-support-panel.mjs';
import { mountBreakerPanel } from '../panels/breaker-panel.mjs';
import { mountControllerRack } from '../panels/controller-rack.mjs';
import { mountLoopSchematic } from '../panels/loop-schematic.mjs';
import { mountPatchReview } from '../panels/patch-review.mjs';
import { qualityTable, sheetEntriesFor } from '../quality-table.mjs';
import { useMeasuring } from './dead-air-places.mjs';

// The places' captain's questions measure through the entry, so Dead Air's content loads without the Studio's engine.
useMeasuring({ options, startingDesign, recognise, measure, measureAll, meetsCard, airReadout, qualityTable, sheetEntriesFor });

const worst = (all, field) => Math.max(...Object.values(all).map(item => item[field]));

const dialTimeouts = Array.from({ length: TIMEOUT_RANGE.max - TIMEOUT_RANGE.min + 1 }, (_, index) => TIMEOUT_RANGE.min + index);
const controlValues = design => ({ readiness: readinessOf(design), timeout: timeoutOf(design) });

/**
 * Every design that can reach Guard: a named option that meets the card, with its controllers on either pair of rails
 * and any heartbeat timeout of the dial.
 */
function guardedDesigns() {
  return options.flatMap(option => [false, true].flatMap(swapped => dialTimeouts.flatMap(ticks => {
    const built = withTimeout(option.build(startingDesign()), ticks);
    const { primary, spare } = controllerHosts(built);
    const design = swapped ? withControllerHosts(built, spare, primary) : built;
    return meetsCard(measureAll(design)) ? [{ design, controls: controlValues(design) }] : [];
  })));
}

const controlBuilders = { readiness: withReadiness, timeout: withTimeout };

export const entry = Object.freeze({
  content: deadAir,
  scenario: listenScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, kitePatch, guardedDesigns,
    // The coach's controls: the design's own shape says how ready the spare is, and its watchdog the heartbeat
    // timeout the controller rack's dial sets.
    controlValues,
    applyControl: (design, controlId, value) => controlBuilders[controlId]?.(design, value) ?? design,
    // Simple controls: a rail for each controller.
    simpleValues: design => controllerHosts(design),
    applySimple(design, controlId, value) {
      const hosts = { ...controllerHosts(design), [controlId]: value };
      return withControllerHosts(design, hosts.primary, hosts.spare);
    },
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Air instrument', readout: airReadout, mount: mountAirInstrument }),
  // The ship's panels a place's things open (plan section 3), each bound to its table of words.
  panels: Object.freeze({
    'life-support': (container, ctx) => mountLifeSupportPanel(container, ctx, alarmPanel),
    breakers: (container, ctx) => mountBreakerPanel(container, ctx, breakerPanel, { mode: 'diagnose' }),
    'drill-breakers': (container, ctx) => mountBreakerPanel(container, ctx, breakerPanel, { mode: 'guard' }),
    'controller-rack': (container, ctx) => mountControllerRack(container, ctx, rackPanel),
    'loop-schematic': (container, ctx) => mountLoopSchematic(container, ctx, loopPanel),
    'patch-review': (container, ctx) => mountPatchReview(container, ctx, patchPanel),
  }),
  /** The words every Guard text is built from, for the student's design and Kite's patch of it. */
  guardWords(design, controls = {}) {
    const { design: patched, ...rails } = kitePatch(design);
    const all = measureAll(design);
    return { ...rails, readiness: controls.readiness ?? readinessOf(design), gap: worst(all, 'commandDelayTicks'), longest: worst(all, 'longestSilenceTicks') };
  },
  logEntry: (products, { quotes = [], notes = '' } = {}) => deadAirLogEntry({ products, quotes, notes }),
  // The student's ledger (design section 23), loaded only by the tests and the walk script.
  loadLedger: () => import('./dead-air-ledger.mjs').then(module => module.ledger),
});
