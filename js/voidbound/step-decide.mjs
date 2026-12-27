/**
 * Decide: the student's plan from Design shown again, the quality impact table
 * for their design, and the decision record. The game fills the driver, the
 * decision, the mechanism and the alternative; the student writes the cost,
 * chooses the run that could have proved the decision wrong and the condition
 * that would reverse it. A cost with `askForNumber` that cites no number from
 * the student's row is questioned once. A record is saved only once it has no problems; until then
 * the form is kept as a draft. Completing it appends the student's row to the
 * quality sheet, brings the trade-off card and writes the decision into the
 * design's Architecture review.
 *
 * Which fields the record asks for is the exercise's: `record.cost`, `record.evidence` and `record.revisitLegend`
 * each ask their field when present, and `record.fields` adds text fields (decision-record.mjs). A second table
 * comes from `content.tables` (quality-table.mjs extraTables). With `record.comparison` students first write
 * from their own measured results, then compare, revise and save. This reveal is local to the form.
 *
 * A table column with `predict` is predicted first: one question per such column, before the table, and the
 * student's cell in it stays hidden until predicted (quality-table.mjs). The record form waits for every
 * prediction. A prediction is kept as first made (`products.decide.predictions[columnId]`); its feedback is the
 * column's `predict.feedback[choiceId]` when the exercise words it, otherwise the cell as the table now shows it.
 * An exercise may ask one question about its table (`table.question`) under it; the record waits for a right answer
 * (`products.decide.tableAnswer`).
 *
 * ctx services used: entry, scenario, change(mutate(products, voyage)), handbook, applyDesign?(model).
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { extraTables, measuredResults, qualityTable, sheetEntriesFor } from './quality-table.mjs';
import { appendEntries } from './quality-sheet.mjs';
import { tableElement } from './quality-table-view.mjs';
import { citesOwnNumber, draftRecord, pinnedQuotes, revisitChoices, recordProblems, runChoices, withReview } from './decision-record.mjs';

let formCount = 0;

function listOf(items) {
  const list = element('ul');
  list.append(...items.map(item => element('li', item)));
  return list;
}

/**
 * One question per predicted column, each saved once as `products.decide.predictions[columnId]`. The feedback names
 * the student's cell from `revealed`, the table with every prediction made.
 */
function predictionQuestions(ctx, entry, optionId, revealed) {
  const saved = () => ctx.getState().products.decide.predictions ?? {};
  const yours = revealed.rows.find(row => row.isYours);
  return entry.content.table.columns.flatMap((column, index) => {
    if (!column.predict) return [];
    const right = column.predict.correct(optionId);
    const cell = yours.cells[index];
    const choices = column.predict.choices.map(choice => ({
      ...choice, correct: choice.id === right,
      feedback: column.predict.feedback?.[choice.id]
        ?? (choice.id === right ? 'Right. Your design’s cell shows ' + cell.value + '.' : 'Your design’s cell shows ' + cell.value + '. Compare it with your prediction in the table below.'),
    }));
    const question = choiceQuestion({
      name: 'predict-' + column.id, prompt: 'Predict this cell before the table shows it. ' + column.quality + ': ' + column.scenario,
      choices, answer: saved()[column.id] ?? null,
      onAnswer: answer => {
        // The first prediction stands: the table has shown the cell since.
        if (saved()[column.id]) return;
        question.element.disabled = true;
        ctx.change(products => { products.decide.predictions = { ...products.decide.predictions, [column.id]: { choice: answer.choice, correct: answer.correct } }; });
      },
    });
    question.element.disabled = Boolean(saved()[column.id]);
    return [question.element];
  });
}

