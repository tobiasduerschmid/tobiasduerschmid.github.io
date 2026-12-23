/**
 * The replay test of the Architecture Studio exercises: every file in `_data/studio_exercises/` is read, checked, and
 * replayed in the simulator against its fixtures in `fixtures/studio-exercises/<id>/repairs.mjs`:
 *
 *   export const given = { fails: [test ids] };                      // what the given design must fail
 *   export const repairs = [{ name, build, unsettled? }];            // designs that must pass every test
 *   export const mistakes = [{ name, build, fails, unsettled? }];    // designs that must fail exactly `fails`
 *   export const refused = [{ name, build, reason }];                // designs no test may run, and the sentence that says why
 *
 * `build(design, tools)` returns the design a student would have made from the given one (`tools`: `designTools` of the
 * test helper). `unsettled` names tests whose verdict depends on the seed: they are judged only under the exercise's
 * own seed. Every fixture is also replayed under seeds 1 to 10; set STUDIO_EXERCISE_SEEDS (such as `1,2,3` or a longer
 * list) to replay under other seeds.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const yaml = require('js-yaml');
const { designTools, engineRuns } = require('./helpers/architecture-studio-exercise.js');

const root = path.join(__dirname, '..', '..');
const exercisesDirectory = path.join(root, '_data', 'studio_exercises');
const fixturesDirectory = path.join(__dirname, 'fixtures', 'studio-exercises');
const interviewsDirectory = path.join(root, '_data', 'stakeholder_interviews');
const files = fs.existsSync(exercisesDirectory)
  ? fs.readdirSync(exercisesDirectory).filter(name => name.endsWith('.yml')).sort() : [];

// The engine gives up at 500,000 events; a repair an exercise accepts must stay below 60% of that (design, section 6.7).
const eventBudget = 300_000;
const otherSeeds = (process.env.STUDIO_EXERCISE_SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const smallWords = new Set(['a', 'an', 'and', 'as', 'at', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

const rules = Promise.all([
  import('../../js/architecture-studio/exercise-spec.mjs'),
  import('../../js/architecture-studio/exercise-tests.mjs'),
  import('../../js/architecture-studio/exercise-engine.mjs'),
]).then(([spec, tests, engine]) => ({ ...spec, ...tests, studio: engine.exerciseEngine }));

const readText = file => fs.readFileSync(path.join(exercisesDirectory, file), 'utf8');
const readFile = file => yaml.load(readText(file));
const fixturesOf = id => import(pathToFileURL(path.join(fixturesDirectory, id, 'repairs.mjs')).href);

/** The file with another seed in its given design and in every workload set. */
function withSeed(raw, seed) {
  const seeded = text => text.replace(/\bSeed \d+;/g, `Seed ${seed};`);
  return { ...raw, start: { ...raw.start, design: seeded(raw.start.design) },
    workloads: Object.fromEntries(Object.entries(raw.workloads ?? {}).map(([name, text]) => [name, seeded(text)])) };
}

/** Every test of the exercise once, as a step, so that one replay judges them all. */
function everyTest(exercise) {
  const byId = new Map(exercise.steps.flatMap(step => step.tests).map(entry => [entry.id, entry]));
  return { key: 'every-test', tests: [...byId.values()] };
}

const asGiven = design => design;
const replays = new Map();

/**
 * A replay of one fixture design: the given design of `file` under `seed` (its own when undefined), changed by `build`,
 * run under every workload set. Gives the runs, the status of every test, and the most events one run took. A fixture
 * is replayed once for a seed; several tests read the same replay.
 */
function replay(file, build, seed) {
  const place = `${file}|${seed}`;
  if (!replays.has(place)) replays.set(place, new Map());
  const judgements = replays.get(place);
  if (!judgements.has(build)) {
    judgements.set(build, (async () => {
      const { checkExercise, evaluateStep, testRuns, workloadSets, studio } = await rules;
      const raw = readFile(file);
      const exercise = checkExercise(seed === undefined ? raw : withSeed(raw, seed), studio);
      const all = everyTest(exercise);
      const outcomes = [];
      const design = build(exercise.start.design, await designTools());
      const runs = await testRuns(exercise, workloadSets(all), design, studio, await engineRuns(outcomes));
      const rows = evaluateStep(all, runs);
      return {
        exercise, runs, rows,
        failed: rows.filter(row => row.status !== 'passed').map(row => row.id).sort(),
        notRun: rows.filter(row => row.status === 'could-not-run').map(row => `${row.id}: ${row.reason}`),
        events: Math.max(0, ...outcomes.map(outcome => outcome.result?.processedEvents ?? Infinity)),
      };
    })());
  }
  return judgements.get(build);
}

