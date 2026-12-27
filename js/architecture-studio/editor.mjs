import { inspectArchitecture, traceDefinitionIds, validateArchitecture } from './analysis.mjs';
import {
  addVersion, branchVersion, openEntry, parseProject, printProjectDsl, projectOf, switchVersion, withOpenDesign,
} from './project-versions.mjs';
import { maximumFileLength } from './studio-dsl-syntax.mjs';
import { downloadDsl, fileName } from './editor-download.mjs';
import { renderStudioForms } from './editor-forms.mjs';
import { renderStudioPrintSummary, renderStudioResults } from './editor-results.mjs';
import { mountStudioTools } from './editor-tools.mjs';
import { studioExamples } from './examples.mjs';
import { mountStudioHints } from './editor-hints.mjs';
import { blankModel, withoutResponsibilities } from './model.mjs';
import { diagramViewKey, diagramViews, mountDiagramEditor } from './diagram-editor.mjs';
import { shownLocation } from './monitoring-filter.mjs';
import { diagramProblems, recordedConnection, runAdvisories } from './diagram-issues.mjs';
import { mountStudioProblems, mountStudioReadiness } from './editor-problems.mjs';
import { measurementInputs } from './scenario-checks.mjs';
import { mountRequirements } from './editor-requirements.mjs';
import { mountArchitectureReview } from './editor-review.mjs';
import { mountStudioFind } from './editor-find.mjs';
import { mountStudioFullScreen } from './editor-full-screen.mjs';
import { mountStudioGuide } from './editor-guide.mjs';
import { mountStudioAutoRun } from './editor-auto-run.mjs';
import { mountStudioMenu } from './editor-menu.mjs';
import { mountDiagnosticHelp, showStudioError } from './assistant-diagnostics.mjs';
import { selectedStudioView } from './assistant-view.mjs';
import { chatActivity, stepActivity } from './assistant-activities.mjs';
import { mountStudioAssistant } from './editor-assistant.mjs';
import { mountProposalDiagram } from './editor-proposal-diagram.mjs';
import { mountStudioMessageFade } from './editor-message-fade.mjs';
import { mountStudioPageChrome } from './editor-page-chrome.mjs';
import { mountStudioPanels } from './editor-panels.mjs';
import { mountStudioTopRow } from './editor-top-row.mjs';
import { mountStudioThemeButton } from './editor-theme.mjs';
import { mountLinkedStudioWindow, mountStudioWindows, reflectStudioWindowTheme } from './editor-windows.mjs';
import { focusedOpen, studioEscape } from './escape-order.mjs';
import { setTooltip } from './editor-tooltip.mjs';
import { mountVersionPanel } from './editor-versions.mjs';
import { mountVersionComparison } from './editor-version-comparison.mjs';
import { createRunCache } from './comparison-runs.mjs';
import { createViewHistory, samePlace } from './editor-view-history.mjs';
import { comparisonModel, versionOutcomes } from './version-comparison.mjs';
import { createTourHost, diagramTargets, studioViewOf } from './tour-host.mjs';
import { missionFaultSentence, readMission, shows, withoutOpenFields } from './embedding-mission.mjs';
import { mountMission } from './editor-mission.mjs';
import { mountPipeline } from './editor-pipeline.mjs';
import { mountRunMoment } from './editor-run-moment.mjs';
import { ExerciseError } from './exercise-error.mjs';
import { mountStudioTour } from './editor-tour.mjs';
import {
  createExerciseHost, exerciseRefusalFor, exerciseRulesFor, exerciseSession, memorySession, readPageExercise,
} from './exercise-host.mjs';
import { runDesigns } from './exercise-runner.mjs';
import { mountStudioExercise, showExerciseFault } from './editor-exercise.mjs';

const historyLimit = 50;

/**
 * The Studio's own saved session: the browser draft, which holds a plain design or a project of versions. An exercise
 * page saves a session of its own in the same form (`exerciseSession` in exercise-host.mjs).
 */
const studioSession = {
  key: 'architecture-studio-draft',
  fallback: () => projectOf(structuredClone(studioExamples[0].model)),
  decode: stored => ({ project: parseProject(stored) }),
  encode: project => printProjectDsl(project),
  words: {
    saved: 'Draft saved in this browser.',
    restored: 'Draft restored from this browser.',
    unreadable: 'The saved draft could not be opened. The relay example is open.',
    changedElsewhere: 'The saved design changed in another tab. Download this design to keep your local changes.',
    unsavable: 'This draft could not be saved in your browser. Download DSL to keep a copy.',
  },
};

/** What the status line says of a session that is not saved. */
const unsavedNotices = {
  tour: 'The tour\'s design is not saved in this browser.',
  instructor: 'Instructor mode: nothing is saved in this browser.',
  faulty: 'This exercise could not be opened, so nothing is saved in this browser.',
};

/** Where the assistant is off (a tour page, most exercise pages): every call the editor makes to it does nothing. */
const absentAssistant = {
  replaceSpendingProject() {}, reset() {}, ask() {}, visit() {}, changed() {}, update() {},
  attachToWindow: () => () => {},
};

function semanticDocument({ diagramLayout, ...design }) {
  return JSON.stringify(design);
}
/** What decides a run's numbers: an edit that leaves it alone (a position, the review, a responsibility) keeps the results. */
function simulationInputs(model) {
  const { diagramLayout, review, ...design } = withoutResponsibilities(model);
  return JSON.stringify([design, measurementInputs({ ...design, review })]);
}

/** The project that `session` has saved in this browser, or its fallback, with a `notice` when something went wrong. */
function readDraft(session, demoAssistant) {
  const fallback = session.fallback();
  if (demoAssistant) fallback.assistantEnabled = true;
  let stored;
  try {
    stored = localStorage.getItem(session.key);
  } catch {
    return { project: fallback, stored: null, notice: 'Saving is unavailable in this browser. Download DSL to keep a copy.' };
  }
  if (!stored) return { project: fallback, stored };
  try {
    return { ...session.decode(stored), stored };
  } catch {
    return { project: fallback, stored, notice: session.words.unreadable };
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : 'The design could not be opened.';
}

function historyShortcut(event) {
  const target = event.target;
  // The book's links and switches in the Menu are page controls, not part of the design.
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey === event.metaKey ||
    !(target instanceof Element) || target.isContentEditable ||
    target.closest('input, textarea, select, [role="textbox"], dialog[open], [data-assistant-chat], [data-assistant-preview], [data-studio-menu-book]')) return;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
}

/** The first of `elements` laid out on the screen, if any. */
const shown = elements => elements.find(element => element.getClientRects().length > 0);

