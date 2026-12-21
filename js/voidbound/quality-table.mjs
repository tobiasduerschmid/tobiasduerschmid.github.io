// The quality impact table: one row per named option, one column per quality scenario, every cell with its kind
// of evidence. The exercise's content gives the columns and the options' words; the exercise's design module
// builds each option, and the measuring adapter measures it.
import * as deadAirDesign from './exercises/dead-air-design.mjs';
import { measureAll, meetsCard } from './measure.mjs';

const designsOf = { 'dead-air': deadAirDesign };

/**
 * The table for `exercise`, marking the student's option. Rows follow the exercise's option order; a lower
 * `rank` is better.
 */
export function qualityTable(exercise, studentOptionId) {
  const { startingDesign, options: builders } = designsOf[exercise.id];
  const { columns } = exercise.table;
  return {
    exercise: exercise.title,
    columns: columns.map(({ id, quality, scenario, evidence }) => ({ id, quality, scenario, evidence })),
    rows: exercise.options.map(option => {
      const builder = builders.find(item => item.id === option.id);
      const all = measureAll(builder.build(startingDesign()), { readiness: option.readiness });
      return {
        optionId: option.id,
        label: option.label,
        isYours: option.id === studentOptionId,
        meetsCard: meetsCard(all),
        cells: columns.map(column => ({ columnId: column.id, evidence: column.evidence, ...column.cell(all, option) })),
      };
    }),
  };
}

/** The other row that meets the card, which a passing design is weighed against. */
function otherPassingRow(table, optionId) {
  return table.rows.find(row => row.meetsCard && row.optionId !== optionId);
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
