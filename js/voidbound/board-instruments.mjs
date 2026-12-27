/** The board's instruments share one deck. Its signals show the current tick or the ship at rest. */
import { button, element } from './board-dom.mjs';
import { mountBoardAir } from './board-air.mjs';
import { mountSignals } from './board-signals.mjs';
import { mountDeck } from './board-deck-view.mjs';
import { airWords } from './board-deck.mjs';
import { mountShipLook } from './board-ship-look.mjs';

export function mountBoardInstruments(root, { bottom, kiteColumn, signalsBox, exercise, names, labels, state, signal, withShipLook, onBridge }) {
  const stripBox = element('div', '', 'board-strip');
  bottom.append(stripBox);
  // Past the diagram's many stops in one press: from Kite's column to the instruments, and back.
  bottom.id = 'board-deck';
  bottom.tabIndex = -1;
  bottom.setAttribute('role', 'region');
  bottom.setAttribute('aria-label', 'Instruments');
  const toDeck = button('Skip to the instruments', () => bottom.focus(), 'skip board-skip');
  const toKite = button('Back to Kite', () => kiteColumn.querySelector('.board-kite-title')?.focus(), 'skip board-skip');
  bottom.prepend(toKite);
  const shipSignals = exercise.signals;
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
  const deck = mountDeck(bottom, { signal, onName: named => air.setNamed(named === 'air'), paged: exercise.deck === 'paged' });
  // An exercise without runs of the Studio (`exercise.strip === false`) has no air strip on its deck.
  const hasStrip = exercise.strip !== false;
  stripBox.hidden = !hasStrip;
  if (hasStrip) deck.add('air', stripBox, { name: 'Air strip', words: () => airWords(air.facts()), state: () => air.facts() });
  keepDeckHeight(bottom, deck, signal);
  const strip = airPage(air, deck);
  const { gauges, removeAll } = gaugeSlots(bottom, stripBox, deck);

  return {
    strip, gauges, signalsAtRest,
    deck: { turn: deck.turn, follow: deck.follow, name: deck.name, refresh: deck.refresh },
    start(ctx) {
      kiteColumn.append(toDeck);
      if (withShipLook) {
        look = mountShipLook({
          room: root.closest('dialog') ?? root, column: kiteColumn, stripBox, signalsBox,
          ctx, bays: exercise.bays, onBridge, signal,
        });
      }
    },
    dispose() {
      air.clear();
      look?.dispose();
      removeAll();
      signals?.dispose();
      signalsBox.remove();
    },
  };
}

function keepDeckHeight(bottom, deck, signal) {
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
}

function airPage(air, deck) {
  // A replay shows the strip's page, unless it is the replay of a run whose result the deck shows (`keepPage`).
  return {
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
}

function gaugeSlots(bottom, stripBox, deck) {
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
      const keyed = withKeyUpdates(handle, deck);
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
  return {
    gauges: gaugeApi,
    removeAll() { for (const id of [...gauges.keys()]) gaugeApi.remove(id); },
  };
}

// Each gauge has its own commands. Refresh the key after any command that may change its reading.
function withKeyUpdates(handle, deck) {
  const keyed = { ...handle };
  for (const [name, value] of Object.entries(handle)) {
    if (typeof value !== 'function' || name === 'dispose' || name === 'keyWords') continue;
    keyed[name] = (...args) => {
      const result = value(...args);
      deck.refresh();
      return result;
    };
  }
  return keyed;
}
