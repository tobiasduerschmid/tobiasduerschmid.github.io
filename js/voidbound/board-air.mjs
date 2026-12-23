/**
 * The air strip on the board (design section 25): the ship-level instrument beside the Studio. It plays a run's facts
 * (exercises/dead-air-board-runs.mjs) tick by tick: one square per tick, driven, coasting or stopped, with a mark where
 * a command reached the fans; with `parts`, one row more per part that lost power, dark from the tick it went down.
 * The sentence under it is its text alternative and is announced once per run; "The run tick by tick" is a table of
 * the same. With reduced motion a run shows at once.
 *
 * mountBoardAir(container, { names(id) → label }) → { play(facts, { title, parts, duty, onTick(tick) → Promise? }) → Promise,
 *   measure({ mode, onPick, startTick }) → stop(), showBracket(from, to), showMark(tick), clear(), setLayout(layout),
 *   element, facts() }
 * With `duty`, the strip adds who was on duty (facts.duty: the controllers' serving intervals) and the takeover mark.
 *
 * `setLayout` says how much of the strip is on screen, as the deck has room for it:
 * - 'full' (the default): the rows, the key and the sentence under them.
 * - 'measure': the rows, the air row tall enough to press, the key on one line; the sentence on request, in "The run
 *   tick by tick" (it is still announced).
 * - 'compact': the air row and who was on duty, no row per part (the ship's signals show the computers' power); the
 *   key behind a "Key" disclosure and the sentence in "The run tick by tick".
 *
 * `measure` turns the air row of the strip on screen into an instrument: in 'bracket' mode a press (or a drag) on a
 * square brackets the gap between the commands around it; in 'mark' mode it marks one square. Its keyboard equivalent
 * is one slider over the ticks (arrows, Home, End; Enter or Space picks). `onPick({ from, to } | { tick })` hears it.
 * A one-line key under the strip says what a tick is in the editor's units.
 * `onTick` is called as the cursor reaches each tick a part goes down, and the strip waits for what it returns, so the
 * board can ring that part in the diagram before the replay goes on.
 */
import { element } from './console.mjs';
import { airSentence } from './board-model.mjs';
import { counted } from './board-units.mjs';

