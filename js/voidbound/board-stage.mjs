/** One phase's design terminal. A relock replaces its Studio connection but keeps its views and subscriptions. */
import { button, element } from './board-dom.mjs';
import { deploymentSentence } from './board-model.mjs';
import { shownPosition } from './board-navigation.mjs';
import { createBoardViews } from './board-views.mjs';
import { fitIfCut, hideStudioChrome, watchRefusals } from './board-studio-fallbacks.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';

// The single-column layout in voidbound-board.css, upright or sideways.
const NARROW = '(max-width: 40em), (height < 30em)';
const NOWHERE = Object.freeze({ component: '__board-nothing__' });
const VIEW_NAMES = {
  topology: 'Architecture', availability: 'Availability', 'deployment-diagram': 'Deployment',
  pipeline: 'Pipeline', 'runs-on': 'Runs on',
};

function terminal(fit) {
  const stage = element('div', '', 'board-stage');
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', 'Design terminal');
  const frameBox = element('div', '', 'board-studio');
  const fitKey = button('Whole diagram', fit, 'board-view-button board-stage-fit');
  const description = element('p', '', 'sr-only');
  description.id = 'board-stage-text';
  stage.append(frameBox, fitKey, element('p', 'Design terminal', 'board-terminal-plate'), description);
  const viewSwitch = element('div', '', 'board-views');
  viewSwitch.setAttribute('role', 'group');
  viewSwitch.setAttribute('aria-label', 'Diagram views');
  return { stage, frameBox, fitKey, description, viewSwitch };
}

/** The frame may take focus as it fits or opens a view. Never undo a move to another control. */
function viewport(frameBox) {
  const frameDocument = () => frameBox.querySelector('iframe')?.contentDocument ?? null;
  let refit;
  let returnFocus;
  let afterUndo;
  let fitFrame;

  function fit() {
    const focused = document.activeElement;
    frameDocument()?.querySelector('[data-studio-diagram-fit]')?.click();
    if (focused?.isConnected && focused !== document.activeElement) focused.focus({ preventScroll: true });
  }

  function restoreFocus(focused) {
    clearTimeout(returnFocus);
    returnFocus = setTimeout(() => {
      const taken = document.activeElement === document.body || frameBox.contains(document.activeElement);
      if (taken && focused !== document.body && focused?.isConnected) focused.focus({ preventScroll: true });
    }, 120);
  }

  function undo(describe) {
    const doc = frameDocument();
    doc?.querySelector('[data-studio-undo]')?.click();
    const view = doc?.defaultView;
    if (view) {
      view.cancelAnimationFrame(fitFrame);
      fitFrame = view.requestAnimationFrame(() => { fitFrame = view.requestAnimationFrame(fit); });
    }
    clearTimeout(afterUndo);
    afterUndo = setTimeout(describe, 150);
  }

  function watch(signal, embedded) {
    const resizing = embedded ? new ResizeObserver(() => {
      clearTimeout(refit);
      refit = setTimeout(fit, 250);
    }) : null;
    resizing?.observe(frameBox);
    signal.addEventListener('abort', () => {
      resizing?.disconnect();
      clearTimeout(refit);
      clearTimeout(returnFocus);
      clearTimeout(afterUndo);
      frameDocument()?.defaultView?.cancelAnimationFrame(fitFrame);
      fitFrame = undefined;
    }, { once: true });
  }

  function connected(doc, signal) {
    // A pending refit gives way to the student's wheel or drag.
    for (const kind of ['wheel', 'pointerdown']) {
      doc.addEventListener(kind, () => clearTimeout(refit), { capture: true, passive: true, signal });
    }
    // The mission fits its first view on the next frame. Keep the status up until then.
    return new Promise(resolve => {
      const cancel = () => { doc.defaultView?.cancelAnimationFrame(frame); resolve(); };
      const frame = doc.defaultView.requestAnimationFrame(() => {
        signal.removeEventListener('abort', cancel);
        resolve();
      });
      signal.addEventListener('abort', cancel, { once: true });
    });
  }
  return { frameDocument, fit, restoreFocus, undo, watch, connected };
}

