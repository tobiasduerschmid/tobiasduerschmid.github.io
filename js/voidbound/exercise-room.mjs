/**
 * The exercise room: the step rail, the Now line, Continue and the toolbar
 * around one step view. It owns no products. `getState()` returns
 * `{ voyage, products, view }` from the flow that does, and every step view
 * is `render(container, ctx) → { dispose(), update?(), missing?() }`; the room calls
 * update() on every refresh, and missing() → { text, focus } when Continue is pressed early.
 *
 * ctx = { exercise, stepId, getState, refresh, studioArea, coach, instrumentArea, ...services }
 * `onShown(stepId)` runs after a step's view is mounted; `signal` removes the room's listeners when the exercise
 * the room was mounted for gives way to the next one. `labels` names the steps on the rail and in the heading, for an
 * exercise played as places (the place names); without it each step's own label is shown. Every view also gets
 * `ctx.leave()`, what Continue does, for a view that offers its own way on (a place's leave button).
 * `services` are whatever the flow passes to share with its views (the exercise's entry and scenario, saving a
 * change, opening an interview, the handbook), so the room stays generic.
 */
import { stepStates, openStep, nowLine, nextAction, stepDone as loopStepDone } from './exercise-loop.mjs';
import { element } from './console.mjs';

export function mountExerciseRoom({ exercise, getState, views, labels = {}, services = {}, onBridge, onHandbook, onSheet, onShown, signal }) {
  const placed = Boolean(exercise.places);
  const room = document.querySelector('#exercise-room');
  const rail = room.querySelector('#exercise-steps');
  const railNote = room.querySelector('[data-rail-note]');
  const heading = room.querySelector('#exercise-step-title');
  const body = room.querySelector('[data-step-body]');
  const continueButton = room.querySelector('#exercise-continue');
  const continueNote = room.querySelector('[data-continue-note]');
  const studioArea = room.querySelector('.exercise-studio');
  const coach = room.querySelector('#exercise-coach');
  const instrumentArea = room.querySelector('#exercise-instrument');
  let shown = null;
  let mounted = null;

  room.querySelector('#exercise-title').textContent = 'Exercise ' + exercise.number + ': ' + exercise.title;

  const states = () => {
    const { products, view } = getState();
    return stepStates(exercise, products, view).map(step => ({ ...step, label: labels[step.id] ?? step.label }));
  };
  const labelOf = stepId => labels[stepId] ?? exercise.steps.find(step => step.id === stepId).label;

  function renderRail() {
    const list = states();
    rail.replaceChildren(...list.map((step, index) => {
      const item = element('li');
      const control = element('button', '', 'exercise-rail-step');
      control.type = 'button';
      control.dataset.state = step.state;
      control.append(element('span', step.label, 'exercise-rail-name'), ' ', element('span', step.state, 'exercise-rail-state'));
      if (step.id === shown) control.setAttribute('aria-current', 'step');
      if (step.state === 'locked') control.setAttribute('aria-disabled', 'true');
      control.addEventListener('click', () => {
        if (step.state !== 'locked') return show(step.id);
        railNote.textContent = step.label + ' opens after ' + list[index - 1].label + '.';
      });
      item.append(control);
      return item;
    }));
  }

  // While the student is still on a finished step, the Now line points to Continue, not past it.
  function shownStepLine() {
    const index = exercise.steps.findIndex(step => step.id === shown);
    const following = exercise.steps[index + 1];
    if (!following) return exercise.finished;
    return { text: labelOf(exercise.steps[index].id) + ' is done. Continue to ' + labelOf(following.id) + '.', where: '' };
  }

  function renderNow() {
    const { products, view } = getState();
    const line = shown && stepDone(shown) ? shownStepLine() : nowLine(exercise, products, view);
    room.querySelector('[data-now-text]').textContent = line.text;
    room.querySelector('[data-now-where]').textContent = line.where ? '(' + line.where + ')' : '';
  }

  function renderToolbar() {
    const unread = getState().voyage.handbook.unread.length;
    room.querySelector('[data-unread]').textContent = unread ? unread + ' new' : '';
  }

  function stepDone(stepId) {
    const { products, view } = getState();
    return loopStepDone(exercise, stepId, products, view);
  }

  // A view may offer update() to show changed products without rebuilding, which keeps focus in place.
  function refresh() {
    mounted?.update?.();
    renderRail();
    renderNow();
    renderToolbar();
    // Continue stays operable while a step is unfinished, so that pressing it can say what is missing.
    continueButton.setAttribute('aria-disabled', String(!shown || !stepDone(shown)));
    if (shown && stepDone(shown)) continueNote.textContent = '';
  }

  function show(stepId) {
    mounted?.dispose();
    railNote.textContent = '';
    continueNote.textContent = '';
    shown = stepId;
    // The Design step lays the room out around the Studio frame (voidbound-exercise.css); a place keeps its own
    // layout (voidbound-place.css), so the room then names no step.
    if (placed) delete room.dataset.step;
    else room.dataset.step = stepId;
    heading.textContent = labelOf(stepId);
    studioArea.hidden = true;
    body.replaceChildren();
    mounted = views[stepId]?.(body, {
      ...services, exercise, stepId, getState, refresh, studioArea, coach, instrumentArea, leave: goOn,
    }) ?? null;
    refresh();
    heading.focus();
    onShown?.(stepId);
  }

  function open(stepId) {
    if (!room.open) room.showModal();
    const { products, view } = getState();
    const next = stepId ?? openStep(exercise, products, view);
    show(next === 'finished' ? exercise.steps.at(-1).id : next);
  }

  function close() {
    mounted?.dispose();
    mounted = null;
    shown = null;
    if (room.open) room.close();
  }

  function leave(reason) {
    close();
    onBridge(reason);
  }

  function explainUnfinished() {
    const step = exercise.steps.find(item => item.id === shown);
    const { products, view } = getState();
    const missing = mounted?.missing?.();
    const next = nextAction(exercise, step.id, products, view);
    continueNote.textContent = labelOf(step.id) + ' is not finished. ' +
      (missing?.text ?? 'Next: ' + next.text + (next.where ? ' (' + next.where + ').' : '.'));
    if (missing?.focus) {
      missing.focus.scrollIntoView({ block: 'center' });
      missing.focus.focus({ preventScroll: true });
    }
  }

  // Continue: the next step once this one is done, or the bridge after the last.
  function goOn() {
    if (!stepDone(shown)) return explainUnfinished();
    const index = exercise.steps.findIndex(step => step.id === shown);
    const following = exercise.steps[index + 1];
    if (following) show(following.id);
    else leave('finished');
  }
  continueButton.addEventListener('click', goOn, { signal });
  room.querySelector('[data-bridge]').addEventListener('click', () => leave('back'), { signal });
  room.addEventListener('cancel', event => {
    event.preventDefault();
    // Escape closes what is open first ("Why?", a follow-up, a disclosure), focus back on its key (usability review, 7).
    const open = [...room.querySelectorAll('[aria-expanded="true"]')].find(key => key.checkVisibility?.() ?? true);
    if (open) {
      open.click();
      open.focus({ preventScroll: true });
      return;
    }
    // On a board, Escape with nothing else to stop asks before it leaves: a stray press must not end the exercise.
    if (room.classList.contains('is-board') && !window.confirm('Leave the exercise for the bridge? Your work so far is kept.')) return;
    leave('back');
  }, { signal });
  room.querySelector('[data-handbook]').addEventListener('click', () => onHandbook(), { signal });
  room.querySelector('[data-sheet]').addEventListener('click', () => onSheet(), { signal });

  return { open, refresh, close, studioArea, coach, instrumentArea, shownStep: () => shown };
}
