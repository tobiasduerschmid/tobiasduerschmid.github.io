/**
 * The board (design section 25): one screen for an exercise that supplies `content.board` (board-model.mjs). Architecture
 * Studio in mission mode is the stage, as large as the window allows; the deck under it holds the air strip, the
 * criteria gauges and, while one lasts, a conversation; Kite's column (board-kite.mjs) is beside the Studio, never
 * over it; the phases and the view keys are one row on top. The ship's signals go where `placeSignals(box)` puts them
 * (the top rail, board-workspace.mjs), or into the phases' row without it.
 *
 * mountBoard(container, { content, entry, state(), change(mutate(boardState)), record(), changeRecord(mutate),
 *   handbook, topicOf, signal, placeSignals? }) → { update(), ctx, dispose() }
 *
 * `ctx` is what a phase builds on (entry.board.acts and entry.board.onPhase receive it):
 * - `ctx.studio`: `show(view)` reveals a view (a step of the board's mission, named by the view's id) and opens it;
 *   `point(target)` rings a part inside the Studio, `point(null)` takes the ring away; `run(stimulusId)` puts the
 *   stimulus into the design, runs it in the Studio and resolves with the run's facts (entry.board.read); `apply(design)`
 *   puts a design in; `design()` is the Studio's design now; `relock(given)` opens the Studio again with other given
 *   parts, keeping its design and views, which is how a phase makes parts of the editor changeable; `on(kind, handler)`
 *   hears the Studio's events (select, view, …).
 * - `ctx.strip`: the air strip (board-air.mjs) `play(facts, options)`.
 * - `ctx.gauges`: `mount(id, render(container) → { update?, dispose? }, { side })` adds a gauge to the deck, the main
 *   place or, with `side`, the place beside it (css/voidbound-board.css lays them out per phase), `remove(id)`,
 *   `update()`.
 * - `ctx.crew`: `mount(render(container) → dispose)` docks a crew member's portrait and talk at the bottom left, for
 *   a talk (place-crew-talk.mjs mountCrewTalk can be the render); the dock shows only while one is mounted.
 * - `ctx.state()` and `ctx.change(mutate)`: the board state in the voyage (saved with it).
 * - `ctx.kite.say(texts, { after })`: Kite's voice says an act's reply, his lines as they appear on screen, once
 *   `after` (a replay) settles (board-kite.mjs `speak`); `ctx.kite.onStop(handler(stop))` hears each stop of his as it
 *   opens, before the deck turns to the instrument its words name (an exercise mounts the instrument there).
 * - `ctx.deck`: the deck's instrument pages on a short window (board-deck-view.mjs): `turn(event)` (a run's result,
 *   board-deck.mjs), `follow(line)` (a line that names an instrument), `refresh()`. A gauge mounted with
 *   `{ page: { kind, name } }` is a page of the deck, its key's words its handle's `keyWords()`; the strip is the air
 *   page (a replay shows it, unless `play` is given `keepPage`), and a conversation is Comms while it lasts.
 *
 * At 640 px or less the Studio cannot be used for dragging: the frame shows the diagram only (it takes no input), and
 * every act has its control in Kite's column, the pointing task included.
 */
import { element, button } from './console.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';
import { mountBoardAir } from './board-air.mjs';
import { mountBoardKite } from './board-kite.mjs';
import { boardPosition, compareExpectation, phaseStates, pickableIds, viewsUpTo } from './board-model.mjs';
import { fitIfCut, hideStudioChrome } from './board-studio-fallbacks.mjs';
import { mountSignals } from './board-signals.mjs';
import { mountDeck } from './board-deck-view.mjs';
import { airWords } from './board-deck.mjs';

const NARROW = '(max-width: 640px)';
const NOWHERE = Object.freeze({ component: '__board-nothing__' });
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The design element a Studio selection names: `instance:primary` → primary, `host:RailA` → RailA. */
export const selectedId = target => (typeof target?.id === 'string' ? target.id.replace(/^(instance|host):/, '') : null);