const titleCased = title => title.split(/\s+/).every((word, index) => {
  const bare = word.replace(/^[^\p{L}\p{N}]+/u, '');
  return /^[\p{Lu}\p{N}]/u.test(bare) || (index > 0 && smallWords.has(bare.toLowerCase().replace(/[^a-z]/g, '')));
});

/** The numbers a text states, without thousands separators. */
const numbersIn = text => (String(text).match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map(number => number.replaceAll(',', ''));

test('there is at least one Architecture Studio exercise', () => {
  assert.ok(files.length > 0, `no exercise file in ${path.relative(root, exercisesDirectory)}`);
});

for (const file of files) {
  const id = path.basename(file, '.yml');

  test(`${id}: the file is an exercise named like its file`, async () => {
    const { checkExercise, studio } = await rules;
    const raw = readFile(file);

    const exercise = checkExercise(raw, studio);

    assert.equal(exercise.id, id);
    assert.ok(exercise.objectives.length >= 4 && exercise.objectives.length <= 8, 'an exercise states 4 to 8 learning objectives');
    if (exercise.interview) {
      assert.ok(fs.existsSync(path.join(interviewsDirectory, `${exercise.interview}.yml`)), `no interview "${exercise.interview}"`);
    }
  });

  test(`${id}: steps follow the tutorial conventions`, () => {
    const raw = readFile(file);
    const lines = readText(file).split('\n');
    const stepLines = lines.flatMap((line, index) => (/^ {2}- key:/.test(line) ? [index] : []));

    assert.equal(stepLines.length, raw.steps.length);
    raw.steps.forEach((step, index) => {
      const label = `step ${index + 1} (${step.key})`;
      let above = stepLines[index] - 1;
      while (above >= 0 && /^\s*#/.test(lines[above]) && !/# Pedagogy:/.test(lines[above])) above -= 1;
      assert.match(lines[above] ?? '', /^\s*# Pedagogy:/, `${label}: a "# Pedagogy:" comment stands above the step`);
      assert.ok(titleCased(step.title), `${label}: the title "${step.title}" is Title Case`);
      assert.match(step.instructions, /^### Why this matters\n\n\S[^]*\n### 🎯 You will learn to\n\n- /, `${label}: instructions open with the two headings`);
      if (step.quiz) {
        assert.equal(step.quiz.title, `Step ${index + 1} — Knowledge Check`, label);
        assert.ok(step.quiz.min_score === undefined || step.quiz.min_score === 0.8, `${label}: min_score is 0.8`);
      }
    });
  });

  test(`${id}: its fixtures name a given verdict, at least three repairs and a mistake`, async () => {
    const { given, repairs, mistakes } = await fixturesOf(id);

    assert.ok(Array.isArray(given?.fails), 'export const given = { fails: [...] }');
    assert.ok(repairs?.length >= 3, 'at least three accepted repairs');
    assert.ok(mistakes?.length >= 1, 'at least one mistake');
  });

  test(`${id}: Results judges each workload by the share its scenario asks for`, async () => {
    const { checkExercise, studio } = await rules;
    const { workloads, review } = checkExercise(readFile(file), studio).start.design;

    // A scenario on a workload's own deadline, not a milestone's: Results' on-time target for that workload (100% unless
    // its OnTime says otherwise) has to be the scenario's threshold, or Results and Requirements disagree on the goal.
    const disagreements = review.scenarios
      .filter(scenario => scenario.metric === 'on-time' && scenario.milestone === undefined)
      .flatMap(scenario => {
        const workload = workloads.find(entry => entry.id === scenario.workload);
        if ((scenario.deadlineMs ?? workload.deadlineMs) !== workload.deadlineMs) return [];
        const target = Number(((workload.onTimeTarget ?? 1) * 100).toPrecision(12));
        return target === scenario.threshold ? []
          : [`${scenario.id} asks ${scenario.threshold}%, and Results judges ${workload.id} by ${target}%`];
      });

    assert.deepEqual(disagreements, []);
  });

  test(`${id}: the given design fails the tests it must`, async () => {
    const { given } = await fixturesOf(id);

    const { failed, notRun } = await replay(file, asGiven);

    assert.deepEqual(notRun, [], 'the given design can run under every workload set');
    assert.deepEqual(failed, [...given.fails].sort());
  });

  test(`${id}: each step's solution passes the tests of its step`, async () => {
    const { checkExercise, runStepTests, studio } = await rules;
    const raw = readFile(file);
    const exercise = checkExercise(raw, studio);
    const tested = exercise.steps.filter(step => step.tests.length);

    assert.ok(tested.at(-1)?.solution?.design, 'the last step with tests gives a solution design');
    for (const step of tested.filter(candidate => candidate.solution?.design)) {
      const rows = await runStepTests(exercise, step, studio.parseDesign(step.solution.design), studio, await engineRuns());
      assert.deepEqual(rows.filter(row => row.status !== 'passed').map(row => `${row.id}: ${row.reason ?? row.status}`), [], `step ${step.key}`);
    }
  });

  test(`${id}: every repair passes every test within the event budget`, async () => {
    const { repairs } = await fixturesOf(id);

    for (const { name, build } of repairs) {
      const { failed, events, rows } = await replay(file, build);
      assert.deepEqual(failed.map(testId => `${testId}: ${rows.find(row => row.id === testId).reason ?? 'not yet'}`), [], name);
      assert.ok(events < eventBudget, `${name}: a run took ${events} events, of ${eventBudget} allowed`);
    }
  });

  test(`${id}: every mistake fails exactly the tests it names`, async () => {
    const { mistakes } = await fixturesOf(id);

    for (const { name, build, fails } of mistakes) {
      const { failed, notRun } = await replay(file, build);
      assert.deepEqual(notRun, [], `${name}: a mistake fails on its merits, not because it cannot run`);
      assert.deepEqual(failed, [...fails].sort(), name);
    }
  });

  test(`${id}: a design that changes a given part, or holds what is off, is not tested`, async () => {
    const { refused = [] } = await fixturesOf(id);

    assert.ok(refused.length >= 1, 'at least one refused design');
    for (const { name, build, reason } of refused) {
      const { rows } = await replay(file, build);
      assert.deepEqual([...new Set(rows.map(row => `${row.status}: ${row.reason}`))], [`could-not-run: ${reason}`], name);
    }
  });

  test(`${id}: verdicts hold under seeds ${otherSeeds.join(', ')}`, async () => {
    const { repairs, mistakes } = await fixturesOf(id);
    const settled = (ids, unsettled = []) => ids.filter(testId => !unsettled.includes(testId));

    for (const seed of otherSeeds) {
      for (const { name, build, fails = [], unsettled } of [...repairs, ...mistakes]) {
        const { failed } = await replay(file, build, seed);
        assert.deepEqual(settled(failed, unsettled), settled([...fails].sort(), unsettled), `${name}, seed ${seed}`);
      }
    }
  });

  test(`${id}: every conditional hint shows for the given design or for a mistake`, async () => {
    const { evaluateStep } = await rules;
    const { mistakes } = await fixturesOf(id);
    const replayed = await Promise.all([asGiven, ...mistakes.map(mistake => mistake.build)].map(build => replay(file, build)));
    const { exercise } = replayed[0];

    for (const step of exercise.steps.filter(candidate => candidate.tests.length)) {
      const textOf = key => {
        const [, testId, number] = /\.test\.(.+)\.hint\.(\d+)$/.exec(key);
        return step.tests.find(entry => entry.id === testId).hints[number - 1].text;
      };
      const shown = new Set(replayed.flatMap(({ runs }) => evaluateStep(step, runs)).flatMap(row => row.hints.map(hint => textOf(hint.key))));
      const never = step.tests.filter(entry => entry.show !== 'hidden').flatMap(entry => entry.hints)
        .filter(hint => hint.when && !shown.has(hint.text)).map(hint => hint.title ?? hint.text);
      assert.deepEqual(never, [], `step ${step.key}: conditional hints that no fixture shows`);
    }
  });

  test(`${id}: no student text states a number that only a further scenario holds`, async () => {
    const { checkExercise, studio } = await rules;
    const raw = readFile(file);
    const exercise = checkExercise(raw, studio);
    const further = exercise.steps.flatMap(step => step.tests).filter(entry => entry.kind === 'further');
    const visible = new Set(numbersIn(raw.start.design));
    const held = [...Object.values(raw.workloads ?? {}).flatMap(numbersIn),
      ...further.flatMap(entry => [entry.measure.threshold, entry.measure.deadlineMs].filter(value => value !== undefined).map(String))];
    // A time in milliseconds is as telling in seconds.
    const hidden = new Set(held.flatMap(number => (Number(number) % 1000 === 0 && Number(number) > 0 ? [number, String(number / 1000)] : [number]))
      .filter(number => !visible.has(number)));
    const texts = raw.steps.flatMap(step => [
      step.instructions, step.predict?.question, ...(step.predict?.options ?? []).flatMap(option => [option.text, option.resolved]),
      step.written?.prompt, step.written?.expert, ...(step.written?.self_check ?? []),
      ...(step.tests ?? []).filter(entry => entry.show !== 'hidden')
        .flatMap(entry => [entry.description, ...(entry.hints ?? []).flatMap(hint => [hint.title, hint.text])]),
    ]).filter(Boolean);

    const told = texts.flatMap(text => numbersIn(text).filter(number => hidden.has(number)).map(number => `${number} in "${text.slice(0, 60)}…"`));

    assert.deepEqual(told, []);
  });
}
