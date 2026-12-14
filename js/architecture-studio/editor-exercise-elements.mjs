/**
 * What a step of an exercise asks for, as DOM: a prediction, a written answer, tests and a knowledge check. Each
 * function returns `{ node, refresh() }`: the element, and a function that shows the host's progress in it again
 * without rebuilding it, so that a field the student is typing in keeps its text and its focus.
 *
 * Every text an author wrote in Markdown is cloned from the page's templates (`context.text(key)`), which Jekyll
 * rendered; nothing here reads the exercise file's own text. `context` is `{ host, step, text, inline, say }`: the host
 * (exercise-host.mjs), the step's public form, a template's content by key (a fragment, or null), the same as inline
 * content, and `say(sentence)`, which screen readers hear.
 */
import { actions, button, node } from './editor-forms.mjs';
import { number } from './editor-result-format.mjs';
import { wordCount } from './exercise-progress.mjs';
import { findTourTarget } from './tour-targets.mjs';

let serial = 0;
const uniqueId = name => `architecture-studio-exercise-${name}-${++serial}`;

function section(className, heading) {
  const element = node('section', null, `studio-exercise-element ${className}`);
  const title = node('h3', heading);
  title.id = uniqueId('heading');
  element.setAttribute('aria-labelledby', title.id);
  element.append(title);
  return element;
}

/** A group of choices: a fieldset whose legend is its caption. */
function choices(caption, className) {
  const group = node('fieldset', null, className);
  group.append(node('legend', caption));
  return group;
}

/**
 * A prediction: one option is chosen and locked in, nothing is marked right or wrong, and once the design has run
 * after that, the panel adds what the run says about the chosen option.
 */
export function predictionElement({ host, step, text, inline, say }) {
  const at = `step.${step.key}.predict`;
  const element = section('studio-exercise-predict', 'Your prediction');
  const question = node('div', null, 'studio-exercise-question');
  question.append(text(`${at}.question`));
  const options = choices('Choose one', 'studio-exercise-options');
  const name = uniqueId('prediction');
  const radios = Array.from({ length: step.predict.options }, (_, index) => {
    const radio = node('input');
    radio.type = 'radio';
    radio.name = name;
    radio.value = String(index);
    radio.id = `${name}-${index}`;
    const label = node('label');
    label.htmlFor = radio.id;
    label.append(inline(`${at}.option.${index}`));
    const row = node('div', null, 'studio-exercise-option');
    row.append(radio, label);
    options.append(row);
    return radio;
  });
  const note = node('p', 'A prediction is not graded. Once it is locked in, it cannot be changed.', 'studio-help');
  note.id = uniqueId('prediction-note');
  // Shown beside the options when Lock in prediction is pressed without a choice, until one is made.
  const missing = node('p', 'Choose an option first.', 'studio-exercise-reason');
  missing.id = uniqueId('prediction-missing');
  missing.hidden = true;
  function askForChoice(asking) {
    missing.hidden = !asking;
    if (asking) options.setAttribute('aria-describedby', missing.id);
    else options.removeAttribute('aria-describedby');
  }
  for (const radio of radios) radio.addEventListener('change', () => askForChoice(false));
  const lock = button('Lock in prediction', () => {
    const chosen = radios.findIndex(radio => radio.checked);
    if (chosen < 0) {
      askForChoice(true);
      say(missing.textContent);
      radios[0].focus();
      return;
    }
    host.lockPrediction(step.key, chosen);
    say('Prediction locked in.');
    // The button is gone now; focus goes to what took its place.
    outcome.focus();
  });
  lock.classList.add('studio-primary');
  lock.setAttribute('aria-describedby', note.id);
  const outcome = node('div', null, 'studio-exercise-resolved');
  outcome.setAttribute('role', 'group');
  outcome.setAttribute('aria-label', 'What the run says');
  outcome.tabIndex = -1;
  element.append(question, options, missing, actions(lock), note, outcome);
  let shown;

  function refresh() {
    const progress = host.progress();
    const chosen = progress.predictions[step.key];
    const ran = progress.ran[step.key] === true;
    const state = `${chosen}:${ran}`;
    if (state === shown) return;
    shown = state;
    const locked = chosen !== undefined;
    radios.forEach((radio, index) => {
      radio.disabled = locked;
      if (locked) radio.checked = index === chosen;
    });
    lock.hidden = locked;
    note.hidden = locked;
    if (locked) askForChoice(false);
    outcome.hidden = !locked;
    if (!locked) return;
    const predicted = node('p', null, 'studio-exercise-predicted');
    predicted.append(node('strong', 'You predicted: '), inline(`${at}.option.${chosen}`));
    const resolved = ran ? text(`${at}.resolved.${chosen}`)
      : node('p', 'Run the simulation to see what the run says about your prediction.', 'studio-help');
    outcome.replaceChildren(predicted, resolved);
  }

  refresh();
  return { node: element, refresh };
}

