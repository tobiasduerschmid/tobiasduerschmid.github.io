/**
 * The task and questions of a step's `turn` (tour-turns.mjs) in the tour panel's *Your turn* block
 * (`_includes/architecture-studio-tour.html`, `[data-studio-tour-task]`):
 * - the task as a heading, its steps as a numbered list;
 * - the checklist: each check's sentence with *Done* or *Open* in words (and a shape), read live from the Studio
 *   (`context()`, tour-host.mjs turnContext) whenever `refresh()` is called; each change from Open to Done is said once
 *   in the block's polite status (`status`); under it, "Continue finishes what is still open." (not in the last
 *   step's turn, where the tour ends and nothing continues);
 * - each question as a group of radio buttons (its legend the question) with the chosen answer's feedback in a polite
 *   status below it (tour-turns.mjs questionFeedback). A prediction shows no mark until the design has run.
 * The block never moves focus. It is built when a turn is shown and kept while it stays, so answers and focus stand
 * while the panel renders.
 */
import { questionFeedback, turnProgress } from './tour-turns.mjs';

const idBase = 'architecture-studio-tour-question';

/** Mount the block in `container`, announcing in `status`; `context()` reads the live Studio. */
export function mountTurnBlock(container, { status, context }) {
  const document = container.ownerDocument;
  // The turn on show: { key, turn, items: [check list items], done: [booleans], questions: [{ question, chosen, feedback }] }.
  let shown = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function checkItem(check) {
    const item = element('li', 'studio-tour-check');
    item.append(element('span', 'studio-tour-check-state'), ' ', element('span', 'studio-tour-check-say', check.say));
    return item;
  }

  function questionGroup(question, questionIndex) {
    const entry = { question, chosen: null, feedback: element('p', 'studio-tour-feedback') };
    entry.feedback.setAttribute('role', 'status');
    const group = element('fieldset', 'studio-tour-question');
    group.append(element('legend', null, question.question));
    question.options.forEach((option, optionIndex) => {
      const id = `${idBase}-${questionIndex}-${optionIndex}`;
      const choice = element('div', 'studio-tour-option');
      const radio = element('input');
      radio.type = 'radio';
      radio.id = id;
      radio.name = `${idBase}-${questionIndex}`;
      radio.value = String(optionIndex);
      radio.addEventListener('change', () => {
        entry.chosen = optionIndex;
        renderFeedback(entry, ran());
      });
      const label = element('label', null, option.text);
      label.htmlFor = id;
      choice.append(radio, label);
      group.append(choice);
    });
    group.append(entry.feedback);
    entry.group = group;
    return entry;
  }

  const ran = () => context().runState !== 'none';

  function renderFeedback(entry, hasRun) {
    if (entry.chosen === null) return;
    const { mark, text } = questionFeedback(entry.question, entry.chosen, hasRun);
    entry.feedback.dataset.mark = mark ?? 'none';
    if (entry.feedback.textContent !== text) entry.feedback.textContent = text;
  }

  /** Show each check's state; say once each one that has turned Done since the last look. */
  function renderChecks(announce) {
    if (!shown.turn.checks.length) return;
    const { checks } = turnProgress(shown.turn, context());
    const newlyDone = checks.filter((check, index) => check.done && !shown.done[index]);
    checks.forEach((check, index) => {
      const item = shown.items[index];
      item.dataset.state = check.done ? 'done' : 'open';
      item.firstChild.textContent = check.done ? 'Done' : 'Open';
    });
    shown.done = checks.map(check => check.done);
    if (announce && newlyDone.length) status.textContent = newlyDone.map(check => `Done: ${check.say}`).join(' ');
  }

  function build(turn, last) {
    const parts = [];
    if (turn.task) parts.push(element('h3', 'studio-tour-task-heading', turn.task));
    if (turn.steps.length) {
      const steps = element('ol', 'studio-tour-task-steps');
      steps.append(...turn.steps.map(line => element('li', null, line)));
      parts.push(steps);
    }
    const items = turn.checks.map(checkItem);
    if (items.length) {
      const list = element('ul', 'studio-tour-checks');
      list.setAttribute('aria-label', 'Checks');
      list.append(...items);
      parts.push(list);
      if (!last) parts.push(element('p', 'studio-tour-finishes', 'Continue finishes what is still open.'));
    }
    const questions = turn.ask.map(questionGroup);
    container.replaceChildren(...parts, ...questions.map(entry => entry.group));
    return { items, questions, done: turn.checks.map(() => false) };
  }

  return {
    /** Show `turn`, built anew unless the same turn (`key`) is on show already; `last` for the last step's turn. */
    show(turn, key, { last = false } = {}) {
      if (shown?.key === key) return;
      status.textContent = '';
      shown = { key, turn, ...build(turn, last) };
      renderChecks(false);
    },
    hide() {
      if (!shown) return;
      shown = null;
      container.replaceChildren();
      status.textContent = '';
    },
    /** Read the Studio again: after a change of the design, a run's results or a comparison shown. */
    refresh() {
      if (!shown) return;
      renderChecks(true);
      const hasRun = ran();
      for (const entry of shown.questions) renderFeedback(entry, hasRun);
    },
  };
}
