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
  return stage.exercise.nowLine().text;
}

function showCredits(back) {
  const content = template('credits');
  content.querySelector('[data-back]').addEventListener('click', back);
  showPanel('Stargazer', 'Credits', content);
}

/**
 * The game menu. `wholeStudio` ({ pressed(), set(on) }) is the exercises' "Show the whole Studio" toggle, saved with
 * the voyage (design section 22, rule 7). `guide` ({ available(), setting(), set(value) }) is Kite's "Guide me".
 */
export function showMenu(...choices) {
  const [restart, proceed, replay, stage, title = 'Game menu', wholeStudio, guide] = choices;
  const content = template('menu-content');
  // How to play: an exercise played on one board (board-view.mjs) has its three phases, the others their five steps.
  const onBoard = Boolean(stage?.exercise?.content?.()?.board);
  for (const part of content.querySelectorAll('[data-board-steps]')) part.hidden = !onBoard;
  for (const part of content.querySelectorAll('[data-five-steps]')) part.hidden = onBoard;
  // "Guide me": Kite's three settings, shown only while the open exercise has a guide (guide.mjs).
  const guideSetting = content.querySelector('[data-guide-setting]');
  if (guide?.available()) {
    for (const input of guideSetting.querySelectorAll('input')) {
      input.checked = input.value === guide.setting();
      input.addEventListener('change', () => guide.set(input.value));
    }
  } else guideSetting.hidden = true;
  const next = content.querySelector('[data-continue]');
  content.querySelector('[data-current-task]').textContent = nextTask(stage);
  const toggle = content.querySelector('[data-whole-studio]');
  if (wholeStudio) {
    toggle.setAttribute('aria-pressed', String(wholeStudio.pressed()));
    toggle.addEventListener('click', () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      wholeStudio.set(on);
      toggle.setAttribute('aria-pressed', String(on));
    });
  } else toggle.closest('.menu-whole-studio').hidden = true;
  next.textContent = stage?.label ?? 'Debrief';
  next.addEventListener('click', proceed);
  content.querySelector('[data-resume]').addEventListener('click', closePanel);
  motionControl(content.querySelector('[data-reduce-motion]'));
  content.querySelector('[data-replay]').addEventListener('click', replay);
  content.querySelector('[data-restart]').addEventListener('click', restart);
  content.querySelector('[data-credits]').addEventListener('click', () => showCredits(() => showMenu(...choices)));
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
