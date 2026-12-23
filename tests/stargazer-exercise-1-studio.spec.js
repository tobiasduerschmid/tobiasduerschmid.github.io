// Dead Air's design console in the software bay (Architecture Studio in the console's panel) and Kite's patch in the
// drill, in the browser. Each test starts from a voyage saved at the place. The controller rack holds the air
// instrument, so a design made in the Studio is read there.
const { test, expect } = require('@playwright/test');
// Parked (design section 25): Dead Air plays on one board now, not as five places. The tests marked test.skip in this
// file play the places, their software bay or their guide (dead-air-places.mjs), which stay in the repository unused;
// tests/stargazer-board.spec.js plays the board.
const { a11yCheckpoint } = require('./a11y-helpers');
const { showText } = require('./helpers/architecture-studio');
const { openThing, openedPanel } = require('./helpers/stargazer');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const studioFrame = page => page.frameLocator('iframe[title="Architecture Studio"]');
const instrumentSentence = page => openedPanel(page).locator('.air-sentence');
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

const asFoundRailA = 'Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until tick 34, after rail A returns at tick 30.';
const spareOnB = 'Rail A fails at tick 10. The spare on rail B takes over and commands the fans at tick 16, 6 ticks after the cut and 8 after the last command. The air never stops.';

const answer = choice => ({ choice, correct: true, tries: 1 });

