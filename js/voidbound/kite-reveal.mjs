/**
 * Kite's channel in the coach panel: where Kite brings a part of the design console back online in a sentence or
 * two (design section 22, rules 4, 6 and 9). The line always appears here as text; in the 'highlight' style, and
 * while the Studio's mission mode is available, Kite also points at the part with the tours' highlight
 * (studio-console.mjs). The line is announced once, politely; nothing is modal and focus stays where it is. The
 * channel keeps its place in the coach, so the layout does not jump when a line arrives, and nothing animates.
 *
 * mountKiteChannel(coach, { onShowMe(reveal) }) → { show(reveal, { style, studioConsole }) → Promise, clear(), element }
 */
import { element, button } from './console.mjs';

let channelCount = 0;

export function mountKiteChannel(coach, { onShowMe }) {
  const id = 'kite-channel-' + ++channelCount;
  const block = element('section', '', 'kite-channel');
  block.setAttribute('aria-labelledby', id);
  const heading = element('h5', 'Kite · Coding agent', 'kite-channel-name');
  heading.id = id;
  // The status stays in the page, empty, so that the first line is announced when it arrives.
  const line = element('p', '', 'kite-line');
  line.setAttribute('role', 'status');
  let current = null;
  const showMe = button('Show me', () => current && onShowMe(current));
  block.append(heading, line, showMe);
  coach.querySelector('h4')?.after(block);

  function clear() {
    current = null;
    line.textContent = '';
    heading.hidden = showMe.hidden = true;
    block.classList.remove('has-line');
  }

  clear();
  return {
    element: block,
    async show(reveal, { style, studioConsole }) {
      current = reveal;
      heading.hidden = showMe.hidden = false;
      block.classList.add('has-line');
      line.textContent = reveal.kite;
      if (style === 'highlight' && studioConsole.available) return studioConsole.highlight(reveal.highlight, reveal.kite);
      return 'line';
    },
    clear,
    remove: () => block.remove(),
  };
}
