// An Architecture Studio exercise page (docs/architecture-studio-exercises.md), on the first exercise, Deadline Night
// at the Autograder: the Studio opens the given design with the Exercise panel; given parts cannot be changed and what
// the exercise does not offer is absent; steps open in order; Test my work judges the design in the simulator; design
// and progress are saved apart from the Studio's draft; and the print view keeps back what a student's page keeps back.
//
// The exercise's own verdicts (which designs pass which tests) are pinned by the replay test in Node
// (scripts/tests/architecture-studio-exercises.test.js). These tests check that the page shows them.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const yaml = require('js-yaml');
const { expect, test } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { chooseView, closeMenu, openMenu, showProperties, studioAudit } = require('./helpers/architecture-studio');

const exercisePath = '/SEBook/architecture/autograder-exercise';
const exerciseKey = 'architecture-studio-exercise-autograder-deadline';
const draftKey = 'architecture-studio-draft';
const exerciseFile = yaml.load(fs.readFileSync(path.join(__dirname, '..', '_data', 'studio_exercises', 'autograder-deadline.yml'), 'utf8'));
const stepOf = key => exerciseFile.steps.find(step => step.key === key);
const givenRefusal = 'Given by the exercise: the hosts and their processing lanes cannot be changed here.';

const button = (area, name) => area.getByRole('button', { name, exact: true });
// The panel's step line; a knowledge check adds a heading of the same level below it.
const stepLine = panel => panel.getByRole('heading', { level: 2, name: /^Exercise · Step / });
const testRows = panel => panel.getByRole('list', { name: 'Test results' }).getByRole('listitem');
// The Tests element of a step: its summary line is also said by the panel's status region.
const testsOf = panel => panel.getByRole('region', { name: 'Tests', exact: true });
// The panel's body, which the step line names; the status region that screen readers hear is outside it.
const bodyOf = panel => panel.getByRole('group', { name: /^Exercise · Step / });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const diagnostics = studio => studio.getByRole('alert');
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), exerciseKey);
/** The client box of what `locator` finds. */
const boxOf = locator => locator.evaluate(element => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
});
// Step 3's third test: a design passes it while its submissions still reach a grader and its grades the gradebook.
const stillGraded = 'Submissions are still graded';
/** The text of a row that shows a verdict and the test's name, and nothing measured. */
const verdictRow = (verdict, name) => new RegExp(`^${verdict}\\s*${name}$`);
// The script of the worker in which the tests run; the page loads it when Test my work is pressed.
const simulatorScript = '**/architecture-studio/worker.mjs*';

