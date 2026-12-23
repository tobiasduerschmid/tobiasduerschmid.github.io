/**
 * How the tests of an exercise step are run and judged. Pure, apart from the runner it is handed.
 *
 * A test is a quality attribute scenario (exercise-spec.mjs). The tests of a step run on copies of the student's design,
 * one for each workload set the tests use: the given design's own workloads and experiment (`given`), or a named entry
 * of the exercise file's `workloads`. A copy holds the scenarios that its tests read and none of the student's, so one
 * run of it gives every test of that set its evidence, and a test never reads a workload or a scenario the student
 * wrote or edited.
 *
 * A test passes when the design keeps every given part and holds nothing that is off, its copy can run, its scenario
 * is met as the Requirements view would judge it (`checkScenario`), and every fact of its `expect` holds.
 */
import { brokenGiven, givenSentence } from './exercise-given.mjs';
import { notOffered, offerSentence } from './exercise-offer.mjs';
import { givenWorkloads, testScenario } from './exercise-spec.mjs';
import { checkScenario, scenarioTarget } from './scenario-checks.mjs';
import { evaluateExpectation } from './tour-expect.mjs';

/** What the rows say when the tested design cannot run. */
export const readinessReason = 'Fix the problems under Run readiness first.';

const withoutUndefined = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
const plural = (count, one, many) => (count === 1 ? one : many);

/** The workload sets the step's tests run under, the given design's own first. */
export function workloadSets(step) {
  const sets = [...new Set(step.tests.map(test => test.workloads))];
  return sets.includes(givenWorkloads) ? [givenWorkloads, ...sets.filter(set => set !== givenWorkloads)] : sets;
}

/** The scenarios the tests of a workload set read: the given design's own for `given`, and the further ones of the set. */
function testedScenarios(exercise, set, design) {
  const further = exercise.steps.flatMap(step => step.tests).filter(test => test.kind === 'further' && test.workloads === set);
  const byId = new Map(further.map(test => [test.id, testScenario(test, design)]));
  const given = set === givenWorkloads ? exercise.start.design.review?.scenarios ?? [] : [];
  return [...given, ...byId.values()];
}

// The engine refuses a design with one of these; anything else is a fault of this program and is not caught.
const engineRefused = error => error?.name === 'ArchitectureDslError' || error?.name === 'ArchitectureModelError';

/**
 * The sentence that refuses `design` in this exercise, or '' when it may stand: a given part was changed, or the design
 * holds something that is off. The editor's commit step and every test ask this, so a lock that someone gets around
 * cannot produce a pass. `studio` is the engine adapter of exercise-engine.mjs.
 */
export function designRefusal(exercise, design, studio) {
  const start = exercise.start.design;
  const given = brokenGiven(exercise.given, start, design, { elaborate: studio.elaborate });
  if (given) return givenSentence(given.name);
  const off = notOffered(exercise.offer, start, design);
  return off ? offerSentence(off.name) : '';
}

/**
 * The copy of `design` that the tests of workload set `set` run on, as `{ design }`, or why they cannot run:
 * `{ refusal }`, the sentence for a given part that was changed or for something that is off, or `{ problems }`, what
 * keeps the copy from running. `studio` is the engine adapter of exercise-engine.mjs.
 */
export function testDesign(exercise, design, set, studio) {
  const start = exercise.start.design;
  try {
    const refusal = designRefusal(exercise, design, studio);
    if (refusal) return { refusal };
    const under = set === givenWorkloads
      ? { ...design, workloads: start.workloads, experiment: start.experiment }
      : studio.applyWorkloads(design, exercise.workloads[set]);
    const tested = { ...under, review: { scenarios: testedScenarios(exercise, set, under) } };
    const problems = studio.runFaults(tested);
    return problems.length ? { problems } : { design: tested };
  } catch (error) {
    if (!engineRefused(error)) throw error;
    return { problems: [{ path: '', message: error.message }] };
  }
}

/**
 * What the tests of the workload sets `sets` read for `design`, by set: `{ design, result }` for a copy that ran,
 * `{ design, error }` for one the engine gave up on, or the `refusal` or `problems` of `testDesign`.
 * `runDesigns(designs)` runs each design in the simulator and resolves to one `{ result }` or `{ error: sentence }` for
 * each, in order.
 */
