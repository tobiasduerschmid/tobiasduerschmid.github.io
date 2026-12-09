import { designPath, startCardAction } from './design-path.mjs';
import { closesFirst, studioEscape } from './escape-order.mjs';

const stateWords = new Map([
  ['todo', 'Not started'], ['attention', 'Needs attention'], ['defaults', 'Uses defaults'],
  ['done', 'Done'], ['locked', 'After the first run'], ['open', 'Open'],
]);

// Each state has its own shape, so the icon never depends on color alone. Filled parts are marked true.
const ring = ['M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2z'];
const stateIcons = new Map([
  ['todo', [ring]],
  ['attention', [ring, ['M8 4.75v3.6M8 11.1v.15']]],
  ['defaults', [ring, ['M8 2a6 6 0 0 1 0 12z', true]]],
  ['done', [ring, ['M5.1 8.2 7.1 10.2 10.9 6.1']]],
  ['locked', [['M4.25 7.25h7.5v6.25h-7.5z'], ['M5.9 7.25V5.4a2.1 2.1 0 0 1 4.2 0v1.85']]],
  ['open', [ring, ['M4.9 8h5.6M8.3 5.7 10.6 8l-2.3 2.3']]],
]);

function stateIcon(document, state) {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('class', 'studio-guide-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  for (const [shape, filled] of stateIcons.get(state)) {
    const path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', shape);
    if (filled) path.setAttribute('class', 'studio-guide-icon-fill');
    icon.append(path);
  }
  return icon;
}

/** A step button only takes the student to its step; the action button performs the next step's action. */
function navigationFor(action) {
  if (action.kind === 'add') return { ...action, kind: 'view' };
  if (action.kind === 'run') return { label: action.label, kind: 'view', view: 'results' };
  return action;
}

/**
 * Render the design path as a chip showing the current step and a mark per step, with the next action as a button,
 * and wire the calls to action of the empty Architecture canvas. Activating the chip opens the steps and the
 * advice for the next one as a popover above it; Escape closes it, returning focus to the chip.
 * host.act(action, stepId) performs a design-path action; host.openProject() offers the example designs.
 */
export function mountStudioGuide(root, host) {
  const document = root.ownerDocument;
  const guide = root.querySelector('[data-studio-guide]');
  const overview = guide.querySelector('[data-studio-guide-overview]');
  const chipText = guide.querySelector('[data-studio-guide-summary]');
  const marks = guide.querySelector('[data-studio-guide-marks]');
  const list = guide.querySelector('[data-studio-guide-steps]');
  const advice = guide.querySelector('[data-studio-guide-advice]');
  const action = guide.querySelector('[data-studio-guide-action]');
  const start = root.querySelector('[data-studio-start]');
  const startRequirements = start.querySelector('[data-studio-start-requirements]');
  // Define a component type while the design has none, then Place a component (startCardAction).
  const startFirstPart = start.querySelector('[data-studio-start-first-part]');
  const steps = new Map();
  let path;
  let firstPart;

  const currentStep = id => path.steps.find(step => step.id === id);

  function addStep({ id, label, state }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'studio-guide-step';
    button.dataset.studioGuideStep = id;
    button.dataset.state = state;
    const name = document.createElement('span');
    name.className = 'studio-guide-step-label';
    name.textContent = label;
    const word = document.createElement('span');
    word.className = 'studio-guide-step-state';
    const icon = stateIcon(document, state);
    // The space keeps the visible label and state two words, as the accessible name has them.
    button.append(icon, name, ' ', word);
    button.addEventListener('click', () => {
      host.act(navigationFor(currentStep(id).action), id);
      closeSteps();
    });
    const item = document.createElement('li');
    item.append(button);
    list.append(item);
    const parts = { button, icon, word };
    steps.set(id, parts);
    return parts;
  }

  function showState(parts, state) {
    if (parts.button.dataset.state === state) return;
    parts.button.dataset.state = state;
    const icon = stateIcon(document, state);
    parts.icon.replaceWith(icon);
    parts.icon = icon;
  }

  const chip = overview.querySelector('summary');

  /** Close the steps; focus left inside them returns to the chip. */
  function closeSteps() {
    const hadFocus = overview.contains(document.activeElement) && document.activeElement !== chip;
    overview.open = false;
    if (hadFocus) chip.focus();
  }

  function renderChip() {
    const index = path.steps.findIndex(step => step.id === path.next);
    chipText.textContent = `Step ${index + 1} of ${path.steps.length}: ${path.steps[index].label}`;
    marks.replaceChildren(...path.steps.map(step => {
      const mark = document.createElement('span');
      mark.className = 'studio-guide-mark';
      mark.dataset.state = step.state;
      if (step.id === path.next) mark.dataset.current = '';
      return mark;
    }));
  }

  function render() {
    renderChip();
    for (const step of path.steps) {
      const parts = steps.get(step.id) ?? addStep(step);
      showState(parts, step.state);
      const word = stateWords.get(step.state);
      parts.word.textContent = word;
      // The name starts with the visible text, label then state, so a student can speak what they see (WCAG 2.5.3).
      parts.button.setAttribute('aria-label', `${step.label} ${word}, ${step.status}`);
      if (step.id === path.next) parts.button.setAttribute('aria-current', 'step');
      else parts.button.removeAttribute('aria-current');
    }
    const next = currentStep(path.next);
    startRequirements.hidden = next.id !== 'requirements';
    startFirstPart.textContent = firstPart.label;
    startFirstPart.classList.toggle('studio-primary', startRequirements.hidden);
    advice.textContent = next.advice;
    action.textContent = next.action.label;
    // The toolbar keeps the bare name Run simulation; this one says it is the path's suggestion.
    action.setAttribute('aria-label', `${next.action.label}, next step`);
  }

  action.addEventListener('click', () => {
    closeSteps();
    host.act(currentStep(path.next).action, path.next);
  });
  // On the document, wherever focus is (a pressed summary does not take focus in Safari), unless a dialog is open.
  document.addEventListener('keydown', event => {
    if (!overview.open || !studioEscape(root, event) || !closesFirst(root, overview)) return;
    event.preventDefault();
    overview.open = false;
    chip.focus();
  });
  document.addEventListener('pointerdown', event => {
    if (overview.open && event.target instanceof Node && !guide.contains(event.target)) overview.open = false;
  });
  startRequirements.addEventListener('click', () => host.act(currentStep('requirements').action, 'requirements'));
  startFirstPart.addEventListener('click', () => host.act(firstPart, firstPart.view === 'library' ? 'types' : 'architecture'));
  start.querySelector('[data-studio-start-example]').addEventListener('click', () => host.openProject());

  return {
    /** issues come from run validation; run is 'none', 'current' or 'stale'. */
    update({ model, issues, run }) {
      path = designPath(model, { issues, run });
      firstPart = startCardAction(model);
      render();
      guide.hidden = false;
    },
  };
}