export function renderDecide(container, ctx) {
  const { exercise, entry } = ctx;
  const state = () => ctx.getState();
  const optionId = state().products.design.optionId;
  const buildTable = () => qualityTable(entry, optionId, state().products);
  let table = buildTable();
  const predicted = table.columns.filter(column => column.predicted).map(column => column.id);
  const revealed = predicted.length
    ? qualityTable(entry, optionId, {
      ...state().products, decide: { ...state().products.decide, predictions: Object.fromEntries(predicted.map(id => [id, { choice: null }])) },
    })
    : table;
  const predictions = predictionQuestions(ctx, entry, optionId, revealed);
  let shownPredictions = JSON.stringify(state().products.decide.predictions ?? {});
  const draft = draftRecord(exercise, revealed, optionId);
  const saved = () => state().products.decide;
  const words = exercise.record;
  const comparison = words.comparison;
  let awaitingComparison = Boolean(comparison && saved().record?.optionId !== optionId);
  const visibleTable = () => awaitingComparison ? tableElement(measuredResults(table), comparison.caption) : tableElement(table);
  let tableNode = visibleTable();
  function refreshTable() {
    const next = visibleTable();
    tableNode.replaceWith(next);
    tableNode = next;
  }

  // The plan the student committed before the run, and the first one when they revised it.
  const plans = state().products.design.plans ?? [];
  const planned = element('div', '', 'decide-plan');
  if (plans.length) {
    planned.append(element('p', 'Your plan in Design: ' + exercise.design.plan.sentence(plans.at(-1))));
    if (plans.length > 1) planned.append(element('p', 'Your first plan, kept on record: ' + exercise.design.plan.sentence(plans[0])));
  }

  // The record form
  const id = 'decision-record-' + ++formCount;
  const form = element('form', '', 'decision-record');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', id + '-title');
  const title = element('h4', words.title);
  title.id = id + '-title';
  const fixed = element('dl', '', 'decision-record-lines');
  const lines = [['Driver', element('p', draft.scenario)], ['Decision', element('p', draft.decision)],
    ['Mechanism', element('p', draft.mechanism)], ['Alternative considered', listOf(draft.alternatives)]];
  for (const [label, value] of lines) {
    const definition = element('dd');
    definition.append(value);
    fixed.append(element('dt', label), definition);
  }
  const starting = saved().draft?.optionId === optionId ? saved().draft : saved().record?.optionId === optionId ? saved().record : null;

  // A labelled text field: the cost, or one of the exercise's own `record.fields`.
  function textField(fieldId, { label, placeholder }, value) {
    const caption = element('label', label);
    caption.htmlFor = id + '-' + fieldId;
    const area = element('textarea');
    area.id = id + '-' + fieldId;
    area.rows = 3;
    area.maxLength = 2000;
    area.placeholder = placeholder;
    area.value = value ?? '';
    return { caption, area };
  }

  const cost = words.cost ? textField('cost', words.cost, starting?.cost) : null;
  let askedForNumber = Boolean(starting?.costAsked);
  const fields = (words.fields ?? []).map(field => ({ field, ...textField('field-' + field.id, field, starting?.fields?.[field.id]) }));

  const runs = runChoices(exercise, state().products, optionId);
  const evidenceRun = () => {
    const chosen = runs.find(run => run.id === saved().evidenceRun?.choice);
    return chosen ? { id: chosen.id, label: chosen.label, correct: chosen.correct } : null;
  };
  const evidence = words.evidence ? choiceQuestion({
    name: id + '-evidence', prompt: words.evidence.prompt, choices: runs, answer: saved().evidenceRun,
    onAnswer: answer => ctx.change(products => { products.decide.evidenceRun = answer; }),
  }) : null;

  const revisit = element('fieldset', '', 'exercise-question');
  revisit.append(element('legend', words.revisitLegend ?? ''));
  const boxes = (words.revisitLegend ? revisitChoices(exercise, optionId) : []).map(choice => {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.name = id + '-revisit';
    box.value = choice.id;
    box.checked = Boolean(starting?.revisitIf.includes(choice.id));
    label.append(box, element('span', choice.label));
    revisit.append(label);
    return box;
  });

  // The alert region stays mounted, so adding the list announces it.
  const problems = element('div', '', 'decision-record-problems');
  problems.id = id + '-problems';
  problems.setAttribute('role', 'alert');
  for (const area of [cost?.area, ...fields.map(item => item.area)].filter(Boolean)) area.setAttribute('aria-describedby', problems.id);
  const saveLabel = 'Save decision record';
  const submit = element('button', awaitingComparison ? comparison.label : saveLabel, 'action');
  submit.type = 'submit';
  const savedNote = element('p', '', 'exercise-feedback');
  savedNote.setAttribute('role', 'status');
  function showReference() {
    if (!comparison) return title.after(fixed);
    const heading = element('h4', comparison.title);
    heading.tabIndex = -1;
    const details = element('details');
    details.append(element('summary', comparison.details), fixed);
    title.after(heading, listOf(comparison.feedback), details);
    return heading;
  }
  form.append(title, ...(cost ? [cost.caption, cost.area] : []), ...fields.flatMap(item => [item.caption, item.area]),
    ...(evidence ? [evidence.element] : []), ...(words.revisitLegend ? [revisit] : []), problems, submit, savedNote);
  if (!awaitingComparison) showReference();

  const current = () => ({
    ...draft, cost: cost?.area.value ?? starting?.cost ?? '', evidenceRun: evidenceRun(), revisitIf: boxes.filter(box => box.checked).map(box => box.value),
    fields: Object.fromEntries(fields.map(({ field, area }) => [field.id, area.value])),
    costAsked: askedForNumber,
  });

  function keepDraft() {
    const record = current();
    ctx.change(products => { products.decide.draft = record; });
  }

  const markInvalid = (control, invalid) => invalid ? control.setAttribute('aria-invalid', 'true') : control.removeAttribute('aria-invalid');

  function showProblems(list) {
    problems.replaceChildren(...(list.length ? [listOf(list)] : []));
    const costProblem = list.filter(text => text === words.cost?.missing || text === words.cost?.askForNumber || /cost|number/.test(text)).join(' ');
    const evidenceProblem = list.find(text => text.includes('run')) ?? '';
    const revisitProblem = list.find(text => text.includes('reverse')) ?? '';
    const fieldProblems = fields.map(({ field, area }) => ({ area, text: list.filter(text => field.problems(area.value, state().products).includes(text)).join(' ') }));
    if (cost) {
      cost.area.setCustomValidity(costProblem);
      markInvalid(cost.area, costProblem);
    }
    for (const { area, text } of fieldProblems) {
      area.setCustomValidity(text);
      markInvalid(area, text);
    }
    boxes[0]?.setCustomValidity(revisitProblem);
    for (const box of boxes) markInvalid(box, revisitProblem);
    const firstRadio = evidence?.element.querySelector('input');
    if (firstRadio) markInvalid(firstRadio, evidenceProblem);
    if (costProblem && cost) return cost.area;
    const firstField = fieldProblems.find(item => item.text);
    if (firstField) return firstField.area;
    return evidenceProblem ? firstRadio : revisitProblem ? boxes[0] : null;
  }

  const problemsOf = record => recordProblems(record, exercise, state().products);

  function complete(record) {
    const { costAsked, ...kept } = record;
    const startingModel = () => state().products.design.model ?? entry.design.startingDesign();
    const model = withReview(startingModel(), {
      exercise, record: kept, quotes: pinnedQuotes(ctx.scenario, state().view.pins),
      measurements: exercise.stimuli.filter(stimulus => !stimulus.further).map(stimulus => {
        const design = startingModel();
        return entry.instrument.readout(entry.measuring.measure(design, { stimulusId: stimulus.id }), design).sentence;
      }),
    });
    ctx.change((products, voyage) => {
      products.decide.record = kept;
      products.decide.draft = null;
      products.design.model = model;
      voyage.sheet = appendEntries(voyage.sheet, sheetEntriesFor(table));
      products.decide.sheetWritten = true;
    });
    ctx.applyDesign?.(model);
    ctx.handbook.arrive(exercise.handbook.arrivals.decide);
    savedNote.textContent = 'Saved. Your row is on the quality sheet, and the decision is in the design’s Architecture review.';
  }

  form.addEventListener('input', () => {
    if (problems.childElementCount) showProblems(problemsOf(current()));
    keepDraft();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const record = current();
    const first = showProblems(problemsOf(record));
    if (first) {
      savedNote.textContent = '';
      first.focus();
      return;
    }
    // One question, once: a cost without a number from the table. Saving again keeps the student's words.
    if (words.cost?.askForNumber && !askedForNumber && !citesOwnNumber(record.cost, table)) {
      askedForNumber = true;
      keepDraft();
      showProblems([words.cost.askForNumber]);
      savedNote.textContent = '';
      cost.area.focus();
      return;
    }
    showProblems([]);
    if (awaitingComparison) {
      awaitingComparison = false;
      refreshTable();
      submit.textContent = saveLabel;
      showReference().focus();
      return;
    }
    complete(record);
  });

  const sheetButton = button('Open the quality sheet', () => ctx.openSheet?.());
  sheetButton.setAttribute('aria-haspopup', 'dialog');

  // While a predicted cell is pending, the record waits for it.
  const waiting = element('p', 'Predict the cells above first: the table then shows your row, and the record opens.', 'exercise-feedback');

  // The exercise's one question about the table, once the student's row shows; the record opens after a right answer.
  const tableQuestion = exercise.table.question ? choiceQuestion({
    name: id + '-table', prompt: exercise.table.question.prompt, choices: exercise.table.question.choices,
    answer: saved().tableAnswer ?? null,
    onAnswer: answer => ctx.change(products => { products.decide.tableAnswer = answer; }),
  }) : null;

  function update() {
    const now = JSON.stringify(state().products.decide.predictions ?? {});
    if (now !== shownPredictions) {
      shownPredictions = now;
      table = buildTable();
      refreshTable();
    }
    const pending = table.pending.length > 0;
    if (afterPredictionNotes) afterPredictionNotes.hidden = pending;
    if (tableQuestion) tableQuestion.element.hidden = pending;
    form.hidden = pending || Boolean(tableQuestion && saved().tableAnswer?.correct !== true);
    waiting.hidden = !pending;
    // One primary action at a time: saving the record, then the room's Continue.
    submit.classList.toggle('action', !(saved().sheetWritten && saved().record?.optionId === optionId));
    sheetButton.hidden = !saved().sheetWritten || saved().record?.optionId !== optionId;
  }

  const intro = element('p', exercise.words.decideIntro);
  // What the measured cells assume, right under the numbers they qualify.
  const notes = element('div', '', 'quality-table-notes');
  notes.append(element('p', 'What these numbers assume:'), listOf(exercise.table.notes ?? []));
  const afterPredictionNotes = exercise.table.afterPredictionNotes?.length ? listOf(exercise.table.afterPredictionNotes) : null;
  if (afterPredictionNotes) notes.append(afterPredictionNotes);
  // A second table, such as Last Light's schedule, under the first.
  const more = extraTables(entry, state().products).map(extra => tableElement(extra, extra.caption));
  container.append(planned, intro, ...predictions, tableNode, notes, ...more, waiting, ...(tableQuestion ? [tableQuestion.element] : []), form, sheetButton);
  update();
  return { update, dispose() {} };
}
