/**
 * Listen: the scenario card, filled once the student pins a crew quote and
 * backed by every quote pinned, then the stimulus, the response measure and the quality the student names. Uses ctx.change(mutate) to save an answer,
 * ctx.interview() to open the crew interviews, ctx.scenario for the quotes and ctx.handbook for the term.
 *
 * This view builds the card of mode 'choose-measure'. An exercise whose card has another mode supplies the card
 * itself as `entry.views.card(container, ctx) → { update?(), missing?(), dispose?() }`, which this view mounts
 * below the interviews button instead.
 *
 * At the start of a later exercise, Listen opens with its preface above everything else: the crew's check-ins and
 * the earlier decisions called in (`ctx.preface.render(container)`, exercise-workspace.mjs). Listen stays open until
 * each has an answer or is marked as read (`view.preface.pending`, exercise-loop.mjs).
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { BUILT_IN_CARD_MODES } from './exercise-kinds.mjs';

function quotesById(scenario) {
  const quotes = new Map();
  for (const person of scenario.stakeholders) {
    for (const turn of person.turns) if (turn.evidence) quotes.set(turn.id, { name: person.name, text: turn.evidence });
  }
  return quotes;
}

export function renderListen(container, ctx) {
  const preface = element('div', '', 'listen-preface');
  ctx.preface?.render(preface);
  const intro = element('p', ctx.exercise.words.listenIntro);
  const interviews = button('Crew interviews', () => ctx.interview());
  interviews.setAttribute('aria-haspopup', 'dialog');
  container.append(preface, intro, interviews);
  const card = BUILT_IN_CARD_MODES.includes(ctx.exercise.card.mode) ? renderChosenCard(container, ctx) : ctx.entry.views.card(container, ctx);
  // A pending check-in or called-in decision comes before the card, so Continue points there first.
  function missing() {
    const [first] = ctx.getState().view.preface?.pending ?? [];
    if (!first) return card.missing?.();
    const unanswered = [...preface.querySelectorAll('.check-in fieldset')].find(set => !set.querySelector('input:checked'));
    const focus = unanswered?.querySelector('input') ?? preface.querySelector('[data-mark-read]:not([hidden])');
    const after = first.kind === 'check-in' ? ' Any answer lets you go on.' : ' Mark it as read to go on.';
    return { text: 'Next: ' + first.text + '.' + after, focus };
  }
  return { update: () => card.update?.(), missing, dispose: () => card.dispose?.() };
}

function renderChosenCard(container, ctx) {
  const { card } = ctx.exercise;
  const quotes = quotesById(ctx.scenario);
  const answers = () => ctx.getState().products.card;
  const filledBy = pins => card.parts.filter(part => pins.has(part.quotes)).length >= card.quotesNeeded;

  const title = element('h4', 'Scenario card');
  const term = element('p', 'This card is a ');
  term.append(ctx.handbook.termButton('scenario', 'quality attribute scenario'), '. A test can fail it.');
  ctx.handbook.introduce(['scenario']);
  const list = element('dl', '', 'scenario-card');

  const save = part => answer => ctx.change(products => { products.card[part] = answer; });
  const stimulus = choiceQuestion({
    name: 'card-stimulus', prompt: card.stimulus.prompt, choices: card.stimulus.choices,
    answer: answers().stimulus, onAnswer: save('stimulus'),
  });
  // Each choice question whose answer comes from one crew member says who, until the student has heard them.
  const whoKnowsLine = question => {
    const line = element('p', question.whoKnows, 'card-empty');
    return line;
  };
  const stimulusWho = whoKnowsLine(card.stimulus);
  stimulus.element.querySelector('legend').after(stimulusWho);
  const measure = choiceQuestion({
    name: 'card-measure', prompt: card.measure.prompt, choices: card.measure.choices,
    answer: answers().measure, onAnswer: save('measure'),
  });
  // A student who has not heard Mara on the fans is told who has the number, above the choices.
  const whoKnows = whoKnowsLine(card.measure);
  measure.element.querySelector('legend').after(whoKnows);
  const quality = choiceQuestion({
    name: 'card-quality', prompt: card.quality.prompt, choices: card.quality.choices,
    answer: answers().quality, onAnswer: save('quality'),
  });

  function quoteBlock(pinId) {
    const { name, text } = quotes.get(pinId);
    const quote = element('blockquote');
    quote.append(element('p', '“' + text + '”'), element('cite', name));
    return quote;
  }

  // An empty part first says only how to fill it. Once the student is back from the crew with a
  // quote pinned, a part still empty also says what the card lacks without it.
  function empty(warning, howToFill, answerable = true) {
    const parts = [element('p', howToFill, 'card-empty')];
    if (answerable && ctx.getState().view.pins.size) parts.unshift(element('p', warning, 'card-smell'));
    return parts;
  }

  // The stimulus and the response measure are the student's own choices; the other parts come from the crew.
  const chooseBelow = { stimulus: 'Choose the stimulus below.', measure: 'Choose the response measure below.' };
  function partText(part) {
    if (!part.chosenBy) return part.text;
    const chosen = card[part.chosenBy].choices.find(choice => choice.id === answers()[part.chosenBy]?.choice && choice.correct);
    return chosen ? chosen.label : chooseBelow[part.chosenBy];
  }

  function row(label, ...content) {
    const value = element('dd');
    value.append(...content);
    return [element('dt', label), value];
  }

  function renderCard() {
    const { pins } = ctx.getState().view;
    const [source, environment] = card.given;
    const parts = Object.fromEntries(card.parts.map(part => [part.id, part]));
    const filled = part => {
      if (!filledBy(pins)) return empty(part.smell, 'To fill this part, ' + part.ask + '.');
      if (pins.has(part.quotes)) return [element('p', partText(part)), quoteBlock(part.quotes)];
      return [element('p', partText(part)),
        element('p', 'No crew quote backs this part yet. To find one, ' + part.ask + '.', 'card-empty')];
    };
    const chosenQuality = card.quality.choices.find(choice => choice.id === answers().quality?.choice && choice.correct);
    list.replaceChildren(
      ...row(source.label, element('p', source.text)),
      ...row(parts.stimulus.label, ...filled(parts.stimulus)),
      ...row(environment.label, element('p', environment.text)),
      ...row(parts.artifact.label, ...filled(parts.artifact)),
      ...row(parts.response.label, ...filled(parts.response)),
      ...row(parts.measure.label, ...filled(parts.measure)),
      ...row('Quality', ...(chosenQuality ? [element('p', chosenQuality.label)]
        : empty(card.quality.smell, 'To fill this part, choose the quality below once the stimulus and the measure are named.',
          filledBy(pins) && answers().measure?.correct === true))),
    );
    // The questions finish a card whose parts are already there, so they wait for the first quote, then each other.
    stimulus.element.hidden = !filledBy(pins);
    measure.element.hidden = stimulus.element.hidden || answers().stimulus?.correct !== true;
    whoKnows.hidden = Boolean(ctx.getState().view.heard?.has(card.measure.source));
    stimulusWho.hidden = Boolean(ctx.getState().view.heard?.has(card.stimulus.source));
    quality.element.hidden = measure.element.hidden || answers().measure?.correct !== true;
  }

  // What Continue reports while Listen is unfinished: who to ask for a first quote, or the open question.
  function missing() {
    const { pins } = ctx.getState().view;
    if (!filledBy(pins)) {
      const empty = card.parts.find(part => !pins.has(part.quotes));
      const row = [...list.querySelectorAll('dt')].find(term => term.textContent === empty.label).nextElementSibling;
      const focus = row.querySelector('.card-empty');
      focus.tabIndex = -1;
      return { text: 'The card needs a crew quote: ' + empty.ask + '.', focus };
    }
    const [open, text] = answers().stimulus?.correct !== true ? [stimulus, 'Choose the stimulus the card must survive.']
      : answers().measure?.correct !== true ? [measure, 'Choose the response measure a test can check.']
        : [quality, 'Name the quality this card is about.'];
    return { text, focus: open.element.querySelector('input') };
  }

  renderCard();
  container.append(title, term, list, stimulus.element, measure.element, quality.element);
  return { update: renderCard, missing, dispose() {} };
}
