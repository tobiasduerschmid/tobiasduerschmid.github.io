/**
 * The five steps of an exercise as states, and the one next action. Generic
 * over exercise content: each step supplies `done(products, view)` and
 * `next(products, view)`, and the exercise supplies its `finished` line.
 * A step opens when every step before it is done, so a product changed in an
 * earlier step (a new design option, a removed pin) reopens that step and
 * locks the ones after it.
 */

export function openStep(exercise, products, view) {
  return exercise.steps.find(step => !step.done(products, view))?.id ?? 'finished';
}

export function stepStates(exercise, products, view) {
  const open = openStep(exercise, products, view);
  const openIndex = exercise.steps.findIndex(step => step.id === open);
  return exercise.steps.map(({ id, label }, index) => ({
    id, label,
    state: openIndex === -1 || index < openIndex ? 'done' : index === openIndex ? 'open' : 'locked',
  }));
}

export function nowLine(exercise, products, view) {
  const stepId = openStep(exercise, products, view);
  if (stepId === 'finished') return { stepId, ...exercise.finished };
  const { text, where } = exercise.steps.find(step => step.id === stepId).next(products, view);
  return { stepId, text: 'Next: ' + text, where };
}
