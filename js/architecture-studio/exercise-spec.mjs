/**
 * The rules of an exercise file (`_data/studio_exercises/<id>.yml`): what it must hold, the defaults it may leave out,
 * and what of it a page may show. Pure; the format is described in docs/architecture-studio-exercises.md.
 *
 * `checkExercise` reads the file as its YAML parses and returns the exercise the other exercise modules work with, or
 * throws an ExerciseError that names the place of the first fault. `exercisePublic` is the only form of an exercise a
 * panel renders from: it holds no measure, threshold, workload, fact, hint or solution.
 */
import { ensure } from './exercise-error.mjs';
import { givenFaults } from './exercise-given.mjs';
import { studioOffer } from './exercise-offer.mjs';
import { checkScenario, scenarioMetrics } from './scenario-checks.mjs';
import { expectFault } from './tour-expect.mjs';

export { ExerciseError } from './exercise-error.mjs';

const exerciseKeys = ['version', 'id', 'title', 'description', 'estimated_minutes', 'learning_objectives', 'interview',
  'require_tests', 'require_quiz', 'studio', 'start', 'given', 'workloads', 'steps'];
const startKeys = ['view', 'design'];
const stepKeys = ['key', 'title', 'estimated_minutes', 'instructions', 'views', 'predict', 'written', 'tests', 'quiz', 'solution'];
const predictionKeys = ['question', 'options'];
const optionKeys = ['text', 'resolved'];
const writtenKeys = ['prompt', 'min_words', 'expert', 'self_check'];
const testKeys = ['scenario', 'id', 'description', 'workloads', 'measure', 'expect', 'show', 'hints'];
const measureKeys = ['metric', 'workload', 'milestone', 'deadline_ms', 'threshold'];
const hintKeys = ['title', 'text', 'when'];
const solutionKeys = ['design', 'explanation'];

/** The views an exercise page can open first. */
export const exerciseViews = ['requirements', 'components', 'architecture', 'availability', 'deployment', 'workloads'];
/** The views a step may name for the panel to open: the ones a design is shown in, and Results. */
export const stepViews = [...exerciseViews, 'results'];
/** How much of a test's result a row shows. */
export const testShows = ['measure', 'verdict', 'hidden'];
/** The name that stands for the given design's own workloads and experiment. */
export const givenWorkloads = 'given';
/** The metrics a test can measure: the Studio's, without the one only a person can verify. */
const measuredMetrics = Object.keys(scenarioMetrics).filter(metric => scenarioMetrics[metric].unit);

const defaultMinWords = 15;
const defaultMinScore = 0.8;
const longestDescription = 200;
const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// A further scenario's id becomes the id of a Studio scenario, which starts with a letter and has at most 40 characters.
const scenarioId = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() !== '';
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isSlug = value => typeof value === 'string' && slug.test(value);
const withoutUndefined = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));

function onlyKeys(record, keys, where, what) {
  const unknown = Object.keys(record).find(key => !keys.includes(key));
  ensure(unknown === undefined, where, `Unknown key "${unknown}" in ${what}; use ${keys.join(', ')}.`);
}

/** The items of an optional list at `where`, each checked by `check(item, place)`. */
function listOf(list, where, say, check) {
  if (list === undefined) return [];
  ensure(Array.isArray(list), where, say);
  return list.map((item, index) => check(item, `${where}[${index}]`));
}

/** Run a Studio operation on text of the exercise file; what the Studio refuses is a fault at `where`. */
function inStudio(where, what, operation) {
  try {
    return operation();
  } catch (error) {
    return ensure(false, where, `${what}: ${error.message}`);
  }
}

/**
 * The exercise that `raw` (an exercise file as its YAML parses) describes, with its defaults filled in. `studio` is the
 * engine adapter of exercise-engine.mjs. Throws an ExerciseError at the first fault.
 */