const TICK_MS = 55;
const AIR_WORDS = { driven: 'Driven', coasting: 'Coasting', stopped: 'Stopped' };
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export function mountBoardAir(container, { names, labels = names, onMoment = () => {}, onRest = () => {} }) {
  const labelOf = labels;
  const section = element('section', '', 'board-air');
  section.setAttribute('aria-labelledby', 'board-air-title');
  const title = element('h3', 'Air strip', 'board-air-title');
  title.id = 'board-air-title';
  const now = element('p', 'No run yet.', 'board-air-now');
  const rows = element('div', '', 'board-air-rows');
  rows.setAttribute('aria-hidden', 'true');
  const legend = element('ul', '', 'board-air-legend');
  legend.setAttribute('aria-label', 'Key');
  // The key: open under the rows, or a disclosure beside the title in the compact layout (setLayout).
  const keyBox = element('details', '', 'board-air-keys');
  keyBox.append(element('summary', 'Key'), legend);
  keyBox.open = true;
  // The key names only what the strip has shown so far: coasting appears with the first run that coasts.
  const keys = {};
  for (const [air, words] of Object.entries(AIR_WORDS)) {
    const item = element('li');
    item.append(element('span', '', 'board-air-key board-air-cell--' + air), ' ' + words);
    item.hidden = true;
    keys[air] = item;
    legend.append(item);
  }
  const keyMark = element('li');
  keyMark.hidden = true;
  keyMark.append(element('span', '', 'board-air-key board-air-cell--driven is-commanded'), ' Command reached the fans');
  legend.append(keyMark);
  // Shown with a replay's parts rows only.
  const legendParts = element('li');
  legendParts.append(element('span', '', 'board-air-key board-air-cell--up'), ' Power ', element('span', '', 'board-air-key board-air-cell--down'), ' No power');
  legendParts.hidden = true;
  legend.append(legendParts);
  const legendDuty = element('li');
  legendDuty.append(element('span', 'P', 'board-air-key board-air-cell--duty-primary'), ' Primary on duty ',
    element('span', 'S', 'board-air-key board-air-cell--duty-spare'), ' Spare on duty ', element('span', '', 'board-air-key board-air-cell--duty-idle is-takeover'), ' Takeover');
  legendDuty.hidden = true;
  legend.append(legendDuty);
  const tickKey = element('span', 'One tick is one millisecond in the editor.', 'board-air-tick-key');
  // The instrument's keyboard control and its marks, shown while the strip measures.
  const cursor = element('div', '', 'board-air-cursor');
  cursor.setAttribute('role', 'slider');
  cursor.tabIndex = 0;
  cursor.hidden = true;
  const sentence = element('p', '', 'board-air-sentence');
  sentence.setAttribute('role', 'status');
  const table = element('details', '', 'board-air-table');
  table.append(element('summary', 'The run tick by tick'));
  table.hidden = true;
  // The key of the units goes at the end of the legend's line; the table of the run beside the title.
  const head = element('div', '', 'board-air-head');
  head.append(title, now, table);
  const tickItem = element('li', '', 'board-air-tick-item');
  tickItem.append(tickKey);
  legend.append(tickItem);
  section.append(head, rows, keyBox, cursor, sentence);
  container.append(section);
  let run = 0;
  let layout = 'full';
  section.dataset.layout = layout;
  function setLayout(next) {
    if (next === layout) return;
    layout = next;
    section.dataset.layout = layout;
    const compact = layout === 'compact';
    keyBox.open = !compact;
    if (compact) head.insertBefore(keyBox, table);
    else rows.after(keyBox);
    // A replay drawn in another layout is drawn again, at once, in this one.
    if (shown && lastOptions) play(shown, { ...lastOptions, onTick: null, onDone: null, instant: true });
  }

  function row(label, className) {
    const line = element('div', '', 'board-air-row ' + className);
    line.append(element('span', label, 'board-air-label'));
    const cells = element('ol', '', 'board-air-cells');
    line.append(cells);
    rows.append(line);
    return cells;
  }

  function fillTable(facts, partRows) {
    const grid = element('table');
    grid.append(element('caption', 'Each tick of the run: whether a command reached the fans, the air' + (partRows.length ? ', and the parts that lost power' : '')));
    const head = element('tr');
    for (const name of ['Tick', 'Command', 'Air', ...partRows.map(item => labelOf(item.id))]) {
      const cell = element('th', name);
      cell.scope = 'col';
      head.append(cell);
    }
    const thead = element('thead');
    thead.append(head);
    const body = element('tbody');
    for (const cell of facts.cells) {
      const line = element('tr');
      const tick = element('th', String(cell.tick));
      tick.scope = 'row';
      line.append(tick, element('td', cell.commanded ? 'Yes' : 'No'), element('td', AIR_WORDS[cell.air]),
        ...partRows.map(item => element('td', isDown(item, cell.tick) ? 'No power' : 'Power')));
      body.append(line);
    }
    grid.append(thead, body);
    // The sentence again, on request, for the layouts that do not show it under the strip.
    table.replaceChildren(element('summary', 'The run tick by tick'), element('p', sentence.textContent, 'board-air-run-sentence'), grid);
    table.hidden = false;
  }

  const isDown = (item, tick) => tick >= item.fromTick && tick < item.toTick;

  let shown = null;
  let marks = { bracket: null, mark: null };
  let hurry = false;
  let playing = Promise.resolve();
  let lastOptions = null;
  function play(facts, options = {}) {
    lastOptions = options;
    playing = playOnce(facts, options);
    return playing;
  }
  async function playOnce(facts, { title: runTitle, parts = false, duty = false, over = false, onTick, onDone, instant = false } = {}) {
    const mine = ++run;
    hurry = instant;
    // A drill over the limit tints the strip's panel edge for its replay.
    container.dataset.over = String(Boolean(over));
    shown = facts;
    marks = { bracket: null, mark: null };
    rows.replaceChildren();
    sentence.textContent = '';
    // `parts: 'computers'` draws one row per computer that lost power (its parts go dark with it, and the sentence
    // names them); `parts: true` one row per part, as phase 1's pointing task needs.
    const computers = new Set((facts.outages ?? []).map(item => item.id));
    const partRows = parts === 'computers' ? facts.down.filter(item => computers.has(item.id)) : parts ? facts.down : [];
    const airCells = row('Air', 'board-air-row--air');
    // The compact layout draws no row per part; the table of the run keeps them.
    const partCells = layout === 'compact' ? [] : partRows.map(item => ({ item, cells: row(labelOf(item.id), 'board-air-row--part') }));
    // Who was on duty: one row, each square marked P (the primary) or S (the spare), and the takeover.
    const dutyRows = duty ? (facts.duty ?? []) : [];
    const dutyCells = dutyRows.length ? row('On duty', 'board-air-row--duty') : null;
    legendParts.hidden = !partCells.length;
    legendDuty.hidden = !dutyRows.length;
    const still = reduced();
    const downTicks = new Set(partRows.map(item => Math.floor(item.fromTick)));
    for (const cell of facts.cells) keys[cell.air].hidden = false;
    keyMark.hidden = false;
    for (const cell of facts.cells) {
      if (mine !== run) return;
      const square = element('li', '', 'board-air-cell board-air-cell--' + cell.air + (cell.commanded ? ' is-commanded' : ''));
      airCells.append(square);
      for (const { item, cells } of partCells) {
        cells.append(element('li', '', 'board-air-cell ' + (isDown(item, cell.tick) ? 'board-air-cell--down' : 'board-air-cell--up')));
      }
      if (dutyCells) {
        const on = dutyRows.find(item => item.intervals.some(interval => cell.tick >= interval.fromTick && cell.tick < interval.toTick));
        const takeover = facts.takeover && Math.floor(facts.takeover.tick) === cell.tick;
        const kind = on ? (on.id === 'primary' ? 'primary' : 'spare') : 'idle';
        dutyCells.append(element('li', on ? (on.id === 'primary' ? 'P' : 'S') : '', `board-air-cell board-air-cell--duty-${kind}` + (takeover ? ' is-takeover' : '')));
      }
      now.textContent = `${runTitle}: tick ${cell.tick} of ${facts.cells.length - 1}`;
      if (!hurry) onMoment(facts, cell.tick);
      if (downTicks.has(cell.tick) && onTick && !hurry) await onTick(cell.tick);
      if (!still && !hurry) await wait(TICK_MS);
    }
    if (mine !== run) return;
    now.textContent = runTitle + ': played.';
    container.dataset.over = 'false';
    if (!measuring) onRest();
    const takeover = dutyRows.length && facts.takeover ? ` ${capital(names(facts.takeover.component))} took over at tick ${Math.floor(facts.takeover.tick)}.` : '';
    sentence.textContent = airSentence(facts, { title: runTitle, parts, names }) + takeover;
    fillTable(facts, partRows);
    onDone?.();
  }

  // ---------------------------------------------------------------- Measuring on the strip
  const commandTicks = () => (shown?.cells ?? []).filter(cell => cell.commanded).map(cell => cell.tick);
  /** The gap between the commands around `tick`: the last command at or before it, the next one after it. */
  function gapAround(tick) {
    const ticks = commandTicks();
    const from = ticks.filter(item => item <= tick).at(-1) ?? 0;
    const to = ticks.find(item => item > tick) ?? (shown.cells.length - 1);
    return { from, to };
  }
  const airCells = () => [...rows.querySelectorAll('.board-air-row--air .board-air-cell')];
  /** A bracket or a mark drawn over the air row, placed in percent of the row, as the squares are. */
  function overlay(className, from, to, text) {
    const cells = rows.querySelector('.board-air-row--air .board-air-cells');
    if (!cells) return;
    cells.querySelector('.' + className)?.remove();
    const total = shown.cells.length;
    const box = element('li', text, className);
    box.setAttribute('aria-hidden', 'true');
    box.style.insetInlineStart = (from / total * 100) + '%';
    box.style.inlineSize = (Math.max(to - from, 0) / total * 100) + '%';
    cells.append(box);
  }
  function showBracket(from, to) {
    marks.bracket = { from, to };
    overlay('board-air-bracket', from, to + 1, counted(to - from, 'tick'));
  }
  function showMark(tick) {
    marks.mark = tick;
    overlay('board-air-mark', tick, tick, '');
  }
  let measuring = null;
  function describe(tick) {
    const cell = shown.cells[tick];
    return `Tick ${tick}: ${cell.commanded ? 'a command reached the fans' : AIR_WORDS[cell.air].toLowerCase()}`;
  }
  function setCursor(tick) {
    const last = shown.cells.length - 1;
    const value = Math.max(0, Math.min(last, tick));
    cursor.setAttribute('aria-valuenow', String(value));
    cursor.setAttribute('aria-valuetext', describe(value));
    cursor.textContent = describe(value);
    for (const [index, cell] of airCells().entries()) cell.classList.toggle('is-cursor', index === value);
    onMoment(shown, value);
    return value;
  }
  function pick(tick, end = tick) {
    if (!measuring) return;
    if (measuring.mode === 'bracket') {
      const { from } = gapAround(Math.min(tick, end));
      const { to } = gapAround(Math.max(tick, end, from));
      showBracket(from, to);
      measuring.onPick({ from, to });
    } else {
      showMark(tick);
      measuring.onPick({ tick });
    }
  }
  /**
   * The tick a press is on: the square under it, or, anywhere on the air row's full height (a coasting or stopped
   * square is drawn shorter), the square in that column.
   */
  function tickAt(event) {
    const cells = airCells();
    const index = cells.indexOf(event.target.closest?.('.board-air-cell'));
    if (index >= 0) return index;
    if (!event.target.closest?.('.board-air-row--air .board-air-cells')) return null;
    const column = cells.findIndex(cell => {
      const box = cell.getBoundingClientRect();
      return event.clientX >= box.left - 0.5 && event.clientX <= box.right + 0.5;
    });
    return column >= 0 ? column : null;
  }
  let pressed = null;
  rows.addEventListener('pointerdown', event => { if (measuring) pressed = tickAt(event); });
  // A press while a run still plays ends the replay at once, then counts.
  rows.addEventListener('pointerup', async event => {
    if (!measuring) return;
    const tick = tickAt(event);
    const from = pressed ?? tick;
    pressed = null;
    if (tick === null) return;
    hurry = true;
    await playing;
    setCursor(tick);
    pick(from, tick);
  });
  cursor.addEventListener('keydown', event => {
    if (!measuring) return;
    const now = Number(cursor.getAttribute('aria-valuenow'));
    const moves = { ArrowLeft: now - 1, ArrowDown: now - 1, ArrowRight: now + 1, ArrowUp: now + 1, Home: 0, End: shown.cells.length - 1 };
    if (event.key in moves) { event.preventDefault(); setCursor(moves[event.key]); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); hurry = true; playing.then(() => pick(now)); }
  });
  function measure({ mode, onPick, startTick = 0, label }) {
    if (!shown) return () => {};
    measuring = { mode, onPick };
    section.classList.add('is-measuring');
    section.dataset.measure = mode;
    cursor.hidden = false;
    cursor.setAttribute('aria-label', label);
    cursor.setAttribute('aria-valuemin', '0');
    cursor.setAttribute('aria-valuemax', String(shown.cells.length - 1));
    setCursor(startTick);
    return () => {
      measuring = null;
      section.classList.remove('is-measuring');
      delete section.dataset.measure;
      cursor.hidden = true;
      for (const cell of airCells()) cell.classList.remove('is-cursor');
      onRest();
    };
  }

  return {
    element: section,
    play,
    measure,
    showBracket,
    showMark,
    facts: () => shown,
    cursor,
    setLayout,
    clear() {
      run += 1;
      rows.replaceChildren();
      sentence.textContent = '';
      table.hidden = true;
      now.textContent = 'No run yet.';
    },
  };
}
