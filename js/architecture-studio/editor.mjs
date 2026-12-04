import { inspectArchitecture, parseArchitecture, traceDefinitionIds, validateArchitecture } from './analysis.mjs';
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
import { mountStudioGuide } from './editor-guide.mjs';

const storageKey = 'architecture-studio-draft';
const maximumFileBytes = 512 * 1024;
const historyLimit = 50;

function semanticDocument({ diagramLayout, ...design }) {
  return JSON.stringify(design);
}
function simulationInputs({ diagramLayout, review, ...design }) {
  return JSON.stringify(design);
}

function readDraft() {
  const fallback = structuredClone(studioExamples[0].model);
  let stored;
  try {
    stored = localStorage.getItem(storageKey);
  } catch {
    return { model: fallback, stored: null, notice: 'Saving is unavailable in this browser. Download JSON to keep a copy.' };
  }
  if (!stored) return { model: fallback, stored };
  try {
    return { model: parseArchitecture(stored), stored };
  } catch {
    return { model: fallback, stored, notice: 'The saved draft could not be opened. The relay example is open.' };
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
  const nameInput = find('name-form').querySelector('input');
  const example = find('example');
  const results = find('results');
  const returnButton = find('return-to-request');
  const canvasControls = find('canvas-controls');
  const views = [...root.querySelectorAll('[data-studio-view]')];
  const panels = [...root.querySelectorAll('[data-studio-panel]')];
  const draft = readDraft();
  const selections = new Map();
  const undoStack = [];
  const redoStack = [];
  let lastHistoryGroup;
  let model = draft.model;
  let inspection = inspectArchitecture(model);
  let lastStored = draft.stored;
  let revision = 0;
  let incomingFile = 0;
  let hasDraft = Boolean(draft.stored && !draft.notice);
  // 'none' before the first run of this design, 'current' while results describe it, 'stale' after an edit.
  let runState = 'none';
  // Outcomes kept by Keep as baseline, for this design and this page only; replacing the design drops them.
  let baseline;
  let worker;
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
    if (visual) diagram.show(view);
    else diagram.exitCanvasMode();
    for (const menu of root.querySelectorAll('.studio-primary-bar details[open], [data-studio-readiness][open]')) menu.open = false;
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
      const encoded = JSON.stringify(model);
      localStorage.setItem(storageKey, encoded);
      lastStored = encoded;
      saveStatus.textContent = notice ? `${notice} Draft saved in this browser.` : 'Draft saved in this browser.';
    } catch {
      saveStatus.textContent = 'This draft could not be saved in your browser. Download JSON to keep a copy.';
    }
  }

  function renderModel(focus, resetProject = false) {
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

  function commit(next, { selection, focus, notice, resetProject = false, recordHistory = true, historyGroup } = {}) {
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
      model = next;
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
    model = next;
    inspection = inspectArchitecture(model);
    hasDraft = true;
    if (selection) selections.set(...selection);
    if (wasRun) {
      runStatus.textContent = 'Design changed. Run the current design for fresh results.';
      clearResults(true);
    }
    if (resetProject) {
      runState = 'none';
      baseline = undefined;
    }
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

  async function replaceDesign(next, trigger, notice) {
    diagram.flushProperties();
    const unapplied = diagram.hasUnappliedText();
    if (hasDraft || unapplied) {
      const accepted = await confirm({
        trigger, title: 'Replace the open design?',
        message: unapplied ? 'Replacing the design discards unapplied text. Apply or copy that text before replacing the design if you want to keep it.' : 'Download the open design first if you want a copy.',
        confirmLabel: 'Replace design',
      });
      if (!accepted) return;
    }
    if (commit(next, { notice, resetProject: true })) openView('topology', { focus: true });
  }

  function stopJob() {
    if (!worker) return;
    worker.terminate();
    worker = undefined;
    runButton.removeAttribute('aria-disabled');
    const cancelling = document.activeElement === cancelButton;
    cancelButton.hidden = true;
    if (cancelling) runButton.focus();
  }

  function startJob(action, payload, onResult) {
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
    if (action === 'compare-designs') {
      for (const side of ['baseline', 'candidate']) {
        const comparisonModel = payload[side];
        const issues = validateArchitecture(comparisonModel, { forRun: true });
        if (!issues.length) continue;
        const notice = `The ${side} design “${comparisonModel.title}” needs a correction.`;
        if (comparisonModel === model) {
          runProblems = diagramProblems(model, issues);
          report(notice);
        } else report(`${notice} ${issues[0].message}`);
        return false;
      }
    }
    report();
    runStatus.textContent = action === 'simulate' ? 'Running simulation…' : 'Running experiment…';
    runButton.setAttribute('aria-disabled', 'true');
    cancelButton.hidden = false;
    const submittedRevision = revision;
    const active = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    worker = active;
    active.addEventListener('message', ({ data }) => {
      if (worker !== active || revision !== submittedRevision) return;
      stopJob();
      if (data.error) {
        runStatus.textContent = '';
        report(data.error);
        return;
      }
      runStatus.textContent = action === 'simulate' ? 'Simulation complete.' : 'Experiment complete.';
      onResult(data.result);
    });
    active.addEventListener('error', () => {
      if (worker !== active) return;
      stopJob();
      runStatus.textContent = '';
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
    if (selected) void replaceDesign(structuredClone(selected.model), event.currentTarget, 'Example opened.');
  });
  find('new').addEventListener('click', event => {
    void replaceDesign(blankModel(), event.currentTarget, 'New design opened.');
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
      if (file.size > maximumFileBytes) throw new Error('Choose a JSON design smaller than 512 KB.');
      const next = parseArchitecture(await file.text());
      if (selection !== incomingFile || startingRevision !== revision) return;
      await replaceDesign(next, fileInput, 'JSON design opened.');
    } catch (error) {
      if (selection === incomingFile) report(errorMessage(error));
    }
  });
  find('download').addEventListener('click', () => {
    diagram.flushProperties();
    const file = new Blob([JSON.stringify(model, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    const filename = model.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    link.download = `${filename || 'architecture-design'}.json`;
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  function runSimulation() {
    if (worker) return;
    const started = startJob('simulate', null, result => {
      clearRequestLink();
      runState = 'current';
      review.evidence(result.simulated.workloads);
      results.setAttribute('data-studio-result-ready', '');
      diagram.showResults({ result, inspection });
      const ran = model;
      renderStudioResults(results, result, {
        model, inspection, baseline,
        workloadDefinitions: model.workloads,
        definitionIds: entry => traceDefinitionIds(entry, inspection.nodes),
        openDefinition: tools.openDefinition,
        advisories: runAdvisories(model, inspection, result),
        messageLocation: message => recordedConnection(model, inspection, message),
        showDiagramLocation,
        keepBaseline(outcomes) {
          baseline = { title: ran.title, outcomes };
          tools.captureDesign(ran);
        },
        clearBaseline() {
          baseline = undefined;
        },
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
    });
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
