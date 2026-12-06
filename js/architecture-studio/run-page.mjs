// The page where a student writes a design's handlers in Python and runs the whole system
// (/SEBook/tools/architecture-studio-run). It takes the design from the Studio (run-handover.mjs), runs the simulator
// on it in the Studio's worker, builds the tutorial (code-run-tutorial.mjs) and starts the tutorial runtime with it.
// It carries over the work of an earlier tutorial of the same design, and prints the instructions, the student's files
// and the last results. Opened without a design, it says how to open it from the Studio.
import { parseDesignDsl, printDesignDsl, validateArchitecture } from './analysis.mjs';
import { comparisonRows } from './code-run-results.mjs';
import { buildRunTutorial, carriedFiles, typeSignatures } from './code-run-tutorial.mjs';
import { runMessages, runPayloadKey, runPayloadWindowPrefix } from './run-handover.mjs';

/**
 * The earlier tutorials of each design, by tutorial id: the design's name, when it was last opened, and its
 * `typeSignatures`, so that a changed design can find the work to carry over. Listed on /cookies/.
 */
const designsKey = 'architecture-studio-run-designs';
const keptDesigns = 20;
const progressKey = id => `tutorial-progress-${id}`;
/** How long the page waits for its opener's design before it says how to open it. */
const handoverWaitMs = 3000;
const pythonSources = {
  frameworkSource: 'code-frameworks/python/studio_framework.py',
  platformSource: 'code-frameworks/python/studio_platform.py',
  checksSource: 'code-frameworks/python/studio_checks.py',
};

const find = name => document.querySelector(`[data-studio-run-${name}]`);
const status = find('status');
const workspace = document.getElementById('studio-run-workspace');
const urls = workspace.dataset;

function say(message, { error = false } = {}) {
  status.textContent = message;
  status.classList.toggle('is-error', error);
}

function announce(type, extra = {}) {
  if (window.opener && !window.opener.closed) window.opener.postMessage({ type, ...extra }, window.location.origin);
}

// ---- The design, kept for a reload of this tab ----------------------------------------------------------------

/**
 * Whether this load reloads the tab: the reader's reload, a return through history, or the isolation reload, which
 * navigates to the page with the isolation marker in its query (js/coi-serviceworker-client.js).
 */
function reloaded() {
  const [navigation] = performance.getEntriesByType?.('navigation') ?? [];
  return ['reload', 'back_forward'].includes(navigation?.type)
    || new URL(window.location.href).searchParams.has('sebook-coi');
}

/** Existing run tabs may still have a JSON envelope from an earlier Studio build. */
function decodeKeptDesign(source) {
  if (!source) return null;
  return source.trimStart().startsWith('{') ? JSON.parse(source).model : parseDesignDsl(source);
}

/**
 * The design handed to this tab in its window name, else, on a reload, the one this tab kept. A tab opened with
 * window.open starts with a copy of its opener's session storage, which may hold an older design: a first load never
 * reads it. The window name cannot carry a reload, since the isolation reload clears it.
 */
function storedDesign() {
  const name = String(window.name || '');
  if (name.startsWith(runPayloadWindowPrefix)) {
    try {
      return decodeKeptDesign(name.slice(runPayloadWindowPrefix.length));
    } catch {
      return null;
    } finally {
      window.name = '';
    }
  }
  if (!reloaded()) return null;
  try {
    return decodeKeptDesign(sessionStorage.getItem(runPayloadKey));
  } catch {
    return null;
  }
}

/** Keep the design in this tab's session storage, so that a reload rebuilds the same tutorial. */
function keepDesign(model) {
  try {
    sessionStorage.setItem(runPayloadKey, printDesignDsl(model));
    return true;
  } catch {
    return false;
  }
}

// ---- Earlier tutorials of the design ---------------------------------------------------------------------------

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Before a design's tutorial first opens: the work of the most recent earlier tutorial of a design of the same name,
 * written as this tutorial's saved progress, so that the runtime restores it. Returns what was carried and what not
 * whenever an earlier tutorial with saved work was found, even when nothing could be carried, so that the student is
 * told; null when there was none.
 */
