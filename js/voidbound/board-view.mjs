/**
 * The board (design section 25): one screen for an exercise that supplies `content.board` (board-model.mjs). Architecture
 * Studio in mission mode is the stage, as large as the window allows; the deck under it holds the air strip, the
 * criteria gauges, and a conversation takes the place of Kite's column while one lasts; the column (board-kite.mjs) is beside the Studio, never
 * over it; the phases and the view keys are one row on top. The ship's signals go where `placeSignals(box)` puts them
 * (the top rail, board-workspace.mjs), or into the phases' row without it.
 *
 * mountBoard(container, { content, entry, state(), change(mutate(boardState)), record(), changeRecord(mutate),
 *   handbook, topicOf, signal, placeSignals?, onBridge?, remount({ quiet }), quiet?, view?, onPlace? }) → { update(), focus(), focusWords(), ctx, dispose() }
 *
 * The three phase keys and Kite's "Back" and "Next" move the student (board-navigation.mjs). When a move, or a phase
 * finished after one, brings another phase on screen, the board asks its owner to mount it again (`remount`): each
 * phase opens from the saved state alone, so nothing of another phase stays on it. `quiet` says that the student has been in
 * the phase that opens, so Kite does not say its stop again.
 *
 * `ctx` is what a phase builds on (entry.board.acts and entry.board.onPhase receive it):
 * - `ctx.studio`: `show(view)` reveals a view (a step of the board's mission, named by the view's id) and opens it;
 *   `point(target)` rings a part inside the Studio, `point(null)` takes the ring away; `run(stimulusId)` runs the
 *   design with the stimulus by the Studio's engine and resolves with the run's facts (entry.board.read); `apply(design)`
 *   puts a design in; `design()` is the Studio's design now; `relock(given)` opens the Studio again with other given
 *   parts, keeping its design and views, which is how a phase makes parts of the editor changeable; `on(kind, handler)`
 *   hears the Studio's events (select, view, …), `applied` (`{ model }`, an edit the student made in the Studio itself)
 *   and `refused` (`{ sentence }`, an edit the Studio refused); `fit()` shows the whole diagram.
 * - `ctx.strip`: the air strip (board-air.mjs) `play(facts, options)`.
 * - `ctx.gauges`: `mount(id, render(container) → { update?, dispose? }, { side })` adds a gauge to the deck, the main
 *   place or, with `side`, the place beside it (css/voidbound-board.css lays them out per phase), `remove(id)`,
 *   `update()`.
 * - `ctx.crew`: `mount(render(container) → dispose)` opens a conversation in the place of Kite's column (board-crew.mjs):
 *   whoever speaks large, their words and the replies under them. The diagram and the instruments they speak of stay in
 *   view and in use beside it.
 * - `ctx.state()` and `ctx.change(mutate)`: the board state in the voyage (saved with it); `ctx.phase()` the phase on
 *   screen; `ctx.goTo(phaseId)` brings another one there. An act's render hears as its sixth argument whether the
 *   student is re-reading a stop done before (`{ revisited }`): it then shows what they did and undoes nothing.
 * - `ctx.kite.say(texts, { after })`: Kite's voice says an act's reply, his lines as they appear on screen, once
 *   `after` (a replay) settles (board-kite.mjs `speak`); `ctx.kite.onStop(handler(stop))` hears each stop of his as it
 *   opens, before the deck turns to the instrument its words name (an exercise mounts the instrument there).
 * - `ctx.crewVoice`: the crew's voices (board-crew-voice.mjs); `ctx.kite.silent()` settles once Kite has finished.
 * - `ctx.deck`: the deck's instrument pages on a short window (board-deck-view.mjs): `turn(event)` (a run's result,
 *   board-deck.mjs), `follow(line)` (a line that names an instrument), `name(lines)` (the lines shown now), `refresh()`. A gauge mounted with
 *   `{ page: { kind, name } }` is a page of the deck, its key's words its handle's `keyWords()`; the strip is the air
 *   page (a replay shows it, unless `play` is given `keepPage`).
 *
 * At 640 px or less the Studio cannot be used for dragging: the frame shows the diagram only (it takes no input), and
 * every act has its control in Kite's column, the pointing task included.
 */
import { element, button } from './console.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';
import { mountBoardAir } from './board-air.mjs';
import { mountBoardKite } from './board-kite.mjs';
import { compareExpectation, deploymentSentence, pickableIds, stopKey, viewsUpTo } from './board-model.mjs';
import { completeStops, furthestBeat, goToPhase, phaseStates, shownPosition, stepBack, stepOn } from './board-navigation.mjs';
import { fitIfCut, hideStudioChrome, watchRefusals } from './board-studio-fallbacks.mjs';
import { mountSignals } from './board-signals.mjs';
import { createCrewVoice } from './board-crew-voice.mjs';
import { kiteSpeedOf } from './kite-speed.mjs';
import { mountDeck } from './board-deck-view.mjs';
import { mountStageTags } from './board-stage-tags.mjs';
import { airWords } from './board-deck.mjs';
import { dressFrame, mountShipLook, plainLook } from './board-ship-look.mjs';
import { settingOf } from './guide.mjs';

