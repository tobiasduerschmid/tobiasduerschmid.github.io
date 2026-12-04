import { inspectArchitecture, traceDefinitionIds, validateArchitecture } from './analysis.mjs';
import {
  MAXIMUM_PROJECT_BYTES, openEntry, parseProject, projectDocument, projectOf, switchVersion, withOpenDesign,
} from './project-versions.mjs';
import { downloadJson, fileName } from './editor-download.mjs';
import { renderStudioForms } from './editor-forms.mjs';
import { renderStudioPrintSummary, renderStudioResults } from './editor-results.mjs';
import { mountStudioTools } from './editor-tools.mjs';
import { studioExamples } from './examples.mjs';
import { mountStudioHints } from './editor-hints.mjs';
import { blankModel } from './model.mjs';
import { diagramViewKey, diagramViews, mountDiagramEditor } from './diagram-editor.mjs';
import { shownLocation } from './monitoring-filter.mjs';
import { diagramProblems, recordedConnection, runAdvisories } from './diagram-issues.mjs';
import { mountStudioProblems, mountStudioReadiness } from './editor-problems.mjs';
import { mountArchitectureReview } from './editor-review.mjs';
import { mountStudioFind } from './editor-find.mjs';
import { mountStudioFullScreen } from './editor-full-screen.mjs';
import { mountStudioGuide } from './editor-guide.mjs';
import { mountVersionPanel } from './editor-versions.mjs';
import { mountVersionComparison } from './editor-version-comparison.mjs';
import { createRunCache } from './comparison-runs.mjs';
import { comparisonModel, versionOutcomes } from './version-comparison.mjs';

const storageKey = 'architecture-studio-draft';
const historyLimit = 50;

function semanticDocument({ diagramLayout, ...design }) {
  return JSON.stringify(design);
}
function simulationInputs({ diagramLayout, review, ...design }) {
  return JSON.stringify(design);
}

/** The project in the browser draft, which holds a plain design or a project of versions. */
function readDraft() {
  const fallback = projectOf(structuredClone(studioExamples[0].model));
  let stored;
  try {
    stored = localStorage.getItem(storageKey);
  } catch {
    return { project: fallback, stored: null, notice: 'Saving is unavailable in this browser. Download JSON to keep a copy.' };
  }
  if (!stored) return { project: fallback, stored };
  try {
    return { project: parseProject(stored), stored };
  } catch {
    return { project: fallback, stored, notice: 'The saved draft could not be opened. The relay example is open.' };
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : 'The design could not be opened.';
}

function historyShortcut(event) {
  const target = event.target;
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey === event.metaKey ||
    !(target instanceof Element) || target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], dialog[open]')) return;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
}

/** On a phone the view tabs scroll sideways in one row: keep the pressed tab in that row's visible part. */
function revealPressedTab(strip) {
  const tab = strip.querySelector('[aria-pressed="true"]');
  if (!tab) return;
  const visible = strip.getBoundingClientRect();
  const bounds = tab.getBoundingClientRect();
  if (bounds.left < visible.left) strip.scrollLeft -= visible.left - bounds.left;
  else if (bounds.right > visible.right) strip.scrollLeft += bounds.right - visible.right;
}