/**
 * A written answer: the student answers in their own words, then compares the answer with an expert's and checks it
 * against a list. Nothing is scored, and the answer stays editable.
 */
export function writtenElement({ host, step, text, inline, say }) {
  const at = `step.${step.key}.written`;
  const { minWords, checks } = step.written;
  const element = section('studio-exercise-written', 'Your answer');
  const prompt = node('div', null, 'studio-exercise-question');
  prompt.append(text(`${at}.prompt`));
  const answer = node('textarea');
  answer.rows = 5;
  answer.id = uniqueId('answer');
  const label = node('label', 'Your answer, in your own words');
  label.htmlFor = answer.id;
  const count = node('p', '', 'studio-help');
  count.id = uniqueId('answer-count');
  answer.setAttribute('aria-describedby', count.id);
  const compare = button('Compare with an expert\'s answer', () => {
    save();
    if (wordCount(answer.value) < minWords) return say(`Write at least ${minWords} words before you compare.`);
    host.compare(step.key);
    say('The expert\'s answer is shown below your answer.');
    // The button is gone now; focus goes to the answer that took its place.
    expertTitle.focus();
  });
  compare.setAttribute('aria-describedby', count.id);
  const expert = node('div', null, 'studio-exercise-expert');
  const expertTitle = node('h4', 'An expert\'s answer');
  expertTitle.tabIndex = -1;
  const list = choices('Check your answer against it', 'studio-exercise-self-check');
  const boxes = Array.from({ length: checks }, (_, index) => {
    const box = node('input');
    box.type = 'checkbox';
    box.id = uniqueId('check');
    box.addEventListener('change', () => host.selfCheck(step.key, index, box.checked));
    const boxLabel = node('label');
    boxLabel.htmlFor = box.id;
    boxLabel.append(inline(`${at}.check.${index}`));
    const row = node('div', null, 'studio-exercise-option');
    row.append(box, boxLabel);
    list.append(row);
    return box;
  });
  expert.append(expertTitle, text(`${at}.expert`), ...(checks ? [list, node('p', 'This list is for you. It is not scored.', 'studio-help')] : []));
  element.append(prompt, label, answer, count, actions(compare), expert);

  // The answer is saved a moment after typing stops, and when the field is left.
  let pending;
  function save() {
    window.clearTimeout(pending);
    pending = undefined;
    if (answer.value !== (host.progress().written[step.key]?.text ?? '')) host.write(step.key, answer.value);
  }
  function showCount() {
    const words = wordCount(answer.value);
    const enough = words >= minWords;
    count.textContent = `${words} ${words === 1 ? 'word' : 'words'}. ${enough ? 'Enough to compare.' : `Write at least ${minWords} to compare.`}`;
    compare.setAttribute('aria-disabled', String(!enough));
  }
  answer.addEventListener('input', () => {
    showCount();
    window.clearTimeout(pending);
    pending = window.setTimeout(save, 600);
  });
  answer.addEventListener('blur', save);

  function refresh() {
    const written = host.progress().written[step.key];
    if (document.activeElement !== answer && pending === undefined) answer.value = written?.text ?? '';
    showCount();
    const compared = written?.compared === true;
    expert.hidden = !compared;
    compare.hidden = compared;
    boxes.forEach((box, index) => { box.checked = written?.selfCheck?.[index] === true; });
  }

  refresh();
  return { node: element, refresh, flush: save };
}

