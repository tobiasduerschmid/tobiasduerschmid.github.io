/**
 * The deck's instrument pages (design section 28): on a short window the deck under the diagram shows one instrument
 * at a time, chosen with a row of keys, so the diagram keeps its size. Pure: which page the board shows after each
 * event, and the words each key says about its instrument. board-view.mjs draws the keys and the pages.
 *
 * A deck is `{ showing, before, present }`: the page shown, the page to come back to when a conversation closes, and
 * the instruments on the deck now. The instruments, in the order of their keys:
 * - 'criterion': the student's criterion, its table of needles;
 * - 'air': the air strip;
 * - 'pins': the crew's hard limits (Mara's pins in Dead Air);
 * - 'comms': a conversation, while one lasts.
 */

export const PAGED = '(height < 840px) and (width > 40em)';

export const INSTRUMENTS = Object.freeze(['criterion', 'air', 'pins', 'comms']);

/** The instruments present, in the order of their keys. */
export const deckPages = present => INSTRUMENTS.filter(id => present.includes(id));

/** A deck of one instrument shows it without a row of keys. */
export const hasKeys = present => deckPages(present).length > 1;

/**
 * The page an event asks for, or null when it asks for none:
 * - `{ kind: 'replay' }`: a replay starts on the strip;
 * - `{ kind: 'result', over, pinsOver }`: a run's result, the drills over the limit and the pins over theirs; the
 *   worst news first: a drill over, else a pin over, else the criterion;
 * - `{ kind: 'appear', page }`: an instrument appears for the first time;
 * - `{ kind: 'line', deck }`: a line of Kite's, a task or a hint, that names an instrument (its `deck` field);
 * - `{ kind: 'choose', page }`: the student pressed a key.
 */
function asked(event) {
  switch (event.kind) {
    case 'replay': return 'air';
    case 'result': return event.over > 0 ? 'criterion' : event.pinsOver > 0 ? 'pins' : 'criterion';
    case 'appear': case 'choose': return event.page;
    case 'line': return event.deck ?? null;
    default: return null;
  }
}

/**
 * The deck after `event` (asked's events, and `talk-open` / `talk-close` around a conversation). The student's choice
 * stays until the next event that asks for a page. While a conversation lasts it stays in front: a page asked for
 * meanwhile is the one that comes back when it closes, unless the student chooses another key. A page not on the deck
 * is never shown.
 */
export function turnPage(deck, event) {
  const pages = deckPages(deck.present);
  const on = page => (pages.includes(page) ? page : null);
  const settle = showing => on(showing) ?? pages[0] ?? null;
  if (event.kind === 'talk-open') {
    return { ...deck, showing: settle('comms'), before: deck.showing === 'comms' ? deck.before : deck.showing };
  }
  if (event.kind === 'talk-close') return { ...deck, showing: settle(deck.before ?? deck.showing), before: null };
  const page = on(asked(event));
  if (deck.showing === 'comms' && on('comms') && event.kind !== 'choose') {
    return { ...deck, before: page ?? deck.before };
  }
  return { ...deck, showing: settle(page ?? deck.showing) };
}

// ---------------------------------------------------------------- The keys' words

/** The criterion: `set` once it has what fails, a measure and a limit; `run` once a run judged it; `over` its drills over the limit. */
export function criterionWords({ set, run, over }) {
  if (!set) return 'not set';
  if (!run) return 'not run';
  return over > 0 ? `${over} over` : 'all within';
}

/** The air strip: what the replay it shows did to the air (a run's facts, or null before the first run). */
export const airWords = facts => (!facts ? 'no run yet' : facts.airStopsAt === null ? 'air kept moving' : 'air stopped');

/** The pins: each pin as the last run judged it (`holds`), none before a run. */
export function pinsWords(judged) {
  if (!judged.length) return 'not measured';
  const over = judged.filter(item => !item.holds).length;
  return over ? `${over} over` : 'hold';
}

/**
 * The keys marked "changed": a key whose instrument changed while its page was hidden, until its page shows. `before`
 * and `after` are each instrument's state (its key's words, or what it shows: the run on the strip); a key that has
 * just appeared is not marked.
 */
export function markChanged(marked, before, after, showing) {
  const next = new Set([...marked].filter(id => id in after));
  for (const [id, words] of Object.entries(after)) if (id in before && before[id] !== words) next.add(id);
  next.delete(showing);
  return next;
}
