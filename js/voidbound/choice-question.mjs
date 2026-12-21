/**
 * One question with radio choices and feedback for whichever choice the
 * student makes, shared by the exercise steps. The answer is the saved product
 * `{ choice, correct, tries } | null`; `onAnswer(answer)` receives the next one.
 * Feedback is a polite status, so it is announced without moving focus.
 */
import { element } from './console.mjs';

export function answerFor(previous, choice) {
  return { choice: choice.id, correct: choice.correct === true, tries: (previous?.tries ?? 0) + 1 };
}

export function choiceQuestion({ name, prompt, choices, answer, onAnswer, showFeedback = true }) {
  const set = element('fieldset', '', 'exercise-question');
  set.dataset.question = name;
  set.append(element('legend', prompt));
  const feedback = element('p', '', 'exercise-feedback');
  feedback.setAttribute('role', 'status');
  let current = answer;

  function explain() {
    const chosen = choices.find(choice => choice.id === current?.choice);
    feedback.textContent = showFeedback && chosen ? chosen.feedback : '';
    if (chosen) feedback.dataset.correct = String(chosen.correct === true);
  }

  for (const choice of choices) {
    const label = element('label');
    const input = element('input');
    input.type = 'radio';
    input.name = name;
    input.value = choice.id;
    input.checked = current?.choice === choice.id;
    input.addEventListener('change', () => {
      current = answerFor(current, choice);
      explain();
      onAnswer(current);
    });
    label.append(input, element('span', choice.label));
    set.append(label);
  }
  set.append(feedback);
  explain();
  return {
    element: set,
    /** Show the feedback for the saved choice, for questions whose feedback waits for a run. */
    reveal() {
      showFeedback = true;
      explain();
    },
  };
}
