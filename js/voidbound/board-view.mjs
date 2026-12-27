/**
 * See docs/stargazer-architecture.md for phase lifetimes, Studio connections and replay rules.
 *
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
import { button, element } from './board-dom.mjs';
import { mountBoardKite } from './board-kite.mjs';
import { createActRenderer } from './board-acts.mjs';
import { createBoardPlayback, simulateBoardRun } from './board-runs.mjs';
import { completeStops, goToPhase, phaseStates, shownPosition, stepBack, stepOn } from './board-navigation.mjs';
import { createBoardStage } from './board-stage.mjs';
import { mountBoardInstruments } from './board-instruments.mjs';
import { mountBoardDialogs } from './board-dialogs.mjs';
import { dressFrame, plainLook } from './board-ship-look.mjs';
import { settingOf } from './guide.mjs';

export { selectedId } from './board-acts.mjs';

export function mountBoard(container, { content, entry, state, change: changeState, record, changeRecord, handbook, topicOf, signal: ownerSignal, services = {}, complete, placeSignals, onBridge,
  remount = () => {}, quiet = false, view: askedView = null, onPlace = () => {} }) {
  const board = content.board;
  // This mount ends with its owner or when the board is mounted again; an act still running then changes nothing more.
  const mounted = new AbortController();
  const { signal } = mounted;
  ownerSignal?.addEventListener('abort', dispose, { once: true, signal });
  const change = mutate => { if (!signal.aborted) changeState(mutate); };
  const names = id => board.parts?.[id]?.said ?? board.selections?.[id] ?? id;
  const labels = id => board.parts?.[id]?.label ?? id;
  const position = () => shownPosition(board, state());
  const goTo = phaseId => change(current => goToPhase(board, current, phaseId));

  const root = element('div', '', 'board');
  const withShipLook = Boolean(entry.board.signals && !plainLook());
  const stage = createBoardStage(root, {
    board, state, exercise: entry.board, names, requested: askedView, onPlace, signal,
    dress: withShipLook ? dressFrame : null,
    run: (stimulus, actionSignal) => simulateBoardRun(ctx, stimulus, actionSignal),
  });
  const { viewSwitch } = stage;
  const phases = element('nav', '', 'board-phases');
  phases.setAttribute('aria-label', 'Parts of this exercise');
  const phaseList = element('ol');
  const phaseRow = element('div', '', 'board-phases-row');
  const signalsBox = element('div', '', 'board-signals');
  phaseRow.append(phaseList, viewSwitch);
  if (placeSignals) placeSignals(signalsBox);
  else phaseRow.insertBefore(signalsBox, viewSwitch);
  phases.append(phaseRow);
  const kiteColumn = element('section', '', 'board-kite');
  const cover = element('section', '', 'board-cover');
  cover.hidden = true;
  const bottom = element('div', '', 'board-bench');
  const portrait = element('section', '', 'board-conversation');
  portrait.setAttribute('aria-label', 'Conversation');
  portrait.hidden = true;
  // Reading order: where we are, Kite (what to do), the Studio, then the instruments.
  root.append(phases, kiteColumn, portrait, stage.element, bottom, cover);
  container.append(root);

  const instruments = mountBoardInstruments(root, {
    bottom, kiteColumn, signalsBox, exercise: entry.board, names, labels, state, signal, withShipLook, onBridge,
  });
  const dialogs = mountBoardDialogs(root, { kiteColumn, portrait, stage, bottom, cover, record, changeRecord, signal });
  const { focusKite } = dialogs;
  const stopListeners = new Set();
  const ctx = {
    content, entry, state, change, names, goTo, handbook,
    // Whether Kite explains fully ("Explain and guide"): a line marked `explain` is said only then.
    explaining: () => settingOf(record(), content) === 'full',
    phase: () => position().phase,
    studio: stage.studio, studioRefresh: stage.refresh, narrow: stage.narrow, stage: stage.element,
    strip: instruments.strip, gauges: instruments.gauges, deck: instruments.deck,
    crew: dialogs.crew, crewVoice: dialogs.crewVoice, cover: dialogs.cover, services,
    /** The exercise is finished: saved, and the bridge shows it done. */
    finish: () => complete?.(),
    /** Kite's column: focus his words after the act changed them. */
    focusKite,
    /** Kite's face: 'working', 'pleased', 'concerned' or 'idle'. */
    mood: state => { if (!signal.aborted) kite?.setMood(state); },
    /** Kite's one voice, for the replies an act shows; his stops as they open. */
    kite: {
      say: (texts, options) => kite?.speak(texts, options),
      silent: () => kite?.silent() ?? Promise.resolve(),
      onStop(handler) { stopListeners.add(handler); return () => stopListeners.delete(handler); },
    },
  };

  const playback = createBoardPlayback(ctx);
  const renderAct = createActRenderer(ctx, { signal, playback, reopenView: stage.reopenView });

  // ---------------------------------------------------------------- Kite and the phases
  const kite = mountBoardKite(kiteColumn, {
    signal, content, state, record, change: dialogs.changeVoices, handbook, topicOf, renderAct, point: ctx.studio.point, cover: ctx.cover,
    // A stop whose words name an instrument shows its page on the deck.
    quiet,
    note: () => entry.board.phaseNote?.(state()) ?? null,
    step: way => change(current => (way < 0 ? stepBack : stepOn)(board, current)),
    onStop: stop => {
      playback.showStop();
      stage.onStop();
      for (const listener of [...stopListeners]) listener(stop);
      ctx.deck.follow(stop);
    },
    complete: keys => change(current => completeStops(board, current, keys)),
  });
  instruments.start(ctx);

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
    instruments.signalsAtRest();
    kite.update();
    stage.update();
    ctx.gauges.update();
    stage.reportPlace();
  }

  function dispose() {
    if (signal.aborted) return;
    mounted.abort();
    stopListeners.clear();
    kite.dispose();
    dialogs.dispose();
    instruments.dispose();
    root.remove();
  }

  stage.start(ctx);
  update();
  playback.restore();

  return {
    update,
    ctx,
    focus: () => kiteColumn.querySelector('.board-kite-title')?.focus(),
    focusWords: focusKite,
    dispose,
  };
}
