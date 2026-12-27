// The decision record: drafted from the quality impact table, completed by the student, checked for what it
// still needs, and written into the design's Architecture review as the Studio's own records.
//
// Record = { optionId, scenario, decision, mechanism, alternatives: string[], cost, evidenceRun, revisitIf: string[],
//           fields: { [fieldId]: string } }
// The student writes `cost` and chooses `evidenceRun` ({ id, label, correct }) and `revisitIf`, each when the
// exercise's `record` asks for it (`record.cost`, `record.evidence`, `record.revisitLegend`), and writes each of
// `record.fields` ([{ id, label, lineLabel?, placeholder, problems(value, products) → string[] }]); the rest is drafted.
// Every function takes the exercise's content; none knows a particular exercise.

const COST_LIMIT = 2000;

const lowerFirst = text => text[0].toLowerCase() + text.slice(1);

function alternative(table, row) {
  const costs = table.columns.map((column, index) => `${lowerFirst(column.scenario)}: ${row.cells[index].value}`);
  return `${row.label}: ${row.meetsCard ? 'meets' : 'does not meet'} the card; ${costs.join('; ')}`;
}

/**
 * The record as the game drafts it for `optionId`: the driver, the decision, the mechanism and the alternatives,
 * the other designs that meet the card, or, where only the student's does, every other design in the table.
 */
export function draftRecord(exercise, table, optionId) {
  const otherRows = table.rows.filter(row => row.optionId !== optionId);
  const passing = otherRows.filter(row => row.meetsCard);
  const others = passing.length ? passing : otherRows;
  return {
    optionId,
    scenario: exercise.card.statement,
    decision: table.rows.find(row => row.optionId === optionId)?.decision
      ?? exercise.options.find(option => option.id === optionId).decision,
    mechanism: exercise.record.mechanism,
    alternatives: others.map(row => alternative(table, row)),
    cost: '',
    evidenceRun: null,
    revisitIf: [],
  };
}

/** The conditions the student may revisit the decision under: those the chosen design does not survive. */
export function revisitChoices(exercise, optionId) {
  return exercise.revisit.filter(entry => !entry.survives(optionId)).map(({ id, label }) => ({ id, label }));
}

/**
 * The runs the student actually made, as choices for the run that could have proved the decision wrong: Diagnose's
 * run of the design as found, then every stimulus of the card the instrument showed in Design. Only a run of the
 * chosen design could have proved it wrong, and not one whose stimulus every design passes (`stimulus.cannotFail`,
 * answered with `record.evidence.cannotFail`).
 */
export function runChoices(exercise, products, optionId) {
  const { evidence } = exercise.record;
  if (!evidence) return [];
  const { run } = exercise.diagnose;
  const runs = [...(products.diagnose.ranBroken ? [{ optionId: run.optionId, stimulusId: run.stimulusId }] : []), ...(products.design.runs ?? [])];
  const stimuli = new Map(exercise.stimuli.filter(stimulus => !stimulus.further).map(stimulus => [stimulus.id, stimulus]));
  const seen = new Set();
  return runs.flatMap(({ optionId: ran, stimulusId }) => {
    const id = ran + ':' + stimulusId;
    if (seen.has(id) || !stimuli.has(stimulusId)) return [];
    seen.add(id);
    const mine = ran === optionId;
    const stimulus = stimuli.get(stimulusId);
    const design = exercise.options.find(option => option.id === ran).label;
    const label = stimulus.label + ' on ' + design + (mine ? ', your design' : '');
    if (mine && stimulus.cannotFail) return [{ id, label, correct: false, feedback: evidence.cannotFail }];
    return [{ id, label, correct: mine, feedback: mine ? evidence.right : evidence.wrong(design) }];
  });
}

/** Whether `text` cites a number shown in the student's own row of the table. */
export function citesOwnNumber(text, table) {
  const row = table.rows.find(item => item.isYours);
  const own = new Set(row.cells.flatMap(cell => String(cell.value ?? '').match(/\d+(?:\.\d+)?/g) ?? []));
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).some(number => own.has(number));
}

/** What the record still needs, in the words the form shows, for the fields `exercise` asks for. Empty when complete. */
export function recordProblems(record, exercise, products) {
  const asks = exercise.record;
  const problems = [];
  if (asks.cost && !record.cost.trim()) problems.push(asks.cost.missing ?? 'Write the cost you accept.');
  if (asks.cost && record.cost.length > COST_LIMIT) problems.push('Keep the cost under 2,000 characters.');
  for (const field of asks.fields ?? []) problems.push(...field.problems(record.fields?.[field.id] ?? '', products));
  if (asks.evidence && !record.evidenceRun) problems.push('Choose the run that could have proved this decision wrong.');
  else if (asks.evidence && !record.evidenceRun.correct) problems.push('Choose a run of your own design: only that run could have proved this decision wrong.');
  if (asks.revisitLegend && !record.revisitIf.length) problems.push('Choose at least one condition that would reverse this decision.');
  return problems;
}

