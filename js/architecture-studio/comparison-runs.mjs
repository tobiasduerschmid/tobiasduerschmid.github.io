import { withoutResponsibilities } from './model.mjs';
import { measurementInputs } from './scenario-checks.mjs';

// Comparison runs kept for the page session. A run is identified by what decides its numbers: the design without its
// diagram positions, review and the responsibilities of its types, and the run settings it ran with. Pure: no DOM, no
// storage.

/** JSON with object keys in sorted order, so two equal designs give one text whatever order their keys were written in. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(item => canonicalJson(item ?? null)).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(key => value[key] !== undefined).sort();
    return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** The part of a result a comparison reads, without the trace and execution samples. */
export function comparableResult({ experiment, stochastic, exact, simulated }) {
  return { experiment, stochastic, exact, simulated };
}

/** Numeric targets can reuse measurements. A new observation deadline needs fresh evidence. */
export function runKey(design, settings) {
  const { diagramLayout, review, ...rest } = withoutResponsibilities(design);
  return canonicalJson({ ...rest, experiment: settings, deadlines: measurementInputs(design) });
}

/** Comparison runs by run key, at most `limit`; putting one more drops the oldest. Kept runs carry no trace. */
export function createRunCache(limit = 24) {
  const runs = new Map();
  return {
    get(design, settings) {
      return runs.get(runKey(design, settings)) ?? null;
    },
    put(design, settings, result) {
      const key = runKey(design, settings);
      runs.delete(key);
      runs.set(key, comparableResult(result));
      while (runs.size > limit) runs.delete(runs.keys().next().value);
    },
  };
}
