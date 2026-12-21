/**
 * The handbook: the exercise's page of arrived cards, one page per card, and
 * term buttons that open a card's summary in place as a popover.
 *
 * mountHandbook({ getVoyage, onChange, openLibrary, openDrill }) → {
 *   arrive(ids)       cards the student has just met, counted as new until opened;
 *   introduce(ids)    cards met in place through their term button, added without a new mark;
 *   open(cardId?)     the dialog at a card, or at the exercise's page;
 *   termButton(cardId, text?) a button that opens the card's popover;
 *   showPopover(termButton) open a term's popover without moving focus.
 * }
 * Arrivals change `voyage.handbook` ({ arrived, unread }) and call onChange() so the flow saves.
 */
import { element, button } from './console.mjs';
import { cards, cardUsage } from './handbook-cards.mjs';
import { deadAir } from './exercises/dead-air.mjs';
import { recordLines } from './decision-record.mjs';

const cardById = id => cards.find(card => card.id === id);
const bookUrl = card => new URL('../../' + card.book, import.meta.url).href;
let popoverCount = 0;

// Each page starts with its own heading, which takes focus when the page opens.
function pageHeading(text) {
  const heading = element('h3', text, 'handbook-page-title');
  heading.tabIndex = -1;
  return heading;
}

function section(heading, ...content) {
  const part = element('section', '', 'handbook-part');
  part.append(element('h4', heading), ...content);
  return part;
}

export function mountHandbook({ getVoyage, onChange = () => {}, openLibrary, openDrill }) {
  const dialog = document.querySelector('#handbook');
  const body = dialog.querySelector('[data-handbook-body]');
  const state = () => getVoyage().handbook;

  function add(ids, asNew) {
    const { arrived, unread } = state();
    let changed = false;
    for (const id of ids) {
      if (arrived.includes(id)) continue;
      arrived.push(id);
      if (asNew) unread.push(id);
      changed = true;
    }
    if (changed) onChange();
  }

  function markRead(id) {
    const { unread } = state();
    if (!unread.includes(id)) return;
    unread.splice(unread.indexOf(id), 1);
    onChange();
  }

  function exercisePage() {
    const { arrived, unread } = state();
    const list = element('ul', '', 'handbook-cards');
    for (const id of arrived) {
      const card = cardById(id);
      const item = element('li');
      const open = button(card.term, () => {
        showCard(id);
        focusPage();
      });
      if (unread.includes(id)) open.append(' ', element('span', 'new', 'handbook-new'));
      item.append(open);
      list.append(item);
    }
    const empty = element('p', 'Cards arrive here as you meet their terms in the exercise.');
    const variation = button('Try a variation', () => openDrill(0, { primaryRail: 'B' }));
    const library = button('Ask the ship’s library', () => openLibrary());
    library.setAttribute('aria-haspopup', 'dialog');
    const actions = element('div', '', 'actions');
    actions.append(variation, library);
    body.replaceChildren(pageHeading('Exercise ' + deadAir.number + ': ' + deadAir.title), arrived.length ? list : empty,
      element('p', 'Try a variation: the same outage drill with the primary controller on rail B.'), actions);
  }

  function workedExample(card) {
    const record = getVoyage().products?.[deadAir.id]?.decide.record;
    if (card.id !== 'trade-off' || !record) return [];
    const lines = element('dl', '', 'handbook-record');
    for (const line of recordLines(record)) lines.append(element('dt', line.label), element('dd', line.text));
    return [section('Your worked example', element('p', 'Your decision record for Dead Air weighs one trade-off:'), lines)];
  }

  function showCard(id) {
    const card = cardById(id);
    markRead(id);
    const usage = cardUsage(card, getVoyage().sheet);
    const parts = [pageHeading(card.term)];
    if (card.alsoCalled) parts.push(element('p', 'Also called: ' + card.alsoCalled, 'handbook-also'));
    parts.push(element('p', card.definition));
    parts.push(section('From another ship system', element('p', card.example)));
    if (card.promotes) parts.push(section('Promotes', element('p', card.promotes)));
    parts.push(section('Costs', element('p', card.costs)));
    const used = element('ul');
    used.append(...usage.map(line => element('li', line)));
    parts.push(section('Where you used it', usage.length ? used : element('p', 'Not in your designs yet. Your quality sheet entries appear here.')));
    parts.push(...workedExample(card));
    const book = element('a', 'Read in the SE Book (opens in a new tab)');
    book.href = bookUrl(card);
    book.target = '_blank';
    book.rel = 'noopener';
    parts.push(element('p', '', 'handbook-book'));
    parts.at(-1).append(book);
    parts.push(button('All cards for Dead Air', () => {
      exercisePage();
      focusPage();
    }));
    body.replaceChildren(...parts);
  }

  const focusPage = () => body.querySelector('.handbook-page-title').focus();

  function open(cardId) {
    if (cardId) showCard(cardId);
    else exercisePage();
    if (!dialog.open) dialog.showModal();
    focusPage();
  }

  function termButton(cardId, text) {
    const card = cardById(cardId);
    const wrapper = element('span', '', 'term');
    const trigger = element('button', text ?? card.term, 'term-button');
    trigger.type = 'button';
    const popover = element('span', '', 'term-popover');
    popover.id = 'term-popover-' + ++popoverCount;
    popover.popover = 'auto';
    trigger.setAttribute('popovertarget', popover.id);
    const more = button('Open in the handbook', () => {
      popover.hidePopover();
      open(cardId);
    });
    more.setAttribute('aria-haspopup', 'dialog');
    popover.append(element('strong', card.term, 'term-popover-title'), element('span', card.definition, 'term-popover-text'), more);
    wrapper.append(trigger, popover);
    return wrapper;
  }

  function showPopover(term) {
    const trigger = term.querySelector('.term-button');
    const popover = term.querySelector('.term-popover');
    if (popover.matches(':popover-open')) return;
    // The card opens beside its term, so bring the term into view without moving focus.
    term.scrollIntoView({ block: 'center' });
    try {
      popover.showPopover({ source: trigger });
    } catch {
      popover.showPopover();
    }
  }

  dialog.addEventListener('close', () => onChange());
  return { arrive: ids => add(ids, true), introduce: ids => add(ids, false), open, termButton, showPopover };
}
