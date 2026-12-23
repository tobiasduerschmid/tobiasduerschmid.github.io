/**
 * The called-in panel at the top of Listen (design section 11): what an earlier decision did under a stimulus its
 * tests never ran. Each item shows its heading, one sentence, a replay on the earlier exercise's own instrument and
 * "Mark as read", which writes its "comes due" entry to the quality sheet. It changes nothing that passed.
 *
 * renderCalledIn(container, { items, seen, onSeen(item) })
 */
import { element, button } from './console.mjs';

let panelCount = 0;

export function renderCalledIn(container, { items, seen, onSeen }) {
  const id = 'called-in-' + ++panelCount;
  const panel = element('section', '', 'called-in');
  panel.setAttribute('aria-labelledby', id);
  const heading = element('h4', 'Earlier decisions called in');
  heading.id = id;
  panel.append(heading, element('p', 'A failure your earlier tests never ran has happened. Read what your design did.'));
  for (const item of items) {
    const part = element('article', '', 'called-in-item');
    part.setAttribute('aria-labelledby', id + '-' + item.id.replace(/\W/g, '-'));
    const title = element('h5', item.label + ' (' + item.title + ')');
    title.id = id + '-' + item.id.replace(/\W/g, '-');
    const sentence = element('p', item.sentence);
    const stage = element('div', '', 'called-in-instrument');
    stage.setAttribute('aria-label', item.instrument.label + ': ' + item.label);
    stage.setAttribute('role', 'region');
    stage.hidden = true;
    let gauge = null;
    const replay = button('Replay on the ' + item.instrument.label.toLowerCase(), () => {
      stage.hidden = false;
      if (!gauge) {
        gauge = item.instrument.mount(stage);
        gauge.show(item.readout);
      } else gauge.replay(item.readout);
    });
    const status = element('p', '', 'exercise-feedback');
    status.setAttribute('role', 'status');
    const read = button('Mark as read', () => {
      onSeen(item);
      read.hidden = true;
      status.textContent = 'Read. Its entry is on the quality sheet, marked comes due.';
    });
    read.dataset.markRead = '';
    if (seen.includes(item.id)) {
      read.hidden = true;
      status.textContent = 'Read. Its entry is on the quality sheet, marked comes due.';
    }
    const actions = element('div', '', 'actions');
    actions.append(replay, read);
    part.append(title, sentence, actions, stage, status);
    panel.append(part);
  }
  container.append(panel);
  return { element: panel };
}
