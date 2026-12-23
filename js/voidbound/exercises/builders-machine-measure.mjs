// The Builders' Machine's measuring: the builders' shell is simulated by Architecture Studio, with ring B's computers
// losing power at a set time; the twelve probes are measured on the fixed trace (measure-trace.mjs), because the
// Studio has no clocks. Each measurement says which it is by its `kind`, so the instrument can say so too.
import { analyzeArchitecture } from '../../architecture-studio/analysis.mjs';
import { meetsTraceMeasure, traceRun, TRACE_STIMULI } from '../measure-trace.mjs';
import { flagsOf, plateWorkloads, RINGS, SHELL, shellDesign } from './builders-machine-design.mjs';

/** The stimulus that cuts ring B's power in the shell, run in Diagnose. */
export const SHELL_STIMULUS = 'ring-b-power';

let shellRun = null;

/** The shell with ring B's power cut from 100 to 300 ms, simulated once: how often each plate turned its mirrors. */
export function measureShell() {
  if (!shellRun) {
    const result = analyzeArchitecture(shellDesign(['B']));
    const byId = new Map(result.simulated.workloads.map(workload => [workload.id, workload]));
    shellRun = {
      kind: 'shell',
      stimulusId: SHELL_STIMULUS,
      downFromMs: SHELL.outageFromMs,
      downToMs: SHELL.outageFromMs + SHELL.outageForMs,
      horizonMs: SHELL.horizonMs,
      rings: RINGS.map(ring => ({
        ring,
        down: ring === 'B',
        plates: plateWorkloads.filter(item => item.ring === ring)
          .map(({ id, plate }) => ({ plate, turned: byId.get(id).observed, chances: byId.get(id).arrivals })),
      })),
    };
  }
  return structuredClone(shellRun);
}

/** One stimulus against a probe design (the fixed trace), or the shell's ring B cut (the Studio). */
export function measure(design, { stimulusId }) {
  return stimulusId === SHELL_STIMULUS ? measureShell() : traceRun(flagsOf(design), stimulusId);
}

/** The card's three stimuli on the fixed trace. */
export function measureAll(design) {
  const flags = flagsOf(design);
  return Object.fromEntries(TRACE_STIMULI.map(stimulusId => [stimulusId, traceRun(flags, stimulusId)]));
}

/** One stimulus against the card. The shell's run is read, not judged against the probes' card. */
export function meetsMeasure(measurement) {
  return measurement.kind === 'shell' ? true : meetsTraceMeasure(measurement);
}

/** All twelve on time when the link fails, and no shutter at a wrong moment in any of the three runs. */
export function meetsCard(all) {
  return TRACE_STIMULI.every(stimulusId => all[stimulusId] && meetsTraceMeasure(all[stimulusId]));
}