async function voyageAt(place, { primaryHost = 'RailA' } = {}) {
  const { emptyVoyage } = await import('../js/voidbound/voyage-save.mjs');
  const { options, withControllerHosts } = await import('../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await import('../js/voidbound/exercises/dead-air.mjs');
  const { qualityTable } = await import('../js/voidbound/quality-table.mjs');
  const { loadEntry } = await import('../js/voidbound/exercise-registry.mjs');
  const { draftRecord } = await import('../js/voidbound/decision-record.mjs');
  const voyage = emptyVoyage();
  const products = voyage.products['dead-air'];
  voyage.interviews['dead-air'] = { version: 1, speaker: 'engineer', met: ['engineer', 'captain'], history: ['air-need', 'outage', 'coast'], pins: ['air-need', 'outage', 'coast'], notes: '' };
  // These tests use the Studio's own editing (the tactic form, the text sheet), which mission mode keeps hidden in
  // Dead Air; the console's part-by-part reveals are tested in stargazer-shared.spec.js.
  voyage.console.wholeStudio = true;
  voyage.guide.setting['dead-air'] = 'off';
  Object.assign(products.card, { stimulus: answer('any-rail'), measure: answer('from-last-command'), quality: answer('availability') });
  Object.assign(products.diagnose, {
    prediction: answer('coast-then-stop'), ranBroken: true, questions: { 'loop-part': answer('controller'), blocker: answer('shared-rail') },
  });
  // A plan is told, so the console takes input and the rack is live.
  products.design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  if (place === 'software-bay') return voyage;
  const model = withControllerHosts(options.find(o => o.id === 'passive-redundancy').build(), primaryHost,
    primaryHost === 'RailA' ? 'RailB' : 'RailA');
  Object.assign(products.design, {
    model, controls: { readiness: 'passive', timeout: 4 }, controlsChosen: ['readiness'], optionId: 'passive-redundancy', meetsCard: true,
    runs: [{ optionId: 'passive-redundancy', stimulusId: 'rail-a' }, { optionId: 'passive-redundancy', stimulusId: 'rail-b' }],
  });
  const record = draftRecord(deadAir, qualityTable(await loadEntry('dead-air'), 'passive-redundancy'), 'passive-redundancy');
  Object.assign(products.decide, {
    record: {
      ...record, revisitIf: ['both-rails'], cost: 'An 8-tick wait.',
      evidenceRun: { id: 'passive-redundancy:rail-a', label: 'Cut rail A on Passive redundancy on two rails, your design', correct: true },
    },
    evidenceRun: answer('passive-redundancy:rail-a'), sheetWritten: true,
  });
  return voyage;
}

/** Opens the exercise room at the place a saved voyage has reached. A reload keeps what the room saved since. */
async function openRoom(page, voyage) {
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
}

/** Opens the design console and waits until the Studio in it takes input. */
async function openConsole(page) {
  await openThing(page, 'Design console');
  await expect.poll(() => openedPanel(page).locator('iframe').evaluate(frame => frame.inert), { timeout: 20000 }).toBe(false);
  return studioFrame(page);
}

test.describe('Dead Air’s design console', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openRoom(page, await voyageAt('software-bay'));
    await expect(page.getByRole('heading', { name: 'Software bay', level: 3 })).toBeFocused();
    await openThing(page, 'Controller rack');
    await expect(instrumentSentence(page)).toHaveText(asFoundRailA);
  });

  test.skip('moving the spare in the Studio changes what the rack’s instrument shows', async ({ page }) => {
    const studio = await openConsole(page);
    // The warm spare is a replica of the tactic, edited in the tactic form that its row in the primary's box opens.
    await studio.getByRole('region', { name: 'Diagram canvas' }).getByRole('button', { name: /^tactic warmSpare/ }).click();
    const replica = studio.getByRole('group', { name: 'Replica 1' });
    await expect(replica.getByRole('checkbox', { name: 'Warm spare' })).toBeChecked();
    await replica.getByRole('combobox', { name: 'Replica host' }).selectOption('RailB');
    await button(studio, 'Preview tactic').click();
    await button(studio, 'Apply tactic').click();
    await expect.poll(async () => (await saved(page)).products['dead-air'].design.optionId).toBe('passive-redundancy');
    await checkpoint(page, 'Dead Air’s console with the spare on rail B');
    await openThing(page, 'Controller rack');
    await expect(instrumentSentence(page)).toHaveText(spareOnB);
    await expect(openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByLabel('Rail B')).toBeChecked();
  });

  test.skip('unapplied edits are not measured', async ({ page }) => {
    // The Studio's text sheet holds an edit until Apply text.
    const studio = await openConsole(page);
    await showText(studio);
    const source = studio.getByLabel('DSL source', { exact: true });
    await source.fill((await source.inputValue()).replace('Allocate primary To RailA;', 'Allocate primary To RailB;'));
    expect((await saved(page)).products['dead-air'].design.optionId, 'the unapplied move is not saved').toBe('as-found');
    await button(studio.getByRole('region', { name: /^(Text|Deployment as text)$/ }), 'Apply text').click();
    await expect.poll(async () => (await saved(page)).products['dead-air'].design.optionId).toBe('passive-redundancy');
  });

  test.skip('the console restores the last recognised design', async ({ page }) => {
    // The Studio will not delete a controller the style claim names, so the student moves the sensor instead.
    const studio = await openConsole(page);
    await showText(studio);
    const source = studio.getByLabel('DSL source', { exact: true });
    await source.fill((await source.inputValue()).replace('Allocate sensor To Reserve;', 'Allocate sensor To RailA;'));
    await button(studio.getByRole('region', { name: /^(Text|Deployment as text)$/ }), 'Apply text').click();
    await expect(openedPanel(page).getByRole('status').filter({ hasText: 'Dead Air keeps the sensor, the cabin air, the fans and the watchdog on reserve power.' })).toBeVisible();
    // The Studio's text sheet is open in the frame here, and axe reads its source editor's own frame as unreadable
    // (Architecture Studio's, not the game's), so the page is checked once the sheet is closed.
    await button(studio, 'Back to the diagram').click();
    await checkpoint(page, 'Dead Air’s console with a fixed part changed');
    await button(openedPanel(page), 'Restore my last recognised design').click();
    await expect(openedPanel(page).locator('.design-fixed-part')).toBeHidden();
    await openThing(page, 'Controller rack');
    await expect(instrumentSentence(page)).toHaveText(asFoundRailA);
  });
});

test.skip('Kite’s patch names the rails as the student’s design has them', async ({ page }) => {
  await openRoom(page, await voyageAt('drill', { primaryHost: 'RailB' }));
  await openThing(page, 'Kite’s patch');
  await expect(openedPanel(page).getByText('I started the spare on rail B')).toBeVisible();
});
