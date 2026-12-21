/**
 * Listen: the scenario card, filled once the student pins a crew quote and
 * backed by every quote pinned, then the stimulus and the quality the student names. Uses ctx.change(mutate) to save an answer,
 * ctx.interview() to open the crew interviews and ctx.handbook for the term.
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { crewScenario } from './crew-dialogue.mjs';
import { listenScenario } from './exercises/dead-air.mjs';

function quotesById() {
  const quotes = new Map();
  for (const person of listenScenario(crewScenario(0)).stakeholders) {
    for (const turn of person.turns) if (turn.evidence) quotes.set(turn.id, { name: person.name, text: turn.evidence });
  }
  return quotes;
}

export function renderListen(container, ctx) {
  const { card } = ctx.exercise;
  const quotes = quotesById();
  const answers = () => ctx.getState().products.card;
  const filledBy = pins => card.parts.filter(part => pins.has(part.quotes)).length >= card.quotesNeeded;

  const intro = element('p', 'Build the scenario card from the crew’s own words. Pin at least one quote in the crew interviews to fill the card. Each quote you pin backs the part it supports.');
  const interviews = button('Crew interviews', () => ctx.interview());
  interviews.setAttribute('aria-haspopup', 'dialog');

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

  function partText(part) {
    if (part.id !== 'stimulus') return part.text;
    const chosen = card.stimulus.choices.find(choice => choice.id === answers().stimulus?.choice && choice.correct);
    return chosen ? chosen.label : 'Choose the stimulus below.';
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
        : empty(card.quality.smell, 'To fill this part, choose the quality below once the stimulus is named.',
          filledBy(pins) && answers().stimulus?.correct === true))),
    );
    // The two questions finish a card whose parts are already there, so they wait for the first quote.
    stimulus.element.hidden = !filledBy(pins);
    quality.element.hidden = stimulus.element.hidden || answers().stimulus?.correct !== true;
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
    const open = answers().stimulus?.correct !== true ? stimulus : quality;
    return { text: open === stimulus ? 'Choose the stimulus the card must survive.' : 'Name the quality this card is about.',
      focus: open.element.querySelector('input') };
  }

  renderCard();
  container.append(intro, interviews, title, term, list, stimulus.element, quality.element);
  return { update: renderCard, missing, dispose() {} };
}