/** Open the exercise page, at `step` when given, and wait for its panel. */
async function openExercise(page, { step, instructor = false } = {}) {
  await page.goto(`${exercisePath}${instructor ? '?instructor-mode=true' : ''}${step ? `#step=${step}` : ''}`);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const panel = studio.getByRole('region', { name: 'Exercise', exact: true });
  await expect(panel).toBeVisible();
  return { studio, panel };
}

/**
 * The browser entry of a student who is at step `stepKey` with the design `designText`: every step before it is done.
 * Built with the exercise's own rules, so a test starts where a student would be without replaying the steps.
 */
async function savedWork(designText, stepKey) {
  const load = name => import(pathToFileURL(path.join(__dirname, '..', 'js', 'architecture-studio', name)).href);
  const [{ exerciseEngine }, spec, storage, rules, versions] = await Promise.all(
    ['exercise-engine.mjs', 'exercise-spec.mjs', 'exercise-storage.mjs', 'exercise-progress.mjs', 'project-versions.mjs'].map(load));
  const exercise = spec.checkExercise(exerciseFile, exerciseEngine);
  const index = spec.exerciseStepIndex(exercise, stepKey);
  let progress = rules.startProgress();
  for (const step of exercise.steps.slice(0, index)) {
    if (step.predict) progress = rules.withRun(rules.withPrediction(progress, step.key, 0), step.key);
    if (step.written) progress = rules.withComparison(rules.withWritten(progress, step.key, 'An answer written on an earlier visit.'), step.key);
    if (step.tests.length) progress = rules.withTests(progress, step.key, step.tests.map(({ id }) => ({ id, status: 'passed' })));
    if (step.quiz) progress = rules.withQuiz(progress, step.key);
  }
  const project = versions.printProjectDsl(versions.projectOf(exerciseEngine.parseDesign(designText)));
  return storage.encodeEntry({ version: exercise.version, project, progress: rules.atStep(progress, index) });
}

/** Put `entry` in the browser before the page loads, once: a reload then finds what the page itself saved. */
async function seedWork(page, entry) {
  await page.addInitScript(([key, value]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, [exerciseKey, entry]);
}

/** Letters and digits only: a question as the file writes it and as the page shows it, typography aside. */
const lettersOf = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Answer every question of the knowledge check on screen with its key in the file. The engine shuffles the questions
 * and their options; each question is found by its text, and each option carries its place in the file.
 */
async function passKnowledgeCheck(panel, quiz) {
  for (let answered = 0; answered < quiz.questions.length; answered += 1) {
    const card = panel.locator('.quiz-question-card.active');
    const shown = lettersOf(await card.locator('.question-text').innerText());
    const question = quiz.questions.find(entry => lettersOf(entry.question) === shown);
    expect(question?.correct_index, `a single-choice question of the file: ${shown}`).toEqual(expect.any(Number));
    await card.locator(`.quiz-option[data-index="${question.correct_index}"]`).click();
    await card.getByRole('button', { name: /^(Next Question|See Results)$/ }).click();
  }
}

/** Replace the whole design text in the Model DSL sheet and apply it. */
async function applyModelText(studio, change) {
  await openMenu(studio, 'Model DSL');
  const sheet = studio.getByRole('region', { name: /Model DSL/ });
  const text = sheet.getByRole('textbox').first();
  await text.fill(change(await text.inputValue()));
  await button(sheet, 'Apply DSL model').click();
}

let pageErrors;
test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
});
test.afterEach(() => {
  expect(pageErrors, 'the page threw no error').toEqual([]);
});

test('the page opens the given design with the Exercise panel on its first step', async ({ page }) => {
  const { studio, panel } = await openExercise(page);

  await expect(stepLine(panel)).toHaveText('Exercise · Step 1 of 6: The Brief');
  for (const component of ['portal', 'grader', 'gradebook']) await expect(button(canvas(studio), component)).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Why this matters' })).toBeVisible();
  await expect(page).toHaveURL(/#step=brief$/);
  await expect(button(panel, 'Next step')).toBeEnabled();
  const size = locator => locator.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  const text = await size(panel.getByText(/^A system can fail the people who use it/));
  expect(await size(stepLine(panel)), 'the step line, a heading, is 1.4 times the size of the text').toBeGreaterThanOrEqual(1.4 * text - 0.01);
});

test('the panel is docked at the Studio\'s left edge beside the canvas, and collapses to a rail that gives the room back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { studio, panel } = await openExercise(page);
  const frame = await boxOf(studio);

  const docked = await boxOf(panel);
  const beside = await boxOf(canvas(studio));
  expect(Math.abs(docked.left - frame.left), 'at the left edge').toBeLessThanOrEqual(1);
  expect(Math.abs(docked.top - frame.top) + Math.abs(docked.bottom - frame.bottom), 'as tall as the Studio').toBeLessThanOrEqual(2);
  expect(beside.left, 'the canvas starts beside the panel, not under it').toBeGreaterThanOrEqual(docked.right - 1);
  expect(docked.right - docked.left, 'the panel leaves most of the width to the Studio').toBeLessThanOrEqual(0.35 * 1280);

  await button(panel, 'Hide exercise panel').click();
  const rail = await boxOf(panel);
  expect(rail.right - rail.left, 'a narrow rail').toBeLessThan(90);
  expect(Math.abs(rail.bottom - rail.top - (frame.bottom - frame.top)), 'still as tall as the Studio').toBeLessThanOrEqual(2);
  expect((await boxOf(canvas(studio))).left, 'the canvas takes the room back').toBeLessThan(beside.left - 100);
  await expect(stepLine(panel)).toBeVisible();

  await button(panel, 'Show exercise panel').click();
  expect((await boxOf(panel)).right).toBeCloseTo(docked.right, 0);
  await expect(button(panel, 'Hide exercise panel')).toBeFocused();
});

