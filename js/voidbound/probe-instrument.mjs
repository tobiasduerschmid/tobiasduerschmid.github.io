// The probe instrument: renders a readout of probe-readout.mjs, a probe run on the fixed trace or the shell's Studio
// run, into a container. The sentence is the text alternative of the cells and is announced at most once per change;
// the table holds every cell in words. Nothing moves, so there is nothing to pause.

// The console's own helpers live in console.mjs, which loads the game's score and needs a page; the exercise's
// entry loads in Node too, so these two stay here.
/** An element with optional text and class. */
export function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

/** A button that runs `onClick`. */
export function button(label, onClick, className) {
  const control = element('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

function numbersList(numbers) {
  const list = element('dl', '', 'probe-numbers');
  for (const { label, value } of numbers) {
    const row = element('div');
    row.append(element('dt', label), element('dd', value));
    list.append(row);
  }
  return list;
}

function cellsList(readout) {
  const list = element('ol', '', 'probe-cells');
  list.setAttribute('aria-hidden', 'true');
  list.dataset.kind = readout.kind;
  for (const cell of readout.cells) {
    const item = element('li', '', 'probe-cell probe-cell--' + cell.outcome);
    item.append(element('span', cell.label, 'probe-cell-label'), element('span', cell.letter, 'probe-cell-letter'),
      element('span', cell.word, 'probe-cell-word'));
    list.append(item);
  }
  return list;
}

function legendList(legend) {
  const list = element('ul', '', 'probe-legend');
  list.setAttribute('aria-hidden', 'true');
  for (const { letter, word } of legend) {
    const item = element('li');
    item.append(element('span', letter, 'probe-key'), ' ' + word);
    list.append(item);
  }
  return list;
}

function tableOf({ caption, head, rows }) {
  const details = element('details', '', 'probe-table');
  details.append(element('summary', 'Every row in words'));
  const table = element('table');
  table.append(element('caption', caption));
  const headRow = element('tr');
  for (const text of head) {
    const cell = element('th', text);
    cell.scope = 'col';
    headRow.append(cell);
  }
  const thead = element('thead');
  thead.append(headRow);
  const body = element('tbody');
  for (const row of rows) {
    const line = element('tr');
    row.forEach((text, index) => {
      const cell = element(index ? 'td' : 'th', text);
      if (!index) cell.scope = 'row';
      line.append(cell);
    });
    body.append(line);
  }
  table.append(thead, body);
  details.append(table);
  return details;
}

function assumptionsOf(assumes) {
  const details = element('details', '', 'probe-assumptions');
  details.append(element('summary', 'What this assumes'), ...assumes.map(text => element('p', text)));
  return details;
}

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` announces it again. */
export function mountProbeInstrument(container) {
  const root = element('div', '', 'probe-instrument');
  const title = element('h4', '', 'probe-instrument-title');
  const body = element('div', '', 'probe-body');
  const status = element('p', '', 'probe-sentence');
  status.setAttribute('role', 'status');
  root.append(title, body, status);
  container.replaceChildren(root);
  let announced = null;
  let openParts = { table: false, assumptions: false };

  function draw(readout) {
    // Keep a disclosure the student opened open across redraws.
    const table = body.querySelector('.probe-table');
    const assumptions = body.querySelector('.probe-assumptions');
    if (table) openParts = { table: table.open, assumptions: assumptions.open };
    title.textContent = readout.title;
    root.dataset.kind = readout.kind;
    const caption = element('p', readout.caption, 'probe-cells-caption');
    caption.setAttribute('aria-hidden', 'true');
    const nextTable = tableOf(readout.table);
    const nextAssumptions = assumptionsOf(readout.assumes);
    nextTable.open = openParts.table;
    nextAssumptions.open = openParts.assumptions;
    body.replaceChildren(numbersList(readout.numbers), caption, cellsList(readout),
      ...(readout.legend.length ? [legendList(readout.legend)] : []), nextTable, nextAssumptions);
  }

  return {
    show(readout) {
      draw(readout);
      if (readout.sentence === announced) return;
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
    replay(readout) {
      draw(readout);
      // Emptying the region first lets a screen reader announce an unchanged sentence again.
      status.textContent = '';
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
  };
}
