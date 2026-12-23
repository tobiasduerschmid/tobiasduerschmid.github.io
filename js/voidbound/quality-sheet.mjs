// The ship's quality sheet: one append-only list of what each decision did to each quality. It never totals or
// averages, because qualities do not add up to one score.
//
// Entry = { quality, scenario, value, evidence: 'measured'|'counted'|'comes due'|'argued', exercise, decision, optionId }

const FIELDS = ['quality', 'scenario', 'value', 'evidence', 'exercise', 'decision', 'optionId'];

const sameEntry = (left, right) => FIELDS.every(field => left[field] === right[field]);

/** A new sheet with the entries added at the end. Entries already on the sheet, field for field, are skipped. */
export function appendEntries(sheet, entries) {
  const appended = [...sheet];
  for (const entry of entries) {
    if (!appended.some(existing => sameEntry(existing, entry))) appended.push({ ...entry });
  }
  return appended;
}

/** The sheet's rows in the order they were written. */
export function sheetRows(sheet) {
  return [...sheet];
}
