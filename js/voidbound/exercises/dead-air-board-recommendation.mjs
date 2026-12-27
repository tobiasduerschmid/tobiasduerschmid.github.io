/** Two short choices build the student's editable recommendation before the crew comments on it. */
import { button, element } from '../board-dom.mjs';

export function showRecommendation(body, { readings, example, steps }, send) {
  const panel = element('div', '', 'board-record');
  const results = element('ul', '', 'board-record-lines');
  results.setAttribute('aria-label', 'Your two runs, the captain’s need and Mara’s budget');
  results.append(...readings.map(item => element('li', item.text)));
  const help = element('details');
  help.append(element('summary', 'Worked example'), element('p', example.text, 'board-play-line'));
  const reasons = [];
  const draft = element('p', '', 'board-play-line');
  const task = element('div', '', 'board-question');
  panel.append(results, help, draft, task);
  body.append(panel);

  function ask(index) {
    const step = steps[index];
    if (!step) {
      const submit = button('Send recommendation', () => send(draft.textContent), 'action');
      submit.setAttribute('aria-describedby', draft.id);
      task.replaceChildren(submit);
      submit.focus();
      return;
    }
    const heading = element('h3', step.ask.text, 'board-record-compare-title');
    heading.tabIndex = -1;
    heading.id = 'board-reason-question';
    const choices = element('div', '', 'board-play-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-labelledby', heading.id);
    const feedback = element('p', '', 'board-question-feedback board-play-line');
    feedback.setAttribute('role', 'status');
    const options = Math.random() < 0.5 ? step.options : [...step.options].reverse();
    for (const option of options) {
      choices.append(button(option.text, () => {
        if (!option.correct) {
          feedback.textContent = step.hint.text;
          return;
        }
        reasons.push(option.text);
        draft.textContent = reasons.join(' ');
        ask(index + 1);
      }, 'board-question-choice'));
    }
    task.replaceChildren(heading, choices, feedback);
    if (index > 0) heading.focus();
  }
  draft.id = 'board-reason-draft';
  ask(0);
}