function carryOver(model, tutorialId) {
  const designs = readJson(designsKey) ?? {};
  const earlier = localStorage.getItem(progressKey(tutorialId)) === null && Object.entries(designs)
    .filter(([id, entry]) => id !== tutorialId && entry?.name === model.title && readJson(progressKey(id)))
    .sort(([, left], [, right]) => right.openedAt - left.openedAt)[0];
  let carried = null;
  if (earlier) {
    const progress = readJson(progressKey(earlier[0]));
    carried = carriedFiles({ types: earlier[1].types, files: progress.files }, model);
    if (carried.carried.length) {
      const files = Object.fromEntries(Object.entries(carried.files)
        .map(([path, content]) => [path, { content, language: 'python' }]));
      localStorage.setItem(progressKey(tutorialId), JSON.stringify({ step: 0, files, stepFiles: {},
        stepsUnlocked: [0], stepsVisited: [], stepsPassed: [], quizPassed: [] }));
    }
  }
  designs[tutorialId] = { name: model.title, openedAt: Date.now(), types: typeSignatures(model) };
  const kept = Object.entries(designs).sort(([, left], [, right]) => right.openedAt - left.openedAt).slice(0, keptDesigns);
  localStorage.setItem(designsKey, JSON.stringify(Object.fromEntries(kept)));
  return carried;
}

function showCarried({ carried, regenerated }) {
  const files = paths => paths.join(', ');
  find('carried-text').textContent = [
    carried.length ? `Carried over from your earlier work on this design: ${files(carried)}.`
      : 'Nothing was carried over from your earlier work on this design.',
    ...(regenerated.length ? [`Started from new stubs, because their component types changed or had no saved work: ${
      files(regenerated)}.`] : []),
    'Your earlier work stays saved under that version of the design.',
  ].join(' ');
  find('carried').hidden = false;
}

// ---- What the tutorial is built from ----------------------------------------------------------------------------

/** The engine's results for the design's experiment, from the Studio's worker, so that the page stays responsive. */
function analyzed(model) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    });
    worker.addEventListener('error', () => {
      worker.terminate();
      reject(new Error('The simulator could not run.'));
    });
    worker.postMessage({ action: 'analyze', model });
  });
}

async function readSources() {
  const entries = await Promise.all(Object.entries(pythonSources).map(async ([name, file]) => {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error(`The Python framework could not be loaded (${response.status}).`);
    return [name, await response.text()];
  }));
  return Object.fromEntries(entries);
}

// ---- The last run's comparison with the simulator ----------------------------------------------------------------

/** Show the comparison the last Run wrote (comparison.json), or hide the table when the run wrote none. */
async function showComparison({ readFile }) {
  const section = find('comparison');
  const text = await readFile('comparison.json');
  let comparison = null;
  try {
    comparison = text ? JSON.parse(text) : null;
  } catch {
    comparison = null;
  }
  if (!comparison) {
    section.hidden = true;
    return;
  }
  const rows = comparisonRows(comparison);
  const count = verdict => rows.filter(row => row.verdict === verdict).length;
  find('comparison-summary').textContent = `Last run compared with the simulator: ${count('matches')} match, ${
    count('differs')} differ, ${count('not compared')} not compared`;
  const { relative, interval } = comparison.tolerance;
  find('comparison-tolerance').textContent = `A metric matches within the simulator's ${Math.round(interval * 100)} % `
    + `interval or within ${Math.round(relative * 100)} % of its mean, whichever is wider.`;
  find('comparison-rows').replaceChildren(...rows.map(row => {
    const line = element('tr');
    const metric = element('th');
    metric.scope = 'row';
    // A long metric name breaks after its dots on a narrow screen, never inside a word.
    row.metric.split('.').forEach((part, index, parts) => {
      metric.append(index < parts.length - 1 ? `${part}.` : part);
      if (index < parts.length - 1) metric.append(element('wbr'));
    });
    line.append(metric, element('td', row.run), element('td', row.simulator),
      element('td', row.verdict, `studio-run-verdict is-${row.verdict.replace(' ', '-')}`), element('td', row.reason));
    return line;
  }));
  section.hidden = false;
  section.open = true;
}

// ---- Print ------------------------------------------------------------------------------------------------------

function element(tag, text, className) {
  const created = document.createElement(tag);
  if (text !== undefined) created.textContent = text;
  if (className) created.className = className;
  return created;
}

function codeBlock(text) {
  const pre = element('pre');
  pre.append(element('code', text));
  return pre;
}

