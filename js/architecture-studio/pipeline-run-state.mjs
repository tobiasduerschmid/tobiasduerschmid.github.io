/**
 * A connector stage's state at the moment the run shows (exercise 3; flow-timeline.mjs `runStateAt`), drawn on its cards:
 * - a queue's tray fills one cell per waiting item, and says how many a full queue lost so far ("× 2 lost");
 * - a component says what it does now, with a sign of its own for each tone, not only a colour: works ▶, waiting ⌛
 *   ("waits for …", and what it waits for is marked), paused ‖, idle ○;
 * - the event bus says which picture it carries now.
 * Each card keeps a line for these words whether it holds any or not, so the stage never moves as the run plays.
 * Every change is also in the tray's or card's accessible name.
 *
 * mountRunState(root, { nameOf(id), pressable() }) → { apply(state), clear(), heldIn(queue), legend() }
 */
const TONE_SIGNS = Object.freeze({ works: '▶', waiting: '⌛', paused: '‖', idle: '○' });
const TONE_WORDS = Object.freeze({ works: 'works', waiting: 'waits', paused: 'paused', idle: 'idle' });

export const runToneLegend = Object.freeze(Object.entries(TONE_SIGNS).map(([tone, sign]) => [tone, `${sign} ${TONE_WORDS[tone]}`]));

export function mountRunState(root, { nameOf, pressable = () => false }) {
  let drawn = '';
  let shownTones = new Set();
  let anyLost = false;
  let heldNow = new Map();

  const viewport = () => root.querySelector('[data-studio-viewport]');
  const line = (card, className) => card.querySelector(`.${className}`);

  function apply(state) {
    const key = JSON.stringify([[...state.queues], [...state.lost], [...state.states].map(([id, entry]) => [id, entry.tone, entry.words, entry.waitsFor]),
      [...state.onBus], pressable()]);
    if (key === drawn && viewport()?.querySelector('[data-run-state]')) return;
    drawn = key;
    const stage = viewport();
    if (!stage) return;
    shownTones = new Set();
    anyLost = false;
    heldNow = new Map();
    for (const card of stage.querySelectorAll('.studio-stage-tray')) {
      const queue = card.dataset.receiver ? `${card.dataset.connector}:${card.dataset.receiver}` : card.dataset.connector;
      const held = state.queues.get(queue) ?? [];
      const cells = [...card.querySelectorAll('.studio-stage-cell')];
      // While the page asks which picture comes next, a press on a waiting item says which. The cells are a pointer
      // shortcut only (about 10 px, under WCAG 2.5.8's 24 px): the queue, once chosen, offers each item as a full-size
      // key (editor-pipeline.mjs `actionsOn`), the equivalent control for keyboards, screen readers and fingers.
      const press = pressable();
      cells.forEach((cell, index) => {
        const item = index < held.length ? held[index] : null;
        cell.classList.toggle('is-held', item !== null);
        if (press && item !== null) cell.dataset.stageItem = String(item);
        else delete cell.dataset.stageItem;
      });
      heldNow.set(queue, held);
      const lost = state.lost.get(queue) ?? 0;
      anyLost ||= lost > 0;
      const status = line(card, 'studio-stage-tray-status');
      if (status) status.textContent = lost ? `× ${lost} lost` : '';
      card.dataset.runState = String(held.length);
      const label = card.querySelector('[data-diagram-select-node]');
      const base = label.dataset.baseName ?? (label.dataset.baseName = label.getAttribute('aria-label') ?? label.textContent);
      // The front of a queue is its end at the receiver: the oldest item stands next to the program that takes it.
      // (Not while items can be pressed: it would give away which one comes next.)
      const front = card.dataset.front && !pressable() ? `, the oldest next to ${card.dataset.front}` : '';
      label.setAttribute('aria-label', `${base}, ${held.length} of ${cells.length} waiting${held.length ? front : ''}${lost ? `, ${lost} lost` : ''}`);
    }
    const waitedFor = new Set();
    for (const card of stage.querySelectorAll('.studio-diagram-node[data-diagram-node^="instance:"]')) {
      const id = card.dataset.diagramNode.slice('instance:'.length);
      const entry = state.states.get(id);
      for (const tone of Object.keys(TONE_SIGNS)) card.classList.toggle(`is-tone-${tone}`, entry?.tone === tone);
      const slot = line(card, 'studio-stage-state');
      if (entry) shownTones.add(entry.tone);
      if (entry?.waitsFor) waitedFor.add(entry.waitsFor);
      const words = entry ? (entry.words ?? (entry.tone === 'waiting' && entry.waitsFor ? `waits for ${nameOf(entry.waitsFor)}` : TONE_WORDS[entry.tone])) : '';
      if (slot) slot.textContent = entry ? `${TONE_SIGNS[entry.tone]} ${words}` : '';
      card.dataset.runState = entry?.tone ?? '';
    }
    for (const card of stage.querySelectorAll('.studio-diagram-node')) {
      const id = card.dataset.connector ?? card.dataset.diagramNode.replace(/^instance:/, '');
      card.classList.toggle('is-waited-for', waitedFor.has(id) || waitedFor.has(card.dataset.diagramNode.replace(/^instance:/, '')));
    }
    for (const card of stage.querySelectorAll('.studio-stage-bus')) {
      const items = state.onBus.get(card.dataset.connector) ?? [];
      const slot = line(card, 'studio-stage-carrying');
      if (slot) slot.textContent = items.length ? `carries ${items.join(', ')}` : '';
      card.dataset.runState = String(items.length);
    }
  }

  return {
    apply,
    clear() {
      drawn = '';
      apply({ queues: new Map(), lost: new Map(), states: new Map(), onBus: new Map() });
    },
    /** The items waiting now in `queue` (a connector's id, or `connector:receiver` on a bus), front first. */
    heldIn: queue => [...(heldNow.get(queue) ?? [])],
    /** The legend's words for what the stage shows now: each tone in use, and a loss. */
    legend: () => [...runToneLegend.filter(([tone]) => shownTones.has(tone)).map(([, words]) => words), ...(anyLost ? ['× lost'] : [])],
  };
}