test('the panel opens the views the step works in, and shows which of them is open', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design, 'machine'));
  const { studio, panel } = await openExercise(page);
  const views = panel.getByRole('group', { name: 'Views for this step', exact: true });

  await expect(views.getByRole('button')).toHaveText(['Deployment', 'Components', 'Results']);
  await expect(button(views, 'Deployment')).toHaveAttribute('aria-pressed', 'false');
  await button(views, 'Deployment').click();
  await expect(button(canvas(studio), 'WebVM')).toBeVisible();
  await expect(button(views, 'Deployment')).toHaveAttribute('aria-pressed', 'true');

  await button(views, 'Results').click();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(button(views, 'Results')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(views, 'Deployment')).toHaveAttribute('aria-pressed', 'false');
  await expect(stepLine(panel), 'the step stays in view beside the sheet').toBeInViewport();
});

test('the exercise is saved in an entry of its own and leaves the Studio draft as it was', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'a draft from the Studio page'), draftKey);
  const { studio, panel } = await openExercise(page);

  await button(panel, 'Next step').click();
  await panel.getByRole('radio').first().check();
  await button(panel, 'Lock in prediction').click();

  await expect(studio.getByRole('status').filter({ hasText: 'Exercise saved in this browser.' })).toBeVisible();
  expect((await saved(page)).progress.predictions).toEqual({ wrong: 0 });
  expect(await page.evaluate(key => localStorage.getItem(key), draftKey)).toBe('a draft from the Studio page');
});

test('nothing that would replace the given design is offered, and Help lists the exercise', async ({ page }) => {
  const { studio } = await openExercise(page);

  await openMenu(studio);

  for (const name of ['New design', 'Load example', 'Add example as version', 'Pop out current view']) {
    await expect(button(studio, name)).toBeHidden();
  }
  await expect(studio.getByLabel('Open DSL design')).toBeHidden();
  await expect(studio.getByLabel('Enable AI assistant for this project')).toHaveCount(0);
  await expect(button(studio, 'Download DSL')).toBeVisible();
  await expect(studio.getByRole('link', { name: 'Exercise: Deadline Night at the Autograder' })).toBeVisible();
});