export function checkExercise(raw, studio) {
  ensure(isRecord(raw), 'exercise', 'Write an exercise as a map.');
  onlyKeys(raw, exerciseKeys, 'exercise', 'an exercise');
  ensure(Number.isInteger(raw.version) && raw.version > 0, 'version', 'Give the exercise a version: a whole number from 1.');
  ensure(isSlug(raw.id), 'id', 'Write the id as lowercase words joined by hyphens, as the file is named.');
  ensure(isText(raw.title), 'title', 'Give the exercise a title.');
  ensure(isText(raw.description), 'description', 'Describe the exercise in a sentence or two.');
  ensure(isNumber(raw.estimated_minutes) && raw.estimated_minutes > 0, 'estimated_minutes', 'Estimate the minutes the exercise takes.');
  ensure(Array.isArray(raw.learning_objectives) && raw.learning_objectives.length > 0 && raw.learning_objectives.every(isText),
    'learning_objectives', 'List what a student will be able to do, one line each.');
  ensure(raw.interview === undefined || isSlug(raw.interview), 'interview', 'Name a stakeholder interview by its id.');
  for (const key of ['require_tests', 'require_quiz']) {
    ensure(raw[key] === undefined || typeof raw[key] === 'boolean', key, 'Write true or false.');
  }
  const offer = studioOffer(raw.studio);
  const start = checkStart(raw.start, studio);
  const given = checkGiven(raw.given, start.design);
  const sets = checkWorkloadSets(raw.workloads, start.design, studio);
  return withoutUndefined({
    version: raw.version, id: raw.id, title: raw.title, description: raw.description,
    estimatedMinutes: raw.estimated_minutes, objectives: raw.learning_objectives, interview: raw.interview,
    requireTests: raw.require_tests !== false, requireQuiz: raw.require_quiz !== false, instructor: false,
    offer, start, given, workloads: { ...raw.workloads }, steps: checkSteps(raw.steps, { start, sets, studio }),
  });
}

function checkStart(start, studio) {
  ensure(isRecord(start), 'start', 'Give the exercise its given design, as start: { design }.');
  onlyKeys(start, startKeys, 'start', 'start');
  const view = start.view ?? 'architecture';
  ensure(exerciseViews.includes(view), 'start.view', `Open one of ${exerciseViews.join(', ')}.`);
  ensure(isText(start.design), 'start.design', 'Write the given design in the Studio\'s text syntax.');
  const design = inStudio('start.design', 'The given design is not a design', () => studio.parseDesign(start.design));
  return { view, text: start.design, design };
}

function checkGiven(given, design) {
  return listOf(given, 'given', 'List the given parts, each with a path and a name.', (entry, where) => {
    const [fault] = givenFaults([entry], design);
    ensure(fault === undefined, where, fault);
    return { path: entry.path, name: entry.name };
  });
}

/** Each workload set applied to the given design, by name; `given` is the given design itself. */
function checkWorkloadSets(workloads = {}, design, studio) {
  ensure(isRecord(workloads), 'workloads', 'Write workloads as a map from a name to a Workloads block.');
  const sets = new Map([[givenWorkloads, design]]);
  for (const [name, text] of Object.entries(workloads)) {
    const where = `workloads.${name}`;
    ensure(name !== givenWorkloads, where, 'This name stands for the given design\'s own workloads; choose another.');
    ensure(isSlug(name), where, 'Name a workload set in lowercase words joined by hyphens.');
    ensure(isText(text), where, 'Write a workload set as a Workloads block in the Studio\'s text syntax.');
    sets.set(name, inStudio(where, 'The workload set does not apply to the given design', () => studio.applyWorkloads(design, text)));
  }
  return sets;
}

function checkSteps(steps, context) {
  ensure(Array.isArray(steps) && steps.length > 0, 'steps', 'Give the exercise at least one step.');
  const keys = new Set();
  const furtherIds = new Set();
  return steps.map((step, index) => {
    const where = `steps[${index}]`;
    ensure(isRecord(step), where, 'Write a step as a map.');
    onlyKeys(step, stepKeys, where, 'a step');
    ensure(isSlug(step.key), `${where}.key`, 'Give the step a key of lowercase words joined by hyphens.');
    ensure(!keys.has(step.key), `${where}.key`, `An earlier step has the key "${step.key}".`);
    keys.add(step.key);
    ensure(isText(step.title), `${where}.title`, 'Give the step a title.');
    ensure(step.estimated_minutes === undefined || (isNumber(step.estimated_minutes) && step.estimated_minutes > 0),
      `${where}.estimated_minutes`, 'Estimate the minutes the step takes.');
    ensure(isText(step.instructions), `${where}.instructions`, 'Write what the student reads in this step.');
    const { views } = step;
    ensure(views === undefined || (Array.isArray(views) && views.every(view => stepViews.includes(view)) && new Set(views).size === views.length),
      `${where}.views`, `List the views the step works in, each once, from ${stepViews.join(', ')}.`);
    return withoutUndefined({
      key: step.key, title: step.title, estimatedMinutes: step.estimated_minutes, number: index + 1, views,
      predict: step.predict === undefined ? undefined : checkPrediction(step.predict, `${where}.predict`),
      written: step.written === undefined ? undefined : checkWritten(step.written, `${where}.written`),
      tests: checkTests(step.tests, `${where}.tests`, furtherIds, context),
      quiz: step.quiz === undefined ? undefined : checkQuiz(step.quiz, `${where}.quiz`),
      solution: step.solution === undefined ? undefined : checkSolution(step.solution, `${where}.solution`, context.studio),
    });
  });
}

