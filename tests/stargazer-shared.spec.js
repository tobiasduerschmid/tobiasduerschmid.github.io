// What every Stargazer exercise shares, in the browser: the save's migration, the console's scaffolding (Kite's
// line beside the Studio, the handbook's page "The console", the menu's "Show the whole Studio"), crew check-ins,
// decisions called in, and the bridge moving on to the next registered exercise. Architecture Studio's mission mode
// shows the console's parts as Dead Air reveals them: Dead Air is played as places, and its console is a thing of the
// software bay, where Kite's line for each part waits in the console's panel.
const { test, expect } = require('@playwright/test');
// Parked (design section 25): Dead Air plays on one board now, not as five places. The tests marked test.skip in this
// file play the places, their software bay or their guide (dead-air-places.mjs), which stay in the repository unused;
// tests/stargazer-board.spec.js plays the board.
const { a11yCheckpoint } = require('./a11y-helpers');
const { paletteOf, contrast } = require('./print-helpers');
const { tellPlan, openThing, openedPanel, finishedDeadAirVoyage, finishedDeadAirVoyageV1, seedVoyage } = require('./helpers/stargazer');
const { beforeDocking, finishedVoyage } = require('./helpers/stargazer-voyages');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const room = page => page.locator('#exercise-room');
/** Kite's line for a part that came back, in the design console's panel of the software bay. */
const kiteOf = page => openedPanel(page).getByRole('region', { name: 'Kite · Coding agent' });
const openConsole = page => openThing(page, 'Design console');
const studioOf = page => page.frameLocator('iframe[title="Architecture Studio"]').getByRole('region', { name: 'Architecture Studio workspace', exact: true });
const studioViews = page => studioOf(page).getByRole('group', { name: 'Studio views', exact: true });
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

/** Dead Air finished through Diagnose, written in the version 2 shape, so the room opens at Design. */
async function diagnosedVoyage() {
  const voyage = await finishedDeadAirVoyage();
  const products = voyage.products['dead-air'];
  const { emptyProducts } = await import('../js/voidbound/voyage-save.mjs');
  const empty = emptyProducts();
  Object.assign(products, { design: empty.design, decide: empty.decide, guard: empty.guard });
  Object.assign(voyage, { sheet: [], checkIns: [], finished: [] });
  return voyage;
}

async function openGame(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
}

async function openRoom(page, voyage) {
  if (voyage) await seedVoyage(page, voyage);
  await openGame(page);
  await button(page, 'Continue').click();
  await expect(room(page)).toBeVisible();
}

// ---------------------------------------------------------------- The save

test.skip('a version 1 save reopens the software bay with the spare where it was saved', async ({ page }) => {
  const voyage = await finishedDeadAirVoyageV1();
  const products = voyage.products['dead-air'];
  // Cut back to Design: the readiness not yet chosen, nothing decided or guarded, nothing finished.
  Object.assign(products.design, { readinessChosen: false, why: null });
  products.decide = { draft: null, record: null, evidenceRun: null, sheetWritten: false };
  products.guard = { brokenLine: null, checks: [], done: false };
  Object.assign(voyage, { sheet: [], checkIns: [] });
  await openRoom(page, voyage);
  await expect(room(page).getByRole('heading', { name: 'Software bay' })).toBeFocused();
  await openThing(page, 'Controller rack');
  await expect(openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByLabel('Rail B')).toBeChecked();
  expect((await saved(page)).version).toBe(2);
});

// ---------------------------------------------------------------- The console comes back part by part

test.skip('Kite’s line for what the plan brought back waits in the console, and is announced once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoom(page, await diagnosedVoyage());
  await expect(room(page).getByRole('heading', { name: 'Software bay' })).toBeFocused();
  await openConsole(page);
  await expect(kiteOf(page).getByRole('status')).toHaveText('');
  await tellPlan(page);
  expect((await saved(page)).console.revealed).toEqual(['run', 'result-card']);
  await openConsole(page);
  await kiteOf(page).getByRole('status').evaluate(status => {
    window.kiteAnnouncements = status.textContent ? 1 : 0;
    new MutationObserver(() => { if (status.textContent) window.kiteAnnouncements += 1; })
      .observe(status, { childList: true, characterData: true, subtree: true });
  });
  await expect(kiteOf(page).getByRole('status')).toHaveText('Run cuts each rail in turn. The result card says whether the air holds.');
  await expect(button(kiteOf(page), 'Show me')).toBeVisible();
  // Telling the same plan again reveals nothing new.
  await tellPlan(page);
  await openConsole(page);
  await expect(kiteOf(page).getByRole('status')).toHaveText('');
  expect(await page.evaluate(() => window.kiteAnnouncements)).toBe(1);
  expect((await saved(page)).console.revealed).toEqual(['run', 'result-card']);
  await checkpoint(page, 'Kite’s line in the design console');
});

