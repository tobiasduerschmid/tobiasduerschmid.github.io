/**
 * The ship's quality sheet as a dialog with one table, in the order the
 * entries were written. It has no total row: qualities do not add up.
 * Printing while it is open prints the table alone (voidbound-handbook.css).
 */
import { element } from './console.mjs';
import { sheetRows } from './quality-sheet.mjs';

const columns = [
  ['Quality', 'quality'], ['Scenario', 'scenario'], ['Value', 'value'],
  ['Evidence', 'evidence'], ['Exercise', 'exercise'], ['Decision', 'decision'],
];

/** The sheet as a table element, for the dialog and for the printed log. */
export function qualitySheetTable(sheet) {
  const table = element('table', '', 'quality-sheet');
  table.append(element('caption', 'What each decision did to each quality'));
  const head = element('tr');
  for (const [label] of columns) {
    const heading = element('th', label);
    heading.scope = 'col';
    head.append(heading);
  }
  const headGroup = element('thead');
  headGroup.append(head);
  const body = element('tbody');
  for (const entry of sheetRows(sheet)) {
    const row = element('tr');
    for (const [, field] of columns) row.append(element('td', entry[field]));
    body.append(row);
  }
  table.append(headGroup, body);
  return table;
}

// `signal` removes the print listener when the workspace that mounted the sheet gives way to the next exercise's.
export function mountQualitySheet({ getVoyage, signal }) {
  const dialog = document.querySelector('#quality-sheet');
  const body = dialog.querySelector('[data-sheet-body]');
  dialog.querySelector('[data-print-sheet]').addEventListener('click', () => window.print(), { signal });

  function open() {
    const { sheet } = getVoyage();
    body.replaceChildren(sheet.length
      ? qualitySheetTable(sheet)
      : element('p', 'No decisions yet. Your first decision record adds its rows here.'));
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('#sheet-title').focus();
  }
  return { open };
}