/** A prediction to lock in before a run: nothing marks an option right, and each says what the run shows about it. */
function checkPrediction(prediction, where) {
  ensure(isRecord(prediction) && isText(prediction.question), `${where}.question`, 'Write the question as text.');
  onlyKeys(prediction, predictionKeys, where, 'a prediction');
  const { options } = prediction;
  ensure(Array.isArray(options) && options.length >= 2 && options.length <= 4, `${where}.options`, 'Give a prediction two to four options.');
  options.forEach((option, index) => {
    const at = `${where}.options[${index}]`;
    ensure(isRecord(option) && isText(option.text), `${at}.text`, 'Write each option as text.');
    onlyKeys(option, optionKeys, at, 'an option');
    ensure(isText(option.resolved), `${at}.resolved`, 'Give every option what the run says to it, as resolved.');
  });
  return { options: options.length };
}

function checkWritten(written, where) {
  ensure(isRecord(written) && isText(written.prompt), `${where}.prompt`, 'Write what the student is asked to answer.');
  onlyKeys(written, writtenKeys, where, 'a written answer');
  const minWords = written.min_words ?? defaultMinWords;
  ensure(Number.isInteger(minWords) && minWords > 0, `${where}.min_words`, 'Write the fewest words an answer has, as a whole number.');
  ensure(isText(written.expert), `${where}.expert`, 'Write the expert\'s answer the student compares theirs with.');
  const selfCheck = listOf(written.self_check, `${where}.self_check`, 'List what a good answer contains, one line each.', (line, at) => {
    ensure(isText(line), at, 'Write each line of the self-check as text.');
    return line;
  });
  return { minWords, checks: selfCheck.length };
}

/** A knowledge check in the tutorial quiz schema; its questions are the quiz engine's to read. */
function checkQuiz(quiz, where) {
  ensure(isRecord(quiz) && isText(quiz.title), `${where}.title`, 'Give the knowledge check a title.');
  const minScore = quiz.min_score ?? defaultMinScore;
  ensure(isNumber(minScore) && minScore > 0 && minScore <= 1, `${where}.min_score`, 'Write the passing score as a share, above 0 and at most 1.');
  ensure(Array.isArray(quiz.questions) && quiz.questions.length > 0 && quiz.questions.every(isRecord),
    `${where}.questions`, 'Give the knowledge check at least one question.');
  return { ...quiz, min_score: minScore };
}

function checkSolution(solution, where, studio) {
  ensure(isRecord(solution) && isText(solution.explanation), `${where}.explanation`, 'Explain the repair.');
  onlyKeys(solution, solutionKeys, where, 'a solution');
  if (solution.design === undefined) return {};
  ensure(isText(solution.design), `${where}.design`, 'Write the repaired design in the Studio\'s text syntax.');
  inStudio(`${where}.design`, 'The solution is not a design', () => studio.parseDesign(solution.design));
  return { design: solution.design };
}

function checkTests(tests, where, furtherIds, context) {
  const listed = new Set();
  return listOf(tests, where, 'List the step\'s tests.', (test, at) => {
    const checked = checkTest(test, at, context);
    ensure(!listed.has(checked.id), at, `The step lists the test "${checked.id}" twice.`);
    listed.add(checked.id);
    if (checked.kind === 'further') {
      ensure(!furtherIds.has(checked.id), `${at}.id`, `An earlier step has a further scenario "${checked.id}"; give this one its own id.`);
      furtherIds.add(checked.id);
    }
    return checked;
  });
}

