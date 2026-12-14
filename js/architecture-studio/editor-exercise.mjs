/**
 * The Exercise panel of an exercise page (_includes/architecture-studio-exercise.html): the step line, the steps list
 * with its two ways to start again, the step's text and what it asks for, Previous and Next, and the chip that Hide
 * exercise panel leaves. The panel shows what its host says (exercise-host.mjs) and asks the host for every change; it
 * renders from the exercise's public form and from the page's templates, never from the exercise file's own text.
 */
import { downloadDsl, fileName } from './editor-download.mjs';
import { node } from './editor-forms.mjs';
import { predictionElement, quizElement, testsElement, writtenElement } from './editor-exercise-elements.mjs';
import { elementsOf, stepDone } from './exercise-progress.mjs';

const elementMakers = { predict: predictionElement, written: writtenElement, tests: testsElement, quiz: quizElement };
const stepPattern = /(?:^#|&)step=([a-z0-9-]+)/;

/** Say on a page whose exercise file is faulty what is wrong with it, where the exercise would be. */
export function showExerciseFault(root, fault) {
  const panel = root.querySelector('[data-studio-exercise-panel]');
  panel.querySelector('[data-studio-exercise-step]').textContent = 'This exercise could not be opened';
  const body = panel.querySelector('[data-studio-exercise-body]');
  body.replaceChildren(node('p', `Its file has a fault: ${fault}`), node('p', 'The Studio below is open without an exercise, and nothing is saved.'));
  for (const control of panel.querySelectorAll('[data-studio-exercise-tools], [data-studio-exercise-hide], [data-studio-exercise-more]')) control.hidden = true;
  panel.hidden = false;
}

export function mountStudioExercise(root, host) {
  const panel = root.querySelector('[data-studio-exercise-panel]');
  const find = name => panel.querySelector(`[data-studio-exercise-${name}]`);
  const { exercise } = host;
  const stepLine = find('step');
  const body = find('body');
  const instructions = find('instructions');
  const elementsBox = find('elements');
  const previous = find('previous');
  const next = find('next');
  const lock = find('lock');
  const status = find('status');
  const stepsPopover = find('steps');
  const stepList = find('step-list');
  const hide = find('hide');
  const more = find('more');
  const chipTest = find('chip-test');
  const chipResult = find('chip-result');
  const finished = find('finished');
  const print = find('print');
  const lastIndex = exercise.steps.length - 1;
  // The step on screen, and what it asks for as { node, refresh, flush?, test? }.
  let shownIndex = -1;
  let parts = [];

  /** The content of the page's template `key`, as a fragment; an empty one for a key the page has no template for. */
  function text(key) {
    const template = root.querySelector(`template[data-studio-exercise-md="${CSS.escape(key)}"]`);
    return template ? template.content.cloneNode(true) : document.createDocumentFragment();
  }
  /** The same as inline content: a text of one paragraph without its paragraph, for a label or a row. */
  function inline(key) {
    const content = text(key);
    const only = content.children.length === 1 && content.firstElementChild.tagName === 'P' ? content.firstElementChild : null;
    if (!only) return content;
    const fragment = document.createDocumentFragment();
    fragment.append(...only.childNodes);
    return fragment;
  }
  /** Say `sentence` to screen readers, without moving focus. */
  function say(sentence) {
    status.textContent = '';
    window.requestAnimationFrame(() => { status.textContent = sentence; });
  }

  function stepState(index, progress) {
    if (index === progress.step) return 'current';
    if (index > host.unlockedThrough()) return 'locked';
    return stepDone(exercise, progress, exercise.steps[index]) ? 'done' : 'open';
  }

  function renderSteps() {
    const progress = host.progress();
    stepList.replaceChildren(...exercise.steps.map((step, index) => {
      const state = stepState(index, progress);
      const item = node('li');
      const open = node('button', null, 'studio-exercise-step-button');
      open.type = 'button';
      const minutes = step.estimatedMinutes ? `, about ${step.estimatedMinutes} min` : '';
      const words = { current: 'current step', locked: 'locked', done: 'done', open: 'open' }[state];
      open.append(node('span', step.title, 'studio-exercise-step-title'), node('span', ` (${words}${minutes})`, 'studio-exercise-step-state'));
      if (state === 'current') open.setAttribute('aria-current', 'step');
      if (state === 'locked') open.setAttribute('aria-disabled', 'true');
      open.addEventListener('click', () => {
        if (state === 'locked') return say('That step opens when the steps before it are done.');
        stepsPopover.open = false;
        go(index);
      });
      item.append(open);
      return item;
    }));
  }

  function renderNavigation() {
    const progress = host.progress();
    const reason = host.lockReason(progress.step);
    previous.setAttribute('aria-disabled', String(progress.step === 0));
    const last = progress.step === lastIndex;
    next.textContent = last ? 'Finish' : 'Next step';
    next.setAttribute('aria-disabled', String(Boolean(reason) || (last && progress.finished)));
    lock.textContent = reason;
    lock.hidden = !reason;
    finished.hidden = !progress.finished;
  }

  /**
   * The chip's own parts: Test my work where the step has tests, and a line that says how they went. While the panel
   * is a chip its rows are hidden, so without that line a press on the chip's button would show nothing.
   */
  function renderChip() {
    const tests = parts.find(part => part.test);
    chipTest.hidden = !tests;
    chipResult.textContent = tests?.brief() ?? '';
    chipResult.hidden = !chipResult.textContent;
  }

  /** Build the step at `index` and show it. */
  function renderStep(index, { focus = false } = {}) {
    for (const part of parts) part.flush?.();
    shownIndex = index;
    const step = exercise.steps[index];
    stepLine.textContent = `Exercise · Step ${step.number} of ${exercise.steps.length}: ${step.title}`;
    instructions.replaceChildren(text(`step.${step.key}.instructions`));
    const context = {
      host, step, text, inline, say, root, last: index === lastIndex,
      onContinue: advance,
      onTested: renderChip,
    };
    parts = elementsOf(step).map(element => elementMakers[element](context));
    if (host.instructor && step.solution) parts.push(solutionElement(step));
    elementsBox.replaceChildren(...parts.map(part => part.node));
    renderChip();
    body.scrollTop = 0;
    window.history.replaceState(null, '', `#step=${step.key}`);
    if (focus) stepLine.focus();
  }

  /** For an instructor: the step's solution, and a button that opens its design as a version to compare with. */
  function solutionElement(step) {
    const element = node('section', null, 'studio-exercise-element studio-exercise-solution');
    const title = node('h3', 'Solution');
    element.append(title, text(`step.${step.key}.solution`));
    if (step.solution.design) {
      const show = node('button', 'Show solution as a version');
      show.type = 'button';
      // What the last press did, on the page as well as to a screen reader.
      const outcome = node('p', '', 'studio-help');
      outcome.hidden = true;
      show.addEventListener('click', () => {
        let sentence;
        let failed = false;
        try {
          sentence = host.addSolution(step.key);
        } catch (error) {
          failed = true;
          sentence = error instanceof Error ? error.message : 'The solution could not be added.';
        }
        outcome.textContent = sentence;
        outcome.className = failed ? 'studio-exercise-reason' : 'studio-help';
        outcome.hidden = false;
        say(sentence);
      });
      element.append(show, outcome);
    }
    return { node: element, refresh() {} };
  }

  function refresh() {
    const progress = host.progress();
    if (progress.step !== shownIndex) renderStep(progress.step);
    else for (const part of parts) part.refresh();
    renderChip();
    renderSteps();
    renderNavigation();
  }

  /** Open the step at `index`, when it is unlocked. */
  function go(index) {
    if (!host.open(index)) return say('That step is still locked.');
    stepLine.focus();
    say(stepLine.textContent);
  }

  /**
   * What Next (Finish on the last step) does, and the knowledge check's own Continue: open the next step, or finish
   * the exercise. While the step still waits for something, Next takes the focus, and the reason beside it shows.
   */
  function advance() {
    const { step } = host.progress();
    const reason = host.lockReason(step);
    if (reason) {
      next.focus({ preventScroll: true });
      lock.scrollIntoView({ block: 'nearest' });
      say(reason);
      return;
    }
    if (step < lastIndex) {
      go(step + 1);
      return;
    }
    if (!host.progress().finished) {
      host.finish();
      say('You finished this exercise.');
      // The note that says so is the first thing in the panel's body: show it and give it focus.
      body.scrollTop = 0;
      finished.focus();
    }
  }

  previous.addEventListener('click', () => { if (host.progress().step > 0) go(host.progress().step - 1); });
  next.addEventListener('click', advance);

  // Hide exercise panel leaves a chip: the step line, Test my work where the step has tests, and Show exercise panel.
  hide.addEventListener('click', () => {
    const chip = panel.classList.toggle('is-chip');
    hide.textContent = chip ? 'Show exercise panel' : 'Hide exercise panel';
    hide.setAttribute('aria-expanded', String(!chip));
  });
  chipTest.addEventListener('click', () => parts.find(part => part.test)?.test());
  // On a phone the head shows the step line and Hide; More shows Steps and the links.
  more.addEventListener('click', () => {
    const open = panel.classList.toggle('is-more-open');
    more.setAttribute('aria-expanded', String(open));
  });

  async function reset(action, done) {
    stepsPopover.open = false;
    if (await action()) {
      say(done);
      stepLine.focus();
    } else {
      // Not confirmed: the button that asked is inside the closed list, so focus goes to what opens the list.
      stepsPopover.querySelector('summary').focus();
    }
  }
  find('given-back').addEventListener('click', () => reset(host.putGivenBack, 'The given design is back. Your answers are kept.'));
  find('start-over').addEventListener('click', () => reset(host.startOver, 'The exercise starts over.'));

  const earlier = host.earlierDesign();
  if (earlier !== null) {
    find('notice').hidden = false;
    find('notice-text').textContent = 'A design saved here earlier could not be opened as this exercise is now, so the given design is open. '
      + 'Download the earlier design now if you want to keep it: it is replaced as soon as this page saves your work.';
    const download = find('download-earlier');
    download.hidden = false;
    download.addEventListener('click', () => downloadDsl(earlier, fileName(exercise.title, 'earlier design')));
  }
  // An instructor's print view shows what a student's keeps back.
  if (host.instructor) print.href += '?instructor-mode=true';

  // The address names the step: a link to a locked step opens the furthest step that is open.
  const linked = stepPattern.exec(window.location.hash)?.[1];
  const linkedIndex = exercise.steps.findIndex(step => step.key === linked);
  if (linkedIndex >= 0 && linkedIndex !== host.progress().step) host.open(Math.min(linkedIndex, host.unlockedThrough()));

  host.onUpdate(refresh);
  panel.hidden = false;
  refresh();
}