/** The printed copy: every step's instructions, the student's files as they are now, and the last output. */
function preparePrint(tutorial, config) {
  const copy = find('print');
  const parts = [];
  config.steps.forEach((step, index) => {
    const section = element('section');
    section.append(element('h2', `Step ${index + 1}: ${step.title}`));
    const instructions = element('div');
    instructions.innerHTML = step.instructionsHTML;
    section.append(instructions);
    parts.push(section);
  });
  const files = element('section');
  files.append(element('h2', 'Your files'));
  for (const file of config.steps[0].files.filter(each => !each.readonly)) {
    const current = tutorial.editorModels?.[file.path]?.model?.getValue?.() ?? file.content;
    files.append(element('h3', file.path), codeBlock(current));
  }
  parts.push(files);
  const output = workspace.querySelector('[role="region"][aria-label="Program output"]')?.textContent.trim();
  const results = element('section');
  results.append(element('h2', 'Last results'), output ? codeBlock(output) : element('p', 'Nothing has run yet.'));
  if (!find('comparison').hidden) {
    const table = find('comparison').querySelector('table').cloneNode(true);
    table.querySelector('caption').removeAttribute('id');
    results.append(table);
  }
  parts.push(results);
  copy.replaceChildren(...parts);
}

function printWith(tutorial, config) {
  window.addEventListener('beforeprint', () => preparePrint(tutorial, config));
  const printing = window.matchMedia('print');
  printing.addEventListener('change', event => {
    if (event.matches) preparePrint(tutorial, config);
  });
  if (printing.matches) preparePrint(tutorial, config);
}

// ---- Start ------------------------------------------------------------------------------------------------------

const instructorMode = new URLSearchParams(window.location.search).get('instructor-mode') === 'true';

async function start(model) {
  find('design').textContent = `Design: ${model.title}`;
  say('Running the simulator on the design’s experiment…');
  const [analysis, sources] = await Promise.all([analyzed(model), readSources()]);
  const config = buildRunTutorial(model, analysis, sources);
  const carried = carryOver(model, config.tutorialId);
  if (carried) showCarried(carried);
  say('Loading Python…');
  const tutorial = new window.TutorialCode(workspace, {
    ...config,
    instructorMode,
    workerPath: urls.workerPath,
    tabPopupUrl: urls.tabPopup,
    instructionsPopupUrl: urls.instructionsPopup,
    panePopupUrl: urls.panePopup,
    outputPopupUrl: urls.outputPopup,
    debuggerPopupUrl: urls.debuggerPopup,
    onRunComplete: result => showComparison(result).catch(error => console.error('The comparison could not be shown:', error)),
  });
  printWith(tutorial, config);
  await tutorial.start();
  say('Ready.');
}

/** The design to build from: a design document the engine can run, or a message saying why not. */
function problemWith(model) {
  if (!model || typeof model !== 'object') return 'The page did not receive a design.';
  const [issue] = validateArchitecture(model, { forRun: true });
  return issue ? `This design cannot run yet (${issue.path}: ${issue.message}). Fix it in Architecture Studio first.` : null;
}

function fail(error) {
  const message = error instanceof Error ? error.message : String(error);
  say(message, { error: true });
  announce(runMessages.error, { message });
}

/**
 * Build the tutorial for `model`. The debugger needs cross-origin isolation; when the page does not have it yet, the
 * isolation service worker reloads the page, which then finds the design in its tab.
 */
function boot(model) {
  find('direct').hidden = true;
  const problem = problemWith(model);
  if (problem) {
    fail(problem);
    find('direct').hidden = false;
    return;
  }
  const kept = keepDesign(model);
  announce(runMessages.received);
  if (!window.crossOriginIsolated && kept && window.SEBookCoiServiceWorker) {
    say('Preparing the Python debugger…');
    window.SEBookCoiServiceWorker.ensure({
      workerUrl: urls.isolationWorker,
      requiresIsolation: true,
      onFailure: () => start(model).catch(fail),
    });
    return;
  }
  start(model).catch(fail);
}

function showHowToOpen() {
  say('No design was handed over.');
  find('direct').hidden = false;
}

/** Wait for the opener's design, announcing that the page is ready for it; without an opener, say how to open it. */
function awaitDesign() {
  let received = false;
  const ready = window.setInterval(() => announce(runMessages.ready), 500);
  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.source !== window.opener) return;
    if (event.data?.type !== runMessages.design) return;
    if (received) {
      announce(runMessages.received);
      return;
    }
    received = true;
    window.clearInterval(ready);
    try {
      boot(typeof event.data.source === 'string' ? parseDesignDsl(event.data.source) : event.data.model);
    } catch (error) {
      fail(error);
    }
  });
  announce(runMessages.ready);
  if (!window.opener) {
    window.clearInterval(ready);
    showHowToOpen();
    return;
  }
  window.setTimeout(() => {
    if (received) return;
    window.clearInterval(ready);
    showHowToOpen();
  }, handoverWaitMs);
}

const kept = storedDesign();
if (kept) boot(kept);
else awaitDesign();