function checkTest(test, where, { start, sets }) {
  ensure(isRecord(test), where, 'Write a test as scenario: <id>, or as a further scenario with an id, a description and a measure.');
  onlyKeys(test, testKeys, where, 'a test');
  const modeled = test.scenario !== undefined;
  const show = test.show ?? (modeled ? 'measure' : 'verdict');
  ensure(testShows.includes(show), `${where}.show`, `Show one of ${testShows.join(', ')}.`);
  return {
    ...(modeled ? modeledTest(test, where, start.design) : furtherTest(test, where, sets)),
    show,
    expect: listOf(test.expect, `${where}.expect`, 'List the facts that must hold.', checkFact),
    hints: listOf(test.hints, `${where}.hints`, 'List the test\'s hints.', checkHint),
  };
}

/** A test of a scenario the given design models: the scenario brings its name, its workload and its measure. */
function modeledTest(test, where, design) {
  const own = ['id', 'description', 'workloads', 'measure'].find(key => test[key] !== undefined);
  ensure(own === undefined, `${where}.${own}`, 'A scenario of the given design brings its own name, workloads and measure; leave this out.');
  const scenario = (design.review?.scenarios ?? []).find(item => item.id === test.scenario);
  ensure(scenario !== undefined, `${where}.scenario`, `The given design has no scenario "${test.scenario}".`);
  const { status } = checkScenario(design, scenario);
  ensure(status === 'Ready to run', `${where}.scenario`,
    `A run cannot check the scenario "${test.scenario}" (${status}); give it a workload, a metric and a target.`);
  // The row of a modeled test is named as the Requirements view names its scenario.
  const title = scenario.title || scenario.quality || scenario.stimulus || scenario.id;
  return { id: test.scenario, kind: 'modeled', scenario: test.scenario, title, workloads: givenWorkloads };
}

/** A test of a scenario the viewer does not show, measured in the given design under a workload set. */
function furtherTest(test, where, sets) {
  ensure(typeof test.id === 'string' && scenarioId.test(test.id) && test.id.length <= 40, `${where}.id`,
    'Give a further scenario an id: lowercase words joined by hyphens, a letter first, at most 40 characters.');
  const given = sets.get(givenWorkloads);
  ensure(!(given.review?.scenarios ?? []).some(scenario => scenario.id === test.id), `${where}.id`,
    `The given design has a scenario "${test.id}"; test it as scenario: ${test.id}, or give this one its own id.`);
  ensure(isText(test.description) && test.description.length <= longestDescription, `${where}.description`,
    `Say what the scenario guards, in at most ${longestDescription} characters: the row of Test my work reads it.`);
  const workloads = test.workloads ?? givenWorkloads;
  ensure(sets.has(workloads), `${where}.workloads`, `Unknown workload set "${workloads}"; use ${[...sets.keys()].join(', ')}.`);
  const further = { id: test.id, kind: 'further', description: test.description, workloads, measure: checkMeasure(test.measure, `${where}.measure`) };
  checkBinding(further, `${where}.measure`, sets.get(workloads));
  return further;
}

function checkMeasure(measure, where) {
  ensure(isRecord(measure), where, 'Give a further scenario its measure: a metric, a workload and a threshold.');
  onlyKeys(measure, measureKeys, where, 'a measure');
  ensure(measuredMetrics.includes(measure.metric), `${where}.metric`, `Measure one of ${measuredMetrics.join(', ')}.`);
  ensure(isText(measure.workload), `${where}.workload`, 'Name the workload the measure reads.');
  ensure(measure.milestone === undefined || isText(measure.milestone), `${where}.milestone`, 'Name a milestone the workload observes.');
  ensure(measure.deadline_ms === undefined || (isNumber(measure.deadline_ms) && measure.deadline_ms > 0),
    `${where}.deadline_ms`, 'Write the deadline in milliseconds.');
  ensure(isNumber(measure.threshold) && measure.threshold >= 0, `${where}.threshold`,
    'Give the measure its threshold, in the unit the Studio shows for the metric.');
  return withoutUndefined({
    metric: measure.metric, workload: measure.workload, milestone: measure.milestone,
    deadlineMs: measure.deadline_ms, threshold: measure.threshold,
  });
}

