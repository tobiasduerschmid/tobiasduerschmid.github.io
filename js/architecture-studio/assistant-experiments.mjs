import { canonicalJson, runKey } from './comparison-runs.mjs';
import { resultFindings, timeRows, hostRows } from './result-findings.mjs';
import { estimate } from './result-numbers.mjs';
import { scenarioChecks } from './scenario-checks.mjs';
import { versionOutcomes } from './version-comparison.mjs';

// Each provider group owns its own in-memory runs. The engine cannot change
// during that group's lifetime. Keep the full trace available for follow-ups.
const retention = 8;
let serial = 0;
export function experimentStore(runs, baseline) {
  const keyOf = design => runKey(design, design.experiment);
  const base = keyOf(baseline.design);
  const saved = runs.get(base);
  baseline.result ??= saved?.result;
  const recalled = new Map();
  for (const record of Array.from(runs.values()).reverse()) {
    if (record.from !== baseline.dsl || record.dsl === baseline.dsl) continue;
    recalled.set(record.id, { ...record });
    if (recalled.size === 4) break;
  }
  function remember(entry) {
    if (!entry.result || canonicalJson(entry.result.experiment) !== canonicalJson(entry.design.experiment)) return;
    const key = keyOf(entry.design);
    const existing = runs.get(key);
    const id = existing?.dsl === entry.dsl ? existing.id : 'experiment-' + ++serial;
    runs.delete(key);
    const { design, dsl, result, change } = entry;
    runs.set(key, { design, dsl, result, change, from: baseline.dsl, id });
    while (runs.size > retention) runs.delete(runs.keys().next().value);
  }
  if (baseline.result) remember(baseline);
  return {
    recalled, remember,
    find: design => runs.get(keyOf(design))?.result,
  };
}

/** Preserve numeric evidence, denominators and uncertainty. Long lists are
 * explicitly counted and the original fields remain available by path. */
export function measurements({ design, result }, limit = 6) {
  const checks = scenarioChecks(design, result);
  const outcomes = versionOutcomes(result, design);
  return {
    energyJ: estimate(result.simulated.energyJ),
    workloads: outcomes.slice(0, limit).map((o, i) => {
      const w = result.simulated.workloads[i];
      return { id: o.id, eligible: w.eligible, onTime: w.onTime, lost: w.lost, pending: w.pending,
        meanMs: o.latency.typicalMs, p95Ms: o.latency.withinMs, readiness: estimate(w.availability),
        onTimeInterval: o.interval, verdict: o.level };
    }),
    ...(checks.length && { checks: checks.slice(0, limit).map(({ id, status, actual, unit, target, interval }) =>
      ({ id, status, actual, unit, target, interval })) }),
    ...(outcomes.length > limit && { moreWorkloads: outcomes.length - limit }),
    ...(checks.length > limit && { moreChecks: checks.length - limit }),
  };
}

export function diagnosis(entry, inspection, failures) {
  const { design, result } = entry;
  return {
    structuralSinglePoints: failures,
    scope: 'Each listed single outage breaks a previously reachable path. Check failure laws separately. Readiness does not imply timely delivery.',
    findings: resultFindings(design, inspection, result),
    times: timeRows(result, inspection), hosts: hostRows(result), checks: scenarioChecks(design, result),
  };
}

// Use the same uncertainty judgements as Compare versions. A missing reading
// on only one side, an overlapping interval or a different workload cannot
// establish dominance. Measures absent from both sides provide no evidence.
function dominates(left, right, compare) {
  const { groups } = compare(right, left);
  if (groups.some(group => group.notes.some(Boolean))) return false;
  // Some targets (such as a scenario-specific deadline) have no directed table row.
  const prior = scenarioChecks(right.design, right.result);
  const next = scenarioChecks(left.design, left.result);
  if (prior.some((check, i) => check.status === 'Met' && next[i]?.status !== 'Met')) return false;
  let improved = false;
  for (const { rows } of groups) {
    for (const { direction, cells: [before, after] } of rows) {
      if (!direction) continue;
      if (after.judgement === 'better') improved = true;
      else if (after.judgement !== 'same' && !(after.judgement === null && before.display === after.display)) return false;
    }
  }
  return improved;
}

export function compareExperiments(baseline, candidates, compare) {
  const comparable = new Map([['baseline', baseline]]);
  const alternatives = candidates.map(({ error, designId, entry, factor }) => {
    if (error) return { error };
    const { groups } = compare(baseline, entry);
    const differences = groups.flatMap(group => group.notes.filter(Boolean));
    if (canonicalJson(baseline.design.review?.scenarios ?? []) !== canonicalJson(entry.design.review?.scenarios ?? [])) {
      differences.push('The quality scenarios or their targets changed. Evaluate against the original requirements.');
    }
    if (!differences.length && !factor) comparable.set(designId, entry);
    const changes = [];
    for (const group of groups) {
      for (const row of group.rows) {
        const [before, after] = row.cells;
        if (!row.direction || after.judgement === 'same') continue;
        if (before.display === after.display && !after.judgement) continue;
        changes.push([group.id, row.id, before.display, after.display,
          differences.length && !row.structural ? 'not comparable' : after.judgement]);
      }
    }
    return { designId, ...measurements(entry), ...(factor && { arrivalRateFactor: factor }),
      ...(differences.length && { workloadDifferences: differences }), changes: changes.slice(0, 24),
      ...(changes.length > 24 && { moreChanges: changes.length - 24 }) };
  });
  const rows = [...comparable];
  const frontier = rows.filter(([, entry]) => !rows.some(([, other]) => other !== entry && dominates(other, entry, compare)));
  return {
    experiment: baseline.result.experiment, baseline: measurements(baseline), alternatives,
    changeColumns: ['group', 'measure', 'baseline', 'candidate', 'judgement'],
    nonDominated: frontier.map(([id]) => id),
    scope: 'Only comparable directed measures with clear evidence of improvement and no regression establish dominance. Check scenario targets and constraints separately. Use read_studio for full results or comparison.',
  };
}