const verdicts = { passed: 'Passed', 'not-yet': 'Not yet', 'could-not-run': 'Could not run' };

/** What a row says was measured, in the words the Requirements view uses. */
function measuredWords({ actual, unit, detail }) {
  return [actual === undefined ? null : `Observed ${number(actual)} ${unit}`, detail].filter(Boolean).join(' · ');
}

/**
 * The tests of a step: **Test my work**, one row for each listed test with its verdict as a word, what a test that
 * shows its measure measured, a count of the scenarios that are checked without being listed, and the hints of the
 * tests that failed. A press that gives no results says why in a line above the rows. `brief()` says in one line how
 * the tests went, for the chip that Hide exercise panel leaves; `onTested()` is called whenever that line changes.
 */
export function testsElement({ host, step, text, inline, say, root, onTested }) {
  const at = `step.${step.key}.test`;
  const element = section('studio-exercise-tests', 'Tests');
  const run = button('Test my work', test);
  run.classList.add('studio-primary');
  run.dataset.studioExerciseTest = '';
  const notice = node('p', '', 'studio-exercise-test-notice');
  notice.hidden = true;
  const summary = node('p', '', 'studio-exercise-summary');
  const stale = node('p', 'From an earlier design. Test again to judge the design as it is now.', 'studio-exercise-stale');
  const rows = node('ul', null, 'studio-exercise-rows');
  rows.setAttribute('aria-label', 'Test results');
  const reason = node('p', '', 'studio-exercise-reason');
  const unlisted = node('p', '', 'studio-exercise-unlisted');
  const scope = node('p', 'A passed test holds for its tested workload only.', 'studio-help');
  const hints = node('details', null, 'studio-exercise-hints');
  const hintsSummary = node('summary', 'Hints');
  const hintsBody = node('div', null, 'studio-exercise-hints-body');
  hints.append(hintsSummary, hintsBody);
  element.append(actions(run), notice, summary, stale, rows, reason, unlisted, scope, hints);
  let shown;
  let running = false;

  /** The name of a test: a scenario of the given design by its title, which opens it in Requirements; else its description. */
  function nameOf(listed) {
    if (listed.kind !== 'modeled') {
      const name = node('span', null, 'studio-exercise-test-name');
      name.append(inline(`${at}.${listed.id}.description`));
      return name;
    }
    const open = button(listed.title, () => {
      host.openView('requirements');
      findTourTarget(root, { scenario: listed.scenario })?.click();
    });
    open.classList.add('studio-exercise-test-name', 'studio-exercise-scenario');
    open.setAttribute('aria-label', `${listed.title}: open this scenario in Requirements`);
    return open;
  }

  function rowOf(listed, result) {
    const item = node('li', null, 'studio-exercise-row');
    const status = result?.status;
    const verdict = node('strong', status ? verdicts[status] : 'Not tested', 'studio-exercise-verdict');
    if (status) item.dataset.studioExerciseVerdict = status;
    item.append(verdict, nameOf(listed));
    if (result?.target) item.append(node('span', `Target: ${result.target}. ${measuredWords(result.measured ?? {})}`, 'studio-exercise-measure'));
    return item;
  }

  function showHints(results) {
    const listed = results.flatMap(result => result.hints);
    hints.hidden = listed.length === 0;
    hintsSummary.textContent = `Hints (${listed.length})`;
    hintsBody.replaceChildren(...listed.map(({ title, key }, index) => {
      const hint = node('div', null, 'studio-exercise-hint');
      hint.append(node('h4', title ?? `Hint ${index + 1}`), text(key));
      return hint;
    }));
    if (!listed.length) hints.open = false;
  }

  function refresh() {
    const last = host.lastTest(step.key);
    const state = JSON.stringify([last?.rows, last?.stale, last?.summary.text]);
    if (state === shown) return;
    shown = state;
    const results = last?.rows ?? [];
    rows.replaceChildren(...step.tests.map(listed => rowOf(listed, results.find(result => result.id === listed.id))));
    stale.hidden = !last?.stale;
    summary.textContent = last ? last.summary.text : '';
    summary.hidden = !last;
    // One reason shared by every row is said once under the rows.
    const reasons = [...new Set(results.map(result => result.reason).filter(Boolean))];
    reason.textContent = reasons.join(' ');
    reason.hidden = !reasons.length;
    // Before the first run the scenarios that are not listed are counted here; after it, the summary counts them.
    unlisted.hidden = Boolean(last) || !step.hiddenCount;
    unlisted.textContent = `${step.hiddenCount} more ${step.hiddenCount === 1 ? 'scenario is' : 'scenarios are'} checked without being listed.`;
    showHints(results);
  }

  /** Show and say why the last press of Test my work gave no results; '' takes the line away. */
  function tell(sentence) {
    notice.textContent = sentence;
    notice.hidden = !sentence;
    if (sentence) say(sentence);
  }

  /** In one line: that the tests run, why the last press gave no results, or how the last run went. */
  function brief() {
    if (running) return 'Testing…';
    if (!notice.hidden) return notice.textContent;
    const last = host.lastTest(step.key);
    return last ? `${last.summary.text}${last.stale ? ' From an earlier design.' : ''}` : '';
  }

  async function test() {
    if (running) return;
    running = true;
    run.setAttribute('aria-disabled', 'true');
    run.textContent = 'Testing…';
    tell('');
    say('Testing your design.');
    onTested?.();
    try {
      const outcome = await host.test(step.key);
      if (outcome.discarded) tell('The design changed while it was being tested. Test again.');
      else if (!outcome.busy) say(outcome.summary.text);
    } catch (error) {
      tell(`The tests could not run: ${error instanceof Error ? error.message : 'an error occurred'}`);
    } finally {
      running = false;
      run.removeAttribute('aria-disabled');
      run.textContent = 'Test my work';
      refresh();
      onTested?.();
    }
  }

  refresh();
  return { node: element, refresh, test, brief };
}

