/**
 * The Compare versions view: the versions to compare, the reference, and the comparison of their runs.
 *
 * Every chosen version runs with the reference version's run settings, one after another, in the analysis worker.
 * A version whose run under those settings is kept in the run cache is not run again. The table, the sentence per
 * version and the lists of what differs come from the pure modules `version-comparison.mjs` and
 * `design-differences.mjs`; this module renders them and owns the form, the progress and the statuses.
 *
 * A comparison shows only runs of the designs as they are: a job stopped by Cancel, an edit or a switch shows
 * nothing, and a change of a compared version clears the table and stops a run still going, so that the next
 * comparison can start at once.
 *
 * host = {
 *   getProject(),                          // the project, with pending Properties edits applied
 *   runAux(action, payload, onResult, onStopped), // → false when the job could not start
 *   stopRun(),                             // stop the running job
 *   openVersion(name, trigger),            // → Promise<boolean>
 *   report(message),                       // a problem message above the workspace
 *   showRunProblems(issues, message),      // the open version's run problems, on its diagram
 *   runs,                                  // the editor's run cache: get(design, settings), put(design, settings, result)
 * }
 */
import { showStudioError } from './assistant-diagnostics.mjs';
import { inspectArchitecture, validateArchitecture } from './analysis.mjs';
import { canonicalJson, runKey } from './comparison-runs.mjs';
import { designDifferences, differenceText } from './design-differences.mjs';
import { element, number } from './editor-result-format.mjs';
import {
  comparisonModel, comparisonReference, comparisonTable, judgementText, versionSentence,
} from './version-comparison.mjs';

const statuses = {
  tooFew: 'Choose at least two versions to compare.',
  noReference: 'Check the reference version to compare with it.',
  stopped: 'The comparison stopped before every version ran. Choose Run and compare again.',
  changed: 'A version changed. Choose Run and compare to refresh the comparison.',
};

