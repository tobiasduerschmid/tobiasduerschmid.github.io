/**
 * A New Instrument Before Dawn's own step views, mounted by the shared steps through `entry.views`:
 *
 * - `card(container, ctx)`: the scenario card of mode 'choose-stimulus-and-measure', under Listen's intro and Crew
 *   interviews button. Filled once the student pins a quote; the student chooses the stimulus, the response measure
 *   and the quality. Unlike Dead Air's card it no longer says who knows each answer: that help has faded.
 * - `plan(container, ctx)`: the plan of kind 'predict-cells', before anything in Design reacts: the design the
 *   student will build and two cells of the quality impact table predicted. Commits with `ctx.commitPlan(plan)` and
 *   saves the two cells as `products.decide.predictions`, which Decide shows beside the table.
 *
 * Both read the exercise's words from `ctx.exercise` and save through `ctx.change`, as the shared steps do.
 */
// The game's console reaches for the page when it loads, so the views load it only where there is a page; in Node
// (the tests, which read every exercise module) the views are named but never called.
const page = typeof document !== 'undefined';
const { element } = page ? await import('../console.mjs') : {};
const { choiceQuestion } = page ? await import('../choice-question.mjs') : {};

let formCount = 0;

function quotesById(scenario) {
  const quotes = new Map();
  for (const person of scenario.stakeholders) {
    for (const turn of person.turns) if (turn.evidence) quotes.set(turn.id, { name: person.name, text: turn.evidence });
  }
  return quotes;
}

/** The scenario card: given parts, the crew's parts once a quote is pinned, and the three questions in order. */
export function renderCard(container, ctx) {
  const { card } = ctx.exercise;
  const quotes = quotesById(ctx.scenario);
  const answers = () => ctx.getState().products.card;
  const filledBy = pins => card.parts.filter(part => pins.has(part.quotes)).length >= card.quotesNeeded;
  const save = part => answer => ctx.change(products => { products.card[part] = answer; });

  const title = element('h4', 'Scenario card');
  const term = element('p', 'This card is a ');
  term.append(ctx.handbook.termButton('scenario', 'quality attribute scenario'), '. A test can fail it.');
  const list = element('dl', '', 'scenario-card');
  const question = name => choiceQuestion({
    name: 'card-' + name, prompt: card[name].prompt, choices: card[name].choices, answer: answers()[name], onAnswer: save(name),
  });
  const stimulus = question('stimulus');
  const measure = question('measure');
  const quality = question('quality');
  // The words the measure's choices use, above its choices.
  measure.element.querySelector('legend').after(element('p', card.measure.intro, 'card-intro'));

  const row = (label, ...content) => {
    const value = element('dd');
    value.append(...content);
    return [element('dt', label), value];
  };
  const quoteBlock = pinId => {
    const { name, text } = quotes.get(pinId);
    const quote = element('blockquote');
    quote.append(element('p', '“' + text + '”'), element('cite', name));
    return quote;
  };
  const chooseBelow = { stimulus: 'Choose the stimulus below.', measure: 'Choose the response measure below.' };
  const partText = part => {
    if (!part.chosenBy) return part.text;
    const chosen = card[part.chosenBy].choices.find(item => item.id === answers()[part.chosenBy]?.choice && item.correct);
    return chosen ? chosen.label : chooseBelow[part.chosenBy];
  };
  const filled = (part, pins) => {
    if (!filledBy(pins)) {
      const lines = [element('p', 'To fill this part, ' + part.ask + '.', 'card-empty')];
      if (pins.size) lines.unshift(element('p', part.smell, 'card-smell'));
      return lines;
    }
    if (pins.has(part.quotes)) return [element('p', partText(part)), quoteBlock(part.quotes)];
    return [element('p', partText(part)), element('p', 'No crew quote backs this part yet. To find one, ' + part.ask + '.', 'card-empty')];
  };

  function update() {
    const { pins } = ctx.getState().view;
    const [source, environment] = card.given;
    const parts = Object.fromEntries(card.parts.map(part => [part.id, part]));
    const chosenQuality = card.quality.choices.find(item => item.id === answers().quality?.choice && item.correct);
    const qualityRow = chosenQuality ? [element('p', chosenQuality.label)]
      : [element('p', 'To fill this part, choose the quality below once the stimulus and the measure are named.', 'card-empty'),
        ...(filledBy(pins) && answers().measure?.correct === true ? [element('p', card.quality.smell, 'card-smell')] : [])];
    list.replaceChildren(
      ...row(source.label, element('p', source.text)),
      ...row(parts.stimulus.label, ...filled(parts.stimulus, pins)),
      ...row(environment.label, element('p', environment.text)),
      ...row(parts.artifact.label, ...filled(parts.artifact, pins)),
      ...row(parts.response.label, ...filled(parts.response, pins)),
      ...row(parts.measure.label, ...filled(parts.measure, pins)),
      ...row('Quality', ...qualityRow),
    );
    // The questions finish a card whose parts are there, so they wait for the first quote, then each other.
    stimulus.element.hidden = !filledBy(pins);
    measure.element.hidden = stimulus.element.hidden || answers().stimulus?.correct !== true;
    quality.element.hidden = measure.element.hidden || answers().measure?.correct !== true;
  }

  // What Continue reports while the card is unfinished: who to ask for a first quote, or the open question.
  function missing() {
    const { pins } = ctx.getState().view;
    if (!filledBy(pins)) {
      const empty = card.parts.find(part => !pins.has(part.quotes));
      const focus = [...list.querySelectorAll('dt')].find(item => item.textContent === empty.label).nextElementSibling.querySelector('.card-empty');
      focus.tabIndex = -1;
      return { text: 'The card needs a crew quote: ' + empty.ask + '.', focus };
    }
    const [open, text] = answers().stimulus?.correct !== true ? [stimulus, 'Choose the stimulus the design must absorb.']
      : answers().measure?.correct !== true ? [measure, 'Choose the response measure a count or a run can check.']
        : [quality, 'Name the quality this card is about.'];
    return { text, focus: open.element.querySelector('input') };
  }

  ctx.handbook.introduce(['scenario']);
  update();
  container.append(title, term, list, stimulus.element, measure.element, quality.element);
  return { update, missing, dispose() {} };
}

