// Exercise 2 of Stargazer, A New Instrument Before Dawn: the exercise room played from a saved voyage, by keyboard,
// with the change count reacting to the design. The console reveals by keyboard wait for the Studio's mission mode
// (plan W4).
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { contrastOnPaper } = require('./print-helpers');
const { finishedDeadAirVoyage, finishedVoyage } = require('./helpers/stargazer-voyages');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const room = page => page.getByRole('dialog', { name: /A New Instrument Before Dawn/ });
const coach = page => room(page).getByRole('complementary', { name: 'Coach' });
const sentence = page => room(page).locator('.change-sentence');
const right = choice => ({ choice, correct: true, tries: 1 });

// Dead Air finished, and A New Instrument's Listen and Diagnose done: one quote pinned and the right answers.
async function diagnosedVoyage() {
  const voyage = structuredClone(await finishedDeadAirVoyage());
  voyage.current = 'new-instrument';
  // Mara's check-ins are answered, so Listen's preface is done.
  voyage.checkIns = voyage.checkIns.map(checkIn => ({ ...checkIn, answers: [{ at: 'new-instrument', choice: 0, correct: true, tries: 1 }] }));
  voyage.products['new-instrument'] = {
    card: { stimulus: right('heat-joins'), measure: right('contracts-rules-replay'), quality: right('modifiability'), written: {}, ranking: [] },
    diagnose: { prediction: right('report'), ranBroken: true, questions: { blocker: right('wired-in-order') } },
    design: { model: null, controls: {}, controlsChosen: [], optionId: null, meetsCard: false, answers: {}, why: null, plans: [], runs: [] },
    decide: { draft: null, record: null, evidenceRun: null, sheetWritten: false, predictions: {} },
    guard: { brokenLine: null, checks: [], done: false },
  };
  voyage.interviews['new-instrument'] = { version: 1, speaker: 'sophia', met: ['sophia'], history: ['heat-question'], pins: ['heat-question'], notes: '' };
  return voyage;
}

async function openRoom(page, voyage, { step } = {}) {
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(room(page)).toBeVisible();
  if (step) await room(page).getByRole('button', { name: new RegExp('^' + step) }).click();
}

/** Commits a plan for `style` by keyboard: the design and the two predicted counts. */
async function commitPlan(page, { style = 'pipes and filters', addHeat = '1', widen = '1' } = {}) {
  const panel = coach(page);
  await panel.getByRole('group', { name: 'I will build' }).getByLabel(style, { exact: true }).check();
  await panel.getByRole('group', { name: /Adding the heat stream edits/ }).getByLabel(addHeat, { exact: true }).check();
  await panel.getByRole('group', { name: /Widening the matcher’s window/ }).getByLabel(widen, { exact: true }).check();
  const commit = button(panel, 'Commit my plan');
  await commit.focus();
  await page.keyboard.press('Enter');
}

test('Diagnose runs the heat stream on today’s pipeline and the change count names the report', async ({ page }) => {
  const voyage = await diagnosedVoyage();
  voyage.products['new-instrument'].diagnose = { prediction: null, ranBroken: false, questions: {} };
  await openRoom(page, voyage, { step: 'Diagnose' });
  await room(page).getByRole('radio', { name: 'The report, because its input now comes from the matcher.' }).check();
  await button(room(page), 'Run the heat stream on today’s pipeline').press('Enter');
  await expect(sentence(page)).toHaveText(/1 existing module edited \(report: its input now comes from matchHeat\)/);
});

