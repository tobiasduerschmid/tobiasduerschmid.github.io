/** Thresholds use the units shown to authors, including percentages on a 0–100 scale. */
export const scenarioMetrics = {
  manual: { label: 'Manual verification' },
  'on-time': { label: 'Requests on time', unit: '%', minimum: true, milestone: true },
  'mean-latency': { label: 'Mean response time', unit: 'ms', milestone: true },
  'p95-latency': { label: '95th percentile response time', unit: 'ms', milestone: true },
  throughput: { label: 'Throughput', unit: 'requests/s', minimum: true },
  readiness: { label: 'Service readiness', unit: '%', minimum: true },
  recovery: { label: 'Mean time to repair', unit: 'ms' },
  energy: { label: 'All hosts’ energy in the observation window', unit: 'J' },
};

export function scenarioTarget(scenario) {
  const { metric, threshold, deadlineMs } = scenario;
  const spec = scenarioMetrics[metric];
  if (!spec?.unit || threshold == null) return scenario.measure;
  const deadline = metric === 'on-time' && deadlineMs != null ? ' within ' + deadlineMs + ' ms' : '';
  return spec.label + ' ' + (spec.minimum ? '≥ ' : '≤ ') + threshold + ' ' + spec.unit + deadline;
}

/** A workload identifies both a stimulus and its input. Its completion or a named milestone identifies the response.
 * Follow the live endpoints so component and port renames cannot leave copies of old addresses in requirements. */
export function scenarioBinding(model, scenario) {
  const workload = model.workloads.find(item => item.id === scenario.workload);
  const milestone = workload?.observations?.find(item => item.id === scenario.milestone);
  const output = scenario.milestone ? milestone?.output : workload?.completion;
  return { workload, input: workload?.target, output, milestone };
}

// Internal observation names cannot collide with a legal milestone ID. Sharing them across scenarios lets
// students compare different thresholds without sampling twice or changing the workload's own deadline.
// A deadline at the completion output counts what completes a request there: emissions of the completion type.
function extraDeadline(workload, scenario) {
  if (scenario.metric !== 'on-time' || scenario.workload !== workload.id || !scenario.deadlineMs) return;
  const milestone = workload.observations?.find(item => item.id === scenario.milestone);
  if (scenario.milestone && !milestone) return;
  if (scenario.deadlineMs === (milestone?.deadlineMs ?? workload.deadlineMs)) return;
  return {
    ...(milestone ?? (workload.completionEvent !== undefined && { event: workload.completionEvent })),
    id: '@' + (scenario.milestone ?? '') + ':' + scenario.deadlineMs,
    output: milestone?.output ?? workload.completion, deadlineMs: scenario.deadlineMs,
  };
}

export function scenarioDeadlines(workload, scenarios = []) {
  const unique = new Map();
  for (const scenario of scenarios) {
    const extra = extraDeadline(workload, scenario);
    if (extra) unique.set(extra.id, extra);
  }
  return [...unique.values()];
}

export function measurementInputs(model) {
  return (model.workloads ?? []).flatMap(workload =>
    scenarioDeadlines(workload, model.review?.scenarios).map(({ id }) => [workload.id, id])).sort();
}

function observed(model, scenario, workload, run, simulated) {
  const extra = extraDeadline(workload, scenario);
  const point = extra ? run.scenarioDeadlines?.find(item => item.id === extra.id)
    : scenario.milestone ? run.observations?.find(item => item.id === scenario.milestone) : run;
  const durations = point?.latency;
  const completions = (durations?.n ?? 0) + ' observed responses';
  switch (scenario.metric) {
    case 'on-time':
      if (!point?.eligible) return { detail: 'No eligible requests had a full deadline window.' };
      return { estimate: point.deadlineProbability, detail: point.onTime + ' of ' + point.eligible + ' eligible requests on time' };
    case 'mean-latency': return { value: durations?.meanMs, detail: completions };
    case 'p95-latency': return { value: durations?.p95Ms, detail: completions };
    case 'throughput': return { estimate: run.throughputPerSecond, detail: 'Completions in the observation window' };
    case 'readiness':
      if (![...model.hosts, ...model.instances].some(item => item.mttfMs != null) && !run.firstFailures && !run.repairs) {
        return { detail: 'Configure host or component failures to test readiness under faults.' };
      }
      return { estimate: run.availability, detail: 'Fraction of run time the service path was ready' };
    case 'recovery':
      return { value: run.mttrMs, detail: run.repairs ? run.repairs + ' completed repairs' : 'No completed repairs in this run.' };
    case 'energy': return { estimate: simulated.observedWindowEnergyJ, detail: 'Total across all hosts and workloads in the observation window' };
  }
}

/** Evaluate the current target against the current run only. Missing observations never count as zero. */
export function checkScenario(model, scenario, result) {
  const spec = scenarioMetrics[scenario.metric];
  if (!spec?.unit) return { status: 'Manual verification', detail: scenario.measure };
  const { workload, input, output } = scenarioBinding(model, scenario);
  if (!input || !output || (scenario.milestone && !spec.milestone)) {
    return { status: 'Needs mapping', field: input ? 'milestone' : 'workload',
      detail: !input ? 'Choose a stimulus workload with an artifact input.' : 'Choose a compatible response output.' };
  }
  if (scenario.threshold == null || (scenario.metric === 'on-time' && !scenario.deadlineMs)) {
    return { status: 'Needs target', field: scenario.threshold == null ? 'threshold' : 'deadlineMs',
      detail: 'Enter a target and, for on-time requests, a deadline.' };
  }
  if (!result) return { status: 'Ready to run', detail: 'Run the simulation to measure this scenario.' };
  const run = result.simulated.workloads.find(item => item.id === workload.id);
  const evidence = run && observed(model, scenario, workload, run, result.simulated);
  const value = evidence?.value ?? evidence?.estimate?.mean;
  if (!Number.isFinite(value) || !run.arrivals) {
    return { status: 'Insufficient evidence', detail: !run?.arrivals ? 'No arrivals in the observation window.' : evidence.detail };
  }
  const scale = spec.unit === '%' ? 100 : 1;
  const actual = value * scale;
  const met = spec.minimum ? actual >= scenario.threshold : actual <= scenario.threshold;
  const { low, high } = evidence.estimate ?? {};
  const interval = Number.isFinite(low) && Number.isFinite(high) && low !== high ? [low * scale, high * scale] : undefined;
  return { status: met ? 'Met' : 'Missed', actual, unit: spec.unit, interval, detail: evidence.detail };
}

export function scenarioChecks(model, result) {
  return (model.review?.scenarios ?? []).map(scenario => ({
    id: scenario.id, target: scenarioTarget(scenario), ...checkScenario(model, scenario, result),
  }));
}
