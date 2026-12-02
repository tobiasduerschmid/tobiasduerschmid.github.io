import { node, setOptions } from './editor-forms.mjs';
import { milestoneComparisonTable, milestoneExplanations, number, table } from './editor-results.mjs';
import { studioExamples } from './examples.mjs';

const choices = studioExamples.map(example => ({ value: example.id, label: example.label }));
const examples = new Map(studioExamples.map(example => [example.id, example.model]));

function measurementSettings(experiment) {
  const { horizonMs, replications, seed, observationStartMs = 0, observationEndMs = horizonMs } = experiment;
  return [horizonMs, replications, seed, observationStartMs, observationEndMs];
}

function settingsSummary({ label, result }) {
  const [horizon, replications, seed, start, end] = measurementSettings(result.experiment).map(number);
  return [label, horizon, replications, seed, `${start}–${end}`];
}

function observationsFor(versions) {
  const byKey = new Map();
  for (const version of versions) {
    for (const workload of version.result.workloads) {
      for (const milestone of workload.observations ?? []) {
        const key = `${workload.id} · ${milestone.id}`;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push({ side: version.side, label: version.label, milestone });
      }
    }
  }
  return [...byKey].sort((left, right) => right[1].length - left[1].length);
}

function measurementSignature({ output, deadlineMs, requestClasses }) {
  return JSON.stringify([output, deadlineMs, requestClasses && [...requestClasses].sort()]);
}

function renderComparison(container, designs, result) {
  const versions = ['baseline', 'candidate'].map(side => ({ side,
    label: `${side === 'baseline' ? 'Baseline' : 'Candidate'} · ${designs[side].title}`, result: result[side] }));
  const experimentTable = table('Comparison run settings', ['Design', 'Horizon (ms)', 'Replications', 'Seed', 'Observation window (ms)'],
    versions.map(settingsSummary));
  const sameSettings = versions.every(version =>
    JSON.stringify(measurementSettings(version.result.experiment)) === JSON.stringify(measurementSettings(result.baseline.experiment)));
  const groups = observationsFor(versions);
  const heading = node('h3', 'Design comparison results');
  if (!groups.length) {
    container.replaceChildren(heading, experimentTable,
      node('p', 'Add output milestones in Workloads to compare delivery to specific boundaries.'));
    return;
  }
  const details = node('details');
  details.append(node('summary', 'Run settings and measurement definitions'), experimentTable, milestoneExplanations());
  const evidence = groups.flatMap(([label, measurements]) => {
    const [first, second] = measurements;
    const notes = [];
    if (!second) notes.push(node('p', `${label} is configured only in the ${first.side} design.`, 'studio-help'));
    else if (measurementSignature(first.milestone) !== measurementSignature(second.milestone)) {
      notes.push(node('p', `${label} uses different milestone definitions across the designs.`, 'studio-help'));
    }
    return [...notes, milestoneComparisonTable(label, measurements)];
  });
  container.replaceChildren(heading,
    node('p', sameSettings ? 'The designs use the same run settings. Check their workload inputs and milestone contracts when interpreting the results.'
      : 'The designs use different run settings. Check the horizons, seeds, and observation windows when interpreting the results.'),
    details, ...evidence);
}

export function mountDesignComparison(root, host) {
  const find = name => root.querySelector(`[data-studio-comparison-${name}]`);
  const form = find('form');
  const baseline = find('baseline');
  const candidate = find('candidate');
  const capture = find('capture');
  const status = find('status');
  const results = find('results');
  let current;
  let captured;
  let generation = 0;

  function clearEvidence(message = '') {
    generation += 1;
    results.replaceChildren();
    results.removeAttribute('data-studio-comparison-ready');
    status.textContent = message;
  }

  function refreshBaseline() {
    const snapshots = captured ? [{ value: 'captured', label: `Captured · ${captured.title}` }] : [];
    setOptions(baseline, [...snapshots, ...choices], baseline.value, 'Choose a baseline design');
  }

  function getDesign(source) {
    if (source === 'captured') return captured;
    if (source === 'current') return current;
    return examples.get(source);
  }

  setOptions(candidate, [{ value: 'current', label: 'Open design' }, ...choices], 'current', 'Choose a candidate design');
  refreshBaseline();
  /** Hold a copy of a design as the comparison baseline; Results' Keep as baseline captures the same design. */
  function captureDesign(design) {
    captured = structuredClone(design);
    refreshBaseline();
    baseline.value = 'captured';
    clearEvidence(`Captured ${captured.title} as the baseline.`);
  }

  capture.addEventListener('click', () => captureDesign(current));
  form.addEventListener('change', () => clearEvidence());

  form.addEventListener('submit', event => {
    event.preventDefault();
    const designs = { baseline: getDesign(baseline.value), candidate: getDesign(candidate.value) };
    if (!designs.baseline || !designs.candidate) return;
    clearEvidence();
    const submitted = generation;
    host.runAux('compare-designs', designs, result => {
      if (submitted !== generation) return;
      renderComparison(results, designs, result);
      results.setAttribute('data-studio-comparison-ready', '');
      status.textContent = 'Both simulations are complete.';
    });
  });

  return {
    update(next) {
      if (current && current !== next && candidate.value === 'current' && results.hasAttribute('data-studio-comparison-ready')) {
        clearEvidence('The open design changed. Simulate both designs to refresh the comparison.');
      }
      current = next;
    },
    capture: captureDesign,
  };
}