const revisitText = (record, exercise) =>
  record.revisitIf.map(id => exercise.revisit.find(entry => entry.id === id)?.label ?? id).join('; ');

/** The record's lines as the student reads them, each with an id they can name. */
export function recordLines(record, exercise) {
  const fieldLines = (exercise.record.fields ?? []).map(field => ({
    id: field.id, label: field.lineLabel ?? field.label, text: record.fields?.[field.id] ?? '',
  }));
  return [
    { id: 'scenario', label: 'Driver', text: record.scenario },
    { id: 'decision', label: 'Decision', text: record.decision },
    { id: 'mechanism', label: 'Mechanism', text: record.mechanism },
    { id: 'alternatives', label: 'Alternative considered', text: record.alternatives.join('; ') },
    ...(exercise.record.cost ? [{ id: 'costs', label: exercise.record.cost.lineLabel ?? 'Cost accepted', text: record.cost }] : []),
    ...(exercise.record.evidence ? [{ id: 'evidence', label: 'The run that could have proved it wrong', text: record.evidenceRun?.label ?? '' }] : []),
    ...(exercise.record.revisitLegend ? [{ id: 'revisit', label: exercise.record.revisitLegend, text: revisitText(record, exercise) }] : []),
    ...fieldLines,
  ];
}

/**
 * The exercise's scenario card as Studio scenario fields: each part's text, or the crew's model answer where the
 * student writes the part, and the right stimulus and quality where the card asks for them as choices.
 */
function cardScenario(exercise) {
  const { card } = exercise;
  const text = id => {
    const part = [...card.given, ...(card.parts ?? [])].find(item => item.id === id);
    return part?.text ?? part?.model ?? '';
  };
  const right = (question, id) => question?.choices.find(choice => choice.correct).label ?? text(id);
  return {
    title: exercise.objective,
    source: text('source'), stimulus: right(card.stimulus, 'stimulus'), environment: text('environment'),
    artifact: text('artifact'), response: text('response'), measure: text('measure'),
    quality: right(card.quality, 'quality'),
  };
}

function upsert(records = [], entry) {
  const prior = records.find(record => record.id === entry.id);
  return [{ ...prior, ...entry }, ...records.filter(record => record.id !== entry.id)];
}

/** The crew's words the student pinned, as `Name — evidence`, in the scenario's order: the review's quotes. */
export function pinnedQuotes(scenario, pins) {
  const quotes = [];
  for (const person of scenario?.stakeholders ?? []) {
    for (const turn of person.turns) if (pins?.has(turn.id) && turn.evidence) quotes.push(person.name + ' — ' + turn.evidence);
  }
  return quotes;
}

/**
 * A copy of `design` whose Architecture review holds the crew's brief, the scenario card and the decision,
 * in the Studio's own review fields. `quotes` are the pinned crew quotes, `notes` the
 * student's interview notes, `measurements` the instrument's sentences.
 */
export function withReview(design, { exercise, record, quotes = [], notes = '', measurements = [] }) {
  const reviewed = structuredClone(design);
  const review = reviewed.review ??= {};
  const requirement = {
    id: `${exercise.id}-brief`, title: exercise.objective,
    // The crew's words the student pinned; without any, the card itself, so the Studio's brief is never empty.
    markdown: [...quotes, notes].filter(text => text.trim()).join('\n\n') || exercise.card.statement,
  };
  const scenario = { id: exercise.id, ...cardScenario(exercise), requirement: requirement.id, metric: 'manual' };
  const written = (exercise.record.fields ?? []).map(field => record.fields?.[field.id]).filter(Boolean);
  const consequences = [record.mechanism, record.cost, ...written, `Revisit if: ${revisitText(record, exercise)}`].filter(Boolean);
  review.requirements = upsert(review.requirements, requirement);
  review.scenarios = upsert(review.scenarios, scenario);
  review.decisions = upsert(review.decisions, {
    id: `${exercise.id}-decision`, driver: scenario.id,
    choice: record.decision,
    alternatives: record.alternatives.join('\n'),
    consequences: consequences.join('\n'),
    evidence: [...quotes, ...measurements, ...(record.evidenceRun ? [record.evidenceRun.label] : [])].join('\n'),
    owner: 'Stargazer engineering',
  });
  return reviewed;
}
