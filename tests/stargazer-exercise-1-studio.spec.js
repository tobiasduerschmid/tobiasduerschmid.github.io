// Dead Air's Design and Guard steps in the browser: the Studio frame, the air instrument, the coach and simple
// controls, then Kite's patch and the check that catches it. Each test starts from a voyage saved at the step.
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { showProperties, showText } = require('./helpers/architecture-studio');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const studioFrame = page => page.frameLocator('iframe[title="Architecture Studio"]');
const room = page => page.getByRole('dialog', { name: 'Exercise 1: Dead Air' });
const instrumentSentence = page => page.locator('#exercise-instrument').getByRole('status').filter({ hasText: /fails at tick/ });

const asFoundRailA = 'Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until rail A returns at tick 30.';
const asFoundRailB = 'Rail B fails at tick 10. No controller runs on rail B, so the fans keep their commands.';
const spareOnB = 'Rail A fails at tick 10. The spare on rail B takes over at tick 16, 6 ticks later. The air never stops.';

const answer = choice => ({ choice, correct: true, tries: 1 });
// The crew interview as saved after the four quotes the card needs were heard and pinned.
const interview = {
  version: 1, speaker: 'engineer', met: ['engineer', 'captain'],
  history: ['outage', 'drill', 'coast', 'deck', 'air-need', 'budget', 'wiring'],
  pins: ['outage', 'wiring', 'air-need', 'coast'], notes: '',
};

async function voyageAt(step, { primaryHost = 'RailA' } = {}) {
  const { emptyVoyage } = await import('../js/voidbound/voyage-save.mjs');
  const { startingDesign, options } = await import('../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await import('../js/voidbound/exercises/dead-air.mjs');
  const { qualityTable } = await import('../js/voidbound/quality-table.mjs');
  const { draftRecord } = await import('../js/voidbound/decision-record.mjs');
  const voyage = emptyVoyage();
  const products = voyage.products['dead-air'];
  voyage.interviews['dead-air'] = interview;
  Object.assign(products.card, { stimulus: answer('any-rail'), quality: answer('availability') });
  Object.assign(products.diagnose, {
    prediction: answer('coast-then-stop'), ranBroken: true, loopPart: answer('controller'), blocker: answer('shared-rail'),
  });
  if (step === 'design') return voyage;
  const model = options.find(o => o.id === 'passive-redundancy').build(startingDesign());
  model.instances.find(i => i.id === 'primary').host = primaryHost;
  model.instances.find(i => i.id === 'spare').host = primaryHost === 'RailA' ? 'RailB' : 'RailA';
  Object.assign(products.design, {
    model, readiness: 'passive', readinessChosen: true, optionId: 'passive-redundancy', meetsCard: true,
    spareHostAnswer: answer('RailA'), why: answer('different-rails'),
  });
  const record = draftRecord(deadAir, qualityTable(deadAir, 'passive-redundancy'), 'passive-redundancy');
  Object.assign(products.decide, {
    tableAnswer: answer('own-costs'), record: { ...record, revisitIf: ['both-rails'], sentence: 'One rail can no longer stop both.' },
    sheetWritten: true,
  });
  return voyage;
}

/** Opens the exercise room on the step a saved voyage has reached. A reload keeps what the room saved since. */
async function openRoom(page, voyage) {
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
}

async function selectSpare(page) {
  const studio = studioFrame(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas' }), 'spare').click();
  return showProperties(studio);
}

test.describe('Dead Air Design', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openRoom(page, await voyageAt('design'));
    await expect(page.getByRole('heading', { name: 'Design', level: 3 })).toBeFocused();
    await expect(instrumentSentence(page)).toHaveText(asFoundRailA);
  });

  test('moving the spare in Studio changes the instrument sentence', async ({ page }) => {
    const properties = await selectSpare(page);
    await properties.getByRole('combobox', { name: 'Assigned host', exact: true }).selectOption('RailB');
    await button(properties, 'Save properties').press('Enter');
    await expect(instrumentSentence(page)).toHaveText(spareOnB);
    await checkpoint(page, 'Dead Air design with the spare on rail B');
  });

  test('unapplied edits are not measured', async ({ page }) => {
    // Properties apply as the student edits them; the Studio's text sheet holds an edit until Apply text.
    const studio = studioFrame(page);
    await showText(studio);
    const source = studio.getByLabel('DSL source', { exact: true });
    await source.fill((await source.inputValue()).replace('Allocate spare To RailA;', 'Allocate spare To RailB;'));
    await button(page, 'Cut rail B').click();
    // Measured, the unapplied move would keep the primary commanding on rail A when rail B fails.
    await expect(instrumentSentence(page)).toHaveText(asFoundRailB);
    await button(studio.getByRole('region', { name: /^(Text|Deployment as text)$/ }), 'Apply text').click();
    await expect(instrumentSentence(page)).toHaveText('Rail B fails at tick 10. The controller on rail A keeps commanding the fans. The air never stops.');
  });

  test('design step restores the last recognised design', async ({ page }) => {
    // The Studio will not delete a controller the style claim names, so the student moves the sensor instead.
    const studio = studioFrame(page);
    await button(studio.getByRole('region', { name: 'Diagram canvas' }), 'sensor').click();
    const properties = await showProperties(studio);
    await properties.getByRole('combobox', { name: 'Assigned host', exact: true }).selectOption('RailA');
    await expect(room(page).getByRole('status').filter({ hasText: 'Dead Air keeps the sensor, the cabin air and the fans on reserve power.' })).toBeVisible();
    await expect(instrumentSentence(page)).toBeHidden();
    await checkpoint(page, 'Dead Air design with a fixed part changed');
    await button(page, 'Restore my last recognised design').click();
    await expect(instrumentSentence(page)).toHaveText(asFoundRailA);
    await expect(studio.getByRole('button', { name: 'Allocation on Reserve, resource allocation for sensor.host' })).toBeVisible();
  });
});

