// The decision record: drafted from the quality impact table, completed by the student, checked for what it
// still needs, and written into the design's Architecture review as the Studio's own records.
//
// Record = { optionId, scenario, decision, costs: string[], alternatives: string[], revisitIf: string[], sentence }
import { deadAir } from './exercises/dead-air.mjs';
import { costsAgainst } from './quality-table.mjs';

const REASON_LIMIT = 2000;

const lowerFirst = text => text[0].toLowerCase() + text.slice(1);

function alternative(table, row) {
  // The first column is the card's own scenario, so a failing row names its value there.
  if (!row.meetsCard) return `${row.label}: fails the card (${row.cells[0].value})`;
  const costs = costsAgainst(table, row.optionId).map(({ columnId }) => {
    const { scenario } = table.columns.find(column => column.id === columnId);
    return `${lowerFirst(scenario)}: ${row.cells.find(cell => cell.columnId === columnId).value}`;
  });
  return `${row.label}: meets the card; costs ${costs.join('; ')}`;
}

/** The record as the game drafts it for `optionId`: everything but the revisit conditions and the reason. */
export function draftRecord(exercise, table, optionId) {
  return {
    optionId,
    scenario: exercise.card.statement,
    decision: exercise.options.find(option => option.id === optionId).decision,
    costs: costsAgainst(table, optionId).map(cost => cost.text),
    alternatives: table.rows.filter(row => row.optionId !== optionId).map(row => alternative(table, row)),
    revisitIf: [],
    sentence: '',
  };
}

/** The conditions the student may revisit the decision under: those the chosen design does not survive. */
export function revisitChoices(exercise, optionId) {
  return exercise.revisit.filter(entry => !entry.survives(optionId)).map(({ id, label }) => ({ id, label }));
}

/** What the record still needs, in the words the form shows. Empty when complete. */
export function recordProblems(record) {
  const problems = [];
  if (!record.revisitIf.length) problems.push('Choose at least one condition for revisiting this decision.');
  if (!record.sentence.trim()) problems.push('Write your reason in your own words.');
  if (record.sentence.length > REASON_LIMIT) problems.push('Keep your reason under 2,000 characters.');
  return problems;
}

const revisitText = (record, exercise) =>
  record.revisitIf.map(id => exercise.revisit.find(entry => entry.id === id)?.label ?? id).join('; ');

/** The record's lines as the student reads them, each with an id they can name. */
export function recordLines(record, exercise = deadAir) {
  return [
    { id: 'scenario', label: 'Scenario', text: record.scenario },
    { id: 'decision', label: 'Decision', text: record.decision },
    { id: 'costs', label: 'Costs accepted', text: record.costs.join('; ') },
    { id: 'revisit', label: 'Revisit if', text: revisitText(record, exercise) },
    { id: 'reason', label: 'Reason', text: record.sentence },
  ];
}

/** The exercise's scenario card as Studio scenario fields, with the right stimulus and quality. */
function cardScenario(exercise) {
  const { card } = exercise;
  const text = id => [...card.given, ...card.parts].find(part => part.id === id).text;
  const right = question => question.choices.find(choice => choice.correct).label;
  return {
    title: exercise.objective,
    source: text('source'), stimulus: right(card.stimulus), environment: text('environment'),
    artifact: text('artifact'), response: text('response'), measure: text('measure'),
    quality: right(card.quality),
  };
}

function upsert(records = [], entry) {
  const prior = records.find(record => record.id === entry.id);
  return [{ ...prior, ...entry }, ...records.filter(record => record.id !== entry.id)];
}

/**
 * A copy of `design` whose Architecture review holds the crew's brief, the scenario card and the decision,
 * with the fields studio.mjs writes for the legacy missions. `quotes` are the pinned crew quotes, `notes` the
 * student's interview notes, `measurements` the instrument's sentences.
 */
export function withReview(design, { exercise = deadAir, record, quotes = [], notes = '', measurements = [] }) {
  const reviewed = structuredClone(design);
  const review = reviewed.review ??= {};
  const requirement = {
    id: `${exercise.id}-brief`, title: exercise.objective,
    markdown: [...quotes, notes].filter(text => text.trim()).join('\n\n'),
  };
  const scenario = { id: exercise.id, ...cardScenario(exercise), requirement: requirement.id, metric: 'manual' };
  const consequences = [...record.costs, `Revisit if: ${revisitText(record, exercise)}`, record.sentence];
  review.requirements = upsert(review.requirements, requirement);
  review.scenarios = upsert(review.scenarios, scenario);
  review.decisions = upsert(review.decisions, {
    id: `${exercise.id}-decision`, driver: scenario.id,
    choice: record.decision,
    alternatives: record.alternatives.join('\n'),
    consequences: consequences.join('\n'),
    evidence: [...quotes, ...measurements].join('\n'),
    owner: 'Stargazer engineering',
  });
  return reviewed;
}
