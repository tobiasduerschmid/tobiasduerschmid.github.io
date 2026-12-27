import { analyzeArchitecture, analyzeSweep, evaluateTacticConsequences, singlePointsOfFailure } from './analysis.mjs';
import { comparableResult } from './comparison-runs.mjs';

function execute({ action, model, payload }) {
  if (action === 'single-failures') return singlePointsOfFailure(model);
  if (action === 'sweep') return analyzeSweep(model, payload.specification);
  // A variant of the open design, such as Test sensitivity's copy with more arrivals; the document is unchanged.
  if (action === 'analyze-variant') return analyzeArchitecture(payload.model);
  // One version of a comparison, run with the reference's run settings; only what the comparison reads goes back.
  if (action === 'compare-run') return comparableResult(analyzeArchitecture(payload.model));
  if (action === 'compare-tactic') {
    const { plan } = payload;
    const before = analyzeArchitecture(plan.before);
    const after = analyzeArchitecture(plan.after);
    return { before, after, evidence: evaluateTacticConsequences(plan, before, after) };
  }
  // The open design's own run also records its waiting places over time, for Results, and on a pipeline stage its
  // flow inside a window (payload.flow), for the stage to draw moving.
  return analyzeArchitecture(model, {}, { queueDepth: true, ...(payload?.flow && { flow: payload.flow }) });
}

self.addEventListener('message', ({ data }) => {
  try {
    self.postMessage({ result: execute(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'The simulation could not finish.' });
  }
});