test('Properties names what is given of a component and makes those fields unavailable', async ({ page }) => {
  const { studio, panel } = await openExercise(page);
  await button(panel, 'Hide exercise panel').click();

  await button(canvas(studio), 'portal').click();
  const properties = await showProperties(studio);

  await expect(properties.getByText('Given by the exercise: the name and type of the component portal, the host of the portal. This cannot be changed here.')).toBeVisible();
  for (const field of ['Instance ID', 'Component type', 'Assigned host']) await expect(properties.getByLabel(field, { exact: true })).toBeDisabled();
  await expect(properties.getByLabel('Waiting capacity', { exact: true })).toBeEnabled();
  await expect(properties.getByText('given', { exact: true }).first(), 'a given type\'s rules are text with the tag "given"').toBeVisible();
  await expect(properties.getByRole('button', { name: /^Remove/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(studio.getByRole('group', { name: 'portal actions' }).getByRole('button', { name: 'Delete', exact: true })).toBeHidden();
});

test('applied text that changes a given part, or uses a connector that is off, is refused with the reason', async ({ page }) => {
  const { studio } = await openExercise(page);

  await applyModelText(studio, text => text.replace('Lanes 1;', 'Lanes 8;'));
  await expect(diagnostics(studio).getByText(givenRefusal, { exact: true })).toBeVisible();
  await expect(button(studio, 'Ask assistant to fix'), 'this exercise has no assistant').toBeHidden();

  await applyModelText(studio, text => text.replace('Lanes 8;', 'Lanes 1;').replace('Mode queue;', 'Mode call;'));
  await expect(diagnostics(studio).getByText('Not part of this exercise: Blocking call.', { exact: true })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), exerciseKey), 'a refused edit saves nothing').toBeNull();
});

test('the Connector type field lists only the connectors the exercise offers', async ({ page }) => {
  const { studio, panel } = await openExercise(page);
  await button(panel, 'Hide exercise panel').click();

  await canvas(studio).getByRole('button', { name: 'Queued: portal.grade to grader.job' }).click();
  const properties = await showProperties(studio);

  await expect(properties.getByLabel('Connector type', { exact: true }).getByRole('option')).toHaveText(['Queued', 'Dispatch']);
});

test('Create connected element lists the given component types and adds the one chosen', async ({ page }) => {
  const { studio, panel } = await openExercise(page);
  await button(panel, 'Hide exercise panel').click();

  await button(canvas(studio), 'grade Out · Submission, output on portal').press('Enter');
  await button(studio, 'Create connected element').press('Enter');
  const chooser = page.getByRole('dialog', { name: 'Add and connect element', exact: true });
  const choice = chooser.getByRole('combobox', { name: 'Element and port', exact: true });

  await expect(choice.getByRole('option', { name: 'Grader · job (Submission)', exact: true })).toHaveCount(1);
  await expect(choice.getByRole('option', { name: /New component|Pipe|Message queue/ }), 'what the exercise does not offer is not listed').toHaveCount(0);
  await choice.selectOption({ label: 'Grader · job (Submission)' });
  await button(chooser, 'Create and connect').press('Enter');
  await expect(button(canvas(studio), 'grader1')).toBeVisible();
});

test('a step opens when the one before it is done: a prediction, a run, a knowledge check', async ({ page }) => {
  const { studio, panel } = await openExercise(page);
  await button(panel, 'Next step').click();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 2 of 6: What Is Wrong');
  const next = button(panel, 'Next step');

  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(panel.getByText('Lock in your prediction to continue.')).toBeVisible();

  await panel.getByRole('radio', { name: 'The portal has too few waiting places.' }).check();
  await button(panel, 'Lock in prediction').click();
  const outcome = panel.getByRole('group', { name: 'What the run says' });
  await expect(outcome).toContainText('You predicted: The portal has too few waiting places.');
  await expect(outcome).toContainText('Run the simulation to see what the run says about your prediction.');
  await expect(panel.getByText('Pass the knowledge check to continue.')).toBeVisible();

  await button(studio, 'Run simulation').click();
  await expect(outcome).toContainText('Waiting places decide who may wait.');

  await passKnowledgeCheck(panel, stepOf('wrong').quiz);
  await expect(next).toHaveAttribute('aria-disabled', 'false');
  await panel.getByRole('button', { name: /^Continue to Step 3/ }).click();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 3 of 6: The Wrong Machine');
  await expect(stepLine(panel)).toBeFocused();
});

test('Lock in prediction asks for a choice in words on the page, and then moves focus to what the run says', async ({ page }) => {
  const { panel } = await openExercise(page);
  await button(panel, 'Next step').click();
  const prediction = panel.getByRole('region', { name: 'Your prediction', exact: true });
  const asked = prediction.getByText('Choose an option first.', { exact: true });

  await button(prediction, 'Lock in prediction').click();
  await expect(asked).toBeVisible();
  await expect(prediction.getByRole('radio').first()).toBeFocused();

  await prediction.getByRole('radio').first().check();
  await expect(asked).toBeHidden();
  await button(prediction, 'Lock in prediction').click();
  await expect(prediction.getByRole('group', { name: 'What the run says' })).toBeFocused();
});

test('Continue after a knowledge check gives Next the focus while the step still waits for something', async ({ page }) => {
  const { panel } = await openExercise(page, { step: 'wrong' });
  await expect(stepLine(panel)).toHaveText('Exercise · Step 2 of 6: What Is Wrong');

  await passKnowledgeCheck(panel, stepOf('wrong').quiz);
  await panel.getByRole('button', { name: /^Continue to Step 3/ }).click();

  await expect(stepLine(panel), 'the step stays open').toHaveText('Exercise · Step 2 of 6: What Is Wrong');
  await expect(button(panel, 'Next step')).toBeFocused();
  await expect(bodyOf(panel).getByText('Lock in your prediction to continue.', { exact: true })).toBeInViewport();
});

test('a knowledge check the exercise does not require says so, and can be skipped', async ({ page }) => {
  // The first exercise as its author would write it with require_quiz: false.
  await page.route(`**${exercisePath}`, async route => {
    const response = await route.fetch();
    const body = await response.text();
    expect(body, 'the page carries the exercise file with require_quiz').toContain('"require_quiz":true');
    await route.fulfill({ response, body: body.replace('"require_quiz":true', '"require_quiz":false') });
  });
  const { panel } = await openExercise(page, { step: 'wrong' });
  const check = panel.getByRole('region', { name: 'Knowledge check', exact: true });

  await expect(check).toContainText('Your score is for feedback. Passing is optional.');
  await expect(check).not.toContainText(/Score ≥/);
  await panel.getByRole('radio').first().check();
  await button(panel, 'Lock in prediction').click();
  await expect(button(panel, 'Next step'), 'the step does not wait for the knowledge check').toHaveAttribute('aria-disabled', 'false');
  await button(check, 'Skip Knowledge Check').click();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 3 of 6: The Wrong Machine');
});

test('a link to a locked step opens the furthest step that is open', async ({ page }) => {
  const { panel } = await openExercise(page, { step: 'last-minute' });

  // The Brief asks for nothing, so the second step is open from the start; its prediction locks the third.
  await expect(stepLine(panel)).toHaveText('Exercise · Step 2 of 6: What Is Wrong');
});

test('Test my work says Not yet for the given design and Passed after the repair, and a reload keeps both', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design, 'machine'));
  const { studio, panel } = await openExercise(page);
  await expect(stepLine(panel)).toHaveText('Exercise · Step 3 of 6: The Wrong Machine');

  // The written answer: too short to compare, then compared with the expert's.
  const answer = panel.getByLabel('Your answer, in your own words');
  await answer.fill('The grader has the lane.');
  await expect(panel.getByText('5 words. Write at least 25 to compare.')).toBeVisible();
  await answer.fill('A status check waits for the one lane of the web VM, because the grader runs there as well and keeps the lane for seconds for every submission it grades.');
  await button(panel, 'Compare with an expert\'s answer').click();
  await expect(panel.getByRole('heading', { name: 'An expert\'s answer' }), 'focus follows to the answer that appeared').toBeFocused();

  await button(panel, 'Test my work').click();
  await expect(testRows(panel)).toHaveText([/^Not yet\s*Status page.*Observed 3\.\d+ %/, /^Not yet\s*Receipt/, verdictRow('Passed', stillGraded)]);
  await expect(testsOf(panel).getByText('1 of 3 tests passed.')).toBeVisible();
  await panel.getByText('Hints (3)').click();
  await expect(panel.getByRole('heading', { name: 'Who has the lane' })).toBeVisible();
  await expect(panel.getByText('Pass the tests to continue.')).toBeVisible();

  // The repair: the grader runs on the grading box.
  await button(panel, 'Hide exercise panel').click();
  await button(canvas(studio), 'grader').click();
  const properties = await showProperties(studio);
  await properties.getByLabel('Assigned host', { exact: true }).selectOption('GradeBox');
  await button(properties, 'Save properties').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Exercise saved in this browser.' })).toBeVisible();
  await button(panel, 'Show exercise panel').click();
  await expect(testsOf(panel).getByText('From an earlier design.')).toBeVisible();

  await button(panel, 'Test my work').click();
  await expect(testRows(panel)).toHaveText([/^Passed\s*Status page.*Observed 100 %/, /^Passed\s*Receipt.*Observed 100 %/, verdictRow('Passed', stillGraded)]);
  await expect(testsOf(panel).getByText('3 of 3 tests passed.')).toBeVisible();
  await expect(button(panel, 'Next step')).toHaveAttribute('aria-disabled', 'false');

  await page.reload();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 3 of 6: The Wrong Machine');
  await expect(testRows(panel)).toHaveText([verdictRow('Passed', 'Status page'), verdictRow('Passed', 'Receipt'), verdictRow('Passed', stillGraded)]);
  await expect(panel.getByLabel('Your answer, in your own words')).toHaveValue(/^A status check waits for the one lane/);
  await button(panel, 'Hide exercise panel').click();
  await button(canvas(studio), 'grader').click();
  await expect((await showProperties(studio)).getByLabel('Assigned host', { exact: true })).toHaveValue('GradeBox');
});

