import { crewRevision } from './crew-shaders.mjs';
import { motionControl } from './motion.mjs';
import { stopVoice } from './sound.mjs';

const panel = document.querySelector('#console');
const body = document.querySelector('#panel-body');

export function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function button(label, onClick, className) {
  const control = element('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

export function libraryButton() {
  const control = element('button', 'Ship library');
  control.type = 'button';
  control.dataset.library = '';
  control.setAttribute('aria-haspopup', 'dialog');
  return control;
}

export function template(id) {
  return document.getElementById(id).content.cloneNode(true);
}

export function showPanel(label, title, content) {
  document.querySelector('#panel-label').textContent = label;
  const heading = document.querySelector('#panel-title');
  heading.textContent = title;
  body.replaceChildren(content);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  heading.focus({ preventScroll: true });
}

export function closePanel() {
  stopVoice();
  panel.close();
}

function nextTask(stage) {
  if (!stage) return 'All 24 crew members are aboard. Review your decisions or download your project.';
  if (stage.exercise) return stage.exercise.nowLine().text;
  const { interview, step } = stage;
  if (step === 1) {
    const missing = interview.scenario.goals.filter(goal => !interview.covered(goal));
    return missing.length === 2
      ? 'Ask ' + missing[0].label + ' about the failure. Pin a clue from the reply.'
      : 'Pin a clue from ' + missing[0].label + ' to unlock the repair.';
  }
  if (step === 2) return 'Use the two clues to test a repair. Every simulation leaves the ship untouched.';
  if (step === 3) return 'Your design passed. Explain your decision so Kite can prepare the patch.';
  return 'Check Kite’s code against your requirements before deploying it.';
}

export function showMenu(restart, proceed, replay, stage, title = 'Game menu') {
  const content = template('menu-content');
  const next = content.querySelector('[data-continue]');
  content.querySelector('[data-current-task]').textContent = nextTask(stage);
  // Dead Air is rebuilt as a five-step exercise; missions 2 to 4 keep their four steps until they are rebuilt.
  const flow = stage?.exercise ? 'exercise' : 'missions';
  for (const part of content.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== flow;
  next.textContent = stage?.label ?? 'Debrief';
  next.addEventListener('click', proceed);
  content.querySelector('[data-resume]').addEventListener('click', closePanel);
  motionControl(content.querySelector('[data-reduce-motion]'));
  content.querySelector('[data-replay]').addEventListener('click', replay);
  content.querySelector('[data-restart]').addEventListener('click', restart);
  showPanel('Stargazer · Crew animation ' + crewRevision, title, content);
}

// An open modal makes the rest of the page inert, including the printable log.
// Restore the exact draft, focus and scroll position when print preview closes.
window.addEventListener('beforeprint', () => {
  stopVoice();
  const stack = [...document.querySelectorAll('dialog[open]:not(.sebook-confirmation)')];
  if (!stack.length) return;
  document.querySelector('.sebook-confirmation[open]')?.close();
  const restore = stack.reverse().map(dialog => {
    const focus = document.activeElement;
    const top = dialog.scrollTop;
    dialog.close();
    return () => {
      dialog.showModal();
      dialog.scrollTop = top;
      if (dialog.contains(focus)) focus.focus({ preventScroll: true });
    };
  });
  window.addEventListener('afterprint', () => {
    for (const reopen of restore.reverse()) reopen();
  }, { once: true });
});
