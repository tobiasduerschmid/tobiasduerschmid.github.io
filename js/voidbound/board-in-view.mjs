/**
 * What the student has to see is in view (design section 44). A box that scrolls, Kite's column or a page of the deck,
 * brings its news into view: his newest words, and the key they ask for. The words come first: where both do not fit,
 * the words begin at the top. A box that shows both already does not move, and focus never does.
 *
 *   bringIntoView(column, { news: said, asked: goOnKey, foot: runRow });
 *
 * - `news`: the element with the newest words;
 * - `asked`: the control they ask for, or null;
 * - `foot`: a row that stays at the box's foot and covers what scrolls under it, or null.
 * A box that does not scroll by itself is left alone: on a narrow window the page scrolls, and that is the student's.
 */
const AIR = 8;

/** How far to scroll, from the places on the screen of the box (`view`), the news and the control asked for. Pure. */
export function scrollNeeded({ view, news, asked = null, foot = 0 }) {
  const toTop = news.top - (view.top + AIR);
  if (news.top < view.top) return toTop;
  const under = Math.max(news.bottom, asked?.bottom ?? -Infinity) - (view.bottom - foot - AIR);
  return under > 0 ? Math.max(0, Math.min(under, toTop)) : 0;
}

const still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const shows = item => Boolean(item?.getClientRects().length);

export function bringIntoView(box, { news, asked = null, foot = null }) {
  if (!box || !shows(news) || !/auto|scroll/.test(getComputedStyle(box).overflowY)) return;
  const place = item => item.getBoundingClientRect();
  const covered = shows(foot) && !foot.contains(asked) && getComputedStyle(foot).position === 'sticky' ? place(foot).height : 0;
  const by = scrollNeeded({ view: place(box), news: place(news), asked: shows(asked) ? place(asked) : null, foot: covered });
  if (by) box.scrollBy({ top: by, behavior: still() ? 'auto' : 'smooth' });
}