function mountStudio(root) {
  mountStudioHints(root);
  const find = name => root.querySelector(`[data-studio-${name}]`);
  const title = find('title');
  const counts = find('counts');
  const saveStatus = find('save-status');
  const runStatus = find('run-status');
  const diagnostics = find('diagnostics');
  const runButton = find('run');
  const cancelButton = find('cancel');
  const undoButton = find('undo');
  const redoButton = find('redo');
  const downloadVersionButton = find('download-version');
  const nameInput = find('name-form').querySelector('input');
  const example = find('example');
  const results = find('results');
  const returnButton = find('return-to-request');
  const canvasControls = find('canvas-controls');
  const views = [...root.querySelectorAll('[data-studio-view]')];
  const viewTabs = root.querySelector('.studio-view-switch');
  const panels = [...root.querySelectorAll('[data-studio-panel]')];
  const draft = readDraft();
  const selections = new Map();
  // The open version's history; every other version's history and latest run wait in `otherVersions`.
  let undoStack = [];
  let redoStack = [];
  let lastHistoryGroup;
  // The open version's latest own run, { inputs, result }, shown again when the version is opened unchanged.
  let latestRun;
  const otherVersions = new Map();
  // Every version of the design; `model` is always the open version's design.
  let project = draft.project;
  let model = openEntry(project).design;
  let inspection = inspectArchitecture(model);
  let lastStored = draft.stored;
  let revision = 0;
  let incomingFile = 0;
  let hasDraft = Boolean(draft.stored && !draft.notice);
  // 'none' before the first run of this design, 'current' while results describe it, 'stale' after an edit.
  let runState = 'none';
  // The version the open one's results are compared with: a name, '' for none, or undefined for the default, its `from`.
  let compareWithChoice;
  let worker;
  // Called once when the running job ends without a result: cancelled, failed, or stopped by an edit or a switch.
  let jobStopped;
  // Runs of any version under given run settings, for the page session: the open version's own runs and comparison runs.
  const runs = createRunCache();
  let readinessIssues = [];
  let runProblems = [];
  let showEmptyWorkload = false;
  let waitingForRepair = false;
  let requestLink;
  const showProblems = mountStudioProblems(diagnostics, showDiagramLocation);
  const showReadiness = mountStudioReadiness(root, showDiagramLocation);

  function showDiagramLocation(location, { returnTo } = {}) {
    // A monitoring element shown in the Architecture moves to Availability, which shows it.
    const target = shownLocation(model, location);
    // Views nested in Library (a component's behavior, a connector type's elements) open under the Library section.
    const section = ['behavior', 'connector'].includes(target.view.kind) ? 'library' : diagramViewKey(target.view);
    openView(section ?? target.view.kind);
    if (returnTo && results.contains(returnTo)) {
      requestLink = returnTo;
      returnButton.hidden = false;
    }
    diagram.revealProblem(target);
    refreshGuide();
  }

  function refreshGuide() {
    guide.update({ model, issues: readinessIssues, run: runState, emptyCanvas: diagram.showsEmptyArchitecture() });
  }

  function performGuideAction(action) {
    if (action.kind === 'run') runSimulation();
    else if (action.kind === 'add') diagram.addTool(action.view, action.tool);
    else if (action.kind === 'locate') showDiagramLocation(action.target);
    else if (diagramViews.has(action.view)) showDiagramLocation({ view: diagramViews.get(action.view), tool: action.tool });
    else openView(action.view, { focus: true });
  }

  function openProject() {
    find('project').open = true;
    example.focus();
  }

  function clearRequestLink() {
    requestLink = undefined;
    returnButton.hidden = true;
  }

  function returnToRequest() {
    if (!requestLink || !results.contains(requestLink)) return false;
    const link = requestLink;
    clearRequestLink();
    openView('results');
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'center' });
    return true;
  }

  function report(message = '', target, actions) {
    showProblems(runProblems, message ? { message, target, actions } : undefined);
    diagram.markProblems(runProblems);
  }

  function reportIssues(issues, candidate = model) {
    const problems = diagramProblems(candidate, issues);
    saveStatus.textContent = '';
    showProblems(problems, { message: 'Edit rejected. Correct the reported issue to save the edit.' });
    diagram.markProblems(problems);
  }

  function confirm(request) {
    return window.SebookConfirmation.confirm(request);
  }

  function openView(view, { focus = false } = {}) {
    diagram.flushProperties();
    const visual = diagramViews.has(view);
    canvasControls.hidden = !visual;
    let active;
    for (const panel of panels) {
      panel.hidden = panel.dataset.studioPanel !== (visual ? 'diagram' : view);
      if (!panel.hidden) active = panel;
    }
    for (const button of views) {
      button.setAttribute('aria-pressed', String(button.dataset.studioView === view));
    }
    revealPressedTab(viewTabs);
    if (visual) diagram.show(view);
    for (const menu of root.querySelectorAll('.studio-primary-bar details[open], [data-studio-readiness][open], [data-studio-version][open]')) menu.open = false;
    if (focus && !visual) active?.querySelector('h2')?.focus();
    refreshGuide();
  }

  const tools = mountStudioTools(root, {
    getModel: () => model, getInspection: () => inspection,
    replaceModel(next, notice, { replaceLayout = false } = {}) {
      if (!replaceLayout && model.diagramLayout !== undefined) next = { ...next, diagramLayout: model.diagramLayout };
      return commit(next, { notice });
    },
    openView, report, runAux: startJob, openProperty, showDiagramLocation, selection: () => diagram.selection(),
    addWatchdog: method => diagram.addWatchdog(method),
    showCode: target => diagram.showCodeFrom(target, 'design'),
  });

  const diagram = mountDiagramEditor(root, {
    commit, report, openView, showDiagramLocation, confirm, openDefinition: tools.openDefinition,
    getInspection: () => inspection, useTactic: tools.useTactic, editTactic: tools.editTactic, openStyles: tools.openStyles,
  });

  /** Open the element at `target` with its property `field` focused; a `value` is set there first, as one edit. */
  function openProperty(target, property, options) {
    showDiagramLocation(target, options);
    diagram.changeProperty(property);
  }
  const guide = mountStudioGuide(root, { act: performGuideAction, openProject });
  const review = mountArchitectureReview(root, { commit });
  const versionPanel = mountVersionPanel(root, {
    getProject() {
      diagram.flushProperties();
      return project;
    },
    openVersion, changeProject, confirm, examples: studioExamples,
  });
  const comparison = mountVersionComparison(root, {
    getProject() {
      diagram.flushProperties();
      return project;
    },
    runAux: startJob, stopRun: stopJob, openVersion, report, runs,
    /** Show the problems that keep the open version from running, on its diagram, with `message`. */
    showRunProblems(issues, message) {
      runProblems = diagramProblems(model, issues);
      report(message);
    },
  });
  mountStudioFullScreen(root, { onChange: active => { if (!active) diagram.closePropertiesDrawer(); } });
  mountStudioFind(root, {
    readModel: () => model,
    reveal: showDiagramLocation,
    beforeOpen() {
      diagram.flushProperties();
      diagram.cancelGesture();
    },
  });

  function saveDraft(notice) {
    try {
      if (localStorage.getItem(storageKey) !== lastStored) {
        saveStatus.textContent = 'The saved design changed in another tab. Download this design to keep your local changes.';
        return;
      }
      const encoded = JSON.stringify(projectDocument(project));
      localStorage.setItem(storageKey, encoded);
      lastStored = encoded;
      saveStatus.textContent = notice ? `${notice} Draft saved in this browser.` : 'Draft saved in this browser.';
    } catch {
      saveStatus.textContent = 'This draft could not be saved in your browser. Download JSON to keep a copy.';
    }
  }

  function renderProjectControls() {
    downloadVersionButton.hidden = project.versions.length < 2;
    versionPanel.update(project);
    comparison.update(project);
  }

  function renderModel(focus, resetProject = false) {
    renderProjectControls();
    title.textContent = model.title;
    nameInput.value = model.title;
    const { instances, connections, workloads } = inspection.model;
    const namedConnectors = inspection.namedConnectors?.length ?? 0;
    const connectorCount = namedConnectors ? ` · Named connectors: ${namedConnectors}` : '';
    counts.textContent = `Instances: ${instances.length} · Connections: ${connections.length}${connectorCount} · Workloads: ${workloads.length}`;
    renderStudioForms(root, model, { selections, commit, confirm, inspection });
    renderStudioPrintSummary(find('print-summary'), inspection);
    tools.refresh();
    review.update(model, resetProject);
    if (resetProject) showEmptyWorkload = false;
    const issues = validateArchitecture(model, { forRun: true });
    readinessIssues = issues;
    const allProblems = diagramProblems(model, issues);
    const shouldShowWorkload = showEmptyWorkload || model.workloads.length;
    runProblems = allProblems.filter((_, index) => shouldShowWorkload || issues[index].path !== 'workloads');
    showReadiness(allProblems, instances.length === 0);
    if (waitingForRepair && !runProblems.length) {
      waitingForRepair = false;
      runStatus.textContent = '';
    }
    showProblems(runProblems);
    diagram.update(model, { reset: resetProject, problems: runProblems });
    refreshGuide();
    if (focus) {
      const restored = [...root.querySelectorAll('[data-studio-focus]')]
        .find(element => element.dataset.studioFocus === focus);
      restored?.focus();
    }
  }

  function clearResults(stale = false) {
    clearRequestLink();
    runState = stale ? 'stale' : 'none';
    review.evidence(undefined);
    diagram.clearResults();
    const message = document.createElement('p');
    message.textContent = stale ? 'Results are stale. Run the current design again.' : 'Run a simulation to see results here.';
    results.replaceChildren(message);
    results.removeAttribute('data-studio-result-ready');
  }

  function renderHistory() {
    undoButton.setAttribute('aria-disabled', String(undoStack.length === 0));
    redoButton.setAttribute('aria-disabled', String(redoStack.length === 0));
  }

  /** Make `next` the open version's design; `replacement` is a whole new project whose open design is `next`. */
  function setModel(next, replacement) {
    project = replacement ?? withOpenDesign(project, next);
    model = next;
  }

  function commit(next, { selection, focus, notice, resetProject = false, recordHistory = true, historyGroup, replacement } = {}) {
    if (!resetProject && JSON.stringify(model) === JSON.stringify(next)) return true;
    const layoutOnly = semanticDocument(model) === semanticDocument(next);
    const issues = layoutOnly ? [] : validateArchitecture(next);
    if (issues.length) {
      reportIssues(issues, next);
      return false;
    }
    report();
    if (resetProject) {
      undoStack.length = 0;
      redoStack.length = 0;
      selections.clear();
    } else if (recordHistory) {
      if (historyGroup === undefined || historyGroup !== lastHistoryGroup) {
        undoStack.push(model);
        if (undoStack.length > historyLimit) undoStack.shift();
      }
      redoStack.length = 0;
    }
    lastHistoryGroup = !resetProject && recordHistory ? historyGroup : undefined;
    renderHistory();
    if (layoutOnly && !resetProject) {
      setModel(next);
      hasDraft = true;
      diagram.update(model, { layoutOnly: true });
      tools.refreshLayout();
      saveDraft(notice);
      return true;
    }
    const affectsRun = resetProject || simulationInputs(model) !== simulationInputs(next);
    const wasRun = affectsRun && (runState === 'current' || Boolean(worker));
    if (affectsRun) {
      stopJob();
      revision += 1;
    }
    setModel(next, replacement);
    inspection = inspectArchitecture(model);
    hasDraft = true;
    if (selection) selections.set(...selection);
    if (wasRun) {
      runStatus.textContent = 'Design changed. Run the current design for fresh results.';
      clearResults(true);
    }
    if (resetProject) runState = 'none';
    renderModel(focus, resetProject);
    saveDraft(notice);
    return true;
  }

  function restoreHistory(direction) {
    diagram.flushProperties();
    const undo = direction === 'undo';
    const [from, to] = undo ? [undoStack, redoStack] : [redoStack, undoStack];
    const snapshot = from.pop();
    if (!snapshot) return false;
    const hadFocus = root.contains(document.activeElement);
    diagram.cancelGesture();
    to.push(model);
    if (!commit(snapshot, { notice: undo ? 'Change undone.' : 'Change redone.', recordHistory: false })) {
      to.pop();
      from.push(snapshot);
      return false;
    }
    if (hadFocus && !root.contains(document.activeElement)) (undo ? redoButton : undoButton).focus();
    return true;
  }

  /** The confirmation before replacing the whole project, or null when nothing would be lost. */
  function replacementRequest(trigger) {
    const unapplied = diagram.hasUnappliedText();
    const unappliedText = 'Replacing the design discards unapplied text. Apply or copy that text before replacing the design if you want to keep it.';
    const versions = project.versions.length;
    if (versions > 1) {
      const message = `Replacing the design removes all ${versions} versions of this project. Download JSON first if you want a copy.`;
      return { trigger, title: `Replace all ${versions} versions?`, message: unapplied ? `${message} ${unappliedText}` : message, confirmLabel: 'Replace design' };
    }
    if (!hasDraft && !unapplied) return null;
    return {
      trigger, title: 'Replace the open design?',
      message: unapplied ? unappliedText : 'Download the open design first if you want a copy.',
      confirmLabel: 'Replace design',
    };
  }

  /** Replace every version with the project `next`, after asking when work would be lost. */
  async function replaceProject(next, trigger, notice) {
    diagram.flushProperties();
    const request = replacementRequest(trigger);
    if (request && !await confirm(request)) return;
    if (!commit(openEntry(next).design, { notice, resetProject: true, replacement: next })) return;
    otherVersions.clear();
    latestRun = undefined;
    compareWithChoice = undefined;
    openView('topology', { focus: true });
  }

  /** The diagram view on screen, if a diagram is shown. */
  function shownDiagramView() {
    const pressed = views.find(button => button.getAttribute('aria-pressed') === 'true');
    return pressed && diagramViews.has(pressed.dataset.studioView) ? pressed.dataset.studioView : undefined;
  }

  /** The confirmation before leaving the open version while its text has unapplied changes. */
  function leavingConfirmed(name, trigger) {
    if (!diagram.hasUnappliedText()) return true;
    return confirm({
      trigger, title: `Open version ${name}?`,
      message: 'Opening another version discards unapplied text. Apply or copy that text first if you want to keep it.',
      confirmLabel: 'Open version',
    });
  }

  /** Open version `name`, after Properties are applied and unapplied text is confirmed. Not an undo step. */
  async function openVersion(name, trigger) {
    diagram.flushProperties();
    if (name === project.open) return true;
    const before = project;
    if (!await leavingConfirmed(name, trigger) || project !== before) return false;
    enterVersion(switchVersion(project, name), project.open, `Opened version ${name}.`);
    return true;
  }

  /**
   * Adopt `next`, the project after a version operation, which is not an undo step. `change` names a
   * renamed or deleted version, so that the history and run kept for each version follow it.
   */
  async function changeProject(next, notice, { renamed, deleted } = {}) {
    followCompareWith({ renamed, deleted });
    const staying = renamed?.[0] === project.open ? renamed[1] : project.open;
    if (next.open === staying) {
      setModel(model, next);
      if (renamed && otherVersions.has(renamed[0])) {
        otherVersions.set(renamed[1], otherVersions.get(renamed[0]));
        otherVersions.delete(renamed[0]);
      }
      if (deleted) otherVersions.delete(deleted);
      renderProjectControls();
      saveDraft(notice);
      return true;
    }
    if (deleted === project.open) {
      enterVersion(next, undefined, notice);
      return true;
    }
    const before = project;
    if (!await leavingConfirmed(next.open, document.activeElement) || project !== before) return false;
    if (deleted) otherVersions.delete(deleted);
    enterVersion(next, project.open, notice);
    return true;
  }

  /** Every version's Compare with choice follows a renamed version, and falls back to none when its version is deleted. */
  function followCompareWith({ renamed, deleted }) {
    const followed = choice => {
      if (renamed && choice === renamed[0]) return renamed[1];
      return deleted !== undefined && choice === deleted ? '' : choice;
    };
    compareWithChoice = followed(compareWithChoice);
    for (const kept of otherVersions.values()) kept.compareWith = followed(kept.compareWith);
  }

  /**
   * Make `next.open` the open version: the version `leaving` keeps its history and latest run for
   * later, a running job stops, and the opened version shows its own history and run again.
   */
  function enterVersion(next, leaving, notice) {
    const stoppedJob = Boolean(worker);
    if (leaving !== undefined) otherVersions.set(leaving, { undo: undoStack, redo: redoStack, run: latestRun, compareWith: compareWithChoice });
    ({ undo: undoStack, redo: redoStack, run: latestRun, compareWith: compareWithChoice } = otherVersions.get(next.open) ?? { undo: [], redo: [] });
    otherVersions.delete(next.open);
    lastHistoryGroup = undefined;
    stopJob();
    revision += 1;
    setModel(openEntry(next).design, next);
    inspection = inspectArchitecture(model);
    hasDraft = true;
    selections.clear();
    report();
    renderHistory();
    const view = shownDiagramView();
    renderModel(undefined, true);
    if (view) diagram.show(view);
    showLatestRun();
    runStatus.textContent = stoppedJob ? 'Analysis cancelled.' : '';
    saveDraft(notice);
  }

  /** The open version's latest run when it describes the design, stale results for an older one, else none. */
  function showLatestRun() {
    if (!latestRun) clearResults();
    else if (latestRun.inputs === simulationInputs(model)) showRun(latestRun.result);
    else clearResults(true);
  }

  function stopJob() {
    if (!worker) return;
    const stopped = jobStopped;
    jobStopped = undefined;
    worker.terminate();
    worker = undefined;
    runButton.removeAttribute('aria-disabled');
    const cancelling = document.activeElement === cancelButton;
    cancelButton.hidden = true;
    if (cancelling) runButton.focus();
    stopped?.();
  }

  /**
   * Run `action` in the analysis worker and hand its result to `onResult`. `onStopped` runs once if the job ends
   * without a result. A comparison run leaves the run status to the comparison, which reports its own progress.
   */
  function startJob(action, payload, onResult, onStopped) {
    diagram.flushProperties();
    if (worker) {
      runStatus.textContent = 'An analysis is already running. Wait for it to finish or cancel it.';
      return false;
    }
    if (action === 'simulate' || action === 'sweep') {
      const issues = validateArchitecture(model, { forRun: true });
      if (issues.length) {
        showEmptyWorkload = true;
        waitingForRepair = true;
        runProblems = diagramProblems(model, issues);
        report();
        runStatus.textContent = 'Fix the model problems below before running.';
        return false;
      }
    }
    report();
    const ownStatus = action !== 'compare-run';
    if (ownStatus) runStatus.textContent = action === 'simulate' ? 'Running simulation…' : 'Running experiment…';
    runButton.setAttribute('aria-disabled', 'true');
    cancelButton.hidden = false;
    const submittedRevision = revision;
    const active = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    worker = active;
    jobStopped = onStopped;
    active.addEventListener('message', ({ data }) => {
      if (worker !== active || revision !== submittedRevision) return;
      if (!data.error) jobStopped = undefined;
      stopJob();
      if (data.error) {
        if (ownStatus) runStatus.textContent = '';
        report(data.error);
        return;
      }
      if (ownStatus) runStatus.textContent = action === 'simulate' ? 'Simulation complete.' : 'Experiment complete.';
      onResult(data.result);
    });
    active.addEventListener('error', () => {
      if (worker !== active) return;
      stopJob();
      if (ownStatus) runStatus.textContent = '';
      report('The analysis worker could not run. Reload the workspace before trying again.');
    });
    active.postMessage({ action, model, payload });
    return true;
  }

  undoButton.addEventListener('click', () => restoreHistory('undo'));
  redoButton.addEventListener('click', () => restoreHistory('redo'));
  returnButton.addEventListener('click', returnToRequest);
  root.addEventListener('keydown', event => {
    const direction = historyShortcut(event);
    if (direction && restoreHistory(direction)) event.preventDefault();
  });

  for (const button of views) {
    button.addEventListener('click', () => {
      const destination = button.dataset.studioView;
      if (destination === 'results' && returnToRequest()) return;
      const counterpart = diagram.counterpart(destination);
      if (counterpart) {
        showDiagramLocation(counterpart);
        return;
      }
      const wasInMenu = Boolean(button.closest('details'));
      openView(destination, { focus: wasInMenu });
    });
  }
  find('name-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = nameInput.value.trim();
    diagram.flushProperties();
    if (name) commit({ ...model, title: name });
    else report('Enter a design name.');
  });
  find('load-example').addEventListener('click', event => {
    const selected = studioExamples.find(entry => entry.id === example.value);
    if (selected) void replaceProject(projectOf(structuredClone(selected.model)), event.currentTarget, 'Example opened.');
  });
  find('new').addEventListener('click', event => {
    void replaceProject(projectOf(blankModel()), event.currentTarget, 'New design opened.');
  });
  const fileInput = find('open');
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    fileInput.value = '';
    if (!file) return;
    diagram.flushProperties();
    const selection = ++incomingFile;
    const startingRevision = revision;
    try {
      if (file.size > MAXIMUM_PROJECT_BYTES) throw new Error('Choose a JSON design smaller than 2 MB.');
      const next = parseProject(await file.text());
      if (selection !== incomingFile || startingRevision !== revision) return;
      await replaceProject(next, fileInput, 'JSON design opened.');
    } catch (error) {
      if (selection === incomingFile) report(errorMessage(error));
    }
  });
  find('download').addEventListener('click', () => {
    diagram.flushProperties();
    downloadJson(projectDocument(project), fileName(model.title));
  });
  downloadVersionButton.addEventListener('click', () => {
    diagram.flushProperties();
    downloadJson(model, fileName(model.title, project.open));
  });

  /** Show `result`, a run of the open design, in Results and on the diagram, and keep it as the version's latest run. */
  function showRun(result) {
    latestRun = { inputs: simulationInputs(model), result };
    runs.put(model, model.experiment, result);
    clearRequestLink();
    runState = 'current';
    review.evidence(result.simulated.workloads);
    results.setAttribute('data-studio-result-ready', '');
    diagram.showResults({ result, inspection });
    renderStudioResults(results, result, {
      model, inspection,
      compareWith: project.versions.length > 1 ? compareWithContext() : undefined,
      workloadDefinitions: model.workloads,
      definitionIds: entry => traceDefinitionIds(entry, inspection.nodes),
      openDefinition: tools.openDefinition,
      advisories: runAdvisories(model, inspection, result),
      messageLocation: message => recordedConnection(model, inspection, message),
      showDiagramLocation,
      showOnDiagram(target, trigger) {
        diagram.showOverlay('results');
        showDiagramLocation(target, { returnTo: trigger });
      },
      applyRemedy(remedy, trigger) {
        if (remedy.kind === 'tactic') tools.useTactic(remedy.tactic, { kind: 'instance', record: { id: remedy.instanceId } });
        else if (remedy.kind === 'watch') diagram.watchWithWatchdog(remedy.target, { returnTo: trigger });
        else if (remedy.field) openProperty(remedy.target, remedy, { returnTo: trigger });
        else showDiagramLocation(remedy.target, { returnTo: trigger });
      },
      testSensitivity(variant, onResult) {
        return startJob('analyze-variant', { model: variant }, onResult);
      },
    });
    refreshGuide();
  }

  /** Compare with for the open version's results: the other versions, run under the open version's run settings. */
  function compareWithContext() {
    const settings = model.experiment;
    const versionNamed = name => project.versions.find(version => version.name === name);
    const choices = project.versions.map(version => version.name).filter(name => name !== project.open);
    const choice = compareWithChoice ?? openEntry(project).from ?? '';
    return {
      choices,
      chosen: choices.includes(choice) ? choice : '',
      outcomesOf(name) {
        const version = versionNamed(name);
        const result = version && runs.get(version.design, settings);
        return result ? versionOutcomes(result, version.design) : null;
      },
      choose(name) {
        compareWithChoice = name;
      },
      run(name, onDone) {
        const version = versionNamed(name);
        if (!version) return false;
        const { design } = version;
        return startJob('compare-run', { model: comparisonModel(design, settings) }, result => {
          runs.put(design, settings, result);
          onDone(true);
        }, () => onDone(false));
      },
    };
  }

  function runSimulation() {
    if (worker) return;
    const started = startJob('simulate', null, showRun);
    if (started) {
      clearRequestLink();
      openView('results');
    }
  }

  runButton.addEventListener('click', runSimulation);
  cancelButton.addEventListener('click', () => {
    stopJob();
    runStatus.textContent = 'Analysis cancelled.';
  });
  example.replaceChildren(...studioExamples.map(({ id, label }) => new Option(label, id)));
  if (draft.notice) saveStatus.textContent = draft.notice;
  else if (hasDraft) saveStatus.textContent = 'Draft restored from this browser.';
  clearResults();
  renderModel();
}

for (const root of document.querySelectorAll('[data-architecture-studio]')) mountStudio(root);