/** "a", "a and b", "a, b and c". */
function joinNames(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The sentence that states the run settings every version ran with. */
function settingsSentence(reference, { horizonMs, replications, seed, observationStartMs = 0, observationEndMs = horizonMs }) {
  return `Every version ran with the run settings of ${reference}: ${number(horizonMs)} ms simulated, ${number(replications)} ${replications === 1 ? 'run' : 'runs'}, `
    + `seed ${number(seed)}, observation window ${number(observationStartMs)} to ${number(observationEndMs)} ms.`;
}

/** A version cell: its value, its difference from the reference, and the judgement in words with a mark that is not read out. */
function versionCell({ display, change, judgement }, runs) {
  const cell = element('td');
  const parts = [element('span', display, 'studio-comparison-value')];
  if (change) parts.push(element('span', change, 'studio-comparison-change'));
  const judged = judgementText(judgement, runs);
  if (judged) {
    const words = element('span', null, 'studio-comparison-judgement');
    words.dataset.judgement = judgement;
    if (judged.mark) {
      const mark = element('span', judged.mark, 'studio-comparison-mark');
      mark.setAttribute('aria-hidden', 'true');
      words.append(mark, ' ');
    }
    words.append(element('span', judged.words));
    parts.push(words);
  }
  // Spaces between the parts keep them apart in the cell's accessible text.
  cell.append(...parts.flatMap((part, index) => (index ? [' ', part] : [part])));
  return cell;
}

/** One row group per quality attribute: a row naming the group with each version's note, then the measures. */
function tableGroup(group, index, runs) {
  const body = element('tbody');
  const heading = element('th', group.label);
  heading.scope = 'rowgroup';
  heading.id = `architecture-studio-comparison-group-${index}`;
  body.setAttribute('aria-labelledby', heading.id);
  const headingRow = body.insertRow();
  headingRow.className = 'studio-comparison-group';
  headingRow.append(heading, ...group.notes.map(note => element('td', note ?? '')));
  for (const row of group.rows) {
    const line = body.insertRow();
    const label = element('th', row.label);
    label.scope = 'row';
    const [reference, ...others] = row.cells;
    line.append(label, element('td', reference.display), ...others.map(cell => versionCell(cell, runs)));
  }
  return body;
}

function comparisonGrid(names, table) {
  const region = element('div', null, 'studio-table-scroll studio-comparison-table');
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', 'Quality attributes by version table');
  region.tabIndex = 0;
  const grid = element('table');
  grid.append(element('caption', 'Quality attributes by version'));
  const header = grid.createTHead().insertRow();
  for (const name of ['Measure', `${names[0]} (reference)`, ...names.slice(1)]) {
    const cell = element('th', name);
    cell.scope = 'col';
    header.append(cell);
  }
  grid.append(...table.groups.map((group, index) => tableGroup(group, index, table.runs)));
  region.append(grid);
  return region;
}

/** What differs in each other version's document from the reference's, with a way to open that version. */
function differenceSection(compared, openVersion) {
  const [reference, ...others] = compared;
  const section = element('div', null, 'studio-comparison-differences');
  section.append(element('h3', `What differs from ${reference.name}`));
  others.forEach(({ name, version }, index) => {
    const heading = element('h4', name);
    heading.id = `architecture-studio-comparison-differences-${index}`;
    const differences = designDifferences(reference.version.design, version.design);
    const content = differences.length ? element('ul') : element('p', 'No difference in the design.');
    if (differences.length) {
      content.setAttribute('aria-labelledby', heading.id);
      content.append(...differences.map(difference => element('li', differenceText(difference))));
    }
    const open = element('button', `Open version ${name}`);
    open.type = 'button';
    open.addEventListener('click', () => void openVersion(name, open));
    const actions = element('div', null, 'studio-actions');
    actions.append(open);
    section.append(heading, content, actions);
  });
  return section;
}

/** The sentence that names the versions whose own run settings differ from the ones the comparison used. */
function ownSettingsSentence(names) {
  return names.length === 1
    ? `${names[0]} has other run settings of its own, which this comparison does not use.`
    : `${joinNames(names)} have other run settings of their own, which this comparison does not use.`;
}

/** The summary sentence of every version but the reference, as a list named by its heading. */
function summarySection(compared, table) {
  const heading = element('h4', 'Summary by version');
  heading.id = 'architecture-studio-comparison-summary';
  const list = element('ul', null, 'studio-comparison-summary');
  list.setAttribute('aria-labelledby', heading.id);
  list.append(...compared.slice(1).map(({ name }, index) => element('li', versionSentence(table, index + 1, name))));
  return [heading, list];
}

export function mountVersionComparison(root, host) {
  const find = name => root.querySelector(`[data-studio-comparison-${name}]`);
  const single = find('single');
  const form = find('form');
  const chosen = find('versions');
  const legend = chosen.querySelector('legend');
  const referenceSelect = find('reference');
  const status = find('status');
  const results = find('results');
  // Each comparison and each clearing starts a new generation; a run of an older generation is ignored.
  let generation = 0;
  // The comparison running or shown: { names, settings, keys }, the run key of each version when it started.
  let current;
  let shownNames = [];
  // Whether a run of this view's comparison is going in the analysis worker.
  let running = false;

  function clearComparison(message = '') {
    generation += 1;
    if (running) {
      running = false;
      host.stopRun();
    }
    current = undefined;
    results.replaceChildren();
    results.removeAttribute('data-studio-comparison-ready');
    if (message === statuses.tooFew || message === statuses.noReference) showStudioError(status, message);
    else status.textContent = message;
  }

  const versionNamed = (project, name) => project.versions.find(version => version.name === name);
  /** The run key of each of `names` under `settings`; a missing version has none. */
  const runKeys = (project, names, settings) => JSON.stringify(names.map(name => {
    const version = versionNamed(project, name);
    return version ? [runKey(version.design, settings), version.design.review?.scenarios] : null;
  }));

  /** One checkbox per version, keeping the choices made; a new version starts checked. */
  function renderChoices(project) {
    const names = project.versions.map(version => version.name);
    if (JSON.stringify(names) === JSON.stringify(shownNames)) return;
    const unchecked = new Set([...chosen.querySelectorAll('input:not(:checked)')].map(box => box.value));
    chosen.replaceChildren(legend, ...names.map((name, index) => {
      const choice = element('div', null, 'studio-comparison-choice');
      const box = element('input');
      box.type = 'checkbox';
      box.id = `architecture-studio-comparison-version-${index}`;
      box.value = name;
      box.checked = !unchecked.has(name);
      const label = element('label', name);
      label.htmlFor = box.id;
      choice.append(box, label);
      return choice;
    }));
    const reference = names.includes(referenceSelect.value) ? referenceSelect.value : comparisonReference(project);
    referenceSelect.replaceChildren(...names.map(name => new Option(name, name)));
    referenceSelect.value = reference;
    shownNames = names;
  }

  /** Follow a change of the project: a change of any compared version clears the comparison, running or shown. */
  function update(project) {
    const several = project.versions.length > 1;
    single.hidden = several;
    form.hidden = !several;
    renderChoices(project);
    if (current && (!several || runKeys(project, current.names, current.settings) !== current.keys)) clearComparison(statuses.changed);
  }

  function showComparison(project) {
    const { names, settings } = current;
    const compared = names.map(name => {
      const version = versionNamed(project, name);
      const design = comparisonModel(version.design, settings);
      return { name, version, design, inspection: inspectArchitecture(design), result: host.runs.get(version.design, settings) };
    });
    if (compared.some(entry => !entry.result)) return clearComparison(statuses.changed);
    const table = comparisonTable(compared);
    const differing = compared.slice(1).filter(({ version }) => canonicalJson(version.design.experiment) !== canonicalJson(settings));
    results.replaceChildren(
      element('h3', `Comparison of ${number(compared.length)} versions`),
      element('p', settingsSentence(names[0], settings)),
      ...(differing.length ? [element('p', ownSettingsSentence(differing.map(({ name }) => name)))] : []),
      comparisonGrid(names, table),
      ...summarySection(compared, table),
      differenceSection(compared, host.openVersion),
    );
    results.setAttribute('data-studio-comparison-ready', '');
    status.textContent = `Compared ${number(compared.length)} versions.`;
    return true;
  }

  /** The first version of `names` that cannot run under `settings`, reported; true when every one can run. */
  function everyVersionRuns(project, names, settings) {
    for (const name of names) {
      const issues = validateArchitecture(comparisonModel(versionNamed(project, name).design, settings), { forRun: true });
      if (!issues.length) continue;
      const notice = `Version “${name}” needs a correction before it can run`;
      if (name === project.open) host.showRunProblems(issues, `${notice}.`);
      else host.report(`${notice}: ${issues[0].message}`);
      return false;
    }
    return true;
  }

  /**
   * Run every checked version without a kept run under the reference's settings, one after another, then show them.
   * `shown()` hears that the table is shown; `notShown()` that this comparison ended without it.
   */
  function compare({ shown = () => {}, notShown = () => {} } = {}) {
    const project = host.getProject();
    const reference = referenceSelect.value;
    const checked = new Set([...chosen.querySelectorAll('input:checked')].map(box => box.value));
    const stop = message => {
      clearComparison(message);
      notShown();
    };
    if (checked.size < 2) return stop(statuses.tooFew);
    if (!checked.has(reference)) return stop(statuses.noReference);
    const names = [reference, ...shownNames.filter(name => name !== reference && checked.has(name))];
    const settings = versionNamed(project, reference).design.experiment;
    clearComparison();
    if (!everyVersionRuns(project, names, settings)) return notShown();
    current = { names, settings, keys: runKeys(project, names, settings) };
    const submitted = generation;
    const pending = names.filter(name => !host.runs.get(versionNamed(project, name).design, settings));
    const runNext = index => {
      if (submitted !== generation) return notShown();
      if (index === pending.length) {
        if (showComparison(host.getProject())) {
          host.shareEvidence('versions', current);
          shown();
        } else notShown();
        return;
      }
      const name = pending[index];
      const { design } = versionNamed(project, name);
      // Two versions with one design need one run.
      if (host.runs.get(design, settings)) return runNext(index + 1);
      status.textContent = `Running ${name} (${number(index + 1)} of ${number(pending.length)})…`;
      const started = host.runAux('compare-run', { model: comparisonModel(design, settings) }, result => {
        running = false;
        host.runs.put(design, settings, result);
        runNext(index + 1);
      }, () => {
        running = false;
        if (submitted === generation) clearComparison(statuses.stopped);
        notShown();
      });
      running = started;
      if (!started) stop();
    };
    runNext(0);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    compare();
  });

  return {
    update,
    /** The comparison on show, { names (the reference first), settings }, or null while none is shown. */
    shown: () => (current && results.hasAttribute('data-studio-comparison-ready')
      ? { names: [...current.names], settings: current.settings } : null),
    /** Compare the checked versions as Run and compare does; resolves once the table is shown, rejects when it is not. */
    run: () => new Promise((resolve, reject) => compare({
      shown: resolve,
      notShown: () => reject(new Error(status.textContent || 'The comparison did not finish.')),
    })),
    showLinked(evidence, project) {
      if (running) return;
      if (runKeys(project, evidence.names, evidence.settings) !== evidence.keys) return;
      if (current?.keys === evidence.keys && current.names.join('\n') === evidence.names.join('\n') &&
          results.hasAttribute('data-studio-comparison-ready')) return;
      current = evidence;
      showComparison(project);
    },
  };
}
