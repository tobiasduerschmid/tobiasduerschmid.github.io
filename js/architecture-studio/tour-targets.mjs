/**
 * Finds the element a guided tour's highlight names (spec section "Actions": targets), by role and name, never by a
 * selector the script writes. A name matches when the element's accessible name equals the script's text or starts
 * with it. Only elements on screen count: laid out (with client rects) and not inside a `hidden` or `inert` ancestor.
 * The tour's own panel is never a target.
 */
import { studioViewOf } from './tour-host.mjs';

/** `text` as a reader sees it: white space collapsed, trimmed. */
const readable = text => (text ?? '').replace(/\s+/g, ' ').trim();

/** Whether the accessible name `name` answers to the script's `wanted` text: equal to it, or starting with it. */
export function namesMatch(name, wanted) {
  const have = readable(name);
  const want = readable(wanted);
  return want !== '' && (have === want || have.startsWith(want));
}

// A closed <details> still lays out its content (the browser hides it with content-visibility), so client rects alone do
// not tell: `checkVisibility` does.
export const isOnScreen = element => element.isConnected && element.getClientRects().length > 0
  && !element.closest('[hidden], [inert]') && (element.checkVisibility?.() ?? true);

/** The text of the elements `ids` (an aria-labelledby value) names, joined. */
function textOfIds(element, ids) {
  return ids.split(/\s+/).map(id => element.ownerDocument.getElementById(id)?.textContent ?? '').join(' ');
}

/**
 * A control's accessible name, as far as the tour needs it: aria-labelledby, aria-label, its text, its labels' text (a
 * checkbox or a radio button), its title.
 */
function controlName(element) {
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) return textOfIds(element, labelledBy);
  const labels = [...(element.labels ?? [])].map(label => label.textContent).join(' ');
  return [element.getAttribute('aria-label'), element.textContent, labels, element.getAttribute('title')]
    .map(readable).find(Boolean) ?? '';
}

/** A form control's names: its labels' text, aria-labelledby and aria-label. */
function fieldNames(element) {
  const labelledBy = element.getAttribute('aria-labelledby');
  return [
    ...[...(element.labels ?? [])].map(label => label.textContent),
    labelledBy ? textOfIds(element, labelledBy) : '',
    element.getAttribute('aria-label') ?? '',
  ];
}

/** A region's or group's names: aria-label, aria-labelledby and, for a fieldset, its legend. */
function regionNames(element) {
  const labelledBy = element.getAttribute('aria-labelledby');
  return [
    element.getAttribute('aria-label') ?? '',
    labelledBy ? textOfIds(element, labelledBy) : '',
    element.matches('fieldset') ? element.querySelector(':scope > legend')?.textContent ?? '' : '',
  ];
}

const controls = 'button, a[href], [role="switch"], [role="checkbox"], input[type="checkbox"], [role="radio"], input[type="radio"], summary';
const fields = 'input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="button"], [type="submit"]), select, textarea, [role="combobox"]';
const regions = '[role="region"], [role="group"], section, fieldset';
const cards = 'li, article, [role="listitem"], [role="article"]';

/** Whether `element` takes any room on screen: a button folded away into a closed row can still be laid out, empty. */
const takesRoom = element => {
  const { width, height } = element.getBoundingClientRect();
  return width * height > 0;
};

/** The first element on screen in `root`, outside the tour panel, that matches `selector` and `accepts`. */
function firstOnScreen(root, selector, accepts = () => true) {
  return [...root.querySelectorAll(selector)]
    .find(element => !element.closest('[data-studio-tour-panel]') && isOnScreen(element) && accepts(element)) ?? null;
}

/** The text of a table row's first cell, its name as the table reads it. */
const rowName = row => readable(row.cells[0]?.textContent);

/**
 * The row of a table in `region` whose first cell `row` names, or, with `cell`, that row's cell under the column whose
 * header `cell` names (the header row is the table's first).
 */
function tableRow(region, row, cell) {
  for (const table of region.querySelectorAll('table')) {
    const found = [...table.rows].find(candidate => isOnScreen(candidate) && namesMatch(rowName(candidate), row));
    if (!found) continue;
    if (cell === undefined) return found;
    const column = [...(table.rows[0]?.cells ?? [])].findIndex(header => namesMatch(header.textContent, cell));
    return column < 0 ? null : found.cells[column] ?? null;
  }
  return null;
}