test.skip('a revealed part is not explained again after a reload', async ({ page }) => {
  const voyage = await diagnosedVoyage();
  voyage.products['dead-air'].design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  voyage.console.revealed = ['run', 'result-card'];
  await openRoom(page, voyage);
  await expect(room(page).getByRole('heading', { name: 'Software bay' })).toBeFocused();
  await openConsole(page);
  await expect(kiteOf(page).getByRole('status')).toHaveText('');
});

test.skip('the console page lists what was revealed, and Show me again counts', async ({ page }) => {
  const voyage = await diagnosedVoyage();
  voyage.console.revealed = ['run', 'result-card'];
  voyage.products['dead-air'].design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  await openRoom(page, voyage);
  await button(room(page), /^Handbook/).click();
  const handbook = page.getByRole('dialog', { name: 'Handbook' });
  await button(handbook, 'The console').click();
  await expect(handbook.getByRole('heading', { name: 'The console' })).toBeFocused();
  await expect(handbook.getByRole('heading', { level: 4 })).toHaveText(['The Deployment view', 'Run simulation', 'The result card']);
  await expect(handbook.getByText(/^“Run cuts each rail in turn/)).toHaveCount(2);
  await checkpoint(page, 'The console page');
  await handbook.getByRole('button', { name: 'Show me again: Run simulation' }).click();
  await expect(handbook).toBeHidden();
  await expect(room(page).getByRole('heading', { name: 'Software bay' })).toBeVisible();
  // The design console opens, with the part shown in it.
  await expect(studioOf(page).getByRole('button', { name: 'Run simulation', exact: true })).toBeVisible();
  expect((await saved(page)).console.shownAgain).toEqual({ run: 1 });
});

test.skip('with nothing revealed, the console page says where parts will appear', async ({ page }) => {
  const voyage = await diagnosedVoyage();
  voyage.products['dead-air'].diagnose.ranBroken = false;
  voyage.console = { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} };
  await openRoom(page, voyage);
  await button(room(page), /^Handbook/).click();
  const handbook = page.getByRole('dialog', { name: 'Handbook' });
  await button(handbook, 'The console').click();
  await expect(handbook.getByRole('heading', { level: 4 })).toHaveText(['The Deployment view']);
  await expect(handbook).toContainText('On the console from the start.');
});

test('Show the whole Studio is a pressed toggle saved with the voyage', async ({ page }) => {
  await openGame(page);
  await button(page, 'Game menu').click();
  const menu = page.getByRole('dialog', { name: 'Game menu' });
  const toggle = button(menu, 'Show the whole Studio');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toHaveAccessibleDescription(/Shows every part of Architecture Studio now/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await checkpoint(page, 'Game menu with the whole Studio shown');
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Game menu').click();
  await expect(button(page.getByRole('dialog', { name: 'Game menu' }), 'Show the whole Studio')).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page)).console.wholeStudio).toBe(true);
});

for (const theme of ['light', 'dark']) {
  test.skip(`Kite’s line and the console page in the ${theme} site theme and in print`, async ({ page, context, baseURL }) => {
    if (theme === 'dark') await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openRoom(page, await diagnosedVoyage());
    await tellPlan(page);
    await openConsole(page);
    const line = kiteOf(page).getByRole('status');
    await expect(line).toHaveText(/^Run cuts/);
    const { text, background } = await paletteOf(line);
    expect(contrast(text, background), 'Kite’s line is readable').toBeGreaterThanOrEqual(4.5);
    await checkpoint(page, `Kite’s line, ${theme} site theme`);
    await button(room(page), /^Handbook/).click();
    const handbook = page.getByRole('dialog', { name: 'Handbook' });
    await button(handbook, 'The console').click();
    const quote = handbook.getByText(/^“Run cuts each rail in turn/).first();
    const page1 = await paletteOf(quote);
    expect(contrast(page1.text, page1.background), 'the console page is readable').toBeGreaterThanOrEqual(4.5);
    await checkpoint(page, `The console page, ${theme} site theme`);
    // The place does not print, Kite's line with it: the notebook is what prints (stargazer-adventure-1.spec.js).
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#exercise-room .place-view')).toBeHidden();
  });
}

