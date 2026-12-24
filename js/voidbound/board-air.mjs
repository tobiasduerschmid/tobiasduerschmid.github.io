/**
 * The air strip on the board (design section 25): the ship-level instrument beside the Studio. It plays a run's facts
 * (exercises/dead-air-board-runs.mjs) tick by tick: one square per tick, driven, coasting or stopped, with a mark where
 * a command reached the fans; with `parts`, one row more per part that lost power, dark from the tick it went down.
 * The sentence under it is its text alternative and is announced once per run; "The run tick by tick" is a table of
 * the same. With reduced motion a run shows at once.
 *
 * mountBoardAir(container, { names(id) → label }) → { play(facts, { title, parts, duty, spareName?, onTick(tick) → Promise? }) → Promise,
 *   measure({ mode, onPick, startTick, countFrom?, preview?(tick) → words }) → stop(), showBracket(from, to),
 *   showMark(tick, label?), clear(), setLayout(layout),
 *   element, facts() }
 * With `duty`, the strip adds who was on duty, one row per controller (board-model.mjs dutyRows), each in a fill of its
 * own, with the drill's events labelled over the rows (the link stalls, a computer fails, a takeover) and every tenth
 * tick numbered under them; the first time it shows, its key is open. `spareName` names the spare's row, its key and
 * its stretch in the duty line: 'Second controller' when both decide (wording file, section 12), else 'Spare'.
 *
 * `setLayout` says how much of the strip is on screen, as the deck has room for it:
 * - 'full' (the default): the rows, the key and the sentence under them.
 * - 'measure': the rows, the air row tall enough to press, the key on one line; the sentence on request, in "The run
 *   tick by tick" (it is still announced).
 * - 'compact': the air row and who was on duty, no row per part (the ship's signals show the computers' power); the
 *   key behind a "Key" disclosure and the sentence in "The run tick by tick". Who was on duty is one line under the
 *   air row ("On duty: primary 0–9; spare 15–59"), itself the key that opens its rows, their labels and their key;
 *   they are open while a line of Kite's names the strip (`setNamed(true)`) and while the student has opened them,
 *   until the student folds them again.
 *
 * `measure` turns the air row of the strip on screen into an instrument: in 'bracket' mode a press (or a drag) on a
 * square brackets the gap between the commands around it; in 'mark' mode it marks one square. Its keyboard equivalent
 * is one slider over the ticks (arrows, Home, End; Enter or Space picks). `onPick({ from, to } | { tick })` hears it.
 * A one-line key under the strip says what a tick is in the editor's units.
 * `onTick` is called as the cursor reaches each tick a part goes down, and the strip waits for what it returns, so the
 * board can ring that part in the diagram before the replay goes on.
 */
import { PAGED } from './board-deck.mjs';
import { bringIntoView } from './board-in-view.mjs';
import { button, element } from './console.mjs';
import { airSentence, dutyRows, dutySummary, stripEvents } from './board-model.mjs';
import { counted } from './board-units.mjs';