/** A requirement's or scenario's entry in the Requirements list, by its id (the entry reads "QS-1 · Missed …"). */
function listEntry(root, id) {
  const idOf = entry => readable(entry.firstElementChild?.textContent ?? entry.textContent);
  return firstOnScreen(root, '[data-studio-requirements-list] button',
    entry => idOf(entry) === id || idOf(entry).startsWith(`${id} `));
}

/**
 * A step of the design path by its label: its entry in the path's list while the list is open; else, with the list
 * folded, the path's summary line ("Step 6 of 8: Workload") when it names that step, and the whole path when it names
 * another. `summary` names the summary line, whichever step it names.
 */
function pathStep(root, label) {
  const summary = firstOnScreen(root, '[data-studio-guide-overview] > summary');
  if (label === 'summary') return summary;
  const entry = firstOnScreen(root, '[data-studio-guide-step]', element => namesMatch(controlName(element), label));
  if (entry) return entry;
  if (!summary) return null;
  return readable(summary.textContent).endsWith(`: ${readable(label)}`) ? summary : firstOnScreen(root, '[data-studio-float="path"]');
}

const finders = {
  // A view's own button where the row of views shows it (folded away it keeps no room), else the "View: …" button.
  view: (root, name) => firstOnScreen(root, `[data-studio-view="${studioViewOf[name]}"]`, takesRoom)
    ?? firstOnScreen(root, '[data-studio-view-fold]'),
  control: (root, text) => firstOnScreen(root, controls, element => namesMatch(controlName(element), text)),
  field: (root, text) => firstOnScreen(root, fields, element => fieldNames(element).some(name => namesMatch(name, text))),
  region: (root, text) => firstOnScreen(root, regions, element => regionNames(element).some(name => namesMatch(name, text))),
  panel: (root, name) => firstOnScreen(root, `[data-studio-float="${name}"]`),
  path: pathStep,
  card: (root, text) => firstOnScreen(root, cards, element => regionNames(element).some(name => namesMatch(name, text))),
  requirement: listEntry,
  scenario: listEntry,
  // A `look` of a form's fill names what it rings by its name alone: a field, else a control, else a group.
  named: (root, text) => finders.field(root, text) ?? finders.control(root, text) ?? finders.region(root, text),
};

/** Whether `element` is the folded views' "View: …" button, which opens the row of views rather than a view. */
export const isFoldedViews = element => element.matches('[data-studio-view-fold]');

/**
 * The control a press of a found target presses: the target itself when it is a control (a button, a port, a
 * connector's line), else the control that selects it, as a diagram card's name button does, else its first button.
 */
export function pressableOf(element) {
  if (element.matches(`${controls}, [data-diagram-edge], [data-diagram-port]`)) return element;
  return element.querySelector('[data-diagram-select-node]') ?? element.querySelector('button') ?? element;
}

/**
 * The element `target` names inside the Studio `root`, or null when it is not on screen. A target is one of
 * `{ view }`, `{ control }`, `{ field }`, `{ region }` (with `row`, one row of a table in it, by its first cell; with
 * `row` and `cell`, that row's cell under the column `cell` names), `{ panel }` (panel names are the workspace's own
 * `data-studio-float` names), `{ path }` (a step of the design path, or `summary`), `{ card }` (a card by its heading),
 * `{ requirement }` or `{ scenario }` (its entry in the Requirements list), or a diagram element
 * (`{ component: orders }` and the like), which `elementFor` resolves and brings into view as a selection is. A target
 * may add `in`, the name of a region that holds it, so a field whose label recurs (each port's *Port ID*) is found in
 * its own group: `{ field: "Port ID", in: "Input port receive" }`.
 */
export function findTourTarget(root, target, elementFor) {
  const { in: region, row, cell, ...named } = target;
  if (region !== undefined) {
    const scope = finders.region(root, region);
    return scope && findTourTarget(scope, { ...named, ...(row !== undefined && { row, cell }) }, elementFor);
  }
  const [[kind, value]] = Object.entries(named);
  if (row !== undefined) {
    const scope = finders.region(root, value);
    return scope && tableRow(scope, row, cell);
  }
  if (finders[kind]) return finders[kind](root, value);
  const element = elementFor(target);
  return element && isOnScreen(element) ? element : null;
}
