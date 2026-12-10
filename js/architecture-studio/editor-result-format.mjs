// Shared building blocks of the Results view: element creation, number formatting, and data tables.

const decimal = new Intl.NumberFormat('en', { maximumFractionDigits: 4 });
const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
const grouped = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const rateFormat = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });
const isNumber = value => typeof value === 'number' && Number.isFinite(value);

/** The headline numbers of a workload outcome, as the result summary writes them. */
export const msText = value => (isNumber(value) ? `${grouped.format(value)} ms` : 'Unavailable');
export const shareText = value => (isNumber(value) ? `${Math.round(value * 100)}%` : 'Unavailable');
export const rateText = value => (isNumber(value) ? `${rateFormat.format(value)} requests/s` : 'Unavailable');

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function number(value) {
  if (!Number.isFinite(value)) return 'Unavailable';
  if (value !== 0 && Math.abs(value) < 0.0001) return value.toExponential(3);
  return decimal.format(value);
}

export function percent(value) {
  return Number.isFinite(value) ? percentage.format(value) : 'Unavailable';
}

/** A mean with its 95% interval. An exact value (a run without randomness has low = high) shows no interval. */
export function interval(stats, format = number) {
  if (!stats?.n) return 'Unavailable';
  const bounds = stats.low == null || stats.high == null || stats.low === stats.high ? '' : ` (${format(stats.low)} to ${format(stats.high)})`;
  return `${format(stats.mean)}${bounds}`;
}

/** A captioned table in a focusable scroll region; the first value of each row is its row header. */
export function table(caption, columns, rows) {
  const region = element('div', null, 'studio-table-scroll');
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', `${caption} table`);
  region.tabIndex = 0;
  const tableNode = element('table');
  tableNode.append(element('caption', caption));
  const heading = tableNode.createTHead().insertRow();
  for (const name of columns) {
    const cell = element('th', name);
    cell.scope = 'col';
    heading.append(cell);
  }
  const body = tableNode.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    const rowHeading = element('th', values[0]);
    rowHeading.scope = 'row';
    row.append(rowHeading);
    for (const value of values.slice(1)) {
      const cell = element('td');
      if (value instanceof HTMLElement) cell.append(value);
      else cell.textContent = value;
      row.append(cell);
    }
  }
  region.append(tableNode);
  return region;
}

/** A table whose row headers are event type names, which stay whole: the region scrolls instead of breaking them. */
export function wholeNames(region) {
  region.classList.add('studio-table-whole-names');
  return region;
}

/**
 * Each headline number of a workload outcome in two runs, as a list labelled by `labelId`, in the given words:
 * "before" and "now" unless told otherwise. `delta` is one entry of `baselineDeltas` from result-findings.mjs.
 */
export function comparisonList(delta, labelId, words = { before: 'before', after: 'now' }) {
  const list = element('ul', null, 'studio-delta-list');
  list.setAttribute('aria-labelledby', labelId);
  const lines = [
    ['On time', delta.onTimeShare, shareText],
    ['Mean latency', delta.typicalMs, msText],
    ['95% within', delta.withinMs, msText],
    ['Completed', delta.completedPerSecond, rateText],
  ];
  for (const [label, { before, after }, format] of lines) list.append(element('li', `${label}: ${format(before)} ${words.before}, ${format(after)} ${words.after}`));
  return list;
}