// Where the page scrolls in one column (css/voidbound-board.css): a phone held upright or sideways.
const NARROW = '(max-width: 40em), (height < 30em)';
const NOWHERE = Object.freeze({ component: '__board-nothing__' });
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The design element a Studio selection names: `instance:primary` → primary, `host:RailA` → RailA. */
export const selectedId = target => (typeof target?.id === 'string' ? target.id.replace(/^(instance|host|replica):/, '') : null);

export function mountBoard(container, { content, entry, state, change: changeState, record, changeRecord, handbook, topicOf, signal: ownerSignal, services = {}, complete, placeSignals, onBridge,
  remount = () => {}, quiet = false, view: askedView = null, onPlace = () => {} }) {
  const board = content.board;
  // This mount ends with its owner or when the board is mounted again; an act still running then changes nothing more.
  const mounted = new AbortController();
  const { signal } = mounted;
  ownerSignal?.addEventListener('abort', () => mounted.abort(), { once: true, signal });
  const change = mutate => { if (!signal.aborted) changeState(mutate); };
  const names = id => board.parts?.[id]?.said ?? board.selections?.[id] ?? id;
  const labels = id => board.parts?.[id]?.label ?? id;
  const capitalised = text => text.charAt(0).toUpperCase() + text.slice(1);

  // ---------------------------------------------------------------- Layout
  const root = element('div', '', 'board');
  const phases = element('nav', '', 'board-phases');
  phases.setAttribute('aria-label', 'Parts of this exercise');
  const phaseList = element('ol');
  // The diagram's views, as the Studio's own switch would offer them (it is hidden: board-studio-fallbacks.mjs).
  const viewSwitch = element('div', '', 'board-views');
  viewSwitch.setAttribute('role', 'group');
  viewSwitch.setAttribute('aria-label', 'Diagram views');
  const phaseRow = element('div', '', 'board-phases-row');
  // The ship's signals (entry.board.signals): each appears when Kite first names its thing; at rest the ship as it is,
  // during a replay or while the strip's tick control moves, the run at that tick.
  const signalsBox = element('div', '', 'board-signals');
  phaseRow.append(phaseList, viewSwitch);
  if (placeSignals) placeSignals(signalsBox);
  else phaseRow.insertBefore(signalsBox, viewSwitch);
  phases.append(phaseRow);
  const kiteColumn = element('section', '', 'board-kite');
  const stage = element('div', '', 'board-stage');
  const frameBox = element('div', '', 'board-studio');
  // The terminal's plate, in the frame's corner; in the other corner, the whole diagram one press away after a turn of
  // the wheel or a drag of the canvas (the phases' row has no room for it beside the view keys).
  const fitKey = button('Whole diagram', () => fitDiagram(), 'board-view-button board-stage-fit');
  stage.append(frameBox, fitKey, element('p', 'Design terminal', 'board-terminal-plate'));
  // The stage's other occupants: a concept picture or the decision record, over the Studio, with a way back.
  // It covers the stage and the bench, so a picture or the record gets the whole height under the phases.
  const cover = element('section', '', 'board-cover');
  cover.hidden = true;
  // The deck under the stage: the gauges (each a panel with its own heading) and the air strip. Each phase gives it a least height, so the Studio is not refitted while the student works.
  const bottom = element('div', '', 'board-bench');
  const portrait = element('section', '', 'board-conversation');
  portrait.setAttribute('aria-label', 'Conversation');
  portrait.hidden = true;
  const stripBox = element('div', '', 'board-strip');
  bottom.append(stripBox);
  // The stage has a name, and a text alternative of where each part runs, kept in step with the design (describeStage)
  // and tied to the Studio's frame.
  stage.setAttribute('role', 'region');
  stage.setAttribute('aria-label', 'Design terminal');
  const stageText = element('p', '', 'sr-only');
  stageText.id = 'board-stage-text';
  stage.append(stageText);
  // Past the diagram's many stops in one press: from Kite's column to the instruments, and back.
  bottom.id = 'board-deck';
  bottom.tabIndex = -1;
  bottom.setAttribute('role', 'region');
  bottom.setAttribute('aria-label', 'Instruments');
  const toDeck = button('Skip to the instruments', () => bottom.focus(), 'skip board-skip');
  const toKite = button('Back to Kite', () => kiteColumn.querySelector('.board-kite-title')?.focus(), 'skip board-skip');
  bottom.prepend(toKite);
  // Reading order: where we are, Kite (what to do), the Studio, then the instruments.
  root.append(phases, kiteColumn, portrait, stage, bottom, cover);
  container.append(root);

  const shipSignals = entry.board.signals;
  const signals = shipSignals ? mountSignals(signalsBox, { signals: shipSignals.list }) : null;
  // The ship look (board-ship-look.mjs) shows the same states as the signals, once it is mounted.
  let look = null;
  const showSignals = (states, airflow, replaying) => {
    signals.update(states);
    look?.show({ states, airflow, replaying });
  };
  const signalsAtRest = () => {
    if (!signals) return;
    signals.reveal(shipSignals.revealed(state()));
    showSignals(shipSignals.atRest(state()), 1, false);
    root.dataset.air = shipSignals.finished(state()) ? 'moving' : 'reserve';
  };
  const air = mountBoardAir(stripBox, {
    names, labels,
    onMoment: (facts, tick) => { if (signals) showSignals(shipSignals.at(facts, tick), shipSignals.airflow(facts, tick), true); },
    onRest: signalsAtRest,
  });
  // The deck's pages on a short window: the strip is one from the start.
  // While a line of Kite's names the strip, its rows of who was on duty are open.
  const deck = mountDeck(bottom, { signal, onName: named => air.setNamed(named === 'air'), paged: entry.board.deck === 'paged' });
  // An exercise without runs of the Studio (`entry.board.strip === false`) has no air strip on its deck.
  const hasStrip = entry.board.strip !== false;
  stripBox.hidden = !hasStrip;
  if (hasStrip) deck.add('air', stripBox, { name: 'Air strip', words: () => airWords(air.facts()), state: () => air.facts() });
  // "The run tick by tick" opens inside the deck without growing it: from the press that opens it, the deck keeps the
  // height it had and scrolls, so the stage keeps its size (on instrument pages the page scrolls on its own).
  bottom.addEventListener('click', event => {
    const table = event.target.closest?.('.board-air-table');
    if (!table || !event.target.closest('summary') || table.open || deck.paged()) return;
    bottom.style.blockSize = bottom.getBoundingClientRect().height + 'px';
  }, { capture: true, signal });
  bottom.addEventListener('toggle', event => {
    if (!event.target.matches?.('.board-air-table')) return;
    const box = event.target.querySelector('.board-air-table-box');
    if (!event.target.open) {
      bottom.style.blockSize = '';
      box?.style.removeProperty('max-block-size');
    } else if (box && !deck.paged()) {
      // The box takes the deck's room left under the sentence, when that holds a few rows, so the strip stays in view.
      const room = bottom.getBoundingClientRect().bottom - box.getBoundingClientRect().top - 8;
      if (room >= 6 * parseFloat(getComputedStyle(box).fontSize)) box.style.maxBlockSize = room + 'px';
      event.target.scrollIntoView({ block: 'nearest' });
    }
  }, { capture: true, signal });
  // A replay shows the strip's page, unless it is the replay of a run whose result the deck shows (`keepPage`).
  const strip = {
    ...air,
    play(facts, options = {}) {
      if (!options.keepPage) deck.turn({ kind: 'replay' });
      const played = air.play(facts, options);
      deck.refresh();
      return played;
    },
    measure(task) { deck.turn({ kind: 'measure' }); return air.measure(task); },
    clear() { air.clear(); deck.refresh(); },
  };

  // ---------------------------------------------------------------- The Studio
  let api = null;
  let connected;
  // Resolves with the Studio's handle once it has loaded; a new one each time the Studio is mounted again (relock).
  let ready = new Promise(resolve => { connected = resolve; });
  const listeners = new Set();
  const position = () => shownPosition(board, state());
  // Every view met stays on offer, also while the student re-reads a stop before it.
  const shownViews = () => viewsUpTo(board, furthestBeat(board, state()));
  /** The view the stop on screen is about: its beat's, or the last one opened before it. */
  const beatView = () => viewsUpTo(board, position().beat).at(-1) ?? 'topology';

  function missionWith(given) {
    const mission = structuredClone({ ...board.studio.mission, ...(given ? { given } : {}) });
    const opening = mission.show.views ?? [];
    mission.revealed = shownViews().filter(view => !opening.includes(view) && mission.steps?.[view]);
    return mission;
  }

  let studio = null;
  let currentGiven = null;
  const frameDocument = () => frameBox.querySelector('iframe')?.contentDocument ?? null;
  // An exercise may draw its own stage instead of the Studio's frame (`entry.board.stage(container, { emit, ctx })`,
  // exercise 2's pipeline): it answers the few calls the board makes of the Studio, and its selections and views are
  // heard as the Studio's are.
  let ownStage = null;
  function mountOwnStage() {
    studio?.dispose();
    ownStage = entry.board.stage(frameBox, {
      emit: detail => {
        emit(detail);
        if (detail.kind === 'view') { openNow = detail.view; reportPlace(); }
      },
      ctx: () => ctx,
    });
    studio = { dispose: () => ownStage?.dispose(), setLocked: () => {} };
    api = {
      openView: view => ownStage.openView(view), highlight: target => ownStage.highlight(target), snapshot: () => ({ model: null }),
      reveal: () => {}, shown: () => ({ views: [ownStage.view()] }), apply: () => false,
    };
    fitKey.hidden = true;
    root.dataset.stage = 'own';
    connected(api);
    queueMicrotask(() => {
      ownStage.refresh();
      openView(askedView ?? beatView());
      askedView = null;
      describeStage();
    });
  }
  function mountStudio(design) {
    if (entry.board.stage) return mountOwnStage();
    if (api) ready = new Promise(resolve => { connected = resolve; });
    studio?.dispose();
    api = null;
    studio = mountExerciseStudio(frameBox, {
      design, mission: missionWith(currentGiven),
      // An edit the student made in the Studio itself (a drag), heard as the event `applied`.
      onApplied: model => { emit({ kind: 'applied', model }); describeStage(); }, onReport: () => null,
      onConnect(handle) {
        api = handle;
        hideStudioChrome(frameDocument());
        // A refit the frame's resizing still has pending gives way to the student's own wheel or drag.
        for (const kind of ['wheel', 'pointerdown']) frameDocument().addEventListener(kind, () => clearTimeout(refit), { capture: true, passive: true });
        // The Studio's refusal of an edit, heard as the event `refused` with its sentence.
        stopWatchingRefusals?.();
        stopWatchingRefusals = watchRefusals(frameDocument(), sentence => emit({ kind: 'refused', sentence }));
        connected(handle);
        describeStage();
        studio.setLocked(narrow.matches);
        // The view the student came for, once, if the exercise has got to it; else the stop's own.
        if (shownViews().includes(askedView)) chooseView(askedView);
        else openView(beatView());
        askedView = null;
        pointAt(lastPoint);
        // The mission fits a view it opens in the frame's next animation frame (editor-mission.mjs `opened`); the
        // stage is shown from that same frame on, so its first picture is the fitted diagram, in the look's styles.
        return Promise.all([new Promise(resolve => frameDocument().defaultView.requestAnimationFrame(() => resolve())),
          look && dressFrame(frameDocument())]);
      },
    });
  }
  let stopWatchingRefusals = null;
  signal.addEventListener('abort', () => stopWatchingRefusals?.());
  /** The stage's text alternative: where each part runs in the design on the stage now. */
  function describeStage() {
    if (ownStage) { stageText.textContent = ownStage.describe(); return; }
    const model = api?.snapshot().model;
    if (!model?.hosts) return;
    stageText.textContent = deploymentSentence(model, names);
    frameBox.querySelector('iframe')?.setAttribute('aria-describedby', stageText.id);
  }
  const emit = detail => { for (const listener of [...listeners]) if (listener.kind === detail.kind) listener.handler(detail); };
  frameBox.addEventListener('studio-event', event => {
    emit(event.detail);
  }, { signal });

  const narrow = matchMedia(NARROW);
  narrow.addEventListener('change', () => studio?.setLocked(narrow.matches), { signal });

  // Opening a view moves focus into the frame; the student's focus stays where it was. A mission sets the zoom only
  // when the Studio loads, so a view opened later is fitted to the frame with the Studio's own Fit button: the board
  // shows the whole diagram as large as the frame allows.
  function openView(view) {
    if (!api) return;
    const focused = document.activeElement;
    api.openView(view);
    openNow = view;
    renderViewSwitch();
    reportPlace();
    // The mission's zoom ('fit') fits a view only the first time it opens; the board fits it every time.
    fitDiagram();
    // Only focus the Studio took comes back: focus the student has moved on since stays where they put it.
    setTimeout(() => {
      const taken = document.activeElement === document.body || frameBox.contains(document.activeElement);
      if (taken && focused && focused !== document.body && focused.isConnected) focused.focus({ preventScroll: true });
    }, 120);
  }

  /** The whole diagram, as large as the frame allows: the Studio's own Fit (its zoom row is hidden). */
  function fitDiagram() {
    // An exercise's own stage fits itself (exercise 2 keeps a readable zoom on an upright phone and pans).
    if (ownStage) return;
    // The Studio's Fit takes focus into the frame; the student's focus stays where it was.
    const focused = document.activeElement;
    frameDocument()?.querySelector('[data-studio-diagram-fit]')?.click();
    if (focused && focused !== document.activeElement && focused.isConnected) focused.focus({ preventScroll: true });
  }
  /** Fits once the Studio has drawn what just changed (a view opened, an edit applied or undone). */
  function fitSoon() {
    const view = frameDocument()?.defaultView;
    if (!view) return;
    view.requestAnimationFrame(() => view.requestAnimationFrame(fitDiagram));
  }
  // The frame grows and shrinks with the instruments under it: the diagram is fitted again each time it settles.
  let refit = null;
  const resizing = new ResizeObserver(() => {
    clearTimeout(refit);
    refit = setTimeout(fitDiagram, 250);
  });
  resizing.observe(frameBox);
  signal.addEventListener('abort', () => resizing.disconnect());

  const VIEW_NAMES = { topology: 'Architecture', availability: 'Availability', 'deployment-diagram': 'Deployment', pipeline: 'Pipeline', 'runs-on': 'Runs on' };
  let openNow = null;
  function renderViewSwitch() {
    const views = shownViews();
    const keys = views.length < 2 ? [] : views.map(view => {
      const control = button(VIEW_NAMES[view] ?? view, () => chooseView(view), 'board-view-button');
      control.setAttribute('aria-pressed', String(view === openNow));
      return control;
    });
    viewSwitch.replaceChildren(...keys);
    viewSwitch.hidden = !keys.length;
  }
  frameBox.addEventListener('studio-event', event => {
    if (event.detail.kind === 'view') { openNow = event.detail.view; renderViewSwitch(); if (api) reportPlace(); }
  }, { signal });

  let lastPoint = null;
  function pointAt(target) {
    lastPoint = target;
    if (!api) return;
    // The Studio's ring without a note stays until it rings something else: a part that is not there takes it away.
    api.highlight(target ?? NOWHERE);
  }

  let shownView = null;
  // The view the student chose stays until the exercise moves on: hearing Kite again does not take it away.
  let chosenIn = null;
  const progress = () => JSON.stringify(state());
  function chooseView(view) {
    shownView = view;
    chosenIn = progress();
    openView(view);
  }
  function showBeatView() {
    const view = beatView();
    if (!api || view === shownView || chosenIn === progress()) return;
    shownView = view;
    if (board.studio.mission.steps?.[view] && !api.shown()?.views?.includes(view)) api.reveal(view);
    openView(view);
  }

  /**
   * A run by the Studio's engine in the page. The stimulus never enters the design in the frame: the computers and
   * cables a mission gives stay as given, so the Studio can refuse every edit to them.
   */
  async function run(stimulusId) {
    await ready;
    const model = entry.board.prepare(entry.board.design(), stimulusId);
    kite?.setMood('working');
    try {
      const { analyzeArchitecture } = await import('../architecture-studio/analysis.mjs');
      return entry.board.read(analyzeArchitecture(model), model, stimulusId);
    } finally {
      kite?.setMood('idle');
    }
  }

  // ---------------------------------------------------------------- Gauges and the crew's dock
  const gauges = new Map();
  const gaugeApi = {
    mount(id, render, { side = false, page = null } = {}) {
      gaugeApi.remove(id);
      const box = element('div', '', 'board-gauge');
      box.dataset.gauge = id;
      if (side) box.dataset.side = 'true';
      // In reading order the main gauges come first, then the side ones, then the strip.
      bottom.insertBefore(box, side ? stripBox : bottom.querySelector('.board-gauge[data-side]') ?? stripBox);
      const handle = render(box) ?? {};
      // Whatever the gauge's handle changes, its key reads again.
      const keyed = Object.fromEntries(Object.entries(handle).map(([name, value]) => [name,
        typeof value === 'function' && !['dispose', 'keyWords'].includes(name) ? (...args) => { const result = value(...args); deck.refresh(); return result; } : value]));
      gauges.set(id, { box, handle: keyed, page });
      if (page) deck.add(page.kind, box, { name: page.name, words: () => handle.keyWords?.() ?? '' });
      return keyed;
    },
    remove(id) {
      const gauge = gauges.get(id);
      if (!gauge) return;
      gauge.handle.dispose?.();
      gauge.box.remove();
      gauges.delete(id);
      if (gauge.page) deck.remove(gauge.page.kind);
    },
    update() {
      for (const { handle } of gauges.values()) handle.update?.();
      deck.refresh();
    },
  };
  // A conversation, in the place of Kite's column, which waits out of sight: `render(container)` returns its dispose.
  let endTalk = null;
  const crewApi = {
    mount(render) {
      crewApi.unmount();
      portrait.hidden = false;
      root.dataset.talking = 'true';
      endTalk = render(portrait) ?? (() => {});
      if (narrow.matches) portrait.scrollIntoView({ block: 'start' });
      return () => crewApi.unmount();
    },
    unmount() {
      if (!endTalk) return;
      // A conversation that held the student's focus gives it back to Kite's words as it closes.
      const held = portrait.contains(document.activeElement) || document.activeElement === document.body;
      endTalk();
      endTalk = null;
      portrait.replaceChildren();
      portrait.hidden = true;
      delete root.dataset.talking;
      if (held) focusKite();
    },
  };

  /** Kite's words, after an act changed them: the reply his act shows, else his stop's words. */
  function focusKite() {
    const reply = [...kiteColumn.querySelectorAll('.board-play-lines')].find(lines => lines.getClientRects().length && lines.textContent.trim());
    const target = reply ?? kiteColumn.querySelector('.board-kite-say:not([hidden])');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    // His column keeps its scroll: the act's keys stay where the act put them in view.
    target.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- The stage's cover: a picture or the record
  let coverDispose = null;
  let coverFrom = null;
  const coverApi = {
    /**
     * Shows `render(body)` on the stage over the Studio, titled `title`, with a way back to the diagram; `onBack` hears
     * the student close it with that key (so a phase can offer the way to open it again).
     */
    show({ title, back = 'Back to the diagram', render, onBack = () => {} }) {
      coverApi.hide({ focus: false });
      coverFrom = document.activeElement;
      const heading = element('h2', title, 'board-cover-title');
      heading.id = 'board-cover-title';
      heading.tabIndex = -1;
      const header = element('div', '', 'board-cover-header');
      header.append(heading, button(back, () => { coverApi.hide({ focus: false }); onBack(); }, 'board-cover-back'));
      const body = element('div', '', 'board-cover-body');
      cover.setAttribute('aria-labelledby', heading.id);
      cover.replaceChildren(header, body);
      cover.hidden = false;
      frameBox.inert = true;
      fitKey.inert = true;
      bottom.inert = true;
      root.dataset.cover = 'true';
      coverDispose = render(body) ?? null;
      return { heading, body };
    },
    hide({ focus = true } = {}) {
      if (cover.hidden) return;
      coverDispose?.();
      coverDispose = null;
      cover.hidden = true;
      cover.replaceChildren();
      frameBox.inert = false;
      fitKey.inert = false;
      bottom.inert = false;
      delete root.dataset.cover;
      if (focus && coverFrom?.isConnected) coverFrom.focus();
    },
    shown: () => !cover.hidden,
  };

  const goTo = phaseId => change(current => goToPhase(board, current, phaseId));
  // The crew's voices, as loud, as fast and as silent as the student chose for Kite's.
  const crewVoice = createCrewVoice({ on: () => record().voice !== false, speed: () => kiteSpeedOf(record()), signal });
  // A key that stands for a line of the student's says it, before whatever it does; any other key ends that line.
  const askedInColumn = element('p', '', 'board-student-said');
  root.addEventListener('click', event => {
    const key = event.target.closest?.('button');
    if (!key || key.getAttribute('aria-disabled') === 'true') return;
    crewVoice.ask(key.textContent);
    askedInColumn.remove();
    // A conversation shows the student's words itself.
    const asked = root.dataset.talking ? null : crewVoice.asked();
    if (!asked?.done) return;
    askedInColumn.textContent = 'You: ' + asked.words;
    // Once the press has drawn its reply (the next frame): an exercise that prints the student's line in Kite's column
    // itself shows it once, not twice (play-through 4, item 20).
    let over = false;
    requestAnimationFrame(() => {
      const shown = [...kiteColumn.querySelectorAll('.board-student-said')].some(line => line !== askedInColumn && line.textContent === askedInColumn.textContent);
      if (!over && !shown) kiteColumn.querySelector('.board-kite-reading')?.append(askedInColumn);
    });
    asked.done.then(() => { over = true; askedInColumn.remove(); });
  }, { capture: true, signal });
  const changeVoices = mutate => {
    changeRecord(mutate);
    if (record().voice === false) {
      crewVoice.hush();
      crewVoice.stop();
    }
    else crewVoice.retime();
  };

  const ctx = {
    content, entry, state, change, names, goTo, handbook,
    // Whether Kite explains fully ("Explain and guide"): a line marked `explain` is said only then.
    explaining: () => settingOf(record(), content) === 'full',
    phase: () => position().phase,
    studio: {
      show(view) { shownView = null; chosenIn = null; if (api && board.studio.mission.steps?.[view]) api.reveal(view); openView(view); },
      point: pointAt,
      run,
      apply: design => { const applied = api?.apply(design) ?? false; Promise.resolve(applied).then(describeStage); return applied; },
      design: () => api?.snapshot().model ?? null,
      relock(given, { design } = {}) {
        currentGiven = given;
        // A run's stimulus (a phase 1 replay) is not part of the design the student goes on with.
        mountStudio(entry.board.prepare(design ?? api?.snapshot().model ?? entry.board.design(), 'normal'));
      },
      frameDocument,
      ready: () => ready,
      // Mission mode cannot keep undo without its zoom bar: the board's Undo presses the Studio's own.
      undo: () => { frameDocument()?.querySelector('[data-studio-undo]')?.click(); fitSoon(); setTimeout(describeStage, 150); },
      /** Fits the diagram again when an edit left a part outside the canvas. */
      fitIfCut: () => fitIfCut(frameDocument()),
      /** The whole diagram, as large as the frame allows. */
      fit: fitDiagram,
      setLocked: locked => studio?.setLocked(locked || narrow.matches),
      on(kind, handler) {
        const listener = { kind, handler };
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    strip, gauges: gaugeApi, crew: crewApi, crewVoice, services, narrow, stage, cover: coverApi,
    /** The exercise's own stage drawn again from the board state (entry.board.stage); nothing for the Studio. */
    studioRefresh: () => { ownStage?.refresh(); describeStage(); },
    /** The exercise is finished: saved, and the bridge shows it done. */
    finish: () => complete?.(),
    /** Kite's column: focus his words after the act changed them. */
    focusKite,
    /** Kite's face: 'working', 'pleased', 'concerned' or 'idle'. */
    mood: state => kite?.setMood(state),
    /** Kite's one voice, for the replies an act shows; his stops as they open. */
    kite: {
      say: (texts, options) => kite?.speak(texts, options),
      silent: () => kite?.silent() ?? Promise.resolve(),
      onStop(handler) { stopListeners.add(handler); return () => stopListeners.delete(handler); },
    },
    /** The deck's instrument pages on a short window. */
    deck: { turn: deck.turn, follow: deck.follow, name: deck.name, refresh: deck.refresh },
  };

  // ---------------------------------------------------------------- Acts
  /** A run: its button, then the Studio's run played on the strip. */
  function runAct(area, stop, beat, finish, { revisited = false } = {}) {
    const go = button(stop.act.label, () => perform(), 'action board-act-run');
    const note = element('p', '', 'board-act-note');
    note.setAttribute('role', 'status');
    area.append(go, note);
    async function perform() {
      go.disabled = true;
      note.textContent = 'Running in the Studio…';
      try {
        const facts = await run(stop.act.stimulus);
        note.textContent = '';
        evidence = stopKey(beat, stop);
        await strip.play(facts, { title: board.stimuli[stop.act.stimulus].label, duty: Boolean(stop.act.duty) });
        change(current => ({ ...current, runs: { ...current.runs, [stop.act.stimulus]: facts } }));
        finish();
        if (revisited) go.disabled = false;
      } catch (error) {
        note.textContent = 'The run did not start: ' + error.message;
        go.disabled = false;
      }
    }
  }

  /**
   * Pointing at what the student expects: every part of the design as a toggle, in step with selections in the
   * diagram; then the replay, with the parts that lose power ringed in the diagram as the strip reaches them.
   */
  function pickAct(area, stop, beat, finish, { revisited = false } = {}) {
    const design = entry.board.design();
    const ids = pickableIds(design, board.parts);
    const group = element('div', '', 'board-pick');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Parts you expect to lose power');
    const toggles = new Map(ids.map(id => {
      const toggle = button(labels(id), () => setPicked(id, !state().picked.includes(id)), 'board-pick-part');
      return [id, toggle];
    }));
    group.append(...toggles.values());
    // With nothing picked, Commit says what is missing instead of doing nothing.
    const again = button(stop.act.again ?? stop.act.skip, () => replay(state().expectation), 'action board-act-commit');
    const commit = button(stop.act.label, () => (state().picked.length ? replay('committed')
      : (note.textContent = 'Nothing is picked yet. Select the parts you expect to go dark, in the diagram or in the list, or skip.')), 'action board-act-commit');
    const skipIt = button(stop.act.skip, () => replay('skipped'), 'board-act-skip');
    const note = element('p', '', 'board-act-note');
    note.setAttribute('role', 'status');
    // Going back does not take the guess back: it shows, with the replay it was compared to.
    if (revisited) for (const toggle of toggles.values()) toggle.disabled = true;
    area.append(group, ...(revisited ? [again] : [commit, skipIt]), note);
    const sync = () => {
      for (const [id, toggle] of toggles) toggle.setAttribute('aria-pressed', String(state().picked.includes(id)));
      if (state().picked.length) note.textContent = '';
    };
    // Each picked part carries a tag on the stage, so the diagram shows the whole guess.
    const nodeOf = id => (design.hosts.some(host => host.id === id) ? 'host:' : design.instances.some(item => item.id === id) ? 'instance:' : 'replica:') + id;
    const tags = mountStageTags(ctx, { className: 'board-pick-tags', tags: () => state().picked.map(id => ({ node: nodeOf(id), text: 'Your guess', kind: 'picked' })) });
    const targetOf = id => (design.hosts.some(host => host.id === id) ? { host: id } : { component: id });
    function setPicked(id, on) {
      change(current => ({ ...current, picked: on ? [...new Set([...current.picked, id])] : current.picked.filter(item => item !== id) }));
      sync();
      tags.update();
    }
    for (const [id, toggle] of toggles) toggle.addEventListener('click', () => { if (state().picked.includes(id)) pointAt(targetOf(id)); });
    // A click in the diagram only adds to the guess: taking a part out is done in the list.
    const off = ctx.studio.on('select', event => {
      const id = selectedId(event.target);
      if (!id || revisited || !toggles.has(id)) return;
      if (state().picked.includes(id)) note.textContent = `${capitalised(names(id))} is in your guess. To take it out, press it in the list.`;
      else setPicked(id, true);
    });
    sync();
    async function replay(how) {
      for (const control of [commit, skipIt, again, ...toggles.values()]) control.disabled = true;
      change(current => ({ ...current, expectation: how }));
      note.textContent = 'Replaying the jump in the Studio…';
      try {
        const facts = await run(stop.act.stimulus);
        note.textContent = '';
        evidence = stopKey(beat, stop);
        const { right } = compareExpectation(state().picked, facts.lost);
        await strip.play(facts, {
          title: board.stimuli[stop.act.stimulus].label, parts: true, duty: Boolean(stop.act.duty), onDone: () => openView(shownView),
          // As the replay reaches the fault, each part that loses power is ringed in turn.
          async onTick() {
            if (reduced()) return;
            for (const id of facts.lost) {
              pointAt(design.hosts.some(host => host.id === id) ? { host: id } : { component: id });
              await wait(right.includes(id) ? 500 : 900);
            }
          },
        });
        change(current => ({ ...current, runs: { ...current.runs, [stop.act.stimulus]: facts } }));
        finish();
        again.disabled = false;
      } catch (error) {
        note.textContent = 'The replay did not start: ' + error.message;
        for (const control of [commit, skipIt, again, ...(revisited ? [] : toggles.values())]) control.disabled = false;
        sync();
      }
    }
    return () => { off(); tags.dispose(); };
  }

  const acts = { run: runAct, pick: pickAct, ...(entry.board.acts ?? {}) };
  const builtIn = new Set([runAct, pickAct]);
  function renderAct(area, stop, beat, finish, visit) {
    const render = acts[stop.act.kind];
    if (typeof render !== 'function') return null;
    return builtIn.has(render) ? render(area, stop, beat, finish, visit) : render(area, stop, beat, finish, ctx, visit);
  }

  // ---------------------------------------------------------------- Kite and the phases
  const stopListeners = new Set();
  const kite = mountBoardKite(kiteColumn, {
    content, state, record, change: changeVoices, handbook, topicOf, renderAct, point: pointAt, cover: coverApi,
    // A stop whose words name an instrument shows its page on the deck.
    quiet,
    note: () => entry.board.phaseNote?.(state()) ?? null,
    step: way => change(current => (way < 0 ? stepBack : stepOn)(board, current)),
    onStop: stop => {
      showEvidence();
      // A view the board does not offer (reached by one of the Studio's own shortcuts) gives way to the diagram.
      if (api && openNow && !shownViews().includes(openNow)) openView(shownView ?? shownViews().at(-1));
      for (const listener of [...stopListeners]) listener(stop);
      deck.follow(stop);
    },
    complete: keys => change(current => completeStops(board, current, keys)),
  });
  kiteColumn.append(toDeck);
  if (shipSignals && !plainLook()) {
    look = mountShipLook({ room: root.closest('dialog') ?? root, column: kiteColumn, stripBox, signalsBox, ctx, bays: entry.board.bays, onBridge, signal });
  }

  /** The phases as keys: each opens its phase where the student left it, and says in words how far it is. */
  const PHASE_WORDS = { done: 'done', open: 'now', skipped: 'skipped', locked: 'next' };
  /**
   * A phase key that would pass over an unfinished phase asks first, on a board that wants it (`askBeforeSkip`,
   * play-through 5 of exercise 2, item 6: one stray press skipped Understand). A phase visited before opens at once.
   */
  const skipAllowed = phaseId => {
    if (!board.askBeforeSkip) return true;
    const states = phaseStates(board, state());
    const target = states.findIndex(phase => phase.id === phaseId);
    const left = states[target].state === 'locked' && states.slice(0, target).find(phase => phase.state !== 'done');
    return !left || window.confirm(`Skip the rest of ${left.label} and go to ${states[target].label}? You can come back to it.`);
  };
  const phaseKeys = board.phases.map((phase, index) => {
    const key = button('', () => (position().phase === phase.id ? focusKite() : skipAllowed(phase.id) && goTo(phase.id)), 'board-phase');
    const word = element('span', '', 'board-phase-state');
    key.append(element('span', `${index + 1}. ${phase.label}`, 'board-phase-name'), ' ', word);
    const item = element('li');
    item.append(key);
    phaseList.append(item);
    return { key, word };
  });
  /** Where the student is, for the address: the phase and the view on screen, or the view about to open. */
  function reportPlace() {
    if (!signal.aborted) onPlace({ phase: position().phase, view: openNow ?? (shownViews().includes(askedView) ? askedView : beatView()) });
  }
  let phaseOpened = null;
  function renderPhases() {
    phaseStates(board, state()).forEach((phase, index) => {
      const { key, word } = phaseKeys[index];
      key.dataset.state = phase.state;
      if (phase.shown) key.setAttribute('aria-current', 'step');
      else key.removeAttribute('aria-current');
      word.textContent = PHASE_WORDS[phase.state];
    });
    const open = position().phase;
    root.dataset.phase = open;
    if (open !== phaseOpened) {
      phaseOpened = open;
      entry.board.onPhase?.(open, ctx);
    }
  }

  // The phases the student had been in at the last update: one of them, opened again, is not said again.
  let visited = state().place?.stops ?? {};
  function update() {
    if (signal.aborted) return;
    const open = position().phase;
    if (phaseOpened && open !== phaseOpened && state().place) {
      remount({ quiet: open in visited });
      return;
    }
    visited = state().place?.stops ?? {};
    renderPhases();
    signalsAtRest();
    kite.update();
    showBeatView();
    ownStage?.refresh();
    describeStage();
    gaugeApi.update();
    reportPlace();
  }

  // The stop whose run the strip shows, for a student who moves among the stops by themself.
  let evidence = null;
  /**
   * Kite's words at a stop keep their evidence: while the student moves among the stops of a phase, the strip shows the
   * run made at or last before the stop on screen, drawn at once, and nothing before the phase's first run. An act that
   * draws its own run (entry.board.acts) is left alone.
   */
  function showEvidence() {
    const { phase, beat, stop } = position();
    const stops = board.beats.filter(item => item.phase === phase).flatMap(item => item.stops.map(entry => ({ key: stopKey(item, entry), act: entry.act })));
    if (!state().place || !stops.some(item => board.stimuli[item.act?.stimulus])) return;
    const upTo = stops.slice(0, stops.findIndex(item => item.key === `${beat}/${stop}`) + 1);
    const ran = upTo.findLast(item => item.act?.stimulus && state().done.includes(item.key) && state().runs[item.act.stimulus]);
    if (evidence === (ran?.key ?? null) && (air.facts() || !ran)) return;
    evidence = ran?.key ?? null;
    if (!ran) return strip.clear();
    const { stimulus, kind, duty } = ran.act;
    strip.play(state().runs[stimulus], { title: board.stimuli[stimulus].label, parts: kind === 'pick', duty: Boolean(duty), instant: true });
    return undefined;
  }

  mountStudio(entry.board.prepare(entry.board.design(), 'normal'));
  update();
  restoreLastRun();

  /**
   * After a reload or a return from the bridge, in the phases that read the saved runs, the strip shows the last of
   * them again, drawn at once, so Kite's words about that run still have their evidence. A later phase's own act
   * draws its runs (entry.board.acts).
   */
  function restoreLastRun() {
    const last = Object.keys(state().runs ?? {}).at(-1);
    if (!last || air.facts() || !['understand', 'criteria'].includes(position().phase)) return;
    // A student who moves among phase 1's stops gets each stop's own run (showEvidence), which may be none.
    if (state().place && position().phase === 'understand') return;
    const stops = board.beats.flatMap(beat => beat.stops);
    const replay = stops.find(stop => stop.act?.kind === 'pick');
    // Who was on duty comes back with a run whose stop showed it (its act's `duty`).
    const duty = position().phase === 'understand' && stops.some(stop => stop.act?.stimulus === last && stop.act.duty);
    strip.play(state().runs[last], { title: board.stimuli[last]?.label ?? last, parts: Boolean(state().expectation) && replay?.act.stimulus === last, duty, instant: true });
  }

  return {
    update,
    ctx,
    focus: () => kiteColumn.querySelector('.board-kite-title')?.focus(),
    focusWords: focusKite,
    dispose() {
      mounted.abort();
      look?.dispose();
      kite.dispose();
      crewApi.unmount();
      for (const id of [...gauges.keys()]) gaugeApi.remove(id);
      studio?.dispose();
      signalsBox.remove();
      root.remove();
    },
  };
}