export function mountBoard(container, { content, entry, state, change, record, changeRecord, handbook, topicOf, signal, services = {}, complete, placeSignals }) {
  const board = content.board;
  const names = id => board.parts?.[id]?.said ?? id;
  const labels = id => board.parts?.[id]?.label ?? id;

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
  // The terminal's plate, in the frame's corner.
  stage.append(frameBox, element('p', 'Design terminal', 'board-terminal-plate'));
  // The stage's other occupants: a concept picture or the decision record, over the Studio, with a way back.
  // It covers the stage and the bench, so a picture or the record gets the whole height under the phases.
  const cover = element('section', '', 'board-cover');
  cover.hidden = true;
  // The deck under the stage: the gauges (each a panel with its own heading), a conversation while one lasts, the air
  // strip. Each phase gives it a least height, so the Studio is not refitted while the student works.
  const bottom = element('div', '', 'board-bench');
  const portrait = element('section', '', 'board-conversation');
  portrait.setAttribute('aria-label', 'Conversation');
  portrait.hidden = true;
  const stripBox = element('div', '', 'board-strip');
  bottom.append(portrait, stripBox);
  // Reading order: where we are, Kite (what to do), the Studio, then the instruments.
  root.append(phases, kiteColumn, stage, bottom, cover);
  container.append(root);

  const shipSignals = entry.board.signals;
  const signals = shipSignals ? mountSignals(signalsBox, { signals: shipSignals.list }) : null;
  const signalsAtRest = () => {
    if (!signals) return;
    signals.reveal(shipSignals.revealed(state()));
    signals.update(shipSignals.atRest(state()));
    root.dataset.air = shipSignals.finished(state()) ? 'moving' : 'reserve';
  };
  const air = mountBoardAir(stripBox, {
    names, labels,
    onMoment: (facts, tick) => signals?.update(shipSignals.at(facts, tick)),
    onRest: signalsAtRest,
  });
  // The deck's pages on a short window: the strip is one from the start.
  const deck = mountDeck(bottom, { signal });
  deck.add('air', stripBox, { name: 'Air strip', words: () => airWords(air.facts()), state: () => air.facts() });
  // A replay shows the strip's page, unless it is the replay of a run whose result the deck shows (`keepPage`).
  const strip = {
    ...air,
    play(facts, options = {}) {
      if (!options.keepPage) deck.turn({ kind: 'replay' });
      const played = air.play(facts, options);
      deck.refresh();
      return played;
    },
    clear() { air.clear(); deck.refresh(); },
  };

  // ---------------------------------------------------------------- The Studio
  let api = null;
  let connected;
  // Resolves with the Studio's handle once it has loaded; a new one each time the Studio is mounted again (relock).
  let ready = new Promise(resolve => { connected = resolve; });
  const listeners = new Set();
  const position = () => boardPosition(board, state());
  const shownViews = () => viewsUpTo(board, position().beat);

  function missionWith(given) {
    const mission = structuredClone({ ...board.studio.mission, ...(given ? { given } : {}) });
    const opening = mission.show.views ?? [];
    mission.revealed = shownViews().filter(view => !opening.includes(view) && mission.steps?.[view]);
    return mission;
  }

  let studio = null;
  let currentGiven = null;
  const frameDocument = () => frameBox.querySelector('iframe')?.contentDocument ?? null;
  function mountStudio(design) {
    if (api) ready = new Promise(resolve => { connected = resolve; });
    studio?.dispose();
    api = null;
    studio = mountExerciseStudio(frameBox, {
      design, mission: missionWith(currentGiven),
      onApplied: () => {}, onReport: () => null,
      onConnect(handle) {
        api = handle;
        hideStudioChrome(frameDocument());
        connected(handle);
        studio.setLocked(narrow.matches);
        openView(shownViews().at(-1) ?? 'topology');
        pointAt(lastPoint);
      },
    });
  }
  frameBox.addEventListener('studio-event', event => {
    for (const listener of [...listeners]) if (listener.kind === event.detail.kind) listener.handler(event.detail);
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
    // The mission's zoom ('fit') fits each view the first time it opens.
    setTimeout(() => {
      if (focused && focused !== document.body && focused.isConnected) focused.focus({ preventScroll: true });
    }, 120);
  }

  // The frame grows and shrinks with the instruments under it: the diagram is fitted again each time it settles.
  let refit = null;
  const resizing = new ResizeObserver(() => {
    clearTimeout(refit);
    refit = setTimeout(() => frameBox.querySelector('iframe')?.contentDocument?.querySelector('[data-studio-diagram-fit]')?.click(), 250);
  });
  resizing.observe(frameBox);
  signal?.addEventListener('abort', () => resizing.disconnect());

  const VIEW_NAMES = { topology: 'Architecture', availability: 'Availability', 'deployment-diagram': 'Deployment' };
  let openNow = null;
  function renderViewSwitch() {
    const views = shownViews();
    viewSwitch.replaceChildren(...views.map(view => {
      const control = button(VIEW_NAMES[view] ?? view, () => { shownView = view; openView(view); }, 'board-view-button');
      control.setAttribute('aria-pressed', String(view === openNow));
      return control;
    }));
    viewSwitch.hidden = views.length < 2;
  }
  frameBox.addEventListener('studio-event', event => {
    if (event.detail.kind === 'view') { openNow = event.detail.view; renderViewSwitch(); }
  }, { signal });

  let lastPoint = null;
  function pointAt(target) {
    lastPoint = target;
    if (!api) return;
    // The Studio's ring without a note stays until it rings something else: a part that is not there takes it away.
    api.highlight(target ?? NOWHERE);
  }

  let shownView = null;
  function showBeatView() {
    const views = shownViews();
    const view = board.beats.find(beat => beat.id === position().beat)?.view ?? views.at(-1);
    if (!api || !view || view === shownView) return;
    shownView = view;
    if (board.studio.mission.steps?.[view] && !api.shown()?.views?.includes(view)) api.reveal(view);
    openView(view);
  }

  async function run(stimulusId) {
    const handle = await ready;
    const model = entry.board.prepare(entry.board.design(), stimulusId);
    if (!handle.apply(model)) throw new Error('The Studio has edits that are not applied yet.');
    kite?.setMood('working');
    try {
      const { result } = await handle.run();
      return entry.board.read(result, model, stimulusId);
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
      // In reading order the main gauges come first, then the side ones, then the conversation and the strip.
      bottom.insertBefore(box, side ? portrait : bottom.querySelector('.board-gauge[data-side]') ?? portrait);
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
  // A conversation: `render(container, { changed })` returns its dispose, or `{ dispose, speaker() }` with the name of
  // whoever speaks, for the Comms key; `changed()` says the speaker changed.
  let crewTalk = null;
  const crewApi = {
    mount(render) {
      crewApi.unmount();
      portrait.hidden = false;
      root.dataset.talking = 'true';
      const talk = render(portrait, { changed: () => deck.refresh() }) ?? null;
      crewTalk = typeof talk === 'function' ? { dispose: talk } : talk ?? {};
      deck.add('comms', portrait, { name: 'Comms', words: () => crewTalk?.speaker?.() ?? '' });
      deck.turn({ kind: 'talk-open' });
      return () => crewApi.unmount();
    },
    unmount() {
      if (!crewTalk) return;
      crewTalk.dispose?.();
      crewTalk = null;
      portrait.replaceChildren();
      deck.remove('comms');
      portrait.hidden = true;
      delete root.dataset.talking;
      deck.turn({ kind: 'talk-close' });
    },
  };

  // ---------------------------------------------------------------- The stage's cover: a picture or the record
  let coverDispose = null;
  let coverFrom = null;
  const coverApi = {
    /** Shows `render(body)` on the stage over the Studio, titled `title`, with a way back to the diagram. */
    show({ title, back = 'Back to the diagram', render }) {
      coverApi.hide({ focus: false });
      coverFrom = document.activeElement;
      const heading = element('h2', title, 'board-cover-title');
      heading.id = 'board-cover-title';
      heading.tabIndex = -1;
      const header = element('div', '', 'board-cover-header');
      header.append(heading, button(back, () => coverApi.hide(), 'board-cover-back'));
      const body = element('div', '', 'board-cover-body');
      cover.setAttribute('aria-labelledby', heading.id);
      cover.replaceChildren(header, body);
      cover.hidden = false;
      frameBox.inert = true;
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
      bottom.inert = false;
      delete root.dataset.cover;
      if (focus && coverFrom?.isConnected) coverFrom.focus();
    },
    shown: () => !cover.hidden,
  };

  const ctx = {
    content, entry, state, change, names,
    studio: {
      show(view) { shownView = null; if (api && board.studio.mission.steps?.[view]) api.reveal(view); openView(view); },
      point: pointAt,
      run,
      apply: design => api?.apply(design) ?? false,
      design: () => api?.snapshot().model ?? null,
      relock(given, { design } = {}) {
        currentGiven = given;
        // A run's stimulus (a phase 1 replay) is not part of the design the student goes on with.
        mountStudio(entry.board.prepare(design ?? api?.snapshot().model ?? entry.board.design(), 'normal'));
      },
      frameDocument,
      ready: () => ready,
      // Mission mode cannot keep undo without its zoom bar: the board's Undo presses the Studio's own.
      undo: () => frameDocument()?.querySelector('[data-studio-undo]')?.click(),
      /** Fits the diagram again when an edit left a part outside the canvas. */
      fitIfCut: () => fitIfCut(frameDocument()),
      setLocked: locked => studio?.setLocked(locked || narrow.matches),
      on(kind, handler) {
        const listener = { kind, handler };
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    strip, gauges: gaugeApi, crew: crewApi, services, narrow, stage, cover: coverApi,
    /** The exercise is finished: saved, and the bridge shows it done. */
    finish: () => complete?.(),
    /** Kite's column: focus his words after the act changed them. */
    focusKite: () => kiteColumn.querySelector('.board-kite-say:not([hidden])')?.focus(),
    /** Kite's face: 'working', 'pleased', 'concerned' or 'idle'. */
    mood: state => kite?.setMood(state),
    /** Kite's one voice, for the replies an act shows; his stops as they open. */
    kite: {
      say: (texts, options) => kite?.speak(texts, options),
      onStop(handler) { stopListeners.add(handler); return () => stopListeners.delete(handler); },
    },
    /** The deck's instrument pages on a short window. */
    deck: { turn: deck.turn, follow: deck.follow, refresh: deck.refresh },
  };

  // ---------------------------------------------------------------- Acts
  /** A run: its button, then the Studio's run played on the strip. */
  function runAct(area, stop, beat, finish) {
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
        await strip.play(facts, { title: board.stimuli[stop.act.stimulus].label });
        change(current => ({ ...current, runs: { ...current.runs, [stop.act.stimulus]: facts } }));
        finish();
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
  function pickAct(area, stop, beat, finish) {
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
    const commit = button(stop.act.label, () => (state().picked.length ? replay('committed')
      : (note.textContent = 'Nothing is picked yet. Select the parts you expect to go dark, in the diagram or in the list, or skip.')), 'action board-act-commit');
    const skipIt = button(stop.act.skip, () => replay('skipped'), 'board-act-skip');
    const note = element('p', '', 'board-act-note');
    note.setAttribute('role', 'status');
    area.append(group, commit, skipIt, note);
    const sync = () => {
      for (const [id, toggle] of toggles) toggle.setAttribute('aria-pressed', String(state().picked.includes(id)));
      if (state().picked.length) note.textContent = '';
    };
    function setPicked(id, on) {
      change(current => ({ ...current, picked: on ? [...new Set([...current.picked, id])] : current.picked.filter(item => item !== id) }));
      sync();
    }
    const off = ctx.studio.on('select', event => {
      const id = selectedId(event.target);
      if (id && toggles.has(id)) setPicked(id, !state().picked.includes(id));
    });
    sync();
    async function replay(how) {
      for (const control of [commit, skipIt, ...toggles.values()]) control.disabled = true;
      change(current => ({ ...current, expectation: how }));
      note.textContent = 'Replaying the jump in the Studio…';
      try {
        const facts = await run(stop.act.stimulus);
        note.textContent = '';
        const { right } = compareExpectation(state().picked, facts.lost);
        await strip.play(facts, {
          title: board.stimuli[stop.act.stimulus].label, parts: true, onDone: () => openView(shownView),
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
      } catch (error) {
        note.textContent = 'The replay did not start: ' + error.message;
        for (const control of [commit, skipIt, ...toggles.values()]) control.disabled = false;
        sync();
      }
    }
    return () => off();
  }

  const acts = { run: runAct, pick: pickAct, ...(entry.board.acts ?? {}) };
  function renderAct(area, stop, beat, finish) {
    const render = acts[stop.act.kind];
    return typeof render === 'function' ? render(area, stop, beat, finish, ctx) : null;
  }

  // ---------------------------------------------------------------- Kite and the phases
  const stopListeners = new Set();
  const kite = mountBoardKite(kiteColumn, {
    content, state, record, change: changeRecord, handbook, topicOf, renderAct, point: pointAt, cover: coverApi,
    // A stop whose words name an instrument shows its page on the deck.
    onStop: stop => {
      for (const listener of [...stopListeners]) listener(stop);
      deck.follow(stop);
    },
    complete: keys => change(current => ({ ...current, done: [...new Set([...current.done, ...keys])] })),
  });

  let phaseOpened = null;
  function renderPhases() {
    phaseList.replaceChildren(...phaseStates(board, state()).map((phase, index) => {
      const item = element('li', '', 'board-phase');
      item.dataset.state = phase.state;
      if (phase.state === 'open') item.setAttribute('aria-current', 'step');
      item.append(element('span', `${index + 1}. ${phase.label}`, 'board-phase-name'), ' ',
        element('span', phase.state === 'open' ? 'now' : phase.state === 'done' ? 'done' : 'next', 'board-phase-state'));
      return item;
    }));
    const open = position().phase;
    root.dataset.phase = open;
    if (open !== phaseOpened) {
      phaseOpened = open;
      entry.board.onPhase?.(open, ctx);
    }
  }

  function update() {
    renderPhases();
    signalsAtRest();
    kite.update();
    showBeatView();
    gaugeApi.update();
  }

  mountStudio(entry.board.prepare(entry.board.design(), 'normal'));
  update();

  return {
    update,
    ctx,
    focus: () => kiteColumn.querySelector('.board-kite-title')?.focus(),
    dispose() {
      kite.dispose();
      crewApi.unmount();
      for (const id of [...gauges.keys()]) gaugeApi.remove(id);
      studio?.dispose();
      signalsBox.remove();
      root.remove();
    },
  };
}
