/**
 * The check-in panel at the top of Listen, and in the debrief: a crew member asks a check from an earlier exercise
 * in a new context (check-ins.mjs). The crew member's framing is on-screen text until it is recorded; the check's
 * prompt is the legend of a radio group and its feedback a polite status. Any answer lets the student go on.
 *
 * renderCheckIns(container, { items, asker, framing, intro, headingLevel, onAnswer(lessonId, choiceIndex) }) → { element }
 */
import { element } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';

let panelCount = 0;

export function renderCheckIns(container, { items, asker, framing = {}, intro, headingLevel = 4, onAnswer }) {
  const id = 'check-in-' + ++panelCount;
  const panel = element('section', '', 'check-in');
  panel.setAttribute('aria-labelledby', id);
  const heading = element('h' + headingLevel, 'Check-in');
  heading.id = id;
  panel.append(heading);
  if (intro) panel.append(element('p', intro));
  for (const item of items) {
    const part = element('div', '', 'check-in-item');
    const words = framing[item.lesson];
    if (item.returning) part.append(element('p', 'Asked again, because the last answer to it was not right.', 'check-in-again'));
    else if (words && asker) {
      const quote = element('blockquote');
      quote.append(element('p', '“' + words + '”'), element('cite', asker.name));
      part.append(quote);
    }
    const choices = item.check.choices.map((choice, index) => ({
      id: String(index), label: choice.label ?? choice.text, feedback: choice.feedback, correct: choice.correct === true,
    }));
    const question = choiceQuestion({
      name: id + '-' + item.lesson, prompt: item.check.prompt, choices,
      answer: item.answeredHere ? { choice: String(item.answeredHere.choice), correct: item.answeredHere.correct, tries: item.answeredHere.tries } : null,
      onAnswer: answer => onAnswer(item.lesson, Number(answer.choice)),
    });
    part.append(question.element);
    panel.append(part);
  }
  container.append(panel);
  return { element: panel };
}
