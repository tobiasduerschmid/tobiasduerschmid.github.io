/**
 * The five steps of an exercise as states, and the one next action. Generic
 * over exercise content: each step supplies `done(products, view)` and
 * `next(products, view)`, and the exercise supplies its `finished` line.
 * A step opens when every step before it is done, so a product changed in an
 * earlier step (a new design option, a removed pin) reopens that step and
 * locks the ones after it.
 *
 * Two gates hold for every exercise, on top of its own steps:
 * - Listen's preface: `view.preface.pending` lists what comes before the card at the start of an exercise (crew
 *   check-ins, decisions called in), each `{ kind, text, where }`. Listen is done only once it is empty, and its
 *   Now line names the first pending item before anything on the card.
 * - Predicted cells: a quality impact table column with `predict` keeps Decide open until the student has
 *   predicted it (`products.decide.predictions[columnId]`), right or wrong.
 * - The table's question: an exercise's `table.question` keeps Decide open until answered right
 *   (`products.decide.tableAnswer`).
 */

const pendingPreface = view => view?.preface?.pending ?? [];
const pendingPredictions = (exercise, products) => (exercise.table?.columns ?? [])
  .filter(column => column.predict && !products.decide?.predictions?.[column.id]);

// An exercise may ask one question about its table (`table.question`), answered right before the record.
const tableQuestionOpen = (exercise, products) => Boolean(exercise.table?.question) && products.decide?.tableAnswer?.correct !== true;

const gates = {
  listen: (exercise, products, view) => pendingPreface(view).length === 0,
  decide: (exercise, products) => pendingPredictions(exercise, products).length === 0 && !tableQuestionOpen(exercise, products),
};

/** Whether step `stepId` is done, with the gates every exercise shares. */
export function stepDone(exercise, stepId, products, view) {
  const step = exercise.steps.find(item => item.id === stepId);
  return (gates[stepId]?.(exercise, products, view) ?? true) && step.done(products, view);
}

function stepNext(exercise, step, products, view) {
  if (step.id === 'listen') {
    const [first] = pendingPreface(view);
    if (first) return { text: first.text, where: first.where };
  }
  if (step.id === 'decide' && step.done(products, view)) {
    const [column] = pendingPredictions(exercise, products);
    if (column) return { text: 'predict the table’s cell for ' + column.scenario.toLowerCase(), where: 'Decide' };
    if (tableQuestionOpen(exercise, products)) return { text: 'answer the question about the table', where: 'Decide' };
  }
  return step.next(products, view);
}

export function openStep(exercise, products, view) {
  return exercise.steps.find(step => !stepDone(exercise, step.id, products, view))?.id ?? 'finished';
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
  const { text, where } = stepNext(exercise, exercise.steps.find(step => step.id === stepId), products, view);
  return { stepId, text: 'Next: ' + text, where };
}

/** The open step's next action without the "Next: " prefix, for a view that explains an unfinished step. */
export function nextAction(exercise, stepId, products, view) {
  return stepNext(exercise, exercise.steps.find(step => step.id === stepId), products, view);
}

/**
 * How many of the exercise's questions the student answered, and how many were right at the first try, for the
 * debrief. Each question is a path into the products (`['diagnose', 'questions', 'blocker']`); an answer is
 * `{ choice, correct, tries }`, and a question never asked is not counted.
 */
export function firstTries(exercise, products) {
  const answers = exercise.questions.map(path => path.reduce((value, key) => value?.[key], products)).filter(Boolean);
  return { asked: answers.length, right: answers.filter(answer => answer.correct === true && answer.tries === 1).length };
}
