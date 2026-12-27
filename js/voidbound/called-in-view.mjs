/** The Listen preface. A prediction replaces the read button and reveals the result only after an attempt. */
import { element, button } from './console.mjs';

let panelCount = 0;

function addReplay(part, item) {
  if (!item.instrument) return;
  const stage = element('div', '', 'called-in-instrument');
  stage.setAttribute('aria-label', item.instrument.label + ': ' + item.label);
  stage.setAttribute('role', 'region');
  stage.hidden = true;
  let gauge;
  const replay = button('Replay on the ' + item.instrument.label.toLowerCase(), () => {
    stage.hidden = false;
    if (!gauge) {
      gauge = item.instrument.mount(stage);
      gauge.show(item.readout);
    } else gauge.replay(item.readout);
  });
  part.append(replay, stage);
}

function report(item, id, seen, onSeen) {
  const part = element('article', '', 'called-in-item');
  part.setAttribute('aria-labelledby', id);
  const title = element('h5', item.label + ' (' + item.title + ')');
  title.id = id;
  const status = element('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  const result = element('p', item.sentence);
  const actions = element('div', '', 'actions');
  const confirmation = 'Read. Its entry is on the quality sheet, marked comes due.';
  part.append(title, actions, status, result);
  addReplay(part, item);

  function finish(feedback) {
    onSeen(item);
    actions.hidden = true;
    result.hidden = false;
    status.textContent = feedback;
    status.tabIndex = -1;
    status.focus();
  }

  if (seen) {
    if (item.prediction) part.insertBefore(element('p', item.entry.decision), result);
    status.textContent = confirmation;
  } else if (item.prediction) {
    result.hidden = true;
    const choices = element('fieldset', '', 'exercise-question');
    choices.append(element('legend', item.prediction.prompt));
    for (const choice of item.prediction.choices) {
      choices.append(button(choice.label, () => {
        if (choice.correct) finish(choice.feedback + ' ' + confirmation);
        else status.textContent = choice.feedback + ' Try the camera change again.';
      }));
    }
    actions.append(choices);
  } else {
    part.insertBefore(result, actions);
    const read = button('Mark as read', () => finish(confirmation));
    read.dataset.markRead = '';
    actions.append(read);
  }
  return part;
}

export function renderCalledIn(container, { items, seen, onSeen }) {
  const id = 'called-in-' + ++panelCount;
  const panel = element('section', '', 'called-in');
  panel.setAttribute('aria-labelledby', id);
  const heading = element('h4', 'Earlier decisions called in');
  heading.id = id;
  panel.append(heading, element('p', 'The crew faced new problems before docking. Check what happened to each earlier design.'));
  for (const item of items) {
    panel.append(report(item, id + '-' + item.id.replace(/\W/g, '-'), seen.includes(item.id), onSeen));
  }
  container.append(panel);
  return { element: panel };
}
