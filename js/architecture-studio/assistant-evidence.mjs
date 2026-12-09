import { element } from './editor-result-format.mjs';
import { PERCENTILE_MINIMUM } from './result-findings.mjs';
import { judgementText } from './version-comparison.mjs';

function badge(judgement, label) {
  const node = element('span', null, 'studio-evidence-badge');
  node.dataset.result = judgement;
  const mark = judgementText(judgement)?.mark;
  if (mark) {
    const icon = element('span', mark);
    icon.setAttribute('aria-hidden', 'true');
    node.append(icon, ' ');
  }
  node.append(label);
  return node;
}

function metricRow(row, label, judgement) {
  const [before, after] = row.cells;
  const item = element('li');
  const heading = element('div', null, 'studio-evidence-line');
  heading.append(element('strong', label));
  const labels = { better: 'Better', worse: 'Worse', same: 'Unchanged',
    unclear: 'Overlapping ranges', 'not-judged': 'No range', unmatched: 'Not comparable' };
  if (judgement) heading.append(badge(judgement, labels[judgement]));
  const values = element('div', null, 'studio-evidence-line');
  const pair = element('span');
  const arrow = element('span', ' → ');
  arrow.setAttribute('aria-hidden', 'true');
  if (!judgement && before.display === after.display) {
    pair.textContent = before.display + ' in both versions';
  } else {
    pair.append(element('span', 'Baseline ', 'sr-only'), before.display, arrow,
      element('span', ' Proposal ', 'sr-only'), element('strong', after.display));
  }
  values.append(pair);
  if (after.change) values.append(element('span', after.change, 'studio-evidence-delta'));
  item.append(heading, values);
  if (!judgement && row.id === 'within-95') {
    item.append(element('span', 'This percentile needs at least ' + PERCENTILE_MINIMUM + ' completed requests in each version.', 'studio-notice'));
  }
  if (after.change && ['unclear', 'not-judged'].includes(judgement)) {
    item.append(element('span', row.direction === 'higher' ? 'Higher is better.' : 'Lower is better.', 'studio-notice'));
  }
  return item;
}

function addList(container, items, disclosure) {
  if (!items.length) return;
  const list = element('ul', null, 'studio-evidence-list');
  list.setAttribute('role', 'list');
  list.append(...items);
  if (!disclosure) return container.append(list);
  const details = element('details');
  details.append(element('summary', disclosure + ' (' + items.length + ')'), list);
  container.append(details);
}

function renderComparison(container, counts, table) {
  const changes = { better: [], worse: [], same: [], uncertain: [], other: [] };
  const differences = table.groups.filter(group => group.notes.some(Boolean));
  for (const group of differences) {
    container.append(element('p', group.label + ' · ' + group.notes.filter(Boolean).join(' ')));
  }
  if (table.loadChanged) container.append(element('p', 'Workloads differ in offered load. Only resource counts are judged.'));
  else if (differences.length) container.append(element('p', 'The offered load is unchanged. Only measurements defined the same way are compared.'));
  for (const group of table.groups) {
    for (const row of group.rows) {
      // Workload headlines and scenario checks are shown below with their own targets.
      if (!row.direction) continue;
      const { judgement } = row.cells[1];
      const label = group.id.startsWith('performance:') ? row.label + ' · ' + group.id.slice('performance:'.length) : row.label;
      const item = metricRow(row, label, judgement);
      if (judgement === 'unclear' || judgement === 'not-judged') {
        changes.uncertain.push(item);
      } else {
        (changes[judgement] ?? changes.other).push(item);
      }
    }
  }
  for (const result of ['better', 'worse']) {
    const n = changes[result].length;
    counts.append(' ', badge(n ? result : 'neutral', n + ' ' + result));
  }
  addList(container, [...changes.worse, ...changes.better]);
  if (changes.uncertain.length) {
    const details = element('details');
    details.append(element('summary', 'Uncertain (' + changes.uncertain.length + ')'),
      element('p', 'The run-to-run ranges overlap or a range is missing. The observed difference may be due to chance.'));
    addList(details, changes.uncertain);
    container.append(details);
  }
  addList(container, changes.same, 'Unchanged');
  addList(container, changes.other, 'Not compared');
}

function runHeadlines(container, { baseline, candidate }) {
  const outcomes = [];
  const checks = [];
  for (const [label, run] of [['Baseline', baseline], ['Candidate', candidate]]) {
    for (const { id, headline } of run.outcomes ?? []) {
      outcomes.push(element('li', label + ' · ' + id + ' — ' + headline));
    }
    if (!run.outcomes?.length) outcomes.push(element('li', label + (run.available ? ' · No workload outcomes.' : ' · No completed run.')));
    for (const check of run.checks ?? []) {
      const actual = check.actual == null ? '' : ' · ' + Number(check.actual.toPrecision(6)) + ' ' + check.unit;
      checks.push(element('li', label + ' · ' + check.id + ' · ' + check.target + ' · ' + check.status + actual));
    }
  }
  addList(container, checks, 'Quality attribute scenario checks');
  addList(container, outcomes);
}

/** One panel per chat. Local simulations never send a message or apply an edit. */
export function mountAssistantEvidence(panel) {
  const find = name => panel.querySelector('[data-evidence-' + name + ']');
  const counts = find('counts');
  const notice = find('notice');
  const run = find('run');
  const metrics = find('metrics');
  let request;
  let compare;

  function clear() {
    request?.abort();
    request = compare = undefined;
    run.hidden = true;
    counts.replaceChildren();
    metrics.replaceChildren();
    notice.textContent = '';
  }

  function show(draft) {
    clear();
    compare = draft.compare;
    run.hidden = !compare;
    run.textContent = 'Run comparison';
    if (draft.comparison) {
      const runs = draft.comparison.runs;
      notice.textContent = 'Baseline → Proposal · ' + runs + (runs === 1 ? ' run each' : ' runs each') +
        (draft.sameSettings ? '' : ' with baseline settings');
      renderComparison(metrics, counts, draft.comparison);
    } else {
      notice.textContent = (draft.sameSettings ? 'A simulation is missing.' : 'The experiment settings differ.') +
        ' Compare locally with the baseline settings. No API calls are needed.';
    }
    runHeadlines(metrics, draft);
  }

  run.addEventListener('click', async () => {
    if (request) {
      request.abort();
      return;
    }
    const controller = new AbortController();
    request = controller;
    run.textContent = 'Cancel comparison';
    notice.textContent = 'Running the local comparison…';
    try {
      const result = await compare(controller.signal);
      if (request !== controller) return;
      const focused = run === panel.ownerDocument.activeElement;
      show(result);
      if (focused) panel.querySelector('summary').focus();
    } catch (error) {
      if (request !== controller) return;
      request = undefined;
      run.textContent = 'Run comparison';
      notice.textContent = controller.signal.aborted ? 'Comparison cancelled.' : 'Comparison failed. ' + error.message;
    }
  });

  return { show, clear, cancel: () => request?.abort() };
}