test('a design that changes while its tests run gets no verdict, and the panel says why', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design, 'machine'));
  const { studio, panel } = await openExercise(page);
  // The simulator's script is held back until the design has changed, so the tests are still running when it does.
  let release;
  const designChanged = new Promise(resolve => { release = resolve; });
  await page.route(simulatorScript, async route => {
    await designChanged;
    await route.continue();
  });

  await button(panel, 'Test my work').click();
  await expect(button(panel, 'Testing…')).toBeVisible();
  await button(panel, 'Hide exercise panel').click();
  await button(canvas(studio), 'grader').click();
  const properties = await showProperties(studio);
  await properties.getByLabel('Waiting capacity', { exact: true }).fill('16');
  await button(properties, 'Save properties').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Exercise saved in this browser.' })).toBeVisible();
  release();
  await button(panel, 'Show exercise panel').click();

  await expect(testsOf(panel).getByText('The design changed while it was being tested. Test again.', { exact: true })).toBeVisible();
  await expect(testRows(panel)).toHaveText(['Status page', 'Receipt', stillGraded].map(name => verdictRow('Not tested', name)));
  await expect(button(panel, 'Test my work')).toBeEnabled();
});

test('when the simulator cannot be loaded, every test reads Could not run and the Studio opens nothing', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design, 'machine'));
  const { studio, panel } = await openExercise(page);
  await page.route(simulatorScript, route => route.abort());

  await button(panel, 'Test my work').click();

  await expect(testRows(panel)).toHaveText(['Status page', 'Receipt', stillGraded].map(name => verdictRow('Could not run', name)));
  await expect(testsOf(panel).getByText('The simulation could not finish.', { exact: true })).toBeVisible();
  await expect(testsOf(panel).getByText('0 of 3 tests passed.')).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true }), 'testing opens no sheet of the Studio').toBeHidden();
  await expect(button(panel, 'Next step')).toHaveAttribute('aria-disabled', 'true');
});

