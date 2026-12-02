import { analyzeArchitecture, analyzeSweep, evaluateTacticConsequences } from './analysis.mjs';

function outcomes(model, side) {
  try {
    const result = analyzeArchitecture(model);
    return { experiment: result.experiment, workloads: result.simulated.workloads };
  } catch (error) {
    throw new Error(`The ${side} design could not run. ${error instanceof Error ? error.message : String(error)}`);
  }
}

function execute({ action, model, payload }) {
  if (action === 'sweep') return analyzeSweep(model, payload.specification);
  // A variant of the open design, such as Test sensitivity's copy with more arrivals; the document is unchanged.
  if (action === 'analyze-variant') return analyzeArchitecture(payload.model);
  if (action === 'compare-designs') {
    return { baseline: outcomes(payload.baseline, 'baseline'), candidate: outcomes(payload.candidate, 'candidate') };
  }
  if (action === 'compare-tactic') {
    const { plan } = payload;
    const before = analyzeArchitecture(plan.before);
    const after = analyzeArchitecture(plan.after);
    return { before, after, evidence: evaluateTacticConsequences(plan, before, after) };
  }
  return analyzeArchitecture(model);
}

self.addEventListener('message', ({ data }) => {
  try {
    self.postMessage({ result: execute(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'The simulation could not finish.' });
  }
});
