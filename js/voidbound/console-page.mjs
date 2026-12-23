/**
 * The handbook's page "The console" (design section 22, rule 7): every part of the design console the student has
 * met so far, in the order it came back, with what Kite said about it and "Show me again". The items come from
 * scaffold.mjs consoleItems; `onShowAgain(partId)` counts the request and points at the part.
 */
import { element, button } from './console.mjs';

export function renderConsolePage(container, { items, onShowAgain }) {
  if (!items.length) {
    container.append(element('p', 'Parts of the console appear here as Kite brings them back online.'));
    return;
  }
  container.append(element('p', 'The parts of Architecture Studio you have met, in the order they came back online.'));
  const list = element('ul', '', 'console-page-parts');
  for (const item of items) {
    const entry = element('li', '', 'console-page-part');
    entry.append(element('h4', item.label));
    if (item.kite) {
      const quote = element('blockquote');
      quote.append(element('p', '“' + item.kite + '”'), element('cite', 'Kite · Coding agent'));
      entry.append(quote);
    } else {
      entry.append(element('p', 'On the console from the start.'));
    }
    const again = button('Show me again', () => onShowAgain(item.partId));
    again.setAttribute('aria-label', 'Show me again: ' + item.label);
    entry.append(again);
    list.append(entry);
  }
  container.append(list);
}