/** The plan before the run: one radio group per blank, committed once every blank is chosen. */
export function renderPlan(container, ctx) {
  const plan = ctx.exercise.design.plan;
  const id = 'new-instrument-plan-' + ++formCount;
  const form = element('form', '', 'design-plan');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', id + '-ask');
  const groups = plan.blanks.map(blank => {
    const group = element('fieldset', '', 'exercise-question');
    group.append(element('legend', blank.legend));
    const inputs = blank.choices.map(item => {
      const label = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = id + '-' + blank.id;
      input.value = item.id;
      label.append(input, element('span', item.label));
      group.append(label);
      return input;
    });
    return { blank, group, inputs };
  });
  const ask = element('p', plan.ask);
  ask.id = id + '-ask';
  const submit = element('button', plan.commitLabel, 'action');
  submit.type = 'submit';
  const status = element('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  form.append(element('p', plan.intro), ask, ...groups.map(item => item.group), submit, status);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const chosen = Object.fromEntries(groups.map(({ blank, inputs }) => [blank.id, inputs.find(input => input.checked)?.value ?? null]));
    const open = groups.find(({ blank }) => !chosen[blank.id]);
    if (open) {
      status.textContent = plan.missing;
      open.inputs[0].focus();
      return;
    }
    status.textContent = plan.committed;
    ctx.commitPlan(chosen);
    // The predicted cells are Decide's predictions, judged against the design the plan names; Decide shows them
    // with the cells once the table opens, and keeps them as first made.
    const designId = chosen.style + '-heat';
    const predictions = Object.fromEntries(ctx.exercise.table.columns.filter(column => column.predict && chosen[column.id])
      .map(column => [column.id, { choice: chosen[column.id], correct: chosen[column.id] === column.predict.correct(designId) }]));
    ctx.change(products => { products.decide.predictions = { ...predictions, ...products.decide.predictions }; });
  });
  container.append(form);

  // A committed plan is shown again on return, so the student sees what they predicted.
  function update() {
    const latest = ctx.getState().products.design.plans?.at(-1);
    if (!latest) return;
    for (const { blank, inputs } of groups) for (const input of inputs) input.checked = input.value === latest[blank.id];
  }
  update();
  return {
    update,
    revise() {
      update();
      status.textContent = '';
      groups[0].inputs.find(input => input.checked)?.focus();
    },
    dispose() {},
  };
}