// ---------------------------------------------------------------- The bridge after an exercise

/** The title the bridge shows at mission `index`: the registered exercise's, or the old mission's. */
async function titleAt(index) {
  const { exerciseForMission } = await import('../js/voidbound/exercise-registry.mjs');
  const { missions } = await import('../js/voidbound/voyage.mjs');
  return exerciseForMission(index)?.content.title ?? missions[index].title;
}

for (const [label, build] of [['version 2', finishedDeadAirVoyage], ['version 1', finishedDeadAirVoyageV1]]) {
  test(`after Dead Air, the bridge continues with the next registered exercise or mission 2 (${label} save)`, async ({ page }) => {
    await seedVoyage(page, await build());
    await openGame(page);
    await expect(page.locator('#mission-number')).toHaveText(/^Mission 02 \//);
    await expect(page.locator('#mission-title')).toHaveText(await titleAt(1));
    await button(page, 'Ship log').click();
    const log = page.getByRole('dialog', { name: 'Ship log' });
    await log.locator('summary').first().click();
    await expect(log.getByText(/^\d+ of the \d+ questions you answered\. This count is for you, not a grade\.$/)).toBeVisible();
  });
}

test('after each exercise the bridge continues with the next, and after the last the voyage ends', async ({ browser }) => {
  const { exercises } = await import('../js/voidbound/exercise-registry.mjs');
  const ids = exercises.map(exercise => exercise.content.id);
  // Each save opens in a fresh context, since a page keeps the save it was seeded with.
  async function bridgeAfter(id) {
    const page = await (await browser.newContext()).newPage();
    await seedVoyage(page, await finishedVoyage(id));
    await openGame(page);
    return page;
  }
  for (const [index, id] of ids.slice(1, -1).entries()) {
    await test.step('after ' + exercises[index + 1].content.title, async () => {
      const page = await bridgeAfter(id);
      await expect(page.locator('#mission-number')).toHaveText(`Mission 0${index + 3} / 0${ids.length}`);
      await expect(page.locator('#mission-title')).toHaveText(exercises[index + 2].content.title);
      await expect(page.locator('#dialogue')).not.toBeEmpty();
      await page.context().close();
    });
  }
  const page = await bridgeAfter(ids.at(-1));
  await expect(page.locator('#mission-number')).toHaveText('Voyage complete');
  await page.context().close();
});

for (const [design, ending] of [['call-voice-full', 'First Rain'], ['call-charts-full', 'Another Blue World'], ['call-both-sampled', 'A Second Reading']]) {
  test(`the ending follows what Last Light kept in full: ${ending}`, async ({ page }) => {
    await seedVoyage(page, await finishedVoyage('builders-machine', { 'last-light': design }));
    await openGame(page);
    await expect(page.locator('#mission-title')).toHaveText(ending);
  });
}

// ---------------------------------------------------------------- Check-ins and decisions called in

// Exercise 2 plays on a board, which asks no check-in; the room asks them from exercise 3 on (A New Instrument's two).
test('the check-in asks before Listen and lets a wrong answer through', async ({ page }) => {
  const { checkFor } = await import('../js/voidbound/check-ins.mjs');
  await seedVoyage(page, await finishedVoyage('new-instrument'));
  await openGame(page);
  await button(page, 'Continue').click();
  const checkIn = room(page).getByRole('region', { name: 'Check-in' });
  await expect(checkIn).toBeVisible();
  await expect(page.locator('#exercise-now')).toContainText('check-in');
  for (const lesson of ['filter-order', 'camera-change']) {
    const { check } = checkFor(lesson);
    const wrong = check.choices.find(choice => !choice.correct);
    await checkIn.getByRole('group', { name: check.prompt }).getByLabel(wrong.label).check();
    await expect(checkIn.getByRole('status').filter({ hasText: wrong.feedback })).toBeVisible();
  }
  await expect(page.locator('#exercise-now')).not.toContainText('check-in');
  await checkpoint(page, 'Check-in before Listen');
  const voyage = await saved(page);
  expect(voyage.checkIns.filter(item => item.answers.length).map(item => item.lesson)).toEqual(['filter-order', 'camera-change']);
});

test('a check-in before Keep Watching the Star asks the two checks A New Instrument left', async ({ page }) => {
  const { exerciseById } = await import('../js/voidbound/exercise-registry.mjs');
  const { checks } = exerciseById('new-instrument').content;
  await seedVoyage(page, await finishedVoyage('new-instrument'));
  await openGame(page);
  await button(page, 'Continue').click();
  const checkIn = room(page).getByRole('region', { name: 'Check-in' });
  await expect(checkIn).toBeVisible();
  for (const check of checks) {
    const right = check.choices.find(choice => choice.correct);
    await checkIn.getByRole('group', { name: check.prompt }).getByLabel(right.label ?? right.text).check();
    await expect(checkIn.getByRole('status').filter({ hasText: right.feedback })).toBeVisible();
  }
  await expect(page.locator('#exercise-now')).not.toContainText('check-in');
  const voyage = await saved(page);
  expect(voyage.checkIns.filter(item => item.answers.length).map(item => item.lesson)).toEqual(checks.map(check => check.id));
});

test('decisions called in appear at the exercise that calls them, with a replay and a sheet entry', async ({ page }) => {
  await seedVoyage(page, await finishedVoyage('keep-watching'));
  await openGame(page);
  await button(page, 'Continue').click();
  const panel = room(page).getByRole('region', { name: 'Earlier decisions called in' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { level: 5 })).toHaveText([/\(Dead Air\)$/, /\(A New Instrument Before Dawn\)$/, /\(Keep Watching the Star\)$/]);
  const first = panel.getByRole('article').first();
  await first.getByRole('button', { name: /^Replay on the / }).click();
  await expect(first.getByRole('region')).toBeVisible();
  await first.getByRole('button', { name: 'Mark as read' }).click();
  await expect(first.getByRole('status').filter({ hasText: /^Read\./ })).toHaveText('Read. Its entry is on the quality sheet, marked comes due.');
  await checkpoint(page, 'Decisions called in at Last Light');
  expect((await saved(page)).sheet.some(entry => entry.evidence === 'comes due')).toBe(true);
});

// ---------------------------------------------------------------- Waiting for mission mode (section 22)


async function pressKey(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

test.skip('Dead Air walks its reveals by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoom(page, await diagnosedVoyage());
  // The console opens with the Deployment view alone: no Run, no menu, no Properties, no design path. Engineering had
  // no console, so nothing came back there.
  await openConsole(page);
  await expect(studioViews(page).getByRole('button')).toHaveText(['Deployment']);
  await expect(button(studioOf(page), 'Run simulation')).toHaveCount(0);
  await expect(studioOf(page).getByRole('button', { name: /^Menu/ })).toHaveCount(0);
  await expect(studioOf(page).getByRole('navigation', { name: 'Design path', exact: true })).toBeHidden();
  // Telling the plan brings back Run and its result card, with Kite's line in the console's panel.
  await tellPlan(page);
  await openConsole(page);
  await expect(kiteOf(page).getByRole('status')).toHaveText(/^Run cuts each rail in turn/);
  const run = button(studioOf(page), 'Run simulation');
  await expect(run).toBeVisible();
  // The frame takes input once the Studio has connected and the plan is told.
  await expect.poll(() => openedPanel(page).locator('iframe').evaluate(frame => frame.inert)).toBe(false);
  await pressKey(page, run);
  // The first run brings back the spare's row.
  await expect(kiteOf(page).getByRole('status')).toHaveText(/^This row is the warm spare/, { timeout: 20000 });
  await expect.poll(async () => (await saved(page)).console.revealed, { timeout: 20000 }).toEqual(['run', 'result-card', 'warm-spare-row']);
  // Once the spare runs on its own rail, the Architecture view comes back.
  await openThing(page, 'Controller rack');
  await openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: 'Rail B', exact: true }).check();
  await expect.poll(async () => (await saved(page)).console.revealed).toEqual(['run', 'result-card', 'warm-spare-row', 'architecture-view']);
  await openConsole(page);
  await expect(kiteOf(page).getByRole('status')).toHaveText(/^This is the Architecture view/);
  await checkpoint(page, 'Dead Air’s reveals in the Studio');
});