/** A measure must find its workload and milestone in the design it runs in, and an on-time measure a deadline. */
function checkBinding(test, where, design) {
  const { metric, workload, milestone } = test.measure;
  const record = design.workloads.find(item => item.id === workload);
  ensure(record !== undefined, `${where}.workload`, `The workload set "${test.workloads}" has no workload "${workload}".`);
  if (milestone !== undefined) {
    ensure(scenarioMetrics[metric].milestone, `${where}.milestone`, `The metric ${metric} is not measured at a milestone; leave it out.`);
    ensure(record.observations?.some(item => item.id === milestone), `${where}.milestone`,
      `The workload "${workload}" observes no milestone "${milestone}".`);
  }
  const { status } = checkScenario(design, testScenario(test, design));
  ensure(status === 'Ready to run', `${where}.deadline_ms`, 'Give an on-time measure a deadline, or measure a workload that has one.');
}

/** A fact in the tour's expect language, about the design or its run. */
function checkFact(entry, where) {
  const fault = expectFault(entry) ?? (typeof entry.value === 'string' && /^(design|run)\./.test(entry.value) && entry.version === undefined
    ? undefined : 'Write a fact about the tested design or its run: a value that starts with design. or run.');
  ensure(fault === undefined, where, fault);
  return entry;
}

function checkHint(hint, where) {
  ensure(isRecord(hint) && isText(hint.text), `${where}.text`, 'Write the hint as text.');
  onlyKeys(hint, hintKeys, where, 'a hint');
  ensure(hint.title === undefined || isText(hint.title), `${where}.title`, 'Write the hint\'s title as text.');
  if (hint.when !== undefined) checkFact(hint.when, `${where}.when`);
  return withoutUndefined({ title: hint.title, text: hint.text, when: hint.when });
}

/**
 * The Studio scenario that `test` checks in `design`, the design the test runs in. A scenario modeled in the viewer is
 * the design's own record. A further scenario is a record made of its measure; the viewer never shows it, so its six
 * parts, which the Studio requires as text, each hold the description. An on-time measure without a deadline of its own
 * takes its milestone's, or else its workload's.
 */
export function testScenario(test, design) {
  if (test.kind === 'modeled') return design.review.scenarios.find(scenario => scenario.id === test.scenario);
  const { metric, workload, milestone, threshold } = test.measure;
  const record = design.workloads.find(item => item.id === workload);
  const timed = milestone === undefined ? record : record?.observations?.find(item => item.id === milestone);
  const told = test.description;
  return withoutUndefined({
    id: test.id, title: told, source: told, stimulus: told, environment: told, artifact: told, response: told, measure: told,
    workload, milestone, metric, threshold,
    deadlineMs: test.measure.deadlineMs ?? (metric === 'on-time' ? timed?.deadlineMs : undefined),
  });
}

/**
 * The exercise as an instructor meets it: every test is listed with its measure, no step waits for tests or a
 * knowledge check, and a step's solution is named.
 */
export function forInstructor(exercise) {
  return {
    ...exercise, requireTests: false, requireQuiz: false, instructor: true,
    steps: exercise.steps.map(step => ({ ...step, tests: step.tests.map(test => ({ ...test, show: 'measure' })) })),
  };
}

/**
 * What a page may show of an exercise, and all a panel renders from: the head, and for each step what it asks for. A
 * test is listed by its id, kind and `show`, and a scenario of the given design by its title as well; a hidden test is
 * only counted.
 */
export function exercisePublic(exercise) {
  const { version, id, title, description, estimatedMinutes, interview, requireTests, requireQuiz, instructor } = exercise;
  return withoutUndefined({
    version, id, title, description, estimatedMinutes, interview, requireTests, requireQuiz, instructor,
    steps: exercise.steps.map(step => publicStep(step, instructor)),
  });
}

function publicStep(step, instructor) {
  const listed = step.tests.filter(test => test.show !== 'hidden');
  return withoutUndefined({
    key: step.key, title: step.title, number: step.number, estimatedMinutes: step.estimatedMinutes, views: step.views,
    predict: step.predict, written: step.written,
    tests: listed.map(({ id, kind, show, scenario, title }) => withoutUndefined({ id, kind, show, scenario, title })),
    hiddenCount: step.tests.length - listed.length,
    quiz: step.quiz,
    solution: instructor && step.solution ? { design: step.solution.design !== undefined } : undefined,
  });
}

/** The index of the step with `key`, or -1. */
export const exerciseStepIndex = (exercise, key) => exercise.steps.findIndex(step => step.key === key);
