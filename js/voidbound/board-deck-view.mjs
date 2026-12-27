/**
 * The deck's instrument pages in the page (design section 28; the rules are board-deck.mjs). While the window is short
 * (PAGED), the deck under the diagram shows one instrument at a time and a row of keys over it, one key per
 * instrument on the deck, pressed while its page shows, each with its instrument's state in words. A key whose words
 * changed while its page was hidden is marked (an amber edge and the hidden word "changed") until its page shows.
 * Hidden pages are `hidden`. On a taller window every instrument shows and there are no keys. The page that shows is
 * not saved.
 *
 * mountDeck(bench, { signal, onName(kind | null)?, paged? }) → { add(kind, element, { name, words(), state()? }), remove(kind), turn(event),
 *   follow(line), name(lines), refresh(), paged() }
 * - `add`: an instrument's page (an element already on the deck), its key's name and its words now, and, where the
 *   words can stay the same while the instrument changes (another run on the strip), its `state()`; the first time a
 *   kind is added it is shown (board-deck.mjs `appear`).
 * - `turn(event)`: an event of board-deck.mjs turnPage; `follow(line)` turns to the instrument a line names (`deck`).
 * - `paged`: the deck is paged on any window that is not a phone, not only on a short one.
 * - `name(lines)`: the lines Kite shows now; while one names the air strip, the bench says so (`data-named="air"`),
 *   and on a window that shows every instrument the strip takes the deck's full width (voidbound-board.css), so a
 *   tick is wide enough to read; `onName` hears the instrument named, or null.
 * - `refresh()`: the keys read their instruments' words again.
 * Turning a page never moves focus, except from a control on a page being hidden, which goes to that page's key.
 */
import { element, button } from './board-dom.mjs';
import { PAGED, deckPages, hasKeys, markChanged, turnPage } from './board-deck.mjs';

export function mountDeck(bench, { signal, onName = () => {}, paged: always = false } = {}) {
  const keys = element('div', '', 'board-deck-keys');
  keys.setAttribute('role', 'group');
  keys.setAttribute('aria-label', 'Instruments');
  keys.hidden = true;
  bench.prepend(keys);
  // `paged: true` (an exercise whose deck holds long instruments): pages at every height a deck shows at all.
  const media = matchMedia(always ? '(width > 40em) and (height >= 30em)' : PAGED);
  const pages = new Map();
  const met = new Set();
  const keyOf = new Map();
  let deck = { showing: null, present: [] };
  let marked = new Set();
  let lastStates = {};

  const present = () => [...pages.keys()];
  function turn(event) {
    deck = turnPage({ ...deck, present: present() }, event);
    render();
  }

  function keyFor(kind) {
    if (!keyOf.has(kind)) {
      const key = button('', () => turn({ kind: 'choose', page: kind }), 'board-deck-key');
      key.dataset.page = kind;
      key.append(element('span', '', 'board-deck-key-name'), ' ', element('span', '', 'board-deck-key-state'),
        element('span', ' changed', 'board-deck-key-changed sr-only'));
      keyOf.set(kind, key);
    }
    return keyOf.get(kind);
  }

  function render() {
    const order = deckPages(present());
    const words = Object.fromEntries(order.map(kind => [kind, pages.get(kind).words()]));
    const states = Object.fromEntries(order.map(kind => [kind, pages.get(kind).state?.() ?? words[kind]]));
    const paged = media.matches;
    marked = paged ? markChanged(marked, lastStates, states, deck.showing) : new Set();
    lastStates = states;
    const keyed = paged && hasKeys(order);
    keys.hidden = !keyed;
    const row = order.map(kind => {
      const key = keyFor(kind);
      key.querySelector('.board-deck-key-name').textContent = pages.get(kind).name;
      key.querySelector('.board-deck-key-state').textContent = words[kind];
      key.setAttribute('aria-pressed', String(kind === deck.showing));
      key.toggleAttribute('data-changed', marked.has(kind));
      key.querySelector('.board-deck-key-changed').hidden = !marked.has(kind);
      return key;
    });
    // The row is rebuilt only when its keys change; a key keeps the student's focus.
    if (row.length !== keys.children.length || row.some((key, index) => keys.children[index] !== key)) {
      const focusedKey = keys.contains(document.activeElement) ? document.activeElement : null;
      keys.replaceChildren(...row);
      if (focusedKey?.isConnected) focusedKey.focus({ preventScroll: true });
    }
    for (const [kind, page] of pages) {
      const off = paged && kind !== deck.showing;
      const focused = page.element.contains(document.activeElement);
      page.element.classList.toggle('is-off-page', off);
      page.element.hidden = off;
      if (off && focused && keyed) keyFor(kind).focus({ preventScroll: true });
    }
  }

  media.addEventListener('change', render, { signal });

  return {
    add(kind, page, { name, words, state }) {
      pages.set(kind, { element: page, name, words, state });
      if (met.has(kind)) return render();
      met.add(kind);
      turn({ kind: 'appear', page: kind });
    },
    remove(kind) {
      const page = pages.get(kind);
      if (!page) return;
      pages.delete(kind);
      page.element.classList.remove('is-off-page');
      render();
    },
    turn,
    follow: line => { if (line?.deck) turn({ kind: 'line', deck: line.deck }); },
    name: lines => {
      const named = lines.some(line => line?.deck === 'air') ? 'air' : null;
      if (named) bench.dataset.named = named; else delete bench.dataset.named;
      onName(named);
    },
    refresh: render,
    paged: () => media.matches,
    showing: () => deck.showing,
  };
}