test.skip('reload keeps revealed parts and shows no highlight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const voyage = await diagnosedVoyage();
  voyage.products['dead-air'].design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  voyage.console.revealed = ['run', 'result-card'];
  await openRoom(page, voyage);
  await expect(room(page).getByRole('heading', { name: 'Software bay' })).toBeFocused();
  await openConsole(page);
  await expect(button(studioOf(page), 'Run simulation')).toBeVisible();
  await expect(studioOf(page).getByRole('complementary', { name: 'Note', exact: true })).toBeHidden();
  await expect(kiteOf(page).getByRole('status')).toHaveText('');
});

test.skip('Show the whole Studio shows everything, and turning it off hides what was not revealed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedVoyage(page, await diagnosedVoyage());
  await openGame(page);
  await button(page, 'Game menu').click();
  await button(page.getByRole('dialog', { name: 'Game menu' }), 'Show the whole Studio').click();
  await button(page.getByRole('dialog', { name: 'Game menu' }), 'Back to bridge').click();
  await button(page, 'Continue').click();
  await openConsole(page);
  await expect(studioOf(page).getByRole('button', { name: /^Menu/ })).toBeVisible();
  await expect(button(studioOf(page), 'Run simulation')).toBeVisible();
  await button(room(page), 'Back to bridge').click();
  await button(page, 'Game menu').click();
  await button(page.getByRole('dialog', { name: 'Game menu' }), 'Show the whole Studio').click();
  await button(page.getByRole('dialog', { name: 'Game menu' }), 'Back to bridge').click();
  await button(page, 'Continue').click();
  await openConsole(page);
  await expect(studioOf(page).getByRole('button', { name: /^Menu/ })).toHaveCount(0);
  await expect(button(studioOf(page), 'Run simulation')).toHaveCount(0);
});

