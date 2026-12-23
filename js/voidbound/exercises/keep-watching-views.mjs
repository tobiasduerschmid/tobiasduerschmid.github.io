/**
 * The two parts of Keep Watching the Star the shared steps do not build (the contract's `entry.views`):
 *
 * - `cardView(container, ctx)`: Listen's two scenario cards, mode 'type-and-compare'. The student pins a quote,
 *   chooses the stimulus, writes the timeliness card's response measure, compares it with a model answer item by
 *   item and puts the model answer on the card, then names the quality; Sophia's completeness card is given in
 *   full. Saves `products.card.stimulus`, `.measure` (`{ choice: 'compared', correct: true, tries }` once the model
 *   answer is on the card), `.written` (`{ measure, marks }`, the student's own words) and `.quality`.
 * - `planView(container, ctx)`: Design's plan, kind 'mark-connections'. For each consumer the student marks whether
 *   the sender waits, how many readings the connection holds and what happens when it is full, commits it with
 *   `ctx.commitPlan(plan)`, and afterwards reads one sentence per connection comparing the plan with the design.
 *
 * Every word comes from content (keep-watching.mjs). This module touches `document` only when a view is mounted,
 * and imports no page module, so the entry still loads in Node.
 */

let count = 0;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function actionButton(label, onClick, className) {
  const node = el('button', label, className);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

const answerFor = (previous, choice) => ({ choice: choice.id, correct: choice.correct === true, tries: (previous?.tries ?? 0) + 1 });

/** A radio question with feedback for the chosen answer, in the shared steps' classes. */
function question(name, { prompt, choices }, answer, onAnswer) {
  const set = el('fieldset', '', 'exercise-question');
  set.dataset.question = name;
  set.append(el('legend', prompt));
  const feedback = el('p', '', 'exercise-feedback');
  feedback.setAttribute('role', 'status');
  let current = answer;
  const explain = () => {
    const chosen = choices.find(item => item.id === current?.choice);
    feedback.textContent = chosen?.feedback ?? '';
    if (chosen) feedback.dataset.correct = String(chosen.correct === true);
  };
  for (const item of choices) {
    const label = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.value = item.id;
    input.checked = current?.choice === item.id;
    input.addEventListener('change', () => {
      current = answerFor(current, item);
      explain();
      onAnswer(current);
    });
    label.append(input, el('span', item.label));
    set.append(label);
  }
  set.append(feedback);
  explain();
  return set;
}

function row(list, label, ...content) {
  const value = el('dd');
  value.append(...content);
  list.append(el('dt', label), value);
}

// ---------------------------------------------------------------- Listen: two scenario cards

export function cardView(container, ctx) {
  const { card } = ctx.exercise;
  const { measure: words, screen } = card;
  const id = 'kw-card-' + ++count;
  const products = () => ctx.getState().products.card;
  const pins = () => ctx.getState().view.pins;
  const heard = turn => Boolean(ctx.getState().view.heard?.has(turn));
  const right = answer => answer?.correct === true;
  const quotes = new Map(ctx.scenario.stakeholders.flatMap(person => person.turns.filter(turn => turn.evidence)
    .map(turn => [turn.id, { name: person.name, text: turn.evidence }])));
  const parts = Object.fromEntries(card.parts.map(part => [part.id, part]));
  const filled = () => card.parts.filter(part => pins().has(part.quotes)).length >= card.quotesNeeded;

  const title = el('h4', card.title);
  const term = el('p', screen.termBefore);
  term.append(ctx.handbook.termButton('scenario', screen.termText), screen.termAfter);
  ctx.handbook.introduce(['scenario']);
  const firstTitle = el('h5');
  const first = el('dl', '', 'scenario-card');
  first.setAttribute('aria-labelledby', id + '-first');
  firstTitle.id = id + '-first';

  const save = key => answer => ctx.change(all => { all.card[key] = answer; });
  const stimulus = question(id + '-stimulus', card.stimulus, products().stimulus, save('stimulus'));
  const stimulusWho = el('p', card.stimulus.whoKnows, 'card-empty');
  stimulus.querySelector('legend').after(stimulusWho);

  // The measure the student writes, then compares item by item with the model answer.
  const form = el('div', '', 'kw-measure');
  const prompt = el('p', words.prompt);
  const measureWho = el('p', words.whoKnows, 'card-empty');
  const label = el('label', words.label);
  label.htmlFor = id + '-measure';
  const area = el('textarea');
  area.id = id + '-measure';
  area.rows = 3;
  area.maxLength = 600;
  area.placeholder = words.hint;
  area.value = products().written?.measure ?? '';
  const status = el('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  status.id = id + '-measure-status';
  area.setAttribute('aria-describedby', status.id);
  const compare = actionButton(words.compareLabel, () => {
    if (!area.value.trim()) {
      status.textContent = words.missing;
      area.focus();
      return;
    }
    status.textContent = '';
    comparing = true;
    update();
    comparison.querySelector('input')?.focus();
  }, 'action');
  const comparison = el('fieldset', '', 'exercise-question kw-compare');
  comparison.append(el('legend', words.checklistLegend));
  const model = el('p', '', 'card-statement');
  model.append(el('strong', words.modelLabel + ': '), words.modelAnswer);
  const boxes = words.checklist.map(item => {
    const line = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.value = item.id;
    box.checked = Boolean(products().written?.marks?.[item.id]);
    line.append(box, el('span', item.text));
    return { item, box, line };
  });
  const notes = el('ul', '', 'kw-compare-notes');
  const use = actionButton(words.useLabel, () => {
    const marks = Object.fromEntries(boxes.map(({ item, box }) => [item.id, box.checked]));
    const text = area.value.trim();
    // Feedback starts from the student's own marks: what they left open, and what they marked that their words lack.
    const lines = boxes.flatMap(({ item, box }) => (!box.checked ? [words.leftOut(item)]
      : !item.holds(text) ? [words.markedButMissing(item)] : []));
    notes.replaceChildren(...[...lines, words.kept].map(line => el('li', line)));
    ctx.change(all => {
      all.card.written = { ...all.card.written, measure: text, marks };
      all.card.measure = { choice: 'compared', correct: true, tries: (all.card.measure?.tries ?? 0) + 1 };
    });
  }, 'action');
  comparison.append(model, ...boxes.map(item => item.line), use, notes);
  form.append(prompt, measureWho, label, area, compare, status, comparison);

  const quality = question(id + '-quality', card.quality, products().quality, save('quality'));

  const secondTitle = el('h5', card.second.title);
  secondTitle.id = id + '-second';
  const second = el('dl', '', 'scenario-card');
  second.setAttribute('aria-labelledby', secondTitle.id);
  const secondNote = el('p', card.second.note, 'coach-aside');

  let comparing = Boolean(products().written?.measure);

  const quoteBlock = turnId => {
    const { name, text } = quotes.get(turnId);
    const block = el('blockquote');
    block.append(el('p', '“' + text + '”'), el('cite', name));
    return block;
  };
  // A part says how to fill it until a first quote is pinned; then its text, and its quote once pinned.
  const partContent = (part, text) => {
    if (!filled()) return [el('p', screen.fill(part.ask), 'card-empty')];
    if (pins().has(part.quotes)) return [el('p', text), quoteBlock(part.quotes)];
    return [el('p', text), el('p', screen.noQuote(part.ask), 'card-empty')];
  };

  function update() {
    const saved = products();
    const chosen = card.stimulus.choices.find(item => item.id === saved.stimulus?.choice && item.correct);
    const qualityChosen = card.quality.choices.find(item => item.id === saved.quality?.choice && item.correct);
    const [source, environment] = card.given;
    firstTitle.textContent = qualityChosen ? screen.firstTitleNamed(qualityChosen.label) : screen.firstTitle;
    first.replaceChildren();
    row(first, source.label, el('p', source.text));
    row(first, parts.stimulus.label, ...partContent(parts.stimulus, chosen ? chosen.label : screen.chooseStimulus));
    row(first, environment.label, el('p', environment.text));
    row(first, parts.artifact.label, ...partContent(parts.artifact, parts.artifact.text));
    row(first, parts.response.label, ...partContent(parts.response, parts.response.text));
    row(first, parts.measure.label, ...partContent(parts.measure, right(saved.measure) ? words.modelAnswer : screen.writeMeasure));
    row(first, 'Quality', el('p', qualityChosen ? qualityChosen.label : screen.nameQuality, qualityChosen ? '' : 'card-empty'));

    second.replaceChildren();
    row(second, parts.stimulus.label, el('p', chosen ? chosen.label : screen.sameStimulus));
    row(second, 'Artifact', el('p', parts.artifact.text));
    row(second, parts.response.label, el('p', parts.response.text));
    row(second, parts.measure.label, el('p', card.second.measure), ...(pins().has(card.second.quotes) ? [quoteBlock(card.second.quotes)] : []));
    row(second, 'Quality', el('p', card.second.quality));

    stimulus.hidden = !filled();
    stimulusWho.hidden = heard(card.stimulus.source);
    form.hidden = stimulus.hidden || !right(saved.stimulus);
    measureWho.hidden = heard(parts.measure.quotes);
    comparison.hidden = form.hidden || !comparing;
    use.classList.toggle('action', !right(saved.measure));
    quality.hidden = form.hidden || !right(saved.measure);
    for (const node of [secondTitle, second, secondNote]) node.hidden = !right(saved.measure);
  }

  function missing() {
    const saved = products();
    if (!filled()) {
      const part = card.parts.find(item => !pins().has(item.quotes));
      const focus = first.querySelector('.card-empty');
      focus.tabIndex = -1;
      return { text: screen.needQuote(part.ask), focus };
    }
    if (!right(saved.stimulus)) return { text: screen.stimulusMissing, focus: stimulus.querySelector('input') };
    if (!right(saved.measure)) return { text: screen.measureMissing, focus: comparing ? boxes[0].box : area };
    return { text: screen.qualityMissing, focus: quality.querySelector('input') };
  }

  area.addEventListener('input', () => ctx.change(all => { all.card.written = { ...all.card.written, measure: area.value }; }));
  container.append(title, term, firstTitle, first, stimulus, form, quality, secondTitle, second, secondNote);
  update();
  return { update, missing, dispose() {} };
}

// ---------------------------------------------------------------- Design: mark each connection

export function planView(container, ctx) {
  const { plan } = ctx.exercise.design;
  const id = 'kw-plan-' + ++count;
  const plans = () => ctx.getState().products.design.plans ?? [];

  const form = el('form', '', 'design-plan kw-plan');
  form.noValidate = true;
  const status = el('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  const groups = plan.connections.map(connection => {
    const set = el('fieldset', '', 'exercise-question kw-plan-connection');
    set.append(el('legend', connection.label));
    const radios = (field, key) => {
      const group = el('fieldset', '', 'kw-plan-field');
      group.append(el('legend', field.legend));
      const inputs = field.choices.map(item => {
        const line = el('label');
        const input = el('input');
        input.type = 'radio';
        input.name = `${id}-${connection.id}-${key}`;
        input.value = item.id;
        line.append(input, el('span', item.label));
        group.append(line);
        return input;
      });
      return { group, inputs, value: () => inputs.find(input => input.checked)?.value ?? null };
    };
    const waits = radios(plan.fields.waits, 'waits');
    const holdsLabel = el('label', plan.fields.holds.label, 'kw-plan-holds');
    const holds = el('input');
    holds.type = 'number';
    holds.min = '0';
    holds.step = '1';
    holds.inputMode = 'numeric';
    holds.id = `${id}-${connection.id}-holds`;
    holds.placeholder = plan.fields.holds.hint;
    holdsLabel.htmlFor = holds.id;
    const whenFull = radios(plan.fields.whenFull, 'full');
    set.append(waits.group, holdsLabel, holds, whenFull.group);
    form.append(set);
    return { connection, waits, holds, whenFull };
  });
  const submit = el('button', plan.commitLabel, 'action');
  submit.type = 'submit';
  form.prepend(el('p', plan.intro));
  form.append(submit, status);

  const read = () => Object.fromEntries(groups.map(({ connection, waits, holds, whenFull }) => [connection.id, {
    waits: waits.value(), holds: holds.value === '' ? null : Number(holds.value), whenFull: whenFull.value(),
  }]));
  function fill(marks) {
    for (const { connection, waits, holds, whenFull } of groups) {
      const mark = marks?.[connection.id] ?? {};
      for (const input of waits.inputs) input.checked = input.value === mark.waits;
      holds.value = mark.holds ?? '';
      for (const input of whenFull.inputs) input.checked = input.value === mark.whenFull;
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const marks = read();
    const values = Object.values(marks);
    if (values.some(mark => !mark.waits || !mark.whenFull || mark.holds === null)) {
      status.textContent = plan.missing;
      return;
    }
    if (values.some(mark => !Number.isInteger(mark.holds) || mark.holds < 0)) {
      status.textContent = plan.holdsProblem;
      return;
    }
    status.textContent = plan.committed;
    ctx.commitPlan(marks);
    update();
  });

  // Once committed, Design hides the form and shows the comparison under the plan; its Revise button fills the form.
  const check = el('section', '', 'kw-plan-check');
  check.setAttribute('aria-labelledby', id + '-check');
  const checkTitle = el('h5', plan.compareTitle);
  checkTitle.id = id + '-check';
  const lines = el('ul');
  check.append(checkTitle, lines);
  ctx.planResult.append(check);

  function update() {
    const committed = plans().length > 0;
    check.hidden = !committed;
    if (!committed) return;
    const model = ctx.getState().products.design.model;
    const built = model && ctx.entry.design.recognise(model).optionId ? ctx.entry.design.marksOf(model) : null;
    lines.replaceChildren(...plan.compare(plans().at(-1), built).map(text => el('li', text)));
  }

  container.append(form);
  return {
    update,
    revise(latest) {
      fill(latest);
      status.textContent = '';
      groups[0].waits.inputs.find(input => input.checked)?.focus();
    },
    dispose: () => check.remove(),
  };
}