/**
 * A knowledge check, drawn by the tutorial's quiz engine (`window.SebookQuiz`, js/tutorial-quiz.js). It counts as passed
 * as soon as the last question is answered with the passing score. The engine's own Continue, and its Skip where the
 * exercise does not require its knowledge checks, do what Next does (`onContinue`).
 */
export function quizElement({ host, step, say, last, onContinue }) {
  const element = section('studio-exercise-quiz', 'Knowledge check');
  const passed = node('p', 'You passed this knowledge check.', 'studio-exercise-passed');
  const again = button('Take the knowledge check again', mount);
  const quiz = node('div', null, 'studio-exercise-quiz-host');
  element.append(passed, actions(again), quiz);
  const total = step.quiz.questions.length;
  // Without require_quiz the engine says that passing is optional, and offers Skip.
  const optional = host.exercise.requireQuiz === false;
  // The last check finishes nothing by itself: the panel's Finish does.
  const finalWords = {
    gate: `Score ${Math.round(step.quiz.min_score * 100)}% or more to finish the exercise`,
    passed: 'Knowledge check passed. Press Finish to finish the exercise.',
    status: '✓ Passed',
  };
  let mounted = false;

  function mount() {
    mounted = true;
    let answered = 0;
    let correct = 0;
    const credit = () => {
      if (answered < total || correct / total < step.quiz.min_score) return;
      host.passQuiz(step.key);
      say('Knowledge check passed.');
    };
    window.SebookQuiz.mount({
      hostEl: quiz, stepIndex: step.number - 1, quiz: step.quiz, isFinalQuiz: last, finalWords,
      allowSkip: optional,
      onSkip: () => onContinue(),
      onAnswer({ isCorrect }) {
        answered += 1;
        if (isCorrect) correct += 1;
        credit();
      },
      // The engine's Continue button, or the end of a required last check, which only credits it.
      onPass() {
        host.passQuiz(step.key);
        if (!last || optional) onContinue();
      },
    });
    // Try Again starts the count over.
    quiz.querySelector('.restart-btn')?.addEventListener('click', () => { answered = 0; correct = 0; });
    refresh();
  }

  function refresh() {
    const done = host.progress().quizzes.includes(step.key);
    passed.hidden = !done;
    again.parentElement.hidden = !done || mounted;
    quiz.hidden = !mounted;
  }

  if (!host.progress().quizzes.includes(step.key)) mount();
  else refresh();
  return { node: element, refresh };
}