const TICK_MS = 55;
const AIR_WORDS = { driven: 'Driven', coasting: 'Coasting', stopped: 'Stopped' };
const onDuty = name => `${name} on duty`;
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
  const legendSpare = document.createTextNode(' ' + onDuty('Spare'));
  legendDuty.append(element('span', '', 'board-air-key board-air-cell--duty-primary'), ' ' + onDuty('Primary') + ' ',
    element('span', '', 'board-air-key board-air-cell--duty-spare'), legendSpare);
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
  // Who was on duty in one line, in the compact layout: the key that opens and folds its rows (renderDuty).
  const dutyLine = element('p', '', 'board-air-duty');
  const dutyKey = button('', () => { dutyChosen = !dutyOpen(); renderDuty(); }, 'board-air-duty-key');
  dutyKey.setAttribute('aria-controls', 'board-air-rows');
  dutyLine.append(dutyKey);
  dutyLine.hidden = true;
  // The key of the units goes at the end of the legend's line; the table of the run under the sentence (setLayout), in
  // a box of its own height that scrolls, so opening it never pushes the strip away.
  const head = element('div', '', 'board-air-head');
  head.append(title, now);
  const tickItem = element('li', '', 'board-air-tick-item');
  tickItem.append(tickKey);
  legend.append(tickItem);
  rows.id = 'board-air-rows';
  section.append(head, rows, dutyLine, keyBox, cursor, sentence, table);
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
    if (compact) head.append(keyBox);
    else dutyLine.after(keyBox);
    // "The run tick by tick": under the sentence where the sentence shows ('full'); elsewhere on the title's line, as
    // its own sentence is inside it.
    if (layout === 'full') section.append(table);
    else head.append(table);
    // A replay drawn in another layout is drawn again, at once, in this one.
    if (shown && lastOptions) play(shown, { ...lastOptions, onTick: null, onDone: null, instant: true });
  }

  function row(label, className, tag = 'ol') {
    const line = element('div', '', 'board-air-row ' + className);
    line.append(element('span', label, 'board-air-label'));
    const cells = element(tag, '', 'board-air-cells');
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
    const box = element('div', '', 'board-air-table-box');
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'The run tick by tick');
    box.append(grid);
    table.replaceChildren(element('summary', 'The run tick by tick'), element('p', sentence.textContent, 'board-air-run-sentence'), box);
    table.hidden = false;
  }

  const isDown = (item, tick) => tick >= item.fromTick && tick < item.toTick;

  /** Every tenth tick's number, under its square. */
  function scale(box, total) {
    for (let tick = 0; tick < total; tick += 10) {
      const number = element('li', String(tick), 'board-air-scale-number');
      number.style.insetInlineStart = (tick / total * 100) + '%';
      box.append(number);
    }
  }
  /**
   * An event's label over the rows: a mark at its tick's square and its words beside it. A label that would run into an
   * earlier one goes to the next line, so none covers another; one that would run past the strip's end moves its words
   * back, its mark staying on its tick.
   */
  function label(box, event, total) {
    const item = element('li', '', 'board-air-event board-air-event--' + event.kind);
    item.append(element('span', event.words, 'board-air-event-words'));
    item.style.insetInlineStart = (event.tick / total * 100) + '%';
    box.append(item);
    stackLabels(box);
  }
  /**
   * Each label takes the first line where it touches no earlier label's words, and its mark, which runs down to the
   * rows, crosses no words on the lines under it.
   */
  function stackLabels(box) {
    const placed = [];
    const edge = box.getBoundingClientRect().right;
    for (const item of box.children) {
      const words = item.firstChild;
      item.style.setProperty('--shift', '0px');
      const over = words.getBoundingClientRect().right - edge;
      if (over > 0) item.style.setProperty('--shift', -Math.ceil(over) + 'px');
      const mark = item.getBoundingClientRect().left;
      const { left, right } = words.getBoundingClientRect();
      let lane = 0;
      while (placed.some(other => (other.lane === lane && left < other.right + 6) || (other.lane > lane && mark >= other.left - 2 && mark <= other.right + 2))) lane += 1;
      placed.push({ lane, left, right });
      item.style.setProperty('--lane', String(lane));
    }
    box.style.setProperty('--lanes', String(Math.max(1, ...placed.map(item => item.lane + 1))));
  }
  // A label's room changes with the strip's width.
  new ResizeObserver(() => { const box = rows.querySelector('.board-air-row--events .board-air-cells'); if (box) stackLabels(box); }).observe(rows);

  let shown = null;
  let marks = { bracket: null, mark: null };
  let hurry = false;
  let playing = Promise.resolve();
  let lastOptions = null;
  let dutyKeyShown = false;
  // Who was on duty, folded or open (compact layout only): open while a line of Kite's names the strip, unless the
  // student folded the rows since; or while the student opened them (`dutyChosen`, null until the student chooses).
  let dutyNamed = false;
  let dutyChosen = null;
  let dutyShown = false;
  // The strip's key opened with the rows, so it folds with them.
  let keyOpenedWithRows = false;
  const dutyOpen = () => layout !== 'compact' || (dutyChosen ?? dutyNamed);
  function renderDuty() {
    const open = dutyOpen();
    const was = section.dataset.duty;
    if (dutyShown) section.dataset.duty = open ? 'open' : 'folded';
    else delete section.dataset.duty;
    dutyKey.setAttribute('aria-expanded', String(open));
    legendDuty.hidden = !(dutyShown && open);
    if (!dutyShown) return;
    if (!open) {
      if (was === 'open' && keyOpenedWithRows) keyBox.open = false;
      keyOpenedWithRows = false;
      return;
    }
    if (was !== 'open') showDuty();
    // The key opens the first time the duty rows show, so their fills are read before they are needed; in the compact
    // layout it opens with the rows each time. On an instrument page there is room for the rows alone: each row's own
    // name says whose duty it is, and the key stays one press away.
    if (matchMedia(PAGED).matches) return;
    if (!dutyKeyShown || (layout === 'compact' && was !== 'open' && !keyBox.open)) {
      keyOpenedWithRows = layout === 'compact';
      keyBox.open = true;
    }
    dutyKeyShown = true;
    const box = rows.querySelector('.board-air-row--events .board-air-cells');
    if (box) stackLabels(box);
  }
  /** On an instrument page that scrolls, who was on duty comes into view, once the page it is on shows. */
  function showDuty() {
    requestAnimationFrame(() => bringIntoView(container, { news: rows }));
  }
  /** Whether a line of Kite's names the strip now; a new naming opens rows the student had folded. */
  function setNamed(named) {
    if (named && !dutyNamed && dutyChosen === false) dutyChosen = null;
    dutyNamed = named;
    renderDuty();
  }
  function play(facts, options = {}) {
    lastOptions = options;
    playing = playOnce(facts, options);
    return playing;
  }
  async function playOnce(facts, { title: runTitle, parts = false, duty = false, spareName = 'Spare', over = false, onTick, onDone, instant = false } = {}) {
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
    // Who was on duty: one row per controller, over the drill's events, and every tenth tick numbered under them.
    const duties = duty ? dutyRows(facts) : [];
    const dutyNames = { primary: 'Primary', spare: spareName };
    legendSpare.textContent = ' ' + onDuty(spareName);
    const dutyCells = duties.map(item => ({ item, cells: row(onDuty(dutyNames[item.id]), 'board-air-row--duty board-air-row--duty-' + item.id) }));
    const events = duties.length ? stripEvents(facts, labelOf) : [];
    const eventBox = duties.length ? row('Events', 'board-air-row--events', 'ul') : null;
    if (eventBox) rows.prepend(eventBox.parentElement);
    if (duties.length) scale(row('Tick', 'board-air-row--scale', 'ul'), facts.cells.length);
    legendParts.hidden = !partCells.length;
    dutyShown = duties.length > 0;
    dutyKey.textContent = dutyShown ? dutySummary(facts, { spare: spareName.toLowerCase() }) : '';
    dutyLine.hidden = !(dutyShown && layout === 'compact');
    renderDuty();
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
      for (const { item, cells } of dutyCells) {
        cells.append(element('li', '', 'board-air-cell ' + (item.serving[cell.tick] ? 'board-air-cell--duty-' + item.id : 'board-air-cell--duty-idle')));
      }
      for (const event of events.filter(item => item.tick === cell.tick)) label(eventBox, event, facts.cells.length);
      now.textContent = `${runTitle}: tick ${cell.tick} of ${facts.cells.length - 1}`;
      if (!hurry) onMoment(facts, cell.tick);
      if (downTicks.has(cell.tick) && onTick && !hurry) await onTick(cell.tick);
      if (!still && !hurry) await wait(TICK_MS);
    }
    if (mine !== run) return;
    if (duties.length && dutyOpen()) showDuty();
    now.textContent = runTitle + ': played.';
    container.dataset.over = 'false';
    if (!measuring) onRest();
    const takeover = duties.length && facts.takeover ? ` ${capital(names(facts.takeover.component))} took over at tick ${Math.floor(facts.takeover.tick)}.` : '';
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
  /** The mark at `tick`, with its number (`label`) beside it. */
  function showMark(tick, label = '') {
    marks.mark = tick;
    overlay('board-air-mark', tick, tick, label);
  }
  /**
   * While the limit is marked, the squares after the last command (`from`) are counted under the row: the first and every
   * fifth, as a ruler does, so each number is whole. The tick control says the count of the square under the pointer.
   */
  function showNumbers(from) {
    const cells = rows.querySelector('.board-air-row--air .board-air-cells');
    if (!cells) return;
    const total = shown.cells.length;
    for (let tick = from + 1; tick < total; tick++) {
      if (tick - from > 1 && (tick - from) % 5) continue;
      const number = element('li', String(tick - from), 'board-air-number');
      number.setAttribute('aria-hidden', 'true');
      number.style.insetInlineStart = (tick / total * 100) + '%';
      number.style.inlineSize = (100 / total) + '%';
      cells.append(number);
    }
  }
  const hideNumbers = () => { for (const number of rows.querySelectorAll('.board-air-number')) number.remove(); };
  let measuring = null;
  function describe(tick) {
    const cell = shown.cells[tick];
    return `Tick ${tick}: ${cell.commanded ? 'a command reached the fans' : AIR_WORDS[cell.air].toLowerCase()}`;
  }
  function setCursor(tick) {
    const last = shown.cells.length - 1;
    const value = Math.max(0, Math.min(last, tick));
    cursor.setAttribute('aria-valuenow', String(value));
    // While marking, what a press here would set shows at the cursor before it is set.
    const words = describe(value) + (measuring?.preview ? `. ${measuring.preview(value)}` : '');
    cursor.setAttribute('aria-valuetext', words);
    cursor.textContent = words;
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
      showMark(tick, measuring.countFrom === undefined || tick <= measuring.countFrom ? '' : String(tick - measuring.countFrom));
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
  // The cursor follows the pointer while the strip measures, so what a press would set shows before the press.
  rows.addEventListener('pointermove', event => {
    if (!measuring || pressed !== null) return;
    const tick = tickAt(event);
    if (tick !== null && tick !== Number(cursor.getAttribute('aria-valuenow'))) setCursor(tick);
  });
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
  function measure({ mode, onPick, startTick = 0, label, countFrom, preview }) {
    if (!shown) return () => {};
    measuring = { mode, onPick, countFrom, preview };
    cursor.removeAttribute('aria-disabled');
    if (countFrom !== undefined) showNumbers(countFrom);
    section.classList.add('is-measuring');
    section.dataset.measure = mode;
    cursor.hidden = false;
    cursor.setAttribute('aria-label', label);
    cursor.setAttribute('aria-valuemin', '0');
    cursor.setAttribute('aria-valuemax', String(shown.cells.length - 1));
    setCursor(startTick);
    return () => {
      measuring = null;
      hideNumbers();
      section.classList.remove('is-measuring');
      delete section.dataset.measure;
      // A control that has the student's focus keeps it, at rest, until focus moves on: after bracketing and marking
      // the student is where they were, and the next measuring task takes the same control.
      if (document.activeElement === cursor) {
        cursor.setAttribute('aria-disabled', 'true');
        cursor.addEventListener('blur', () => { if (!measuring) cursor.hidden = true; }, { once: true });
      } else cursor.hidden = true;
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
    setNamed,
    clear() {
      run += 1;
      shown = null;
      rows.replaceChildren();
      dutyShown = false;
      dutyLine.hidden = true;
      renderDuty();
      sentence.textContent = '';
      table.open = false;
      table.hidden = true;
      now.textContent = 'No run yet.';
    },
  };
}
