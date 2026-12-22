/**
 * The handbook: the exercise's page of arrived cards, one page per card, the page "The console", and
 * term buttons that open a card's summary in place as a popover.
 *
 * mountHandbook({ getVoyage, getExercise, getExercises, onChange, openLibrary, openDrill, renderConsole, signal }) → {
 *   arrive(ids)       cards the student has just met, counted as new until opened;
 *   introduce(ids)    cards met in place through their term button, added without a new mark;
 *   open(cardId?)     the dialog at a card, or at the exercise's page;
 *   termButton(cardId, text?) a button that opens the card's popover;
 *   showPopover(termButton) open a term's popover without moving focus.
 * }
 *   close()           the dialog closed.
 * Arrivals change `voyage.handbook` ({ arrived, unread }) and call onChange() so the flow saves. `getExercise()`
 * returns the open exercise's content, whose page the handbook shows; `getExercises()` every registered exercise's,
 * so the page can list the finished ones. An exercise's "Try a variation" is offered once that exercise is finished
 * (`isFinished(content)`: every step done), because its words use terms the student meets only in it. `renderConsole(container)` fills the page "The console"
 * (console-page.mjs).
 */
import { element, button } from './console.mjs';
import { cards, cardUsage } from './handbook-cards.mjs';
import { recordLines } from './decision-record.mjs';
import { checkedInAt, placeName } from './check-ins.mjs';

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

export function mountHandbook({
  getVoyage, getExercise, getExercises = () => [getExercise()], onChange = () => {}, openLibrary, openDrill, renderConsole, signal,
  isFinished = content => (getVoyage().finished ?? []).includes(content.id),
}) {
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

  function cardList(ids) {
    const { unread } = state();
    const list = element('ul', '', 'handbook-cards');
    for (const id of ids) {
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
    return list;
  }

  // The open exercise's page lists every card that has arrived; a finished exercise's page lists its own.
  function exercisePage(shown = getExercise()) {
    const { arrived } = state();
    const open = shown.id === getExercise().id;
    const own = new Set(Object.values(shown.handbook.arrivals).flat());
    const ids = open ? arrived : arrived.filter(id => own.has(id));
    const empty = element('p', 'Cards arrive here as you meet their terms in the exercise.');
    const finished = getVoyage().finished ?? [];
    const variation = isFinished(shown) ? shown.handbook.variation : null;
    const library = button('Ask the ship’s library', () => openLibrary());
    library.setAttribute('aria-haspopup', 'dialog');
    const actions = element('div', '', 'actions');
    if (variation) actions.append(button('Try a variation', () => openDrill(variation.drill, variation.options)));
    actions.append(library);
    const parts = [pageHeading('Exercise ' + shown.number + ': ' + shown.title), ids.length ? cardList(ids) : empty,
      ...(variation ? [element('p', variation.text)] : []), actions];
    const earlier = getExercises().filter(item => finished.includes(item.id) && item.id !== shown.id);
    const pages = element('nav', '', 'handbook-pages');
    pages.setAttribute('aria-label', 'Handbook pages');
    const links = element('ul');
    for (const item of earlier) {
      const link = element('li');
      link.append(button('Exercise ' + item.number + ': ' + item.title, () => {
        exercisePage(item);
        focusPage();
      }));
      links.append(link);
    }
    if (!open) {
      const back = element('li');
      back.append(button('Exercise ' + getExercise().number + ': ' + getExercise().title, () => {
        exercisePage();
        focusPage();
      }));
      links.prepend(back);
    }
    if (renderConsole) {
      const consoleLink = element('li');
      consoleLink.append(button('The console', () => {
        consolePage();
        focusPage();
      }));
      links.append(consoleLink);
    }
    if (links.childElementCount) {
      pages.append(links);
      parts.push(pages);
    }
    body.replaceChildren(...parts);
  }

  function consolePage() {
    const page = element('div', '', 'console-page');
    renderConsole(page);
    body.replaceChildren(pageHeading('The console'), page, button('All cards for ' + getExercise().title, () => {
      exercisePage();
      focusPage();
    }));
  }

  function workedExample(card) {
    const exercise = getExercise();
    const record = getVoyage().products?.[exercise.id]?.decide.record;
    if (card.id !== 'trade-off' || !record) return [];
    const lines = element('dl', '', 'handbook-record');
    for (const line of recordLines(record, exercise)) lines.append(element('dt', line.label), element('dd', line.text));
    return [section('Your worked example', element('p', 'Your decision record for ' + exercise.title + ' weighs one trade-off:'), lines)];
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
    if (card.assumes) {
      const assumed = element('ul');
      assumed.append(...card.assumes.map(text => element('li', text)));
      parts.push(section('Assumed in ' + card.assumedIn, assumed));
    }
    const used = element('ul');
    used.append(...usage.map(line => element('li', line)));
    parts.push(section('Where you used it', usage.length ? used : element('p', 'Not in your designs yet. Your quality sheet entries appear here.')));
    const checkedIn = card.lessonId ? checkedInAt(getVoyage(), card.lessonId) : null;
    if (checkedIn) parts.push(element('p', 'Checked in: answered at ' + placeName(checkedIn, getExercises()) + '.', 'handbook-checked-in'));
    parts.push(...workedExample(card));
    const book = element('a', 'Read in the SE Book (opens in a new tab)');
    book.href = bookUrl(card);
    book.target = '_blank';
    book.rel = 'noopener';
    parts.push(element('p', '', 'handbook-book'));
    parts.at(-1).append(book);
    parts.push(button('All cards for ' + getExercise().title, () => {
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

  dialog.addEventListener('close', () => onChange(), { signal });
  return {
    arrive: ids => add(ids, true), introduce: ids => add(ids, false), open, termButton, showPopover,
    close: () => dialog.open && dialog.close(),
  };
}
