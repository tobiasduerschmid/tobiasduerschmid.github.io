// The quality impact table: one row per named option, one column per quality scenario, every cell with its kind
// of evidence. The exercise's content gives the columns and the options' words; its entry builds each option
// (`entry.design.options`) and measures it (`entry.measuring`).
import { checks } from './design-checks.mjs';

/**
 * The table for the exercise of `entry`, marking the student's option. Rows follow the content's option order; a
 * lower `rank` is better. Each cell is `column.cell(all, option, context)` over the option's measurements, where
 * `context = { design, startingDesign, checks }` lets a counted cell count over the built design with the Studio's
 * own checks (design-checks.mjs).
 *
 * A column with `predict` is predicted by the student before the table shows it: until
 * `products.decide.predictions[columnId]` exists, the student's own cell in that column is
 * `{ value: null, rank: null, hidden: true }` and the column is listed in `pending`. Other rows show theirs, because
 * the prediction is about the student's own design.
 *
 * The student's row is measured on their own design, `products.design.model`, when it is the option marked as theirs,
 * so a value they set within the option (Dead Air's heartbeat timeout) shows in their row. Every other row, and the
 * student's row without such a model, is the option as built. An entry can describe the student's actual settings
 * via describeOption(option, model). An exercise can hold an alternative for a later test via table.showOption.
 */
export function qualityTable(entry, studentOptionId, products) {
  const { content: exercise, design, measuring } = entry;
  const { columns } = exercise.table;
  const pending = columns.filter(column => column.predict && !products?.decide?.predictions?.[column.id]).map(column => column.id);
  const startingDesign = design.startingDesign();
  const model = products?.design?.model;
  const ownDesign = model && design.recognise(model).optionId === studentOptionId ? model : null;
  const options = exercise.options.filter(option => option.id === studentOptionId || exercise.table.showOption?.(option, products) !== false);
  return {
    exercise: exercise.title,
    columns: columns.map(({ id, quality, scenario, evidence, predict }) => ({ id, quality, scenario, evidence, predicted: Boolean(predict) })),
    pending,
    ...(exercise.table.compareWith ? { compareWith: exercise.table.compareWith } : {}),
    rows: options.map(option => {
      const builder = design.options.find(item => item.id === option.id);
      const isYours = option.id === studentOptionId;
      const built = (isYours && ownDesign) || builder.build(design.startingDesign());
      const description = entry.describeOption?.(option, built);
      const all = measuring.measureAll(built);
      const context = { design: built, startingDesign, checks };
      return {
        optionId: option.id,
        label: description?.label ?? option.label,
        ...(isYours ? { decision: description?.decision ?? option.decision } : {}),
        isYours,
        meetsCard: measuring.meetsCard(all),
        cells: columns.map(column => (isYours && pending.includes(column.id)
          ? { columnId: column.id, evidence: column.evidence, value: null, rank: null, hidden: true }
          : { columnId: column.id, evidence: column.evidence, ...column.cell(all, option, context) })),
      };
    }),
  };
}

/** Before the student's own explanation, Decide shows only their design's measured results. */
export function measuredResults(table) {
  return {
    ...table,
    columns: table.columns.filter(column => column.evidence === 'measured'),
    rows: table.rows.filter(row => row.isYours).map(row => ({
      ...row, cells: row.cells.filter(cell => cell.evidence === 'measured'),
    })),
  };
}

/**
 * The exercise's further tables, shown under the first in Decide (`content.tables`, Last Light's schedule): each is
 * `{ caption, build(entry, products) → { columns: [{ quality, scenario }], rows: [{ label, isYours, meetsCard, cells:
 * [{ value, evidence }] }] } }`, returned built with its caption.
 */
export function extraTables(entry, products) {
  return (entry.content.tables ?? []).map(table => ({ caption: table.caption, ...table.build(entry, products) }));
}

/**
 * The other row that meets the card, which a passing design is weighed against: the one the exercise names through
 * `table.compareWith(optionId)` when it passes, otherwise the first other passing row.
 */
function otherPassingRow(table, optionId) {
  const passing = table.rows.filter(row => row.meetsCard && row.optionId !== optionId);
  const named = table.compareWith?.(optionId);
  return passing.find(row => row.optionId === named) ?? passing[0];
}

/** The cells where `optionId`'s row ranks worse than the other row that meets the card. */
export function costsAgainst(table, optionId) {
  const row = table.rows.find(item => item.optionId === optionId);
  const other = otherPassingRow(table, optionId);
  if (!other) return [];
  return row.cells.flatMap((cell, index) => {
    const otherCell = other.cells[index];
    if (cell.rank <= otherCell.rank) return [];
    const { scenario } = table.columns[index];
    return [{ columnId: cell.columnId, text: `${scenario}: ${cell.value} (${cell.evidence}), against ${otherCell.value} with ${other.label}` }];
  });
}

/** One quality sheet entry per column of the student's row. */
export function sheetEntriesFor(table) {
  const row = table.rows.find(item => item.isYours);
  return table.columns.map((column, index) => ({
    quality: column.quality,
    scenario: column.scenario,
    value: row.cells[index].value,
    evidence: column.evidence,
    exercise: table.exercise,
    decision: row.label,
    optionId: row.optionId,
  }));
}
