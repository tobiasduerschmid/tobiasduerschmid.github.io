/**
 * The quality impact table (quality-table.mjs qualityTable) as a table element, shared by Decide and the notebook's
 * Designs page. The student's row is marked "Your design", a row that fails the card says so, and a cell still to be
 * predicted says so in place of its value.
 */
import { element } from './console.mjs';

export const TABLE_CAPTION = 'Quality impact of each design. Every cell names its evidence.';

export function tableElement(table, caption = TABLE_CAPTION) {
  const node = element('table', '', 'quality-table');
  node.append(element('caption', caption));
  const head = element('thead');
  const headings = element('tr');
  const corner = element('th', 'Design');
  corner.scope = 'col';
  headings.append(corner);
  for (const column of table.columns) {
    const heading = element('th');
    heading.scope = 'col';
    heading.append(element('span', column.quality, 'quality-name'), ' ', element('span', column.scenario, 'quality-scenario'));
    headings.append(heading);
  }
  head.append(headings);
  const body = element('tbody');
  for (const row of table.rows) {
    const line = element('tr');
    if (row.isYours) line.className = 'is-yours';
    const label = element('th');
    label.scope = 'row';
    label.append(element('span', row.label));
    if (row.isYours) label.append(' ', element('span', 'Your design', 'quality-mark'));
    if (!row.meetsCard) label.append(' ', element('span', 'Fails the card', 'quality-mark quality-mark--fails'));
    line.append(label);
    for (const cell of row.cells) {
      const value = element('td');
      if (cell.hidden) value.append(element('span', 'Predict this cell first', 'quality-hidden'));
      else value.append(element('span', cell.value), ' ', element('span', '(' + cell.evidence + ')', 'quality-evidence'));
      line.append(value);
    }
    body.append(line);
  }
  node.append(head, body);
  return node;
}
