// Last Light's own views, mounted by the shared steps (contract items 24 and 25):
// - `mountRankedCards`, Listen's card of mode 'rank-and-write': the crew's four scenario cards in the Requirements
//   view, ranked with Move up and Move down, then the response measure of Sophia's card written and compared with a
//   checklist and the measure the card keeps. Saved as `products.card.ranking` ({ order, correct, tries }) and
//   `products.card.written` ({ text, compared, ticked }).
// - `mountBufferPlan`, Design's plan of kind 'predict-buffer': predictions about deadlines and lost positions, committed with
//   ctx.commitPlan before anything reacts, then the calculation and feedback on each prediction. Design hides the
//   plan's own area once it is committed, so the calculation is placed right after it and removed on dispose.
// Both touch `document` only through their container, so the entry stays loadable without a browser.

let count = 0;

function maker(container) {
  const document = container.ownerDocument;
  return (tag, text = '', className = '') => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
}

function pressable(make, label, onClick, className = '') {
  const control = make('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

/** The pinned quote of each turn, with who said it. */
function quotes(scenario) {
  return new Map(scenario.stakeholders.flatMap(person => person.turns.filter(turn => turn.evidence)
    .map(turn => [turn.id, { name: person.name, text: turn.evidence }])));
}

export function mountRankedCards(container, ctx) {
  const make = maker(container);
  const { card } = ctx.exercise;
  const id = 'ranked-cards-' + ++count;
  const saved = () => ctx.getState().products.card;
  const said = quotes(ctx.scenario);
  let order = saved().ranking?.order ?? card.cards.map(item => item.id);

  const title = make('h4', card.title);
  title.id = id + '-title';
  const given = make('p', card.given.map(part => part.label + ': ' + part.text).join('. ') + '.', 'card-quality');
  // Like every scenario card, the crew's cards wait for a first quote from the crew.
  const waiting = make('p', card.waiting, 'card-empty');
  waiting.tabIndex = -1;
  const pinnedEnough = () => Object.values(card.cards).some(item => ctx.getState().view.pins.has(item.quote));
  const prompt = make('p', card.rank.prompt);
  prompt.id = id + '-prompt';
  const list = make('ol', '', 'ranked-cards');
  list.setAttribute('aria-labelledby', id + '-prompt');
  const check = pressable(make, card.rank.check, checkRanking, 'action');
  const rankStatus = make('p', '', 'exercise-feedback');
  rankStatus.setAttribute('role', 'status');

  // Writing the measure of Sophia's card, shown once the ranking is right.
  const writing = make('div', '', 'card-written');
  const fieldLabel = make('label', card.write.label);
  fieldLabel.htmlFor = id + '-measure';
  const field = make('textarea');
  field.id = id + '-measure';
  field.rows = 3;
  field.maxLength = 600;
  field.placeholder = card.write.placeholder;
  field.value = saved().written?.text ?? '';
  const compare = pressable(make, card.write.compareLabel, compareMeasure);
  const writeStatus = make('p', '', 'exercise-feedback');
  writeStatus.setAttribute('role', 'status');
  const model = make('div', '', 'card-model');
  model.append(make('p', card.write.modelLabel + ': ' + card.write.modelAnswer));
  const checklist = make('fieldset', '', 'card-checklist');
  checklist.append(make('legend', card.write.checklistLegend));
  const boxes = card.write.checklist.map(item => {
    const label = make('label');
    const box = make('input');
    box.type = 'checkbox';
    box.value = item.id;
    box.checked = Boolean(saved().written?.ticked?.includes(item.id));
    box.addEventListener('change', saveWriting);
    label.append(box, make('span', item.text));
    checklist.append(label);
    return box;
  });
  model.append(checklist);
  writing.append(fieldLabel, field, compare, writeStatus, model);
  field.addEventListener('change', saveWriting);

  function saveWriting() {
    const compared = Boolean(saved().written?.compared);
    ctx.change(products => {
      products.card.written = { text: field.value, compared, ticked: boxes.filter(box => box.checked).map(box => box.value) };
    });
  }

  function compareMeasure() {
    if (!field.value.trim()) {
      writeStatus.textContent = card.write.missing;
      field.focus();
      return;
    }
    writeStatus.textContent = 'Compare your measure with the one the card keeps, and tick what yours has.';
    ctx.change(products => {
      products.card.written = { text: field.value, compared: true, ticked: boxes.filter(box => box.checked).map(box => box.value) };
    });
    boxes[0].focus();
  }

  function checkRanking() {
    const result = card.rankRule(order);
    rankStatus.textContent = result.feedback;
    ctx.change(products => {
      products.card.ranking = { order: [...order], correct: result.ok, tries: (products.card.ranking?.tries ?? 0) + 1 };
    });
  }

  function move(cardId, by, focusAfter) {
    const from = order.indexOf(cardId);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order = [...order];
    [order[from], order[to]] = [order[to], order[from]];
    rankStatus.textContent = card.cards.find(item => item.id === cardId).speaker + '’s card is now number ' + (to + 1) + ' of ' + order.length + '.';
    // A changed order is checked again.
    if (saved().ranking) ctx.change(products => { products.card.ranking = { ...products.card.ranking, order: [...order], correct: false }; });
    else render();
    list.querySelector(`[data-card="${cardId}"] [data-move="${focusAfter}"]`)?.focus();
  }

  function cardItem(item, index) {
    const node = make('li', '', 'ranked-card');
    node.dataset.card = item.id;
    const head = make('div', '', 'ranked-card-head');
    head.append(make('span', String(index + 1), 'ranked-card-rank'), make('strong', item.speaker));
    node.append(head, make('p', item.text));
    if (item.id === card.write.partId) {
      const measure = saved().written?.compared ? card.write.modelAnswer : 'Response measure: to write below, once the cards are ranked.';
      node.append(make('p', measure));
    }
    node.append(make('p', 'Quality: ' + item.quality, 'card-quality'));
    const quote = said.get(item.quote);
    if (quote && ctx.getState().view.pins.has(item.quote)) {
      const block = make('blockquote');
      block.append(make('p', '“' + quote.text + '”'), make('cite', quote.name));
      node.append(block);
    } else {
      node.append(make('p', 'No crew quote backs this card yet. To find one, ask ' + item.speaker + ' in the crew interviews.', 'card-empty'));
    }
    const moves = make('div', '', 'ranked-card-moves');
    const up = pressable(make, card.rank.moveUp, () => move(item.id, -1, 'up'));
    up.dataset.move = 'up';
    up.setAttribute('aria-label', card.rank.moveUp + ': ' + item.speaker + '’s card');
    up.disabled = index === 0;
    const down = pressable(make, card.rank.moveDown, () => move(item.id, 1, 'down'));
    down.dataset.move = 'down';
    down.setAttribute('aria-label', card.rank.moveDown + ': ' + item.speaker + '’s card');
    down.disabled = index === order.length - 1;
    moves.append(up, down);
    node.append(moves);
    return node;
  }

  function render() {
    const focused = container.ownerDocument.activeElement;
    const keep = list.contains(focused) ? [focused.closest('[data-card]')?.dataset.card, focused.dataset.move] : null;
    list.replaceChildren(...order.map((cardId, index) => cardItem(card.cards.find(item => item.id === cardId), index)));
    if (keep) list.querySelector(`[data-card="${keep[0]}"] [data-move="${keep[1]}"]`)?.focus();
    const ranking = saved().ranking;
    waiting.hidden = pinnedEnough();
    for (const part of [prompt, list, check, rankStatus]) part.hidden = !pinnedEnough();
    writing.hidden = ranking?.correct !== true;
    model.hidden = saved().written?.compared !== true;
    check.classList.toggle('action', ranking?.correct !== true);
  }

  container.append(title, given, waiting, prompt, list, check, rankStatus, writing);
  ctx.handbook.introduce(['scenario']);
  render();

  return {
    update: render,
    missing() {
      if (!pinnedEnough()) return { text: 'The cards need a crew quote first: ask the crew what they need, and pin a quote.', focus: waiting };
      if (saved().ranking?.correct !== true) return { text: 'Rank the four cards with the air cards first, then check the ranking.', focus: check };
      return { text: field.value.trim() ? 'Compare your measure with the checklist.' : card.write.missing, focus: field.value.trim() ? compare : field };
    },
    dispose() {},
  };
}

export function mountBufferPlan(container, ctx) {
  const make = maker(container);
  const { plan } = ctx.exercise.design;
  const id = 'buffer-plan-' + ++count;
  const plans = () => ctx.getState().products.design.plans ?? [];

  const form = make('form', '', 'design-plan buffer-plan');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', id + '-intro');
  const intro = make('p', plan.intro);
  intro.id = id + '-intro';
  const groups = plan.questions.map(question => {
    const group = make('fieldset', '', 'exercise-question');
    group.append(make('legend', question.legend));
    const inputs = question.choices.map(option => {
      const label = make('label');
      const input = make('input');
      input.type = 'radio';
      input.name = id + '-' + question.id;
      input.value = option.id;
      label.append(input, make('span', option.label));
      group.append(label);
      return input;
    });
    return { question, group, inputs };
  });
  const submit = make('button', plan.commitLabel, 'action');
  submit.type = 'submit';
  const status = make('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  form.append(intro, ...groups.map(item => item.group), submit, status);
  container.append(form);

  // What the buffer buys, after the plan, where it stays in view once Design hides the plan's form.
  const result = make('div', '', 'buffer-result');
  result.tabIndex = -1;
  result.setAttribute('role', 'region');
  result.setAttribute('aria-labelledby', id + '-result');
  const resultTitle = make('p', '', 'coach-aside');
  resultTitle.append(make('strong', plan.result.title));
  resultTitle.id = id + '-result';
  const feedback = make('ul');
  const committedLine = make('p', '', 'exercise-feedback');
  result.append(committedLine, resultTitle, ...plan.result.lines.map(line => make('p', line)), feedback);
  ctx.planResult.append(result);

  form.addEventListener('submit', event => {
    event.preventDefault();
    const committed = Object.fromEntries(groups.map(({ question, inputs }) => [question.id, inputs.find(input => input.checked)?.value ?? null]));
    if (Object.values(committed).some(value => !value)) {
      status.textContent = plan.missing;
      return;
    }
    ctx.commitPlan(committed);
    // Design has hidden the form; the calculation takes the focus and the committed line.
    committedLine.textContent = plan.committed;
    result.focus();
  });

  function update() {
    const latest = plans().at(-1);
    result.hidden = !latest;
    if (!latest) return;
    for (const { question, inputs } of groups) for (const input of inputs) input.checked = input.value === latest[question.id];
    const messages = plan.questions.map(question => plan.result.feedback[question.id][latest[question.id]]);
    feedback.replaceChildren(...messages.filter(Boolean).map(message => make('li', message)));
  }

  update();
  return {
    update,
    revise() {
      update();
      status.textContent = '';
      committedLine.textContent = '';
      (groups[0].inputs.find(input => input.checked) ?? groups[0].inputs[0]).focus();
    },
    dispose: () => result.remove(),
  };
}