test('a further scenario shows only its verdict, and its hints do not state its numbers', async ({ page }) => {
  // Four graders with the given 8 waiting places each: the hour's three scenarios pass, and the last minute loses submissions.
  await seedWork(page, await savedWork(stepOf('lanes').solution.design, 'last-minute'));
  const { panel } = await openExercise(page);
  await expect(stepLine(panel)).toHaveText('Exercise · Step 5 of 6: The Last Minute');

  await button(panel, 'Test my work').click();

  await expect(testRows(panel)).toHaveText([
    /^Passed\s*Status page.*Target: Requests on time ≥ 95 % within 300 ms/,
    /^Passed\s*Receipt.*Target/,
    /^Passed\s*Grading.*Target: Requests on time ≥ 100 % within 60000 ms/,
    /^Not yet\s*The last minute: every submission that arrives is graded in time$/,
    /^Passed\s*The last minute: receipts stay quick$/,
    /^Passed\s*The last minute: the status page stays quick$/,
  ]);
  await expect(testsOf(panel).getByText('5 of 6 tests passed.')).toBeVisible();
  await panel.getByText(/^Hints \(\d\)$/).click();
  await expect(panel.getByRole('heading', { name: 'Where a submission is while it waits' })).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Nothing lost, but too late' }), 'a hint whose condition does not hold is not listed').toHaveCount(0);
  await expect(panel).not.toContainText(/\b(375|180 ?000|180 s)\b/);
});

test('Put the given design back keeps the answers, and Start the exercise over clears them', async ({ page }) => {
  await seedWork(page, await savedWork(stepOf('machine').solution.design, 'lanes'));
  const { studio, panel } = await openExercise(page);
  const hostOfGrader = async () => {
    await button(canvas(studio), 'grader').click();
    return (await showProperties(studio)).getByLabel('Assigned host', { exact: true });
  };
  await button(panel, 'Hide exercise panel').click();
  await expect(await hostOfGrader()).toHaveValue('GradeBox');
  await button(panel, 'Show exercise panel').click();

  const steps = panel.getByText('Steps', { exact: true });
  await steps.click();
  await button(panel, 'Put the given design back').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Your answers and the tests you passed are kept.');
  await button(dialog, 'Cancel').click();
  await expect(steps, 'a reset that is not confirmed gives focus back to Steps').toBeFocused();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 4 of 6: One Grader, Four Lanes');

  await steps.click();
  await button(panel, 'Put the given design back').click();
  await button(dialog, 'Put the given design back').click();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 4 of 6: One Grader, Four Lanes');
  await button(panel, 'Hide exercise panel').click();
  await expect(await hostOfGrader()).toHaveValue('WebVM');
  await button(panel, 'Show exercise panel').click();

  await panel.getByText('Steps', { exact: true }).click();
  await button(panel, 'Start the exercise over').click();
  await expect(page.getByRole('dialog')).toContainText('your answers and the tests you passed are removed');
  await button(page.getByRole('dialog'), 'Start over').click();
  await expect(stepLine(panel)).toHaveText('Exercise · Step 1 of 6: The Brief');
  expect((await saved(page)).progress.quizzes).toEqual([]);
});