test('the change count stays still until the plan is committed, then follows the style the student builds', async ({ page }) => {
  await openRoom(page, await diagnosedVoyage(), { step: 'Design' });
  await expect(room(page).locator('.change-instrument-title')).toBeHidden();
  await commitPlan(page);
  const style = coach(page).getByRole('group', { name: 'How does the heat stream join the analysis?' });
  await style.getByRole('radio', { name: /^Pipes and filters/ }).check();
  await expect(sentence(page)).toHaveText(/^Adding the heat stream: 4 modules added, 1 existing module edited \(report/);
  await style.getByRole('radio', { name: /^A shared repository/ }).check();
  await expect(sentence(page)).toHaveText(/^Adding the heat stream: 4 modules added, no existing module edited/);
  await button(room(page), 'Widen the match window').press('Enter');
  await expect(sentence(page)).toHaveText(/^Widening the match window from 100 to 200 ms: 1 existing module edited \(matchHeat/);
});

test('Pause stops the stepping and shows every mark', async ({ page }) => {
  await openRoom(page, await diagnosedVoyage(), { step: 'Design' });
  // The rows step one by one only without reduced motion.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await commitPlan(page);
  await coach(page).getByRole('radio', { name: /^Pipes and filters/ }).check();
  // A pressed toggle's name gains its check mark, so the control is found once, by its role and name, then kept.
  const pause = room(page).locator('[data-change-pause]');
  await expect(button(room(page), 'Pause')).toBeVisible();
  await pause.press('Enter');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  const rows = room(page).locator('[data-change-row]');
  await expect(rows).toHaveCount(9);
  await expect(room(page).locator('[data-change-row].is-shown')).toHaveCount(9);
});

test('on a narrow screen the simple control builds each style', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openRoom(page, await diagnosedVoyage(), { step: 'Design' });
  await commitPlan(page, { style: 'a shared repository', addHeat: '0' });
  const simple = room(page).getByRole('group', { name: 'Simple controls' });
  await simple.getByRole('group', { name: 'The heat stream joins the analysis through' }).getByLabel('a shared repository', { exact: true }).check();
  await expect(sentence(page)).toHaveText(/no existing module edited/);
  await expect(room(page).getByText('They stay cold.', { exact: false })).toBeVisible();
});

test('the change count meets WCAG 2.2 AA in light and dark mode', async ({ page }) => {
  await openRoom(page, await diagnosedVoyage(), { step: 'Design' });
  await commitPlan(page);
  await coach(page).getByRole('radio', { name: /^Pipes and filters/ }).check();
  await auditInteractiveState(page, 'new-instrument change count', { include: '#exercise-room' });
});

// The exercise room does not print (the ship log does), so the instrument is printed on its own, as a student prints a page.
test('the change count prints in the light palette', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const [{ mountChangeInstrument }, { changeReadout }, { measure }, { options, startingDesign }] = await Promise.all([
      import('/js/voidbound/change-instrument.mjs'), import('/js/voidbound/change-readout.mjs'),
      import('/js/voidbound/measure-change.mjs'), import('/js/voidbound/exercises/new-instrument-design.mjs'),
    ]);
    document.body.replaceChildren();
    const host = document.createElement('main');
    document.body.append(host);
    const design = options.find(option => option.id === 'pipeline-heat').build(startingDesign());
    mountChangeInstrument(host).show(changeReadout(measure(design, { stimulusId: 'add-heat' })));
  });
  await page.emulateMedia({ media: 'print' });
  expect(await contrastOnPaper(page.locator('.change-sentence'))).toBeGreaterThanOrEqual(4.5);
  expect(await contrastOnPaper(page.locator('[data-change-row]').first())).toBeGreaterThanOrEqual(4.5);
});

test('Guard: the replay passes Kite’s patch, the module rules check fails it, and Kite repairs it', async ({ page }) => {
  // Decide finished, Guard not yet: the voyage after A New Instrument, before its Guard.
  const voyage = await finishedVoyage('new-instrument');
  voyage.current = 'new-instrument';
  voyage.finished = ['dead-air'];
  voyage.checkIns = voyage.checkIns.filter(checkIn => checkIn.from === 'dead-air')
    .map(checkIn => ({ ...checkIn, answers: [{ at: 'new-instrument', choice: 0, correct: true, tries: 1 }] }));
  voyage.products['new-instrument'].guard = { brokenLine: null, checks: [], done: false };
  voyage.interviews['new-instrument'] = { version: 1, speaker: 'sophia', met: ['sophia'], history: ['heat-question'], pins: ['heat-question'], notes: '' };
  Object.assign(voyage.products['new-instrument'].card, { stimulus: right('heat-joins'), measure: right('contracts-rules-replay'), quality: right('modifiability') });
  Object.assign(voyage.products['new-instrument'].diagnose, { prediction: right('report'), ranBroken: true, questions: { blocker: right('wired-in-order') } });
  voyage.products['new-instrument'].design.plans = [{ style: 'pipeline', 'add-heat': '1', 'widen-window': '1' }];
  voyage.products['new-instrument'].design.why = right('own-part');
  voyage.products['new-instrument'].design.runs = ['add-heat', 'widen-window', 'replace-optical'].map(stimulusId => ({ optionId: 'pipeline-heat', stimulusId }));
  Object.assign(voyage.products['new-instrument'].decide, {
    tableAnswer: right('add-heat'), evidenceRun: right('pipeline-heat:add-heat'),
    predictions: { 'add-heat': { choice: '1', correct: true }, 'widen-window': { choice: '1', correct: true } },
  });
  voyage.products['new-instrument'].decide.record.evidenceRun = { id: 'pipeline-heat:add-heat', label: 'Add the heat stream on Pipes and filters with the heat stream, your design', correct: true };
  voyage.products['new-instrument'].decide.record.revisitIf = ['replay-old'];
  await openRoom(page, voyage, { step: 'Guard' });
  const guard = room(page);
  await guard.getByRole('radio', { name: /^Decision:/ }).check();
  await button(guard, 'Replay last night’s data and compare the report').press('Enter');
  await expect(guard.getByText('Passed. This check never looks at which module uses which.')).toBeVisible();
  await button(guard, 'Run the module rules check').press('Enter');
  await expect(guard.getByText('Failed: matchHeat on layer 3 uses heatInstrument on layer 1.')).toBeVisible();
  await button(guard, 'Ask Kite to repair').press('Enter');
  await expect(guard.getByText(/You caught a layer bypass/)).toBeVisible();
});

test.fixme('[blocked: mission mode] the three console parts come back by keyboard, each with Kite’s line', async () => {
  // The change count in Diagnose, the module rules check and Compare versions in Design (plan W4).
});