export function createBoardStage(root, { board, exercise, state, names, requested, onPlace, signal, dress, run }) {
  const { stage, frameBox, fitKey, description, viewSwitch } = terminal(() => fit());
  const camera = viewport(frameBox);
  const { frameDocument } = camera;
  const views = createBoardViews(board, { state, requested });
  const narrow = matchMedia(NARROW);
  const listeners = new Set();
  const viewKeys = new Map();
  let context;
  let connection;
  let studio;
  let drawing;
  let api;
  let openNow;
  let followed;
  let lastPoint = null;
  let connected;
  const waitForStudio = () => new Promise(resolve => { connected = resolve; });
  let ready = waitForStudio();

  function reportPlace() {
    if (!signal.aborted) onPlace({ phase: shownPosition(board, state()).phase, view: openNow ?? views.current() });
  }

  function renderViews() {
    const offered = views.offered();
    const keys = offered.length < 2 ? [] : offered.map(view => {
      if (!viewKeys.has(view)) {
        viewKeys.set(view, button(VIEW_NAMES[view] ?? view, () => {
          views.choose(view);
          openView(view);
        }, 'board-view-button'));
      }
      const key = viewKeys.get(view);
      key.setAttribute('aria-pressed', String(view === openNow));
      return key;
    });
    // Replacing a focused key would detach it before the Studio can return focus.
    if (keys.length !== viewSwitch.children.length || keys.some((key, i) => viewSwitch.children[i] !== key)) {
      viewSwitch.replaceChildren(...keys);
    }
    viewSwitch.hidden = !keys.length;
  }

  function emit(detail) {
    for (const listener of [...listeners]) if (listener.kind === detail.kind) listener.handler(detail);
    if (detail.kind !== 'view' || signal.aborted) return;
    openNow = detail.view;
    if (!drawing) renderViews();
    if (api) reportPlace();
  }

  function fit() {
    // The pipeline fits itself, allowing panning on an upright phone.
    if (!exercise.stage) camera.fit();
  }

  function openView(view) {
    if (!api) return;
    const focused = document.activeElement;
    // The student can advance while the frame is still loading its original mission.
    reveal(view);
    if (api.openView(view) === false) return;
    followed = view;
    openNow = view;
    renderViews();
    reportPlace();
    // Mission mode fits only the first visit. The board fits every visit.
    fit();
    camera.restoreFocus(focused);
  }

  function reveal(view) {
    if (board.studio.mission.steps?.[view] && !api.shown()?.views?.includes(view)) api.reveal(view);
  }

  function describe() {
    if (drawing) { description.textContent = drawing.describe(); return; }
    const model = api?.snapshot().model;
    if (!model?.hosts) return;
    description.textContent = deploymentSentence(model, names);
    frameBox.querySelector('iframe')?.setAttribute('aria-describedby', description.id);
  }

  function point(target) {
    lastPoint = target;
    // A highlight with no note stays until replaced. Targeting an absent component clears it.
    api?.highlight(target ?? NOWHERE);
  }

  function mountDrawing(lifetime) {
    drawing = exercise.stage(frameBox, {
      emit: detail => { if (!lifetime.aborted) emit(detail); },
      ctx: () => context,
    });
    studio = drawing;
    api = {
      openView: view => drawing.openView(view), highlight: target => drawing.highlight(target),
      snapshot: () => ({ model: null }), reveal() {}, shown: () => ({ views: [drawing.view()] }), apply: () => false,
    };
    fitKey.hidden = true;
    root.dataset.stage = 'own';
    connected(api);
    queueMicrotask(() => {
      if (lifetime.aborted) return;
      drawing.refresh();
      openView(views.connect());
      describe();
    });
  }

  function mountFrame(design, given, lifetime) {
    frameBox.addEventListener('studio-event', event => emit(event.detail), { signal: lifetime });
    studio = mountExerciseStudio(frameBox, {
      design, mission: views.mission(given), onReport: () => null,
      onApplied(model) {
        if (lifetime.aborted) return;
        emit({ kind: 'applied', model });
        describe();
      },
      onConnect(handle) {
        if (lifetime.aborted) return;
        api = handle;
        const doc = frameDocument();
        hideStudioChrome(doc);
        const stop = watchRefusals(doc, sentence => emit({ kind: 'refused', sentence }));
        lifetime.addEventListener('abort', stop, { once: true });
        connected(handle);
        describe();
        studio.setLocked(narrow.matches);
        openView(views.connect());
        point(lastPoint);
        return Promise.all([camera.connected(doc, lifetime), dress?.(doc)]);
      },
    });
  }

  function disconnect() {
    connection?.abort();
    studio?.dispose();
    studio = drawing = api = null;
  }

  function mount(design, given) {
    if (signal.aborted) return;
    // A relock before the first connection must still wake those waiting for that first handle.
    if (api) ready = waitForStudio();
    disconnect();
    connection = new AbortController();
    camera.watch(connection.signal, !exercise.stage);
    if (exercise.stage) mountDrawing(connection.signal);
    else mountFrame(design, given, connection.signal);
  }

  narrow.addEventListener('change', () => studio?.setLocked?.(narrow.matches), { signal });
  signal.addEventListener('abort', () => { listeners.clear(); disconnect(); }, { once: true });

  function refresh() {
    drawing?.refresh();
    describe();
  }

  const controls = {
    show(view) {
      views.choose(null);
      openView(view);
      followed = null;
    },
    point, run,
    apply(design) {
      const current = connection;
      const applied = api?.apply(design) ?? false;
      Promise.resolve(applied).then(() => { if (current === connection && !signal.aborted) describe(); });
      return applied;
    },
    design: () => api?.snapshot().model ?? null,
    relock(given, { design } = {}) {
      const model = design ?? controls.design() ?? exercise.design();
      mount(exercise.prepare(model, 'normal'), given);
    },
    frameDocument, ready: () => ready,
    undo: () => camera.undo(describe),
    fitIfCut: () => fitIfCut(frameDocument()),
    fit,
    setLocked: locked => studio?.setLocked?.(locked || narrow.matches),
    on(kind, handler) {
      const listener = { kind, handler };
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  return {
    element: stage, viewSwitch, narrow, studio: controls, refresh, reportPlace,
    start(ctx) {
      context = ctx;
      mount(exercise.prepare(exercise.design(), 'normal'));
    },
    setCovered(covered) { frameBox.inert = fitKey.inert = covered; },
    reopenView: () => openView(followed ?? views.current()),
    onStop() {
      // Studio shortcuts can temporarily open views the board has yet to introduce.
      if (api && openNow && !views.offered().includes(openNow)) openView(followed ?? views.current());
    },
    update() {
      const view = views.current();
      if (view !== followed) openView(view);
      refresh();
    },
  };
}