test('simple controls finish Design at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openRoom(page, await voyageAt('design'));
  const simple = page.getByRole('group', { name: 'Simple controls' });
  await expect(button(page, 'Use simple controls')).toHaveAttribute('aria-pressed', 'true');
  const coach = page.getByRole('complementary', { name: 'Coach' });
  await coach.getByRole('radio', { name: 'RailA', exact: true }).check();
  await button(simple, 'Different rails, warm spare').click();
  await expect(instrumentSentence(page)).toHaveText(spareOnB);
  await coach.getByRole('radio', { name: /draw power from different rails/ }).check();
  await expect(coach.getByRole('status').filter({ hasText: 'One fault can no longer reach both copies.' })).toBeVisible();
  await expect(button(room(page), 'Continue')).toBeEnabled();
  await checkpoint(page, 'Dead Air design with simple controls on a phone');
});

test.describe('Dead Air Guard', () => {
  const guardRegion = page => page.getByRole('region', { name: 'Guard' });

  test('a weak check passes, replays the missed rail, and the right check fails then repairs', async ({ page }) => {
    await openRoom(page, await voyageAt('guard'));
    const guard = guardRegion(page);
    await expect(guard.getByText('I started the spare on rail A')).toBeVisible();
    await guard.getByRole('radio', { name: /^Decision:/ }).check();
    await button(guard, 'Stop the primary controller’s program, as yesterday’s drill did').click();
    await expect(guard.getByText('Passed. This check never cuts rail A')).toBeVisible();
    await expect(guard.getByRole('status').filter({ hasText: 'Rail A fails at tick 10. No controller has power.' })).toBeVisible();
    await checkpoint(page, 'Guard replays the stimulus a weak check missed');
    await button(guard, 'Cut each rail in turn').click();
    await expect(guard.getByText('Failed on rail A')).toBeVisible();
    await button(guard, 'Ask Kite to repair').click();
    await expect(guard.getByText(/back on rail B/)).toBeVisible();
    await expect(button(room(page), 'Continue')).toBeEnabled();
  });

  test('patch rail names follow the primary', async ({ page }) => {
    await openRoom(page, await voyageAt('guard', { primaryHost: 'RailB' }));
    await expect(guardRegion(page).getByText('I started the spare on rail B')).toBeVisible();
  });
});