function mountStudio(root, linked) {
  // A game can embed the regular Studio with a separate, in-memory project.
  const embeddedHost = linked || root.hasAttribute('data-studio-exercise') || root.hasAttribute('data-studio-tour')
    ? undefined : window.frameElement?.studioExercise;
  if (embeddedHost?.dark) document.documentElement.classList.add('dark-mode');
  // A mission's frame shows the Studio alone: the page's and the Studio's skip links lead nowhere new there (and the
  // page's took a tab stop, half outside the frame, with too little contrast on the game's ground).
  if (embeddedHost?.mission) document.documentElement.classList.add('studio-mission-frame');
  mountStudioPageChrome(root);
  const menu = mountStudioMenu(root, { describeView: () => (shownDiagramView() ? diagram.description() : '') });
  const setTheme = mountStudioThemeButton(root, linked && (dark => linked.change('theme', { dark })));
  mountStudioTopRow(root, popOutView);
  mountStudioHints(root);
  const find = name => root.querySelector(`[data-studio-${name}]`);
  const title = find('title');
  const counts = find('counts');
  const saveStatus = find('save-status');
  const runStatus = find('run-status');
  const diagnostics = find('diagnostics');
  const runButton = find('run');
  const cancelButton = find('cancel');
  // Undo and Redo sit beside the design name, with copies in the canvas panel where the top row has no room for them
  // (a phone, a narrow window): every copy acts and shows its state alike.
  const undoButtons = [...root.querySelectorAll('[data-studio-undo]')];
  const redoButtons = [...root.querySelectorAll('[data-studio-redo]')];
  const downloadVersionButton = find('download-version');
  const nameInput = find('name-form').querySelector('input');
  const example = find('example');
  const results = find('results');
  const overlayButton = find('sheet-overlay');
  const returnButton = find('return-to-request');
  const viewBackButton = find('view-back');
  const viewBackLabel = find('view-back-label');
  const views = [...root.querySelectorAll('[data-studio-view]')];
  const panels = [...root.querySelectorAll('[data-studio-panel]')];
  const diagramPanel = panels.find(panel => panel.dataset.studioPanel === 'diagram');
  // Every other view is a sheet over the diagram, which stays drawn beneath it.
  const sheets = panels.filter(panel => panel !== diagramPanel);
  let shared = linked?.snapshot();
  // An exercise page carries an exercise: a given design with read-only parts, and its own saved session.
  const exercisePage = linked ? null : readPageExercise(root);
  const exercise = exercisePage?.exercise ?? null;
  // A page that embeds the Studio may give a mission: what is shown, growing step by step, and what is given
  // (embedding-mission.mjs). A faulty mission is not applied; the page hears why and is not connected.
  let mission = null;
  let missionFault = '';
  if (embeddedHost?.mission !== undefined) {
    const viewIds = [...new Set([...root.querySelectorAll('[data-studio-view]')].map(button => button.dataset.studioView))];
    try {
      mission = readMission(embeddedHost.mission, openEntry(embeddedHost.project).design, { views: viewIds });
    } catch (error) {
      if (!(error instanceof ExerciseError)) throw error;
      missionFault = missionFaultSentence(error);
    }
  }
  // An exercise page's exercise, or a mission: what it leaves out, and the given parts it refuses to change.
  const restriction = exercise ?? mission;
  const restrictionRefusal = restriction ? exerciseRefusalFor(restriction) : () => '';
  // A mission may open a field of a part it gives (a watchdog's timeout): that field is left out of the check.
  const exerciseRefusal = mission
    ? candidate => restrictionRefusal(withoutOpenFields(candidate, mission.start.design, mission.show()))
    : restrictionRefusal;
  // What the Studio's own interface leaves out or marks on an exercise page or in a mission; undefined elsewhere.
  let missionView = null;
  const exerciseRules = restriction ? {
    ...exerciseRulesFor(restriction),
    ...(mission && {
      reduceProperties: (form, kind) => missionView?.reduceProperties(form, kind),
      // A warm spare's host moves where the mission shows that field (show.fields.replica).
      movesReplicas: () => Boolean(mission.show().fields?.replica?.includes('host')),
    }),
  } : undefined;
  // Sessions that are not saved: a tour page (it starts blank, stores nothing and has no assistant), an exercise page
  // that an instructor opened, and one whose exercise file is faulty.
  const unsavedKind = root.hasAttribute('data-studio-tour') ? 'tour'
    : exercise?.instructor ? 'instructor' : exercisePage && !exercise ? 'faulty' : null;
  const unsaved = unsavedKind !== null;
  const session = !exercise ? studioSession : exercise.instructor ? memorySession() : exerciseSession(exercise);
  const withoutAssistant = unsaved || Boolean(restriction && !restriction.offer.assistant);
  const initial = shared ?? embeddedHost;
  const draft = initial ? { project: structuredClone(initial.project) }
    : unsaved ? { project: projectOf(exercise ? structuredClone(exercise.start.design) : blankModel()) }
    : readDraft(session, root.hasAttribute('data-assistant-demo'));
  let windows;
  let projectGeneration = 0;
  let experimentEvidence = {};
  let darkMode = document.documentElement.classList.contains('dark-mode');
  const selections = new Map();
  // The open version's history; every other version's history and latest run wait in `otherVersions`.
  let undoStack = [];
  let redoStack = [];
  let lastHistoryGroup;
  // Which way the history is being walked while restoreHistory commits ('undo' or 'redo'), for a stage's edit event.
  let historyStep;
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
  let jobOwner;
  // Called once when the running job ends without a result: cancelled, failed, or stopped by an edit or a switch.
  let jobStopped;
  // Whether the running job is an Auto-run's background run, which a press on Run replaces.
  let backgroundJob = false;
  // While an Auto-run updates the results, they keep their place as placeholders (pendResults) rather than vanish.
  let resultsPending = false;
  // A pipeline stage whose flow is the simulator's runs the design after every edit, whatever the student chose before:
  // the stage moves again at once (editor-pipeline.mjs). Its choice is neither read nor written.
  const stageFlow = Boolean(mission?.pipeline) && mission.show().flow === 'simulator';
  const autoRun = mountStudioAutoRun(root, {
    run: runInBackground,
    stale: () => !linked && runState === 'stale',
    busy: () => Boolean(worker),
    // Switched off while results wait for it: they are simply stale now.
    stop: () => { if (resultsPending) hideResults(true); },
    request: linked ? on => linked.change('auto-run', { on }) : undefined,
    // Switching Auto-run is the student's change: a tour that waits for its results must hear of it, and the run it
    // brings reports itself, even after a tour's edit.
    changed() {
      quietResults = false;
      publish();
      onStudioChange();
    },
  }, { remember: !unsaved && !stageFlow, ...(stageFlow && { delay: 120 }) });
  // Runs of any version under given run settings, for the page session: the open version's own runs and comparison runs.
  const runs = shared?.runs ?? createRunCache();
  let readinessIssues = [];
  let runProblems = [];
  let receivedRunProblems;
  let showEmptyWorkload = false;
  let waitingForRepair = false;
  let requestLink;
  // The places the student looked at, for Back to the previous view; navigation only, never the design.
  const viewHistory = createViewHistory();
  let placePending = false;
  let guideActivity;
  let previousActivity;
  let explicitNavigation = false;
  // The diagram view a sheet's Back to the diagram returns to.
  let lastDiagramView = 'topology';
  // Hears every edit, version change and view change, whoever made it (the guided tour's host filters its own).
  let onStudioChange = () => {};
  // Hears that a run's results or a comparison are shown (the guided tour's turn checks read them again).
  let onTourEvidence = () => {};
  // Waiters for results that describe the open design: { resolve, reject }; see waitForResults.
  let resultWaiters = [];
  // While above 0, the guided tour is acting (tourSeam): its edits and runs leave the status lines as they are.
  let tourActing = 0;
  // Whether the last change that made the results stale was the tour's, so the Auto-run it brings is quiet too.
  let quietResults = false;
  const tourIsActing = () => tourActing > 0;
  // Whether a comparison the tour started is running: its own runs (compare-run jobs) leave the status lines as they
  // are, while a student's change meanwhile still reports itself.
  let tourComparing = false;
  const assistantOn = () => !withoutAssistant && project.assistantEnabled === true;
  function askAssistant(prompt, draftOnly = false, fromLinked = false) {
    if (!assistantOn()) return;
    menu.close();
    for (const popover of root.querySelectorAll('[data-studio-readiness][open], [data-studio-version][open]')) popover.open = false;
    if (!fromLinked) useThisView();
    if (linked) return changeLinked('ask-assistant', { prompt, draftOnly });
    if (root.querySelector('.studio-assistant-dock').getClientRects().length === 0) diagram.closePropertiesDrawer();
    assistant.ask(prompt, draftOnly);
  }
  const refreshHelp = mountDiagnosticHelp(root, {
    enabled: assistantOn, view: () => currentPlace()?.label, ask: askAssistant,
  });
  const showProblems = mountStudioProblems(diagnostics, showDiagramLocation);
  const showReadiness = mountStudioReadiness(root, showDiagramLocation);

  function showDiagramLocation(location, { returnTo } = {}) {
    // A monitoring element shown in the Architecture moves to Availability, which shows it.
    const target = shownLocation(model, location);
    // Views nested in Components (a component's behavior, a connector type's elements) open under the Components section.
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
    guide.update({ model, issues: readinessIssues, run: runState });
  }

  function updateResultsOverlayButton() {
    // Keep the overlay action visible while Auto-run refreshes its results.
    overlayButton.hidden = runState !== 'current' && !resultsPending;
  }

  function performGuideAction(action, stepId) {
    if (action.kind === 'run') runSimulation();
    else if (action.kind === 'add') diagram.addTool(action.view, action.tool);
    else if (action.kind === 'locate') showDiagramLocation(action.target);
    else if (diagramViews.has(action.view)) showDiagramLocation({ view: diagramViews.get(action.view), tool: action.tool });
    else openView(action.view, { focus: true });
    guideActivity = stepActivity(stepId);
    notePlace();
  }

  function openProject() {
    menu.open();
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
    if (!tourIsActing()) saveStatus.textContent = '';
    showProblems(problems, { message: 'Edit rejected. Correct the reported issue to save the edit.' });
    diagram.markProblems(problems);
  }

  function confirm(request) {
    return window.SebookConfirmation.confirm(request);
  }

  /**
   * Open `view`: a diagram view in the diagram panel, any other as a sheet over the diagram, which stays drawn beneath
   * it and inert, so neither Tab nor a screen reader reaches the canvas behind the sheet. With `focus`, as from the
   * Menu, a sheet's heading takes focus; otherwise focus stays where it was (the view button, or Run).
   */
  /** Open `view`; returns whether it opened: a view a mission does not show (yet) does not. */
  function openView(view, { focus = false } = {}) {
    if (missionView && !missionView.showsView(view)) return false;
    explicitNavigation = true;
    diagram.flushProperties();
    const visual = diagramViews.has(view);
    if (visual) lastDiagramView = view;
    for (const sheet of sheets) sheet.hidden = sheet.dataset.studioPanel !== view;
    const active = sheets.find(sheet => !sheet.hidden);
    diagramPanel.inert = !visual;
    root.classList.toggle('studio-sheet-open', !visual);
    for (const button of views) {
      button.setAttribute('aria-pressed', String(button.dataset.studioView === view));
    }
    if (visual) diagram.show(view);
    if (visual) missionView?.opened(view);
    menu.close();
    for (const popover of root.querySelectorAll('[data-studio-readiness][open], [data-studio-version][open]')) popover.open = false;
    // The sheet's focusable heading, whatever its level (the Text sheet's is an h3 inside the diagram).
    if (focus && active) active.querySelector('.studio-sheet-heading [tabindex="-1"]')?.focus();
    refreshGuide();
    notePlace();
    onStudioChange();
    embeddedHost?.event?.({ kind: 'view', view });
    return true;
  }

  /** The panel on screen: the open sheet, or the diagram. */
  const shownPanel = () => sheets.find(sheet => !sheet.hidden) ?? diagramPanel;

  /**
   * Leave a sheet for the diagram view shown last, as a diagram, not as text, with focus on that view's button (or the
   * View menu that holds it), so the student continues from the views.
   */
  function backToDiagram() {
    openView(lastDiagramView);
    diagram.showDiagram();
    const pressed = views.find(button => button.getAttribute('aria-pressed') === 'true' && !button.closest('[data-studio-menu]'));
    const target = pressed?.getClientRects().length ? pressed : root.querySelector('[data-studio-view-fold]:not([hidden])');
    target?.focus({ preventScroll: true });
  }

  /** An active diagram retains its scope. A different view opens at its top level. */
  function placeFor(button) {
    const view = button.dataset.studioView;
    const scope = diagramViews.has(view) && button.getAttribute('aria-pressed') === 'true' ? diagram.scope() : null;
    return scope ? { view, scope: scope.key, label: scope.title } : { view, scope: null, label: button.textContent.trim() };
  }

  function selectedView() {
    return selectedStudioView(currentPlace(), shownPanel(), diagram, requirements);
  }

  function useThisView() {
    if (linked) linked.selectView(selectedView);
    else windows?.selectMainView();
  }
  for (const panel of panels) {
    panel.addEventListener('pointerdown', useThisView, true);
    panel.addEventListener('focusin', useThisView);
  }

  function currentPlace() {
    const pressed = views.find(button => button.getAttribute('aria-pressed') === 'true');
    return pressed ? placeFor(pressed) : null;
  }

  /**
   * Record the place on screen in the view history once the current navigation settles: a jump that opens a view and
   * then a scope inside it is one step back.
   */
  function notePlace() {
    if (placePending) return;
    placePending = true;
    queueMicrotask(() => {
      placePending = false;
      renderViewBack();
      // A render after an edit is not navigation. Preserve a manually chosen topic.
      const view = currentPlace()?.view;
      const activity = chatActivity(view, diagramViews.has(view) ? diagram.scope()?.kind : undefined);
      if (guideActivity || explicitNavigation || activity !== previousActivity) {
        const visit = linked ? linked.visitActivity : assistant.visit;
        useThisView();
        visit(guideActivity ?? activity);
      }
      previousActivity = activity;
      guideActivity = undefined;
      explicitNavigation = false;
    });
  }

  /** Whether `place` can still open: a scope an Undo or a version switch removed cannot. */
  const placeExists = place => place.scope === null || diagram.scopeExists(place.scope);

  /** Bring the history up to the place on screen, forget places that no longer exist, and name the previous one. */
  function renderViewBack() {
    const place = currentPlace();
    if (place) viewHistory.visit(place);
    viewHistory.prune(placeExists);
    const previous = viewHistory.peek();
    const name = previous ? `Back to ${previous.label}` : 'Back';
    viewBackButton.setAttribute('aria-disabled', String(!previous));
    viewBackLabel.textContent = name;
    setTooltip(viewBackButton, name);
  }

  /** Open `place` as choosing it would, without recording it again. */
  function openPlace(place) {
    if (!diagramViews.has(place.view)) {
      openView(place.view);
      return;
    }
    if (currentPlace()?.view !== place.view) openView(place.view);
    diagram.restoreScope(place.scope);
  }

  function goBack() {
    renderViewBack();
    // A place that does not open as recorded is passed over, so every press changes the place on screen.
    for (let place = viewHistory.back(); place; place = viewHistory.back()) {
      openPlace(place);
      if (samePlace(currentPlace(), place)) break;
    }
    renderViewBack();
    // Focus stays on Back while it leads further back; once it has nowhere to go, it moves to the view's heading.
    if (viewHistory.peek()) viewBackButton.focus({ preventScroll: true });
    else shownPanel().querySelector('h2[tabindex="-1"]')?.focus();
  }

  const tools = mountStudioTools(root, {
    getModel: () => model, getInspection: () => inspection,
    replaceModel(next, notice, { replaceLayout = false } = {}) {
      if (!replaceLayout && model.diagramLayout !== undefined) next = { ...next, diagramLayout: model.diagramLayout };
      return commit(next, { notice });
    },
    openView, report, runAux: startJob, openProperty, showDiagramLocation, selection: () => diagram.selection(),
    shareEvidence,
    addWatchdog: method => diagram.addWatchdog(method),
    showCode: target => diagram.showCodeFrom(target, 'design'),
    offersTactic: exerciseRules?.offersTactic,
    offersStyle: id => !mission || shows(mission.show(), 'styles', id),
  });

  // A run a page shows at a moment, drawn on whichever diagram is open (editor-run-moment.mjs).
  const runMoment = mountRunMoment();
  // A mission's pipeline stage: its drawing, its direct edits asked of the page's guard, and its moving flow.
  const pipelineStage = mission?.pipeline ? mountPipeline(root, {
    mission, page: embeddedHost, getModel: () => model,
    commit: (next, options) => commit(next, options), report: message => report(message), redraw: () => diagram.redraw(),
    fitReadable: options => diagram.fitReadable(options),
  }) : null;
  const diagram = mountDiagramEditor(root, {
    pipeline: pipelineStage ?? undefined,
    commit, report, openView, showDiagramLocation, confirm, openDefinition: tools.openDefinition,
    getInspection: () => inspection, useTactic: tools.useTactic, editTactic: tools.editTactic, openStyles: tools.openStyles,
    placeChanged: notePlace, rememberOverlays: !unsaved, exercise: exerciseRules, getModel: () => model,
    selected: target => {
      pipelineStage?.selected(target);
      // A connector stage's queue, bus or call is told to the page as the connector it is (editor-pipeline.mjs).
      embeddedHost?.event?.({ kind: 'select', target: pipelineStage?.selectionOf(target) ?? target });
    },
    drawn: (viewport, graph) => {
      missionView?.lockPorts(viewport);
      runMoment.decorate(viewport);
      pipelineStage?.drawn(viewport, graph);
    },
  });

  /** Open the element at `target` with its property `field` focused; a `value` is set there first, as one edit. */
  function openProperty(target, property, options) {
    showDiagramLocation(target, options);
    diagram.changeProperty(property);
  }
  const guide = mountStudioGuide(root, { act: performGuideAction, openProject });
  const review = mountArchitectureReview(root, { commit });
  const requirements = mountRequirements(root, {
    commitReview: review => commit({ ...model, review }, { notice: 'Requirements saved.' }),
    confirm, openView,
    simulate: () => linked ? changeLinked('simulate', {}) : beginSimulation(),
    ask: prompt => askAssistant(prompt, true),
    enabled: assistantOn,
  });
  let proposalDiagram;
  const assistant = withoutAssistant ? absentAssistant : mountStudioAssistant(root, {
    projectTitle: () => model.title,
    enabled: () => !linked && project.assistantEnabled === true,
    setEnabled(enabled) {
      project = { ...project, assistantEnabled: enabled };
      hasDraft = true;
      assistant.update();
      refreshHelp();
      requirements.refreshAssistant();
      saveDraft(enabled ? 'Assistant enabled.' : 'Assistant disabled.');
    },
    snapshot() {
      diagram.flushProperties();
      return { design: model, result: latestRun?.inputs === simulationInputs(model) ? latestRun.result : null };
    },
    selectedView: () => windows?.linkedView() ?? selectedView(),
    hasDraft: () => hasSourceDraft() || hasOtherSourceDrafts(),
    showPreview(preview) {
      proposalDiagram ??= mountProposalDiagram(root);
      proposalDiagram.show(preview);
    },
    closePreview: () => proposalDiagram?.close(),
    checkProposal(design) {
      try {
        const issues = validateArchitecture(design);
        if (issues.length) return issues.map(issue => [issue.path, issue.message].filter(Boolean).join(' — '));
        printProjectDsl(withOpenDesign(project, design));
        return [];
      } catch (error) {
        return [errorMessage(error)];
      }
    },
    apply: design => commit(design, { notice: 'Assistant proposal applied.' }),
    popOutChat: () => windows.open({ kind: 'chat' }),
    focusChat: () => windows.focusChat(),
    closeChat: () => windows?.closeChat(),
  });
  const versionPanel = mountVersionPanel(root, {
    getProject() {
      diagram.flushProperties();
      return project;
    },
    openVersion, changeProject, confirm, examples: studioExamples, menu,
  });
  const comparison = mountVersionComparison(root, {
    getProject() {
      diagram.flushProperties();
      return project;
    },
    runAux: startJob, stopRun: () => linked ? linked.change('stop-job', {}) : stopJob(), openVersion, report, runs,
    shareEvidence,
    /** Show the problems that keep the open version from running, on its diagram, with `message`. */
    showRunProblems(issues, message) {
      runProblems = diagramProblems(model, issues);
      report(message);
    },
  });
  mountStudioPanels(root, { onChange: rects => diagram.setObstacles(rects) });
  mountStudioMessageFade(root);
  mountStudioFullScreen(root, { onChange: active => { if (!active) diagram.closePropertiesDrawer(); } });
  mountStudioFind(root, {
    readModel: () => model,
    // A mission lists only what its shown views draw.
    showsView: view => !missionView || missionView.showsView(view),
    // Find may be opened from the Menu (on a phone), which closes once a place is chosen.
    reveal(target) {
      menu.close();
      showDiagramLocation(target);
    },
    beforeOpen() {
      diagram.flushProperties();
      diagram.cancelGesture();
    },
  });

  function saveDraft(notice) {
    if (linked) return;
    if (unsaved || embeddedHost) {
      if (embeddedHost) saveStatus.textContent = [notice, 'Kept in this exercise until you reload.'].filter(Boolean).join(' ');
      publish();
      return;
    }
    try {
      if (localStorage.getItem(session.key) !== lastStored) {
        showStudioError(saveStatus, session.words.changedElsewhere);
        return;
      }
      const encoded = session.encode(project);
      localStorage.setItem(session.key, encoded);
      lastStored = encoded;
      saveStatus.textContent = notice ? `${notice} ${session.words.saved}` : session.words.saved;
    } catch (error) {
      showStudioError(saveStatus, error instanceof RangeError ? error.message : session.words.unsavable);
    } finally {
      publish();
    }
  }

  const hasSourceDraft = () => requirements.hasDraft() || diagram.hasUnappliedText() || tools.hasUnappliedSource();
  const hasOtherSourceDrafts = () => linked?.hasOtherDrafts() || windows?.hasDrafts();

  function embeddedState() {
    return {
      model, result: runState === 'current' ? latestRun?.result : null,
      busy: Boolean(worker), unapplied: hasSourceDraft() || hasOtherSourceDrafts(),
    };
  }

  function publish() {
    windows?.publish();
    embeddedHost?.update(embeddedState());
  }

  function windowSnapshot() {
    return {
      project, projectGeneration, latestRun, runState, resultsPending, runs, experimentEvidence,
      canUndo: undoStack.length > 0, canRedo: redoStack.length > 0, autoRun: autoRun.isOn(),
      busy: Boolean(worker) && !backgroundJob, runNotice: runStatus.textContent, saveNotice: saveStatus.textContent,
      darkMode, runProblems,
    };
  }

  /** Each view keeps its own navigation, focus and unapplied source. Only committed project changes fan out. */
  function receiveLinked(state, { selection, focus } = {}) {
    const previous = shared;
    shared = state;
    reflectStudioWindowTheme(root, state.darkMode);
    if (state.project !== previous.project) {
      const switched = state.projectGeneration !== previous.projectGeneration;
      const view = shownDiagramView();
      const next = structuredClone(state.project);
      const design = openEntry(next).design;
      const layoutOnly = !switched && semanticDocument(design) === semanticDocument(model);
      project = next;
      model = design;
      if (selection) selections.set(...selection);
      if (layoutOnly) {
        renderProjectControls();
        requirements.refreshAssistant();
        diagram.update(model, { layoutOnly: true });
        tools.refreshLayout();
      } else {
        inspection = inspectArchitecture(model);
        renderModel(focus, switched);
        if (switched && view) diagram.show(view);
      }
    }
    for (const [kind, evidence] of Object.entries(state.experimentEvidence)) {
      if (experimentEvidence[kind] !== evidence) showEvidence(kind, evidence);
    }
    experimentEvidence = state.experimentEvidence;
    if (receivedRunProblems !== state.runProblems) {
      receivedRunProblems = state.runProblems;
      runProblems = structuredClone(receivedRunProblems);
      report();
    }
    autoRun.reflect(state.autoRun);
    renderHistory();
    const runChanged = previous.latestRun !== state.latestRun || (!latestRun && state.latestRun) ||
      runState !== state.runState || resultsPending !== state.resultsPending;
    if (runChanged) {
      latestRun = state.latestRun && structuredClone(state.latestRun);
      if (state.resultsPending && (results.hasAttribute('data-studio-result-ready') || resultsPending)) pendResults();
      else if (latestRun && (state.runState === 'current' || state.resultsPending)) {
        showRun(latestRun.result);
        if (state.resultsPending) pendResults();
      } else hideResults(state.runState === 'stale');
      autoRun.offer(Boolean(latestRun));
    }
    if (runStatus.textContent !== state.runNotice) runStatus.textContent = state.runNotice;
    if (saveStatus.textContent !== state.saveNotice) saveStatus.textContent = state.saveNotice;
    if (state.busy) runButton.setAttribute('aria-disabled', 'true');
    else runButton.removeAttribute('aria-disabled');
    if (!state.busy && document.activeElement === cancelButton) runButton.focus();
    cancelButton.hidden = !state.busy;
  }

  function changeLinked(action, details, presentation) {
    const accepted = linked.change(action, { ...details, base: shared.project });
    const snapshot = linked.snapshot();
    const changedElsewhere = !accepted && snapshot.project !== shared.project;
    receiveLinked(snapshot, presentation);
    if (changedElsewhere) report('The design changed in another Studio window. Review the current design and try again.');
    return accepted;
  }

  function showEvidence(kind, evidence) {
    if (kind === 'versions') comparison.showLinked(evidence, project);
    else tools.showEvidence(kind, evidence);
  }

  function shareEvidence(kind, evidence) {
    if (linked) return changeLinked('evidence', { kind, evidence });
    experimentEvidence = { ...experimentEvidence, [kind]: evidence };
    showEvidence(kind, evidence);
    publish();
    if (kind === 'versions') onTourEvidence();
    return true;
  }

  function keepComparisonEvidence(clearProject) {
    const { versions } = experimentEvidence;
    experimentEvidence = versions && !clearProject ? { versions } : {};
  }

  function handleLinkedChange(action, data, entry) {
    if (action === 'cancel') { cancelSimulation(); return true; }
    if (action === 'stop-job') { if (jobOwner === entry) stopJob(); return true; }
    if (action === 'auto-run') { autoRun.setOn(data.on); return true; }
    if (action === 'theme') { setTheme?.(data.dark); return true; }
    diagram.flushProperties();
    if (data.base !== project) return false;
    if (action === 'ask-assistant') {
      window.focus();
      askAssistant(data.prompt, data.draftOnly, true);
      return true;
    }
    if (action === 'evidence') return shareEvidence(data.kind, structuredClone(data.evidence));
    if (action === 'edit') return commit(structuredClone(data.next), { notice: data.notice, historyGroup: data.historyGroup });
    if (action === 'history') return restoreHistory(data.direction);
    if (action === 'version') return adoptProjectVersions(structuredClone(data.next), data.notice, data);
    if (action === 'replace') return adoptProjectReplacement(structuredClone(data.next), data.notice);
    if (action === 'simulate') return beginSimulation();
    if (action === 'experiment') {
      const started = startJob(data.action, structuredClone(data.payload), result => {
        if (entry.receive) data.onResult(structuredClone(result));
      }, () => { if (entry.receive) data.onStopped?.(); });
      if (started) jobOwner = entry;
      return started;
    }
    return false;
  }

  function renderProjectControls() {
    assistant.update();
    refreshHelp();
    downloadVersionButton.hidden = project.versions.length < 2;
    versionPanel.update(project);
    comparison.update(project);
  }

  function renderModel(focus, resetProject = false) {
    renderProjectControls();
    // A long name is cut short in the Menu panel; its tooltip shows it whole.
    if (title.textContent !== model.title) {
      title.textContent = model.title;
      setTooltip(title, model.title);
    }
    nameInput.value = model.title;
    const { instances, connections, workloads } = inspection.model;
    const namedConnectors = inspection.namedConnectors?.length ?? 0;
    const connectorCount = namedConnectors ? ` · Named connectors: ${namedConnectors}` : '';
    counts.textContent = `Instances: ${instances.length} · Connections: ${connections.length}${connectorCount} · Workloads: ${workloads.length}`;
    renderStudioForms(root, model, { selections, commit, confirm, inspection });
    renderStudioPrintSummary(find('print-summary'), inspection);
    tools.refresh(resetProject);
    review.update(model, resetProject);
    requirements.update(model, resetProject, latestRun?.inputs === simulationInputs(model) ? latestRun.result : null);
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
    // An edit, an Undo or a version switch can close the open scope or remove one Back would lead to.
    notePlace();
    refreshGuide();
    if (focus) {
      const restored = [...root.querySelectorAll('[data-studio-focus]')]
        .find(element => element.dataset.studioFocus === focus);
      restored?.focus();
    }
  }

  /**
   * The results no longer describe the design (`stale`) or there are none. While Auto-run is on and results are shown,
   * they wait as placeholders for the update instead (pendResults), so nothing jumps; otherwise they are hidden.
   */
  function clearResults(stale = false) {
    if (stale && autoRun.isOn() && (runState === 'current' || resultsPending)) {
      pendResults();
      autoRun.stale();
      return;
    }
    hideResults(stale);
    autoRun.offer(Boolean(latestRun));
    if (stale) autoRun.stale();
  }

  /**
   * Keep the shown results in place while an Auto-run updates them: the Results sheet keeps its layout, unseen and
   * marked busy, under an "Updating" note; the overlay rows become placeholders of the same size.
   */
  function pendResults() {
    resultsPending = true;
    requirements.evidence(null);
    review.evidence(undefined);
    runState = 'stale';
    results.removeAttribute('data-studio-result-ready');
    results.setAttribute('aria-busy', 'true');
    results.setAttribute('data-studio-results-updating', '');
    if (!results.querySelector(':scope > .studio-results-updating')) {
      const note = document.createElement('p');
      note.className = 'studio-results-updating';
      note.textContent = 'Updating the results for the current design…';
      results.prepend(note);
    }
    diagram.pendResults();
    updateResultsOverlayButton();
  }

  /** Hide the results: none yet, or stale ones (`stale`) that no update is on its way for. */
  function hideResults(stale = false) {
    resultsPending = false;
    results.removeAttribute('aria-busy');
    results.removeAttribute('data-studio-results-updating');
    clearRequestLink();
    runState = stale ? 'stale' : 'none';
    review.evidence(undefined);
    requirements.evidence(null);
    diagram.clearResults();
    const message = document.createElement('p');
    message.textContent = !stale ? 'Run a simulation to see results here.'
      : autoRun.isOn() ? 'Updating the results for the current design…' : 'Results are stale. Run the current design again.';
    results.replaceChildren(message);
    results.removeAttribute('data-studio-result-ready');
    updateResultsOverlayButton();
  }

  function renderHistory() {
    for (const button of undoButtons) button.setAttribute('aria-disabled', String(!(shared?.canUndo ?? undoStack.length)));
    for (const button of redoButtons) button.setAttribute('aria-disabled', String(!(shared?.canRedo ?? redoStack.length)));
  }

  /** Make `next` the open version's design; `replacement` is a whole new project whose open design is `next`. */
  function setModel(next, replacement) {
    const switched = replacement && (replacement.open !== project.open || next !== model);
    const changed = model !== next;
    project = replacement ?? withOpenDesign(project, next);
    model = next;
    if (switched) assistant.reset();
    else if (changed) assistant.changed();
    onStudioChange();
  }

  /** Tell an embedding page about a tactic applied, or a style claim saved, by the edit from `before` to `after`. */
  function reportDesignEvents(before, after) {
    if (!embeddedHost?.event) return;
    const claims = new Map((before.styleClaims ?? []).map(claim => [claim.id, JSON.stringify(claim)]));
    const applied = new Set((before.tacticApplications ?? []).map(application => application.id));
    for (const application of after.tacticApplications ?? []) {
      if (!applied.has(application.id)) embeddedHost.event({ kind: 'tactic', id: application.id, tactic: application.request.id });
    }
    for (const claim of after.styleClaims ?? []) {
      if (claims.get(claim.id) !== JSON.stringify(claim)) embeddedHost.event({ kind: 'style-claim', id: claim.id });
    }
  }

  function commit(next, { selection, focus, notice, resetProject = false, recordHistory = true, historyGroup, replacement, silent = false } = {}) {
    // On a pipeline stage a pipe the Studio drew by its own means is named by its ends, as the stage names its pipes.
    if (pipelineStage && !resetProject && recordHistory) next = pipelineStage.named(model, next);
    if (!resetProject && JSON.stringify(model) === JSON.stringify(next)) return true;
    const layoutOnly = semanticDocument(model) === semanticDocument(next);
    const issues = layoutOnly ? [] : validateArchitecture(next);
    if (issues.length) {
      reportIssues(issues, next);
      pipelineStage?.studioRefused(model, next, issues[0].message);
      return false;
    }
    // On an exercise page, an edit that changes a given part or brings in what the exercise does not offer changes
    // nothing, and says so where an invalid edit is reported. The drawing's layout is never given.
    const refusal = layoutOnly ? '' : exerciseRefusal(next);
    if (refusal) {
      if (!tourIsActing()) saveStatus.textContent = '';
      report(refusal);
      pipelineStage?.studioRefused(model, next, refusal, 'given');
      return false;
    }
    // A pipeline stage asks the page's guard before any change of the design but undo and redo, which go back to designs
    // it allowed; a refusal is shown, and the page hears it (editor-pipeline.mjs).
    const guarded = layoutOnly || resetProject || !recordHistory ? '' : pipelineStage?.check(model, next) ?? '';
    if (guarded) {
      if (!tourIsActing()) saveStatus.textContent = '';
      report(guarded);
      return false;
    }
    if (linked) return changeLinked('edit', { next, notice, historyGroup }, { selection, focus });
    report();
    if (resetProject) {
      assistant.replaceSpendingProject();
      projectGeneration += 1;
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
    keepComparisonEvidence(resetProject);
    reportDesignEvents(model, next);
    const before = model;
    const affectsRun = resetProject || simulationInputs(model) !== simulationInputs(next);
    const wasRun = affectsRun && (runState === 'current' || Boolean(worker));
    if (affectsRun) {
      stopJob();
      revision += 1;
      quietResults = tourIsActing();
    }
    setModel(next, replacement);
    inspection = inspectArchitecture(model);
    hasDraft = true;
    if (selection) selections.set(...selection);
    if (wasRun) {
      if (!tourIsActing()) {
        runStatus.textContent = autoRun.isOn() ? 'Design changed. The results update in a moment.'
          : 'Design changed. Run the current design for fresh results.';
      }
      clearResults(true);
    } else if (affectsRun && runState === 'stale') autoRun.stale();
    if (resetProject) runState = 'none';
    renderModel(focus, resetProject);
    saveDraft(notice);
    if (!resetProject && !silent) pipelineStage?.committed(before, next, { history: historyStep });
    return true;
  }


  function restoreHistory(direction) {
    diagram.flushProperties();
    if (linked) return changeLinked('history', { direction });
    const undo = direction === 'undo';
    const [from, to] = undo ? [undoStack, redoStack] : [redoStack, undoStack];
    const snapshot = from.pop();
    if (!snapshot) return false;
    const hadFocus = root.contains(document.activeElement);
    diagram.cancelGesture();
    to.push(model);
    historyStep = direction;
    const restored = commit(snapshot, { notice: undo ? 'Change undone.' : 'Change redone.', recordHistory: false });
    historyStep = undefined;
    if (!restored) {
      to.pop();
      from.push(snapshot);
      return false;
    }
    if (hadFocus && !root.contains(document.activeElement)) shown(undo ? redoButtons : undoButtons)?.focus();
    return true;
  }

  /** The confirmation before replacing the whole project, or null when nothing would be lost. */
  function replacementRequest(trigger) {
    const unapplied = hasSourceDraft() || hasOtherSourceDrafts();
    const unappliedText = 'Replacing the design discards unapplied text. Apply or copy that text before replacing the design if you want to keep it.';
    const versions = project.versions.length;
    if (versions > 1) {
      const message = `Replacing the design removes all ${versions} versions of this project. Download DSL first if you want a copy.`;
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
    const before = project;
    const request = replacementRequest(trigger);
    if (request && (!await confirm(request) || project !== before)) return;
    if (linked) {
      if (changeLinked('replace', { next, notice })) openView('topology', { focus: true });
      return;
    }
    if (adoptProjectReplacement(next, notice)) openView('topology', { focus: true });
  }

  function adoptProjectReplacement(next, notice) {
    if (!commit(openEntry(next).design, { notice, resetProject: true, replacement: next })) return false;
    otherVersions.clear();
    latestRun = undefined;
    compareWithChoice = undefined;
    viewHistory.clear();
    return true;
  }

  /** The diagram view on screen, if a diagram is shown. */
  function shownDiagramView() {
    const pressed = views.find(button => button.getAttribute('aria-pressed') === 'true');
    return pressed && diagramViews.has(pressed.dataset.studioView) ? pressed.dataset.studioView : undefined;
  }

  /** The confirmation before leaving the open version while its text has unapplied changes. */
  function leavingConfirmed(name, trigger) {
    if (!hasSourceDraft() && !hasOtherSourceDrafts()) return true;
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
    if (linked) return changeLinked('version', { next: switchVersion(project, name), notice: `Opened version ${name}.` });
    enterVersion(switchVersion(project, name), project.open, `Opened version ${name}.`);
    return true;
  }

  /**
   * Adopt `next`, the project after a version operation, which is not an undo step. `change` names a
   * renamed or deleted version, so that the history and run kept for each version follow it.
   */
  async function changeProject(next, notice, { renamed, deleted } = {}) {
    const staying = renamed?.[0] === project.open ? renamed[1] : project.open;
    const before = project;
    const leaving = next.open !== staying && (deleted !== project.open || hasOtherSourceDrafts());
    if (leaving && !await leavingConfirmed(next.open, document.activeElement)) return false;
    if (project !== before) return false;
    if (linked) return changeLinked('version', { next, notice, renamed, deleted });
    return adoptProjectVersions(next, notice, { renamed, deleted });
  }

  function adoptProjectVersions(next, notice, { renamed, deleted }) {
    if (deleted && deleted !== project.open) {
      otherVersions.delete(deleted);
    }
    followCompareWith({ renamed, deleted });
    const staying = renamed?.[0] === project.open ? renamed[1] : project.open;
    if (next.open === staying) {
      setModel(model, next);
      if (renamed && otherVersions.has(renamed[0])) {
        otherVersions.set(renamed[1], otherVersions.get(renamed[0]));
        otherVersions.delete(renamed[0]);
      }
      renderProjectControls();
      saveDraft(notice);
      return true;
    }
    if (deleted === project.open) {
      enterVersion(next, undefined, notice);
      return true;
    }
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
    quietResults = tourIsActing();
    projectGeneration += 1;
    keepComparisonEvidence(false);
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
    if (!tourIsActing()) runStatus.textContent = stoppedJob ? 'Analysis cancelled.' : '';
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
    jobOwner = undefined;
    backgroundJob = false;
    runButton.removeAttribute('aria-disabled');
    const cancelling = document.activeElement === cancelButton;
    cancelButton.hidden = true;
    if (cancelling) runButton.focus();
    stopped?.();
    publish();
  }

  /**
   * Run `action` in the analysis worker and hand its result to `onResult`. `onStopped` runs once if the job ends
   * without a result. A comparison run leaves the run status to the comparison, which reports its own progress.
   */
  function startJob(action, payload, onResult, onStopped, { background = false } = {}) {
    if (!background) diagram.flushProperties();
    if (linked) return changeLinked('experiment', { action, payload, onResult, onStopped });
    // The tour's own runs, and the Auto-run its edits bring, leave the run status to the tour's narration.
    const quiet = tourIsActing() || (background && quietResults) || (action === 'compare-run' && tourComparing);
    const say = text => { if (!quiet) runStatus.textContent = text; };
    if (worker) {
      if (!background) say('An analysis is already running. Wait for it to finish or cancel it.');
      return false;
    }
    if (action === 'simulate' || action === 'sweep') {
      const issues = validateArchitecture(model, { forRun: true });
      // An Auto-run waits quietly for a design that cannot run yet; Run names the problems.
      if (issues.length && background) {
        say('Auto-run waits until the design can run.');
        settleResults(new Error('Auto-run waits until the design can run.'));
        return false;
      }
      if (issues.length) {
        showEmptyWorkload = true;
        waitingForRepair = true;
        runProblems = diagramProblems(model, issues);
        report();
        say('Fix the model problems below before running.');
        return false;
      }
    }
    report();
    const ownStatus = action !== 'compare-run' && !quiet;
    if (ownStatus) runStatus.textContent = background ? 'Updating results…' : action === 'simulate' ? 'Running simulation…' : 'Running experiment…';
    // A background run leaves Run and the panel as they are; Run replaces it.
    backgroundJob = background;
    if (!background) {
      runButton.setAttribute('aria-disabled', 'true');
      cancelButton.hidden = false;
    }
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
        if (action === 'simulate') settleResults(new Error(data.error));
        return;
      }
      if (ownStatus) runStatus.textContent = background ? 'Results updated.' : action === 'simulate' ? 'Simulation complete.' : 'Experiment complete.';
      onResult(data.result);
    });
    active.addEventListener('error', () => {
      if (worker !== active) return;
      stopJob();
      if (ownStatus) runStatus.textContent = '';
      const message = 'The analysis worker could not run. Reload the workspace before trying again.';
      report(message);
      if (action === 'simulate') settleResults(new Error(message));
    });
    active.postMessage({ action, model, payload });
    publish();
    return true;
  }

  for (const button of undoButtons) button.addEventListener('click', () => restoreHistory('undo'));
  for (const button of redoButtons) button.addEventListener('click', () => restoreHistory('redo'));
  returnButton.addEventListener('click', returnToRequest);
  viewBackButton.addEventListener('click', goBack);
  for (const sheet of sheets) sheet.querySelector('[data-studio-sheet-back]').addEventListener('click', backToDiagram);
  // The Results overlay shows the latest run on the diagram, which only Architecture and Deployment carry.
  overlayButton.addEventListener('click', () => {
    diagram.showOverlay('results');
    if (!['topology', 'deployment-diagram'].includes(lastDiagramView)) lastDiagramView = 'topology';
    backToDiagram();
  });
  root.addEventListener('keydown', event => {
    const direction = historyShortcut(event);
    if (direction && restoreHistory(direction)) event.preventDefault();
  });
  // Escape closes an open popover (Version, Run readiness, Overlays, More) wherever focus is in the Studio, as the Menu
  // does, focus back on its summary: the one holding focus, else the first open one unless another open thing holds
  // focus (escape-order.mjs), and unless a control inside it or a dialog used that Escape first.
  document.addEventListener('keydown', event => {
    if (!studioEscape(root, event)) return;
    const holder = focusedOpen(root);
    const popover = holder ? holder.closest('details.studio-popover[open]') : root.querySelector('details.studio-popover[open]');
    if (!popover || (holder && !popover.contains(holder) && popover !== holder)) return;
    event.preventDefault();
    popover.open = false;
    popover.querySelector('summary').focus({ preventScroll: true });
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
      openView(destination, { focus: Boolean(button.closest('[data-studio-menu], details')) });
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
      if (file.size > maximumFileLength) throw new Error('Choose a file smaller than 8 MB.');
      const next = parseProject(await file.text());
      if (selection !== incomingFile || startingRevision !== revision) return;
      await replaceProject(next, fileInput, 'DSL design opened.');
    } catch (error) {
      if (selection === incomingFile) report(errorMessage(error));
    }
  });
  function downloadProject(singleVersion = false) {
    diagram.flushProperties();
    try {
      const source = printProjectDsl(singleVersion ? projectOf(model) : project);
      downloadDsl(source, fileName(model.title, singleVersion ? project.open : ''));
    } catch (error) {
      report(errorMessage(error));
    }
  }
  find('download').addEventListener('click', () => downloadProject());
  downloadVersionButton.addEventListener('click', () => downloadProject(true));

  /** Show `result`, a run of the open design, in Results and on the diagram, and keep it as the version's latest run. */
  function showRun(result) {
    latestRun = { inputs: simulationInputs(model), result };
    resultsPending = false;
    results.removeAttribute('aria-busy');
    results.removeAttribute('data-studio-results-updating');
    autoRun.offer(true);
    if (!linked) runs.put(model, model.experiment, result);
    clearRequestLink();
    runState = 'current';
    review.evidence(result);
    requirements.evidence(result);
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
      offersTactic: exerciseRules?.offersTactic,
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
    missionView?.reduceResults(results);
    pipelineStage?.showRun(result);
    embeddedHost?.report(model, result, results);
    updateResultsOverlayButton();
    refreshGuide();
    publish();
    settleResults();
    onTourEvidence();
  }

  /**
   * A promise for results that describe the open design: fulfilled at once while they are shown (unless `next`, which
   * waits for the next run's), else when showRun shows them; rejected when a simulation fails, is cancelled or cannot
   * run, and when a change stops the Auto-run it waits for. An edit that stops a run Run started leaves it waiting for
   * the run Auto-run starts next.
   */
  function waitForResults({ next = false } = {}) {
    if (!next && runState === 'current') return Promise.resolve();
    return new Promise((resolve, reject) => resultWaiters.push({ resolve, reject }));
  }

  /** Settle every promise waiting for results: fulfilled without `error`, rejected with it. */
  function settleResults(error) {
    const waiting = resultWaiters;
    resultWaiters = [];
    for (const waiter of waiting) {
      if (error) waiter.reject(error);
      else waiter.resolve();
    }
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

  /** An Auto-run: simulate the current design in the background and show the results where they are shown. */
  function runInBackground() {
    // A run that ends without results (an error, Cancel) leaves the placeholders as stale results, unless an edit has
    // already asked for the next run.
    // Whatever waited for these results is told they will not come, so nothing is left waiting.
    const started = startJob('simulate', pipelineStage?.payload() ?? null, showRun, () => {
      settleResults(new Error('The results were stopped before they came.'));
      window.setTimeout(() => {
        if (resultsPending && !worker && !autoRun.waiting()) hideResults(true);
      });
    }, { background: true });
    if (!started && resultsPending) hideResults(true);
    return started;
  }

  function beginSimulation() {
    if (worker && !backgroundJob) return false;
    if (worker) stopJob();
    return startJob('simulate', pipelineStage?.payload() ?? null, showRun);
  }

  /** Press Run: simulate the open design and open Results. Returns whether the run started. */
  function runSimulation() {
    if (linked) diagram.flushProperties();
    const started = linked ? changeLinked('simulate', {}) : beginSimulation();
    if (!started) return false;
    clearRequestLink();
    openView('results');
    return true;
  }

  function cancelSimulation() {
    if (linked) { changeLinked('cancel', {}); return; }
    stopJob();
    runStatus.textContent = 'Analysis cancelled.';
    // A Cancel is the student's: a tour waiting for this run pauses rather than failing.
    onStudioChange();
    settleResults(new Error(runStatus.textContent));
  }

  /** Replace the project with `next` without asking and without moving focus, as adoptProjectReplacement does. */
  function showProject(next) {
    diagram.flushProperties();
    return adoptProjectReplacement(structuredClone(next));
  }

  /**
   * What the guided tour's host is built from (tour-host.mjs): the editor's own functions, reached without the
   * confirmations a student gets and without moving focus. Every change reaches `onChange`, the tour's own included.
   */
  function tourSeam() {
    /** `action` as the tour's own: while it runs, its edits and runs leave the Studio's status lines alone. */
    const asTour = action => (...args) => {
      tourActing += 1;
      try {
        return action(...args);
      } finally {
        tourActing -= 1;
      }
    };

    return {
      replaceProject: asTour(showProject),
      apply: asTour(design => commit(design)),
      design: () => model,
      project: () => project,
      openView: asTour(key => openView(key)),
      enterScope: asTour(scope => diagram.enterScope(scope)),
      select: asTour(target => diagram.selectQuietly(target)),
      setOverlay: asTour((kind, on) => diagram.setOverlay(kind, on)),
      run: asTour(() => (runSimulation() ? waitForResults({ next: true })
        : Promise.reject(new Error('The simulation could not start.')))),
      runInBackground: asTour(runInBackground),
      // `wait: results`: Auto-run brings them. When the student has switched Auto-run off (their choice, which the tour
      // keeps) and nothing is running, the tour runs the design quietly itself, so the wait cannot hang.
      results: () => {
        const nothingComing = runState !== 'current' && !worker && !autoRun.isOn();
        if (nothingComing && !asTour(runInBackground)()) return Promise.reject(new Error('The simulation could not start.'));
        return waitForResults();
      },
      // The analysis worker takes one job at a time: a comparison waits for an Auto-run already under way, and does not
      // start when that run is stopped (a student's change) or fails. Its own runs are quiet until it settles; a
      // student's change made meanwhile reports itself.
      compare: async () => {
        asTour(openView)('comparison');
        if (worker && backgroundJob) await waitForResults();
        tourComparing = true;
        try {
          return await comparison.run();
        } finally {
          tourComparing = false;
        }
      },
      newVersion: asTour(name => {
        diagram.flushProperties();
        const { project: next, issue } = branchVersion(project, { name });
        if (issue) throw new Error(issue);
        adoptProjectVersions(next, `Created version ${name} from ${project.open}.`, {});
      }),
      openVersion: asTour(name => {
        diagram.flushProperties();
        if (name !== project.open) enterVersion(switchVersion(project, name), project.open, `Opened version ${name}.`);
      }),
      elementFor: target => diagram.elementFor(target),
      // Anything else the tour does through the Studio's own controls (a form it fills in and saves) is the tour's too.
      act: asTour(action => action()),
      // Whether a requirement or scenario form holds the student's unsaved edits.
      hasUnsavedForm: () => requirements.hasDraft(),
      onChange(listener) { onStudioChange = listener; },
      // What a turn's checks read (tour-turns.mjs expectContext): the open version's run state ('none', 'current' or
      // 'stale') and its latest results while current, the comparison on show ({ names, settings } or null, cleared
      // when a compared version changes), a kept run of any design under given settings, and an event when results
      // or a comparison are shown.
      runState: () => runState,
      result: () => (runState === 'current' ? latestRun?.result ?? null : null),
      comparison: () => comparison.shown(),
      cachedRun: (design, settings) => runs.get(design, settings) ?? null,
      onEvidence(listener) { onTourEvidence = listener; },
    };
  }

  /**
   * What an exercise's host is built from (exercise-host.mjs). Unlike the tour's seam, nothing here is quiet: what an
   * exercise does to the design is reported as a student's own change is.
   */
  function exerciseSeam() {
    return {
      design: () => model,
      project: () => project,
      // Counts the changes that affect a run: a test run is discarded when it changed meanwhile.
      revision: () => revision,
      runState: () => runState,
      onChange(listener) { onStudioChange = listener; },
      onEvidence(listener) { onTourEvidence = listener; },
      flush: () => diagram.flushProperties(),
      openView: key => openView(key, { focus: true }),
      // The view on screen, by its key (topology, deployment-diagram, results, …), for the panel's view buttons.
      view: () => currentPlace()?.view ?? null,
      // Progress is saved with the design, in the exercise's one entry.
      save: () => saveDraft(),
      replaceProject: showProject,
      addVersion(name, design) {
        diagram.flushProperties();
        const { project: next, issue } = addVersion(project, { name, design });
        if (issue) throw new Error(issue);
        adoptProjectVersions(next, `Added version ${name}.`, {});
      },
    };
  }

  function popOutView(trigger) {
    // A pop-out window could not say why an exercise refused an edit, so an exercise page has none (version 1).
    if (exercisePage) return report('A view cannot be popped out on an exercise page.');
    if (mission) return report('A view cannot be popped out in this exercise.');
    diagram.flushProperties();
    const place = trigger.hasAttribute('data-studio-view') ? placeFor(trigger) : currentPlace();
    const presentation = place.view === shownDiagramView() ? diagram.popupPresentation() : undefined;
    const selected = trigger.hasAttribute('data-studio-popout-properties') && diagram.selection();
    const label = selected ? `${selected.item.label} · Properties` : place.label;
    if (trigger.closest('[data-studio-menu]')) menu.close({ focus: true });
    (linked ?? windows).open({ kind: 'view', label, place, presentation }, report);
  }

  runButton.addEventListener('click', runSimulation);
  cancelButton.addEventListener('click', cancelSimulation);
  example.replaceChildren(...studioExamples.map(({ id, label }) => new Option(label, id)));
  if (draft.notice) showStudioError(saveStatus, draft.notice);
  else if (unsaved) saveStatus.textContent = unsavedNotices[unsavedKind];
  else if (hasDraft) saveStatus.textContent = session.words.restored;
  clearResults();
  renderModel();
  notePlace();
  const popoutButton = find('popout-view');
  const popoutProperties = find('popout-properties');
  popoutButton.addEventListener('click', event => popOutView(event.currentTarget));
  popoutProperties.addEventListener('click', event => popOutView(event.currentTarget));
  if (linked) {
    const assistantSwitch = root.querySelector('[data-assistant-enabled]');
    if (assistantSwitch) assistantSwitch.closest('label').hidden = true;
    const { place, presentation } = linked.descriptor;
    openView(place.view, { focus: true });
    if (place.scope !== null && placeExists(place)) diagram.restoreScope(place.scope);
    if (presentation) diagram.restorePopupPresentation(presentation);
    receiveLinked(shared);
    linked.subscribe(receiveLinked, hasSourceDraft);
    window.addEventListener('beforeunload', event => {
      if (!tools.hasUnappliedSource()) return;
      event.preventDefault();
      event.returnValue = true;
    });
  } else {
    windows = mountStudioWindows(root, {
      snapshot: windowSnapshot, change: handleLinkedChange, hasDraft: hasSourceDraft, report,
      attachChat: assistant.attachToWindow, visitActivity: assistant.visit,
    });
    new MutationObserver(publish).observe(runStatus, { childList: true });
    new MutationObserver(() => {
      const page = document.documentElement;
      if (page.classList.contains('print-light-mode')) return;
      const current = page.classList.contains('dark-mode');
      if (darkMode === current) return;
      darkMode = current;
      publish();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (unsavedKind === 'tour') mountStudioTour(root, createTourHost(tourSeam()));
    if (exercise) {
      if (exercise.start.view !== 'architecture') openView(studioViewOf[exercise.start.view]);
      mountStudioExercise(root, createExerciseHost(exerciseSeam(), exercise, { session, confirm, runDesigns }));
    } else if (exercisePage) showExerciseFault(root, exercisePage.fault);
    if (embeddedHost) {
      // Keep book navigation from replacing the in-memory exercise inside its frame.
      for (const link of document.querySelectorAll('a[href]:not([href^="#"]):not([download])')) {
        link.target = '_blank';
        link.relList.add('noopener');
      }
      if (missionFault) {
        saveStatus.textContent = missionFault;
        embeddedHost.fault?.(missionFault);
        return;
      }
      if (mission) {
        missionView = mountMission(root, mission, {
          // A connector is ringed along its whole line, not only at its label.
          find: target => diagramTargets(target).map(entry => (entry.kind === 'edge' ? diagram.lineFor(entry.id) : diagram.elementFor(entry)))
            .find(Boolean) ?? null,
          refresh: () => {
            diagram.update(model);
            tools.refresh(true);
          },
          zoom: value => diagram.zoomTo(value),
          isGiven: place => exerciseRules.isGiven(place),
        });
        // The Studio opens on the first view the mission shows when it does not show the one open.
        const openNow = currentPlace()?.view;
        if (openNow && !missionView.showsView(openNow)) {
          const first = views.find(button => missionView.showsView(button.dataset.studioView));
          if (first) openView(first.dataset.studioView);
        } else if (diagramViews.has(openNow)) {
          missionView.opened(openNow);
        }
      }
      embeddedHost.connect({
        openView: view => openView(view, { focus: true }),
        snapshot() {
          diagram.flushProperties();
          return embeddedState();
        },
        apply(next) {
          diagram.flushProperties();
          if (hasSourceDraft() || hasOtherSourceDrafts()) return false;
          return commit(structuredClone(next));
        },
        /** Run the open design as Run does, without opening Results; resolves with the state once its results show. */
        run() {
          diagram.flushProperties();
          if (!beginSimulation()) return Promise.reject(new Error(runStatus.textContent || 'The simulation could not start.'));
          return waitForResults({ next: true }).then(() => embeddedState());
        },
        /** Take a step of the mission: show what it adds and point at it. False for a step the mission does not have. */
        reveal: name => Boolean(missionView?.reveal(name)),
        /** Ring a part of the Studio (a tour's highlight target), with `text` beside it when given. */
        highlight: (target, text) => missionView?.point(target, text),
        clearHighlight: () => missionView?.dismiss(),
        /** What the mission shows now, or null without a mission. */
        shown: () => missionView?.shown() ?? null,
        /**
         * Show a run at `timeMs` (ms) on the diagram: what has no power, what stopped, and who is on duty; null clears
         * it. The run is the last one, or one the page made itself whose availability timeline it passes
         * (`{ timeline }`, shaped as a result's `availabilityTimeline`). False when there is no run to show.
         */
        showMoment: (timeMs, { timeline } = {}) => runMoment.show(model, timeline ? { availabilityTimeline: timeline } : embeddedState().result,
          timeMs, root.querySelector('[data-studio-viewport]')),
        /**
         * Put `design` in place of the open design without a step of its own: no undo entry, no guard, no edit event;
         * the selection, the stage's folds and the history stay (a page's measured service times after an edit).
         */
        replaceDesign(next) {
          diagram.flushProperties();
          pipelineStage?.replaced();
          return commit(structuredClone(next), { recordHistory: false, silent: true });
        },
        /** Undo or redo the last change, as the Studio's own buttons do; false when there is none. */
        undo: () => { pipelineStage?.replaced(); return restoreHistory('undo'); },
        redo: () => { pipelineStage?.replaced(); return restoreHistory('redo'); },
        // A pipeline stage's calls: edit, fold, setPipeline, showFlow, flowMotion, flowState (editor-pipeline.mjs).
        ...pipelineStage?.handle,
      });
      publish();
      // A stage that moves with the simulator's run starts moving at once.
      if (stageFlow) runInBackground();
    }
  }
}

for (const root of document.querySelectorAll('[data-architecture-studio]')) {
  const popup = mountLinkedStudioWindow(root);
  if (!popup || popup.link) mountStudio(root, popup?.link);
}