test('Hide exercise panel leaves a rail that tests the design and shows the panel again', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design, 'machine'));
  const { panel } = await openExercise(page);

  await button(panel, 'Hide exercise panel').click();
  await expect(panel.getByRole('heading', { name: 'Why this matters' })).toBeHidden();
  await expect(stepLine(panel)).toBeVisible();
  await button(panel, 'Test my work').click();
  await expect(panel.locator('[data-studio-exercise-chip-result]'), 'the chip says how the tests went').toHaveText('1 of 3 tests passed.');
  await button(panel, 'Show exercise panel').click();

  await expect(testRows(panel)).toHaveText([/^Not yet/, /^Not yet/, /^Passed/]);
  await expect(panel.locator('[data-studio-exercise-chip-result]'), 'the open panel shows the rows instead').toBeHidden();
});

test('Finish says that the exercise is finished where the student is looking', async ({ page }) => {
  await seedWork(page, await savedWork(stepOf('last-minute').solution.design, 'costs'));
  const { panel } = await openExercise(page);
  await expect(stepLine(panel)).toHaveText('Exercise · Step 6 of 6: What the Repair Costs');

  await passKnowledgeCheck(panel, stepOf('costs').quiz);
  await expect(panel.getByText('Knowledge check passed. Press Finish to finish the exercise.', { exact: true })).toBeVisible();
  await expect(panel, 'the exercise does not speak of a tutorial').not.toContainText(/tutorial/i);
  await button(panel, 'Finish').click();

  const finished = panel.getByRole('group', { name: 'Exercise finished', exact: true });
  await expect(finished).toContainText('You finished this exercise.');
  await expect(finished).toBeInViewport();
  await expect(finished).toBeFocused();
  expect((await saved(page)).progress.finished).toBe(true);
});

test('an instructor has every step open with measures and solutions, and nothing is saved', async ({ page }) => {
  const { studio, panel } = await openExercise(page, { instructor: true, step: 'last-minute' });

  await expect(stepLine(panel)).toHaveText('Exercise · Step 5 of 6: The Last Minute');
  await expect(studio.getByRole('status').filter({ hasText: 'Instructor mode: nothing is saved in this browser.' })).toBeVisible();
  await button(panel, 'Show solution as a version').click();
  await expect(studio.getByText('Version: solution')).toBeVisible();
  await button(panel, 'Test my work').click();
  await expect(testRows(panel).nth(3)).toHaveText(/^Passed\s*The last minute: every submission that arrives is graded in time.*Target: Requests on time ≥ 100 % within 180000 ms/);
  expect(await page.evaluate(key => localStorage.getItem(key), exerciseKey)).toBeNull();
});

test('an instructor sees why a solution could not be added as a version', async ({ page }) => {
  const { panel } = await openExercise(page, { instructor: true, step: 'machine' });
  const show = button(panel, 'Show solution as a version');

  // A project holds at most 12 versions: the given design and 11 solutions.
  for (let added = 0; added < 11; added += 1) await show.click();
  await expect(bodyOf(panel).getByText(/^The solution is open as version /)).toBeVisible();
  await show.click();

  await expect(bodyOf(panel).getByText('A project holds at most 12 versions. Delete one to make another.', { exact: true })).toBeVisible();
});

test('a saved design that changes a given part is not opened, and can be downloaded', async ({ page }) => {
  await seedWork(page, await savedWork(exerciseFile.start.design.replace('Lanes 1;', 'Lanes 8;'), 'machine'));
  const { studio, panel } = await openExercise(page);

  await expect(panel.getByText(/could not be opened as this exercise is now, so the given design is open/)).toBeVisible();
  await expect(stepLine(panel), 'the answers are kept').toHaveText('Exercise · Step 3 of 6: The Wrong Machine');
  const download = page.waitForEvent('download');
  await button(panel, 'Download my earlier design').click();
  expect(fs.readFileSync(await (await download).path(), 'utf8')).toContain('Lanes 8;');
  await button(panel, 'Hide exercise panel').click();
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'WebVM').click();
  await expect((await showProperties(studio)).getByLabel('Processing lanes', { exact: true })).toHaveValue('1');
});

