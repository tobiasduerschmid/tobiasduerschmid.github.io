/**
 * Decide: the quality impact table for the student's design, the question
 * about what it gives up, and the decision record. A record is saved only
 * once it has no problems; until then the form is kept as a draft. Completing
 * it appends the student's row to the quality sheet, brings the trade-off card
 * and writes the decision into the design's Architecture review.
 *
 * ctx services used: change(mutate(products, voyage)), handbook, applyDesign?(model).
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { qualityTable, sheetEntriesFor } from './quality-table.mjs';
import { appendEntries } from './quality-sheet.mjs';
import { draftRecord, revisitChoices, recordProblems, withReview } from './decision-record.mjs';
import { startingDesign } from './exercises/dead-air-design.mjs';
import { measure } from './measure.mjs';
import { airReadout } from './air-instrument.mjs';
import { crewScenario } from './crew-dialogue.mjs';
import { listenScenario } from './exercises/dead-air.mjs';

let formCount = 0;

function tableElement(table) {
  const node = element('table', '', 'quality-table');
  node.append(element('caption', 'Quality impact of each design. Every cell names its evidence.'));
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
      value.append(element('span', cell.value), ' ', element('span', '(' + cell.evidence + ')', 'quality-evidence'));
      line.append(value);
    }
    body.append(line);
  }
  node.append(head, body);
  return node;
}

function listOf(items) {
  const list = element('ul');
  list.append(...items.map(item => element('li', item)));
  return list;
}

function pinnedQuotes(pins) {
  const quotes = [];
  for (const person of listenScenario(crewScenario(0)).stakeholders) {
    for (const turn of person.turns) if (pins.has(turn.id) && turn.evidence) quotes.push(person.name + ' — ' + turn.evidence);
  }
  return quotes;
}

export function renderDecide(container, ctx) {
  const { exercise } = ctx;
  const state = () => ctx.getState();
  const optionId = state().products.design.optionId;
  const table = qualityTable(exercise, optionId);
  const draft = draftRecord(exercise, table, optionId);
  const saved = () => state().products.decide;

  const question = exercise.tableQuestion(optionId);
  const tableAnswer = choiceQuestion({
    name: 'decide-table', prompt: question.prompt, choices: question.choices, answer: saved().tableAnswer,
    onAnswer: answer => ctx.change(products => { products.decide.tableAnswer = answer; }),
  });

  // The record form
  const id = 'decision-record-' + ++formCount;
  const form = element('form', '', 'decision-record');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', id + '-title');
  const title = element('h4', 'Decision record');
  title.id = id + '-title';
  const fixed = element('dl', '', 'decision-record-lines');
  const lines = [['Scenario', element('p', draft.scenario)], ['Decision', element('p', draft.decision)],
    ['Costs accepted', listOf(draft.costs)], ['Alternatives considered', listOf(draft.alternatives)]];
  for (const [label, value] of lines) {
    const definition = element('dd');
    definition.append(value);
    fixed.append(element('dt', label), definition);
  }
  const starting = saved().record?.optionId === optionId ? saved().record : saved().draft?.optionId === optionId ? saved().draft : null;

  const revisit = element('fieldset', '', 'exercise-question');
  revisit.append(element('legend', 'Revisit this decision if'));
  const boxes = revisitChoices(exercise, optionId).map(choice => {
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

  const { sentence } = exercise.record;
  const reasonLabel = element('label', sentence.label);
  reasonLabel.htmlFor = id + '-reason';
  const help = element('div', '', 'decision-record-help');
  help.id = id + '-help';
  help.append(element('p', 'You can start from one of these:'), listOf(sentence.starters));
  const reason = element('textarea');
  reason.id = id + '-reason';
  reason.rows = 5;
  reason.maxLength = 2000;
  reason.placeholder = sentence.placeholder;
  reason.value = starting?.sentence ?? '';
  // The alert region stays mounted, so adding the list announces it.
  const problems = element('div', '', 'decision-record-problems');
  problems.id = id + '-problems';
  problems.setAttribute('role', 'alert');
  reason.setAttribute('aria-describedby', help.id + ' ' + problems.id);
  const submit = element('button', 'Save decision record', 'action');
  submit.type = 'submit';
  const savedNote = element('p', '', 'exercise-feedback');
  savedNote.setAttribute('role', 'status');
  form.append(title, fixed, revisit, reasonLabel, help, reason, problems, submit, savedNote);

  const current = () => ({ ...draft, revisitIf: boxes.filter(box => box.checked).map(box => box.value), sentence: reason.value });

  function keepDraft() {
    const record = current();
    ctx.change(products => { products.decide.draft = record; });
  }

  function showProblems(list) {
    problems.replaceChildren(...(list.length ? [listOf(list)] : []));
    const revisitProblem = list.find(text => text.includes('revisiting')) ?? '';
    const reasonProblem = list.filter(text => text.includes('reason')).join(' ');
    boxes[0]?.setCustomValidity(revisitProblem);
    reason.setCustomValidity(reasonProblem);
    const markInvalid = (control, invalid) => invalid ? control.setAttribute('aria-invalid', 'true') : control.removeAttribute('aria-invalid');
    for (const box of boxes) markInvalid(box, revisitProblem);
    markInvalid(reason, reasonProblem);
    return revisitProblem ? boxes[0] : reasonProblem ? reason : null;
  }

  function complete(record) {
    const model = withReview(state().products.design.model ?? startingDesign(), {
      exercise, record, quotes: pinnedQuotes(state().view.pins),
      measurements: ['rail-a', 'rail-b'].map(stimulusId => {
        const design = state().products.design.model ?? startingDesign();
        return airReadout(measure(design, { stimulusId, readiness: state().products.design.readiness }), design).sentence;
      }),
    });
    ctx.change((products, voyage) => {
      products.decide.record = record;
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
    if (problems.childElementCount) showProblems(recordProblems(current()));
    keepDraft();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const record = current();
    const first = showProblems(recordProblems(record));
    if (first) {
      savedNote.textContent = '';
      first.focus();
      return;
    }
    complete(record);
  });

  const sheetButton = button('Open the quality sheet', () => ctx.openSheet?.());
  sheetButton.setAttribute('aria-haspopup', 'dialog');

  function update() {
    form.hidden = saved().tableAnswer?.correct !== true;
    // One primary action at a time: saving the record, then the room's Continue.
    submit.classList.toggle('action', !(saved().sheetWritten && saved().record?.optionId === optionId));
    sheetButton.hidden = !saved().sheetWritten || saved().record?.optionId !== optionId;
  }

  const intro = element('p', 'Your design and the others, measured against the card. Read your own row, then record your decision.');
  container.append(intro, tableElement(table), tableAnswer.element, form, sheetButton);
  update();
  return { update, dispose() {} };
}