test('the camera prediction gives a hint before revealing the saved decision and survives reload', async ({ page }) => {
  await seedVoyage(page, await beforeDocking());
  await openGame(page);
  await button(page, 'Continue').click();
  const panel = room(page).getByRole('region', { name: 'Earlier decisions called in' });
  const camera = panel.getByRole('article', { name: /optical camera/ });
  const result = camera.getByText(/31 minutes for three new optical filters/);
  await expect(panel.getByText(/active controller.*rail A kept sending/)).toBeVisible();
  await expect(panel.getByText(/queue of 40.*39 readings were lost/)).toBeVisible();
  await expect(result).toBeHidden();
  await checkpoint(page, 'Before predicting the camera change');
  await camera.getByRole('button', { name: /three new optical filters and change Report/ }).press('Enter');
  await expect(camera.getByRole('status')).toContainText(/does Report still open/);
  await expect(result).toBeHidden();
  await camera.getByRole('button', { name: /three new optical filters and leave Report alone/ }).press('Enter');
  await expect(result).toBeVisible();
  await expect(camera.getByRole('status')).toBeFocused();
  await checkpoint(page, 'Camera change explained');
  await page.reload();
  await expect(result).toBeVisible();
  await expect(camera.getByRole('button')).toHaveCount(0);
  await button(room(page), 'Quality sheet').click();
  const sheet = page.getByRole('dialog', { name: /quality sheet/i });
  await expect(sheet.getByRole('cell', { name: '69 of 70 minutes' })).toHaveCount(1);
  await expect(sheet.getByRole('cell', { name: /three new optical filters, 31 minutes/ })).toHaveCount(1);
});

test('the final debrief offers a fresh display test before the worked example', async ({ page }) => {
  await seedVoyage(page, await finishedVoyage('builders-machine'));
  await openGame(page);
  await button(page, 'Ship log').click();
  const prompt = page.getByText(/A warehouse scanner/);
  await expect(prompt).toBeVisible();
  const answer = page.getByText(/Time each scan from capture/);
  await expect(answer).toBeHidden();
  await page.getByText('Compare your reasoning', { exact: true }).press('Enter');
  await expect(answer).toBeVisible();
  await expect(answer).toContainText(/200 ms.*waits for the log/);
  await checkpoint(page, 'Transfer task in the voyage debrief');
});