export async function testRuns(exercise, sets, design, studio, runDesigns) {
  const copies = sets.map(set => testDesign(exercise, design, set, studio));
  const runnable = copies.filter(copy => copy.design);
  const outcomes = await runDesigns(runnable.map(copy => copy.design));
  return Object.fromEntries(sets.map((set, index) => {
    const copy = copies[index];
    return [set, copy.design ? { ...copy, ...outcomes[runnable.indexOf(copy)] } : copy];
  }));
}

/** The rows of the step's tests for `design`: one run for each workload set the tests use, then `evaluateStep`. */
export async function runStepTests(exercise, step, design, studio, runDesigns) {
  return evaluateStep(step, await testRuns(exercise, workloadSets(step), design, studio, runDesigns));
}

const reasonOf = run => run.refusal ?? (run.problems ? readinessReason : run.error);

/** The hints of a failed test that apply in its run, by the key of their text; one that an earlier row lists is left out. */
function hintsOf(step, test, context, listed) {
  return test.hints.flatMap((hint, index) => {
    if (listed.has(hint.text) || (hint.when && !evaluateExpectation(hint.when, context).ok)) return [];
    listed.add(hint.text);
    return [withoutUndefined({ title: hint.title, key: `step.${step.key}.test.${test.id}.hint.${index + 1}` })];
  });
}

/**
 * One row for each test of the step, in the file's order, judged on `runs` (`testRuns`).
 *
 * A row is `{ id, kind, show, status, scenario?, target?, measured?, reason?, hints }`: `status` is `passed`,
 * `not-yet` or `could-not-run` (with its `reason`); `target` and `measured` (`{ actual, unit, detail }`, as the
 * Requirements view has them) are present only when the test shows its measure; `hints` are `{ title?, key }` with the
 * key of the hint's text, and are empty unless the test failed and is listed.
 */
export function evaluateStep(step, runs) {
  const listedHints = new Set();
  return step.tests.map(test => {
    const run = runs[test.workloads];
    const row = withoutUndefined({ id: test.id, kind: test.kind, show: test.show, scenario: test.scenario });
    if (!run.result) return { ...row, status: 'could-not-run', reason: reasonOf(run), hints: [] };
    const scenario = testScenario(test, run.design);
    const { status, actual, unit, detail } = checkScenario(run.design, scenario, run.result);
    const context = { design: run.design, run: run.result.simulated };
    const passed = status === 'Met' && test.expect.every(fact => evaluateExpectation(fact, context).ok);
    const shown = test.show === 'measure' ? { target: scenarioTarget(scenario), measured: withoutUndefined({ actual, unit, detail }) } : {};
    return {
      ...row, status: passed ? 'passed' : 'not-yet', ...shown,
      hints: passed || test.show === 'hidden' ? [] : hintsOf(step, test, context, listedHints),
    };
  });
}

/** The rows a page lists: those of tests that are not hidden. */
export const listedRows = rows => rows.filter(row => row.show !== 'hidden');

/** How the hidden tests fared, in the words of the summary. */
function hiddenVerdict(hidden) {
  if (hidden.every(row => row.status === 'passed')) return 'passed';
  return hidden.some(row => row.status === 'could-not-run') ? 'could not run' : 'not yet';
}

/**
 * What a test run came to: how many listed tests there are and passed, the same for the hidden ones, whether every
 * test passed, and the sentence that says so. Hidden tests are counted and never named.
 */
export function testSummary(rows) {
  const listed = listedRows(rows);
  const hidden = rows.filter(row => row.show === 'hidden');
  const passedOf = list => list.filter(row => row.status === 'passed').length;
  const counts = { listed: listed.length, passed: passedOf(listed), hidden: hidden.length, hiddenPassed: passedOf(hidden) };
  const more = listed.length ? ' more' : '';
  const unlisted = hidden.length ? `${hidden.length}${more} ${plural(hidden.length, 'scenario is', 'scenarios are')} checked `
    + `without being listed: ${hiddenVerdict(hidden)}.` : '';
  const shown = !listed.length ? '' : `${counts.passed} of ${counts.listed} ${hidden.length ? 'listed ' : ''}tests passed.`;
  return {
    ...counts, allPassed: counts.passed === counts.listed && counts.hiddenPassed === counts.hidden,
    text: [shown, unlisted].filter(Boolean).join(' '),
  };
}