test('where the browser refuses to store, the exercise works and the status line says it is not saved', async ({ page }) => {
  // The browser refuses this exercise's entry, as it does when its storage is full.
  await page.addInitScript(key => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(name, value) {
      if (name === key) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      return store.call(this, name, value);
    };
  }, exerciseKey);
  const { studio, panel } = await openExercise(page);

  await button(panel, 'Next step').click();
  await panel.getByRole('radio').first().check();
  await button(panel, 'Lock in prediction').click();

  await expect(panel.getByRole('group', { name: 'What the run says' })).toContainText('You predicted:');
  await expect(studio.getByText('This exercise could not be saved in your browser. Download DSL to keep a copy of your design.')).toBeVisible();
});

test('the print view lists the steps and keeps back what a student\'s page keeps back', async ({ page }) => {
  await page.goto(`${exercisePath}/print`);
  const main = page.getByRole('main');

  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Deadline Night at the Autograder');
  await expect(main.getByRole('heading', { level: 2 }).filter({ hasText: /^(The Brief|What Is Wrong|The Wrong Machine|One Grader, Four Lanes|The Last Minute|What the Repair Costs)$/ })).toHaveCount(6);
  await expect(main.getByText('The last minute: every submission that arrives is graded in time')).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Solution' }).first()).toBeHidden();
  await expect(main.getByText('Interval 375 ms')).toBeHidden();

  await page.goto(`${exercisePath}/print?instructor-mode=true`);
  await expect(main.getByRole('heading', { name: 'Solution' }).first()).toBeVisible();
  await expect(main.getByText('Interval 375 ms')).toBeVisible();
  await expect(main.getByText(/rush-graded.*threshold 100/)).toBeVisible();
});

test('on a phone the panel takes the width of the window from the first visit, and More shows its tools', async ({ page }) => {
  // 320 px is the narrowest window a page has to work in without scrolling sideways. On a first visit nothing is
  // saved yet, so the Studio's status line is still empty.
  const width = 320;
  await page.setViewportSize({ width, height: 800 });
  const { studio, panel } = await openExercise(page);

  await expect(panel.getByRole('heading', { name: 'Why this matters' })).toBeVisible();
  const box = await panel.boundingBox();
  expect(box.y + box.height, 'on a phone the panel sits above the canvas').toBeLessThanOrEqual((await boxOf(canvas(studio))).top + 1);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.width, 'the panel has the window\'s width, less its margins').toBeGreaterThanOrEqual(width - 24);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(width);

  await expect(panel.getByRole('link', { name: 'Print the exercise' })).toBeHidden();
  await button(panel, 'More').click();
  await expect(panel.getByRole('link', { name: 'Print the exercise' })).toBeVisible();
});

test('Skip to exercise leads to the step line, and the panel works with the keyboard alone', async ({ page }) => {
  const { studio, panel } = await openExercise(page);

  await studio.getByRole('link', { name: 'Skip to exercise' }).focus();
  await page.keyboard.press('Enter');
  await expect(stepLine(panel)).toBeFocused();

  await button(panel, 'Next step').focus();
  await page.keyboard.press('Enter');
  await expect(stepLine(panel)).toHaveText('Exercise · Step 2 of 6: What Is Wrong');
  await panel.getByRole('radio').first().focus();
  await page.keyboard.press('Space');
  await button(panel, 'Lock in prediction').focus();
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('group', { name: 'What the run says' })).toContainText('You predicted:');
});

test('the panel meets WCAG 2.2 AA in both themes, with a prediction, a knowledge check and test results', async ({ page }) => {
  test.setTimeout(120_000);
  await seedWork(page, await savedWork(exerciseFile.start.design, 'wrong'));
  const { panel } = await openExercise(page);
  await panel.getByRole('radio').first().check();
  await button(panel, 'Lock in prediction').click();
  await auditInteractiveState(page, 'exercise step with a prediction and a knowledge check', studioAudit);

  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [exerciseKey, await savedWork(exerciseFile.start.design, 'machine')]);
  await openExercise(page, { step: 'machine' });
  await page.reload();
  await button(panel, 'Test my work').click();
  await expect(testsOf(panel).getByText('1 of 3 tests passed.')).toBeVisible();
  await panel.getByText('Hints (3)').click();
  await auditInteractiveState(page, 'exercise step with test results and hints', studioAudit);
});
