// Dead Air on one board (design section 25; js/voidbound/board-view.mjs, board-kite.mjs, board-air.mjs), phase 1
// "Understand", in the browser: Architecture Studio as the read-only stage, Kite's column beside it, the air strip
// under it. Kite's stop must be visible whole without scrolling and never cover the Studio; every press here is made
// by keyboard. The board's data and runs are tested in Node (scripts/tests/stargazer-board.test.js).
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
// The Studio's frame is audited by the Studio's own specs. Fitted to the board, its diagram's boxes and allocation
// rows can be smaller than 24 px; every one the board asks the student to act on has a full-size control in Kite's
// column (the pointing task's list), which is the equivalent 2.5.8 allows.
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound', exclude: '.board-studio iframe' });
const kite = page => page.locator('.board-kite');
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

async function openBoard(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await press(page, button(page, 'Continue'));
  await expect(page.getByRole('navigation', { name: 'Parts of this exercise' })).toContainText('1. Understand');
  // The Studio frame takes the board's first view once it has loaded.
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="instance:sensor"]')).toBeVisible({ timeout: 30000 });
}

/** Kite's open stop, words, task and act, lies inside the window and beside the Studio, not over it. */
async function expectStopInView(page) {
  const viewport = page.viewportSize();
  const studio = await page.locator('.board-studio').boundingBox();
  for (const part of await kite(page).locator('.board-kite-stop > :not([hidden]), .board-kite-act > *').all()) {
    if (!await part.isVisible()) continue;
    const box = await part.boundingBox();
    expect(box.y + box.height, await part.innerText()).toBeLessThanOrEqual(viewport.height + 1);
    expect(box.x).toBeGreaterThanOrEqual(studio.x + studio.width - 1);
  }
}

const runs = { 'Run normal operation': /air kept moving/, 'Run yesterday’s drill': /waited 8 ticks for a command, and the air kept moving/,
  'Run the jump: rail A fails': /the air stopped at tick 20/ };

/** Phase 1 from the first stop to the pointing task, checking each stop in view. */
async function playToPick(page) {
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next', 'Next', 'Next', 'Run yesterday’s drill',
    'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
    await expectStopInView(page);
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  await expect(kite(page).getByRole('group', { name: 'Parts you expect to lose power' })).toBeVisible();
  await expectStopInView(page);
}

test.describe('Dead Air phase 1 on the board', () => {
  test('a student reads the system, runs it three times and points at what loses power, at 1360 by 860', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1360, height: 860 });
    await openBoard(page);
    await checkpoint(page, 'board, first stop');
    // Before the Availability view, nothing on the board says both controllers lose power.
    await expect(kite(page)).not.toContainText(/both|share/i);
    await playToPick(page);
    await checkpoint(page, 'board, pointing task');
    const group = kite(page).getByRole('group', { name: 'Parts you expect to lose power' });
    // With nothing picked, Commit says what is missing.
    await press(page, button(kite(page), 'Commit my guess'));
    await expect(kite(page).locator('.board-act-note').filter({ hasText: 'Nothing' })).toContainText('Nothing is picked yet.');
    await press(page, button(group, 'Primary controller'));
    await expect(button(group, 'Primary controller')).toHaveAttribute('aria-pressed', 'true');
    await press(page, button(kite(page), 'Commit my guess'));
    await expect(kite(page).locator('.board-kite-say')).toHaveText(
      'You expected the primary to lose power, and it did. The watchdog and the warm spare went dark too: they run on the rail A computer.', { timeout: 30000 });
    await expect(page.locator('.board-air-sentence')).toContainText('Lost power: the rail A computer, the watchdog, the primary, the warm spare.');
    const board = (await saved(page)).products['dead-air'].board;
    expect(board.picked).toEqual(['primary']);
    expect(board.expectation).toBe('committed');
    await press(page, button(kite(page), 'Next'));
    await expect(kite(page)).toContainText('single point of failure');
    await press(page, button(kite(page), 'Next'));
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('2. Criteria');
    await expect(button(kite(page), 'Talk to the captain')).toBeVisible();
    await checkpoint(page, 'board, phase 1 done');
  });

  test('Kite’s whole stop stays in view at 1024 by 768', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openBoard(page);
    await playToPick(page);
  });

  test('at 375 px the Studio only shows the diagram and every act is in Kite’s column; the pointing task can be skipped', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openBoard(page);
    await expect(page.locator('.board-studio iframe')).toHaveJSProperty('inert', true);
    await checkpoint(page, 'board, narrow');
    for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next', 'Next', 'Next', 'Run yesterday’s drill',
      'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
      await press(page, button(kite(page), act));
      if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
    }
    await press(page, button(kite(page), 'Skip and replay'));
    await expect(kite(page).locator('.board-kite-say')).toHaveText(/^Here is what lost power at tick 10: the watchdog, the primary and the warm spare\./, { timeout: 30000 });
    expect((await saved(page)).products['dead-air'].board.expectation).toBe('skipped');
  });

  test('the board comes back where the student left it after a reload', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await openBoard(page);
    await checkpoint(page, 'board at 1366');
    for (const act of ['Next', 'Next', 'Next']) await press(page, button(kite(page), act));
    await expect(kite(page).locator('.board-kite-say')).toContainText('The controller decides.');
    await page.reload();
    await button(page, 'Skip intro').click().catch(() => {});
    await press(page, button(page, 'Continue'));
    await expect(kite(page).locator('.board-kite-say')).toContainText('The controller decides.');
  });

});

// ---------------------------------------------------------------- Phases 2 and 3 (written after their code)

const crew = page => page.locator('.board-crew');
const strip = page => page.locator('.board-air-row--air .board-air-cell');
const said = page => kite(page).locator('.board-play-lines');
/** The deck's row of instrument keys on a short window (design section 28), and one of its keys by its instrument. */
const instruments = page => page.getByRole('group', { name: 'Instruments' });
const instrumentKey = (page, name) => instruments(page).getByRole('button', { name: new RegExp('^' + name) });

/** Phase 1 the short way: the runs, and a skipped guess. */
async function playPhaseOne(page) {
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next', 'Next', 'Next', 'Run yesterday’s drill',
    'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  await press(page, button(kite(page), 'Skip and replay'));
  await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
}

/** Talks to the captain and Mara, asking `asks` of each. */
async function talk(page, person, asks) {
  await press(page, button(kite(page), 'Talk to ' + person));
  await press(page, button(crew(page), 'Go on'));
  if (person === 'Mara') await press(page, button(crew(page), 'And the second?'));
  for (const question of asks) {
    await press(page, button(crew(page), question));
    if (await button(crew(page), 'Go on').count()) await press(page, button(crew(page), 'Go on'));
  }
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
}

async function move(page, part, host) {
  await page.getByLabel('Part', { exact: true }).selectOption({ label: part });
  await page.getByLabel('Runs on').selectOption({ label: host });
  await press(page, button(kite(page), 'Move'));
}

/** The timeout dial, as its keyboard sets it: one step per arrow press. */
async function dial(page, ticks) {
  const control = page.getByLabel('Watchdog’s timeout');
  await control.focus();
  const now = Number(await control.inputValue());
  for (let step = 0; step < Math.abs(ticks - now); step++) await page.keyboard.press(ticks > now ? 'ArrowRight' : 'ArrowLeft');
  await expect(control).toHaveValue(String(ticks));
}

async function runCriterion(page, expected) {
  await press(page, button(kite(page), 'Run my criterion'));
  await expect(said(page)).toContainText(expected, { timeout: 30000 });
}

test.describe('Dead Air phases 2 and 3 on the board', () => {
  test('a careful student builds the criterion on the instruments and designs until every needle and pin passes, at 1366 by 860', async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 1366, height: 860 });
    await openBoard(page);
    await playPhaseOne(page);
    // The captain lists no failures: the student finds them on the Deployment view.
    await press(page, button(kite(page), 'Talk to the captain'));
    await press(page, button(crew(page), 'Go on'));
    for (const question of ['What must never happen again?', 'How will you know a fix works?']) await press(page, button(crew(page), question));
    await checkpoint(page, 'board, a conversation on the bench');
    await press(page, button(crew(page), 'That’s all for now'));
    await expect(crew(page)).toContainText('Bring me what you come up with.');
    await press(page, button(crew(page), 'Go on'));
    await expect(crew(page)).toHaveCount(0);
    await talk(page, 'Mara', ['What would you build?', 'How would you check a fix?']);
    const limits = page.getByRole('list', { name: 'Mara’s limits' });
    await expect(limits).toContainText('at most 5 W');
    await expect(limits).toContainText('Mara’s idea: both controllers deciding');
    await checkpoint(page, 'board, phase 2 talks');
    await press(page, button(kite(page), 'Next'));
    // Pointing: in the diagram (rail A's computer) and in the list.
    await page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]').click();
    const what = kite(page).getByRole('group', { name: 'What can fail' });
    await expect(button(what, 'Rail A computer’s power')).toHaveAttribute('aria-pressed', 'true');
    await press(page, button(what, 'Rail B computer’s power'));
    await press(page, button(what, 'Primary controller’s program'));
    await press(page, button(what, 'Reserve computer’s power'));
    // Mara's answer is a remark under Kite's words while the student works, not a conversation.
    await expect(kite(page).locator('.board-remark')).toContainText('If the reserve goes, the fans have no power');
    await checkpoint(page, 'board, a remark in Kite’s column');
    await expect(page.locator('.board-criterion-sentence')).toContainText('Assumes the reserve computer has power.');
    await press(page, button(kite(page), 'Done'));
    await press(page, button(kite(page), 'Next'));
    // The measure: a press inside a short gap is not last night's gap; a press inside the long one brackets it.
    await strip(page).nth(1).click();
    await expect(kite(page).locator('.board-act-note').filter({ hasText: 'That gap' })).toContainText('That gap between commands is 2 ticks.');
    await strip(page).nth(15).click();
    await strip(page).nth(20).click();
    await expect(page.locator('.board-criterion-sentence')).toContainText('The fans wait at most 10 ticks for a command.');
    await press(page, button(kite(page), 'Try it on last night’s ship'));
    await expect(said(page)).toContainText('So this criterion would have caught last night.');
    await expect(page.getByRole('button', { name: 'A calm ship, rail A fails: 24 ticks, over the limit of 10. Replay it on the strip.' })).toBeVisible();
    await press(page, button(kite(page), 'Show the captain'));
    await expect(crew(page)).toContainText('Either rail, or a program');
    await checkpoint(page, 'board, phase 2 criterion');
    await press(page, button(kite(page), 'On to the design'));
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');

    await move(page, 'Warm spare (move it here)', 'Rail B computer');
    await move(page, 'Watchdog', 'Rail B computer');
    await runCriterion(page, 'Every needle is inside your limit: the longest wait was 8 ticks.');
    await expect(said(page)).toContainText('Want to see the run you skipped?');
    await checkpoint(page, 'board, phase 3 first pass');
    await press(page, button(kite(page), 'Run it'));
    await expect(said(page)).toContainText('the watchdog never woke the ready spare: 24 ticks', { timeout: 30000 });
    await press(page, button(kite(page), 'Show me the log'));
    await expect(kite(page).locator('.board-log')).toContainText('stalled');
    await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
    await runCriterion(page, 'You changed nothing. Just after a jump, with rail B down, the fans went 24 ticks');
    await expect(page.locator('.board-air-row--duty').first()).toBeVisible();
    await dial(page, 7);
    await runCriterion(page, 'But a real failure waits just as long.');
    await dial(page, 5);
    await runCriterion(page, 'A timeout of 5 sits between the two.');
    await press(page, button(kite(page), 'Go on'));
    await press(page, button(kite(page), 'Flip the switch'));
    await runCriterion(page, 'But the power pin reads 6 watts.');
    await expect(page.locator('.board-limit[data-pin="power"]')).toContainText('6 W, over');
    await press(page, page.getByRole('button', { name: 'Both controllers deciding' }));
    await runCriterion(page, 'That’s the job');
    await checkpoint(page, 'board, phase 3 done');
    await press(page, button(kite(page), 'Finish'));
    await expect(said(page)).toContainText('a single point of failure');
    await expect(page.locator('.board-stage-picture')).toBeVisible();
    await checkpoint(page, 'board, a picture on the stage');
    for (let segment = 0; segment < 12 && await button(kite(page), 'Next').count(); segment++) await press(page, button(kite(page), 'Next'));
    await press(page, button(kite(page), 'On to the record'));
    await expect(page.getByRole('heading', { name: 'Decision record' })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.board-cover .board-record-lines')).toContainText('a heartbeat timeout of 5 ticks');
    await checkpoint(page, 'board, decision record');
    await press(page, page.getByRole('button', { name: 'Save the record and finish' }));
    await expect(page.locator('.board-cover .board-act-note').filter({ hasText: 'Write' })).toContainText('Write the sentence first');
    await page.getByLabel('What we gave up').fill('We give up a shorter wait to keep Mara’s five watts.');
    await press(page, page.getByRole('button', { name: 'Save the record and finish' }));
    await expect.poll(async () => (await saved(page)).finished).toContain('dead-air');
  });

  test('at 375 px by keyboard, a student who tests only the program stop is shown by the runs what the criterion misses', async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: 375, height: 812 });
    await openBoard(page);
    await playPhaseOne(page);
    await press(page, button(kite(page), 'Talk to the captain'));
    await press(page, button(crew(page), 'Go on'));
    await checkpoint(page, 'board narrow, a conversation');
    await press(page, button(crew(page), 'What would you like me to build?'));
    await press(page, button(crew(page), 'That’s all for now'));
    await press(page, button(crew(page), 'Go on'));
    await talk(page, 'Mara', ['How would you check a fix?']);
    await checkpoint(page, 'board narrow, phase 2');
    await press(page, button(kite(page), 'Next'));
    const what = kite(page).getByRole('group', { name: 'What can fail' });
    await press(page, button(what, 'Primary controller’s program'));
    await press(page, button(kite(page), 'Done'));
    await press(page, button(kite(page), 'Next'));
    // The strip's tick control: arrows move, Enter brackets, then marks.
    const ticks = page.getByRole('slider', { name: /Last night’s strip/ });
    await ticks.focus();
    for (let step = 0; step < 15; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await ticks.focus();
    await page.keyboard.press('Home');
    for (let step = 0; step < 40; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await press(page, button(kite(page), 'Try it on last night’s ship'));
    await expect(said(page)).toContainText('You chose yesterday’s drill, and last night’s ship passes it again');
    await press(page, button(what, 'Rail A computer’s power'));
    await press(page, button(kite(page), 'Try it on last night’s ship'));
    await expect(said(page)).toContainText('your limit allows 30');
    await checkpoint(page, 'board narrow, criterion');
    await press(page, button(what, 'Rail B computer’s power'));
    await press(page, button(kite(page), 'Mark the limit again'));
    await expect(ticks).toBeFocused();
    await page.keyboard.press('Home');
    for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await press(page, button(kite(page), 'Try it on last night’s ship'));
    await expect(said(page)).toContainText('So this criterion would have caught last night.');
    await press(page, button(kite(page), 'Show the captain'));
    await press(page, button(kite(page), 'On to the design'));
    // Every edit has its control in Kite's column: the Studio takes no input at this width.
    await page.getByLabel('Part', { exact: true }).selectOption({ label: 'Watchdog' });
    await page.getByLabel('Runs on').selectOption({ label: 'Rail B computer' });
    await press(page, button(kite(page), 'Move'));
    await runCriterion(page, 'You moved the watchdog, so it kept its power');
    await checkpoint(page, 'board narrow, design');
  });
});

// ---------------------------------------------------------------- The board's layout in phases 2 and 3 (tests first)

/** Whether a box lies wholly inside the window. */
async function expectInWindow(page, locator, what) {
  const { width, height } = page.viewportSize();
  const box = await locator.boundingBox();
  expect(box, what).not.toBeNull();
  expect(box.x, what).toBeGreaterThanOrEqual(-1);
  expect(box.y, what).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width, what).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height, what).toBeLessThanOrEqual(height + 1);
}

/** The Studio's zoom now, in percent. */
async function studioZoom(page) {
  const frame = page.frames().find(item => item.url().includes('architecture-studio'));
  // The board hides the Studio's zoom row (board-studio-fallbacks.mjs); its Fit is still the Studio's own.
  await frame.locator('[data-studio-diagram-fit]').evaluate(fit => fit.click());
  await page.waitForTimeout(400);
  return frame.evaluate(() => Number(document.querySelector('[data-studio-diagram-zoom-out]').parentElement.textContent.match(/(\d+)%/)[1]));
}

/**
 * From the board's first stop to phase 2's "try it" stop, the careful way, checking the conversation's replies and the
 * strip on the way: the criterion tried on last night's ship.
 */
async function toTry(page, failures = ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']) {
  await playPhaseOne(page);
  await press(page, button(kite(page), 'Talk to the captain'));
  await press(page, button(crew(page), 'Go on'));
  const conversation = page.getByRole('region', { name: 'Conversation' });
  const replies = conversation.getByRole('button');
  expect(await replies.count()).toBe(4);
  for (const reply of await replies.all()) await expectInWindow(page, reply, 'a reply to the captain');
  await press(page, button(conversation, 'What must never happen again?'));
  await press(page, button(conversation, 'That’s all for now'));
  await press(page, button(conversation, 'Go on'));
  await talk(page, 'Mara', ['How would you check a fix?']);
  await press(page, button(kite(page), 'Next'));
  const what = kite(page).getByRole('group', { name: 'What can fail' });
  for (const name of failures) await press(page, button(what, name));
  await press(page, button(kite(page), 'Done'));
  await press(page, button(kite(page), 'Next'));
  const squares = strip(page);
  await expect(squares.first()).toBeVisible();
  for (const index of [0, 15, 40]) expect((await squares.nth(index).boundingBox()).width, 'a square of the strip').toBeGreaterThanOrEqual(12);
  await squares.nth(15).click();
  await squares.nth(20).click();
  await press(page, button(kite(page), 'Try it on last night’s ship'));
  await expect(said(page)).toContainText('So this criterion would have caught last night.');
}

/** From the board's first stop to phase 3 (toTry, then the captain's reading). */
async function toDesign(page, failures) {
  await toTry(page, failures);
  await press(page, button(kite(page), 'Show the captain'));
  await press(page, button(kite(page), 'On to the design'));
  await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
}

for (const size of [{ width: 1360, height: 860 }, { width: 1280, height: 720 }]) {
  test(`at ${size.width} by ${size.height} the bench shows a run's whole result, and the stage holds the pictures and the record`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize(size);
    await openBoard(page);
    await toDesign(page);
    if (size.width === 1360) expect(await studioZoom(page), 'Deployment in phase 3, as found').toBeGreaterThanOrEqual(80);
    await move(page, 'Warm spare (move it here)', 'Rail B computer');
    await move(page, 'Watchdog', 'Rail B computer');
    await runCriterion(page, 'Every needle is inside your limit');
    if (size.width === 1360) expect(await studioZoom(page), 'Deployment in phase 3, spare and watchdog on rail B').toBeGreaterThanOrEqual(80);
    const table = page.getByRole('table', { name: 'Your criterion' });
    const cells = table.getByRole('cell');
    expect(await cells.count()).toBe(3);
    for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell of the criterion');
    // On a short window the deck shows one instrument at a time (design section 28): Mara's pins have their own page.
    if (size.height < 840) await press(page, instrumentKey(page, 'Mara’s pins'));
    const limits = page.getByRole('list', { name: 'Mara’s limits' }).getByRole('listitem');
    expect(await limits.count()).toBeGreaterThanOrEqual(2);
    for (const chip of await limits.all()) await expectInWindow(page, chip, 'a limit of Mara’s');
    // Kite's words, the task and the primary act stay in view in phase 3.
    await expectInWindow(page, button(kite(page), 'Run my criterion'), 'Run my criterion');
    await press(page, button(kite(page), 'No, go on'));
    await press(page, button(kite(page), 'Show me the log'));
    await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
    await dial(page, 5);
    await runCriterion(page, 'Every needle passes');
    expect(await cells.count()).toBe(6);
    for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell of the criterion with the jump');
    await press(page, button(kite(page), 'Go on'));
    await press(page, button(kite(page), 'Keep the warm spare'));
    await press(page, button(kite(page), 'Finish'));
    const picture = page.locator('.board-stage-picture');
    await expect(picture).toBeVisible({ timeout: 30000 });
    const stage = await page.locator('.board-stage').boundingBox();
    expect((await picture.boundingBox()).width, 'a debrief picture').toBeGreaterThanOrEqual(stage.width * 0.6);
    for (let segment = 0; segment < 12 && await button(kite(page), 'Next').count(); segment++) await press(page, button(kite(page), 'Next'));
    await press(page, button(kite(page), 'On to the record'));
    const save = page.getByRole('button', { name: 'Save the record and finish' });
    await expect(save).toBeVisible({ timeout: 30000 });
    await expectInWindow(page, save, 'Save the record');
    await expectInWindow(page, page.getByLabel('What we gave up'), 'the record’s sentence');
  });
}

test('a press on the strip while last night’s run replays ends the replay and counts', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await press(page, button(page, 'Continue'));
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="instance:sensor"]')).toBeVisible({ timeout: 30000 });
  await playPhaseOne(page);
  await talk(page, 'the captain', []);
  await talk(page, 'Mara', []);
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page).getByRole('group', { name: 'What can fail' }), 'Rail A computer’s power'));
  await press(page, button(kite(page), 'Done'));
  await press(page, button(kite(page), 'Next'));
  // The replay is still running: the first press ends it and brackets the gap.
  await strip(page).nth(15).click();
  await expect(page.locator('.board-air-bracket')).toBeVisible();
});

test('after a reload the board comes back to a “Go on” the student had not pressed', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare (move it here)', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await expect(button(kite(page), 'Show me the log')).toBeVisible();
  await page.reload();
  await button(page, 'Skip intro').click().catch(() => {});
  await press(page, button(page, 'Continue'));
  await expect(button(kite(page), 'Show me the log')).toBeVisible({ timeout: 30000 });
});

// ---------------------------------------------------------------- The board as a ship console (design section 26; tests first)

const signal = (page, label) => page.getByRole('list', { name: 'Ship signals' }).getByRole('listitem').filter({ hasText: label });
const emblem = page => page.locator('.board-kite .kite-emblem');

/** No word of `locator`'s text is broken across two lines. */
async function expectWordsWhole(locator, what) {
  const broken = await locator.evaluate(cell => {
    const words = [];
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (const match of node.textContent.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = new Set([...range.getClientRects()].map(rect => Math.round(rect.top)));
        if (tops.size > 1) words.push(match[0]);
      }
    }
    return words;
  });
  expect(broken, what).toEqual([]);
}

test('the ship’s signals show the ship at rest, appear as Kite first names their things, and follow the strip’s tick control', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await expect(signal(page, 'Cabin air')).toContainText('Reserve air');
  for (const label of ['Fans', 'Rail A', 'Rail B', 'Reserve battery']) await expect(signal(page, label)).toBeHidden();
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next']) await press(page, button(kite(page), act));
  await press(page, button(kite(page), 'Run normal operation'));
  await expect(signal(page, 'Fans')).toContainText('Driven', { timeout: 30000 });
  await expect(signal(page, 'Rail A')).toBeHidden();
  for (const act of ['Next', 'Next', 'Next']) await press(page, button(kite(page), act));
  await press(page, button(kite(page), 'Run yesterday’s drill'));
  await expect(page.locator('.board-air-sentence')).toContainText('the air kept moving', { timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await expect(signal(page, 'Rail A')).toContainText('Power');
  await expect(signal(page, 'Rail B')).toContainText('Power');
  await expect(signal(page, 'Reserve battery')).toBeHidden();
  await press(page, button(kite(page), 'Run the jump: rail A fails'));
  await expect(page.locator('.board-air-sentence')).toContainText('the air stopped', { timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
  await expect(signal(page, 'Reserve battery')).toContainText('Power');
  await checkpoint(page, 'console, all signals');
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Skip and replay'));
  await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
  await talk(page, 'the captain', []);
  await talk(page, 'Mara', []);
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page).getByRole('group', { name: 'What can fail' }), 'Rail A computer’s power'));
  await press(page, button(kite(page), 'Done'));
  await press(page, button(kite(page), 'Next'));
  // The measure task: the strip's key and the way to its sentence stay in view while the student brackets the gap.
  await expectInWindow(page, page.locator('.board-air-legend'), 'the strip’s key');
  await expectInWindow(page, page.locator('.board-air-table summary'), 'The run tick by tick');
  // Moving the strip's tick control: the signals follow last night's run.
  const ticks = page.getByRole('slider', { name: /Last night’s strip/ });
  const at = async tick => {
    await ticks.focus();
    await page.keyboard.press('Home');
    for (let step = 0; step < tick; step++) await page.keyboard.press('ArrowRight');
  };
  await at(5);
  await expect(signal(page, 'Rail A')).toContainText('Power');
  await expect(signal(page, 'Fans')).toContainText('Driven');
  await at(15);
  await expect(signal(page, 'Rail A')).toContainText('No power');
  await expect(signal(page, 'Fans')).toContainText('Coasting');
  await at(25);
  await expect(signal(page, 'Cabin air')).toContainText('Stopped');
  await expect(signal(page, 'Fans')).toContainText('Stopped');
});

for (const size of [{ width: 1360, height: 860 }, { width: 1280, height: 720 }]) {
  test(`at ${size.width} by ${size.height} the console keeps every heading whole, the diagram fitted after a move, and every result in view`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize(size);
    await openBoard(page);
    await toDesign(page);
    // "Move a part": the Part select shows its whole option.
    const part = page.getByLabel('Part', { exact: true });
    await part.selectOption({ label: 'Warm spare (move it here)' });
    const clipped = await part.evaluate(select => {
      const probe = document.createElement('span');
      probe.style.font = getComputedStyle(select).font;
      probe.style.position = 'absolute';
      probe.style.whiteSpace = 'nowrap';
      probe.textContent = select.selectedOptions[0].textContent;
      document.body.append(probe);
      const wide = probe.getBoundingClientRect().width;
      probe.remove();
      return wide > select.clientWidth - 24;
    });
    expect(clipped, 'the Part select cuts off its option').toBe(false);
    await move(page, 'Warm spare (move it here)', 'Rail B computer');
    // After a move the diagram is fitted again when it no longer fits: rail B's computer lies inside the stage.
    const frame = page.frames().find(item => item.url().includes('architecture-studio'));
    const stage = await page.locator('.board-studio').boundingBox();
    await expect.poll(async () => {
      const box = await frame.locator('[data-diagram-select-node="host:RailB"]').evaluate(label => {
        const node = label.closest('.studio-diagram-node').getBoundingClientRect();
        return { right: node.right, bottom: node.bottom };
      });
      return box.right <= stage.width + 1 && box.bottom <= stage.height + 1;
    }, { message: 'rail B’s computer is inside the stage' }).toBe(true);
    await runCriterion(page, 'The spare is off the primary’s rail now');
    await expect(emblem(page)).toHaveAttribute('data-state', 'concerned');
    await move(page, 'Watchdog', 'Rail B computer');
    await runCriterion(page, 'Every needle is inside your limit');
    await expect(emblem(page)).toHaveAttribute('data-state', 'pleased');
    // After a spare-only run there is no contrast run to offer: Kite's lesson, then Go on.
    await press(page, button(kite(page), 'Go on'));
    await press(page, button(kite(page), 'Show me the log'));
    await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
    await dial(page, 5);
    await runCriterion(page, 'Every needle passes');
    for (const heading of await page.locator('.board-criterion th').all()) await expectWordsWhole(heading, 'a heading of the table');
    const cells = page.getByRole('table', { name: 'Your criterion' }).getByRole('cell');
    const pins = page.getByRole('list', { name: 'Mara’s limits' }).getByRole('listitem');
    for (const item of await cells.all()) await expectInWindow(page, item, 'a cell after a run');
    // On a short window Mara's pins are a page of their own (design section 28).
    if (size.height < 840) await press(page, instrumentKey(page, 'Mara’s pins'));
    expect(await pins.count()).toBeGreaterThanOrEqual(2);
    for (const item of await pins.all()) await expectInWindow(page, item, 'a pin after a run');
    await checkpoint(page, 'console, phase 3 with both conditions');
  });
}

// ---------------------------------------------------------------- The console's rail and deck, round 2 (tests first)

/** In phase 3: spare and watchdog on rail B, then "just after a jump" added, the dial at 5, and a run with both conditions. */
async function bothConditions(page) {
  await move(page, 'Warm spare (move it here)', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
}

/** The Deployment view's zoom, opened from the board's view keys. */
async function deploymentZoom(page) {
  await press(page, page.locator('.board-views').getByRole('button', { name: 'Deployment', exact: true }));
  return studioZoom(page);
}

/** Kite's open stop (words, task, every act) and his secondary keys lie inside the window. */
async function expectKiteInWindow(page, what) {
  const parts = kite(page).locator('.board-kite-stop > :not([hidden]), .board-kite-act > *, .board-kite-act button, .board-design-controls > *, .board-kite-more > button');
  for (const part of await parts.all()) {
    if (!await part.isVisible()) continue;
    await expectInWindow(page, part, `${what}: ${(await part.innerText()).slice(0, 40)}`);
  }
}

/** No key and no heading on the board, its rail included, breaks inside a word. */
async function expectKeysWhole(page, what) {
  const room = page.locator('#exercise-room');
  for (const item of await room.locator('button, th, h2, h3, summary').all()) {
    if (!await item.isVisible()) continue;
    await expectWordsWhole(item, `${what}: ${(await item.innerText()).slice(0, 40)}`);
  }
}

/** The height of `locator` in ems of its own text. */
const heightInEm = locator => locator.evaluate(box => box.getBoundingClientRect().height / parseFloat(getComputedStyle(box).fontSize));

test('the ship’s signals sit in the top rail; the power lamps say “No power” and keep “Power” for a screen reader', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const rail = page.locator('#exercise-room .mission-bar');
  const signals = rail.getByRole('list', { name: 'Ship signals' });
  await expect(signals).toBeVisible();
  // Between the exercise's title and the Handbook key, on the rail's one line.
  const title = await rail.locator('#exercise-title').boundingBox();
  const box = await signals.boundingBox();
  const handbook = await rail.getByRole('button', { name: /^Handbook/ }).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(title.x + title.width - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(handbook.x + 1);
  expect(Math.abs((box.y + box.height / 2) - (handbook.y + handbook.height / 2)), 'the signals on the rail’s line').toBeLessThan(8);
  // The strip under the rail is one row: the phases and the view keys.
  await expect(page.locator('.board-phases .ship-signals')).toHaveCount(0);
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next', 'Next', 'Next', 'Run yesterday’s drill',
    'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  const lamps = page.locator('.board-phase');
  const views = page.locator('.board-views button');
  await expect(views).toHaveCount(3);
  const lampBox = await lamps.first().boundingBox();
  const viewBox = await views.first().boundingBox();
  expect(Math.abs((lampBox.y + lampBox.height / 2) - (viewBox.y + viewBox.height / 2)), 'phases and view keys share one row').toBeLessThan(8);
  // A powered rail: its lamp lit, the word for a screen reader only; the cabin air and the fans keep their words.
  const railA = signal(page, 'Rail A');
  await expect(railA).toContainText('Power');
  /** The words of a signal that are drawn on screen (a visually hidden word is drawn 1 px wide, clipped). */
  const drawnWords = item => item.evaluate(signalItem => [...signalItem.querySelectorAll('span')]
    .filter(span => !span.children.length && span.getBoundingClientRect().width > 1).map(span => span.textContent.trim()).join(' '));
  expect(await drawnWords(railA)).toBe('Rail A');
  expect(await drawnWords(signal(page, 'Fans'))).toBe('Fans Driven');
  expect(await drawnWords(signal(page, 'Cabin air'))).toBe('Cabin air Reserve air');
  await checkpoint(page, 'console, signals on the rail');
  await press(page, button(kite(page), 'Skip and replay'));
  await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
  // Phase 1's replay keeps a row per part, its key and its sentence.
  await expect(page.locator('.board-air-row--part').first()).toBeVisible();
  await expect(page.locator('.board-air-legend')).toBeVisible();
  await expect(page.locator('.board-air-sentence')).toBeVisible();
});

test('Kite’s emblem sits in his header, left of his name, about two and a half lines tall', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const header = await kite(page).locator('.board-kite-header').boundingBox();
  const mark = await emblem(page).boundingBox();
  const title = await kite(page).locator('.board-kite-title').boundingBox();
  expect(mark.y).toBeGreaterThanOrEqual(header.y - 1);
  expect(mark.y + mark.height).toBeLessThanOrEqual(header.y + header.height + 1);
  expect(mark.x + mark.width).toBeLessThanOrEqual(title.x + 1);
  const ems = await emblem(page).evaluate(item => item.getBoundingClientRect().height / parseFloat(getComputedStyle(item.closest('.board-kite')).fontSize));
  expect(ems).toBeGreaterThanOrEqual(2.2);
  expect(ems).toBeLessThanOrEqual(3);
});

// On a window under 840 px high the deck shows one instrument at a time instead (design section 28; tests below).
for (const size of [{ width: 1360, height: 860 }]) {
  test(`at ${size.width} by ${size.height} phase 2’s deck holds the criterion and Mara’s pins over the full-width strip, and Kite’s “try it” stop fits`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize(size);
    await openBoard(page);
    await toTry(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program', 'Watchdog’s program']);
    const criterion = await page.locator('[data-gauge="criterion"]').boundingBox();
    const pins = await page.locator('[data-gauge="mara-limits"]').boundingBox();
    const air = await page.locator('.board-strip').boundingBox();
    const deck = await page.locator('.board-bench').boundingBox();
    // First row: the criterion at the left, about 62 %, Mara's pins at its right.
    expect(Math.abs(criterion.y - pins.y), 'criterion and pins on one row').toBeLessThan(4);
    expect(pins.x).toBeGreaterThan(criterion.x + criterion.width - 1);
    expect(criterion.width / deck.width).toBeGreaterThan(0.5);
    expect(criterion.width / deck.width).toBeLessThan(0.7);
    // Second row: the strip at the deck's full width, under both.
    expect(air.y).toBeGreaterThanOrEqual(Math.max(criterion.y + criterion.height, pins.y + pins.height) - 1);
    expect(air.width / deck.width).toBeGreaterThan(0.9);
    // Each square at least 12 px wide; a press anywhere on the air row's 24 px height counts for the square there.
    const squares = strip(page);
    for (const index of [0, 15, 40]) expect((await squares.nth(index).boundingBox()).width, 'a square of the strip').toBeGreaterThanOrEqual(12);
    const row = await page.locator('.board-air-row--air .board-air-cells').boundingBox();
    expect(row.height, 'the air row’s hit area').toBeGreaterThanOrEqual(24);
    // Its key on one line; its sentence on request, inside "The run tick by tick".
    const key = page.locator('.board-air-legend');
    await expect(key).toBeVisible();
    const keyLines = await key.evaluate(list => new Set([...list.querySelectorAll('li')].filter(item => item.offsetParent).map(item => Math.round(item.getBoundingClientRect().top))).size);
    expect(keyLines, 'the strip’s key on one line').toBe(1);
    await expect(page.locator('.board-air-table .board-air-run-sentence')).toHaveCount(1);
    await expect(page.locator('.board-air-table summary')).toBeVisible();
    await expectInWindow(page, page.locator('.board-air-table summary'), 'The run tick by tick');
    for (const cell of await page.getByRole('table', { name: 'Your criterion' }).getByRole('cell').all()) await expectInWindow(page, cell, 'a cell in phase 2');
    for (const chip of await page.getByRole('list', { name: 'Mara’s limits' }).getByRole('listitem').all()) await expectInWindow(page, chip, 'a pin in phase 2');
    if (size.height >= 800) await expectKiteInWindow(page, 'the try-it stop');
    await expectKeysWhole(page, 'phase 2, try it');
    await checkpoint(page, `console round 2, phase 2 try-it at ${size.width}`);
  });
}

test('at 1360 by 860 phase 3 with both conditions and four failures: the deck in two columns, every cell and pin in view, Deployment at 80 % for every design', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program', 'Watchdog’s program']);
  await bothConditions(page);
  const table = page.getByRole('table', { name: 'Your criterion' });
  // Two levels of column headings: what fails, then which.
  const groups = table.locator('thead th[scope="colgroup"]');
  await expect(groups).toHaveText(['Power fails', 'Program stops']);
  for (const group of await groups.all()) await expect(group).toHaveAttribute('colspan', '2');
  await expect(table.locator('thead tr').nth(1).locator('th[scope="col"]')).toHaveText(['Rail A', 'Rail B', 'Primary', 'Watchdog']);
  await expect(table.locator('tbody th[scope="row"]').nth(1)).toContainText('the rail link stalls 4 ticks');
  const firstColumn = await table.locator('tbody th[scope="row"]').first().evaluate(cell => cell.getBoundingClientRect().width / parseFloat(getComputedStyle(cell).fontSize));
  expect(firstColumn, 'the first column in em').toBeGreaterThanOrEqual(12.5);
  await expect(page.getByRole('button', { name: /^Just after a jump, the watchdog’s program stops: \d+ ticks/ })).toBeVisible();
  const cells = table.getByRole('cell');
  expect(await cells.count()).toBe(8);
  for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell with both conditions and four failures');
  const pins = page.getByRole('list', { name: 'Mara’s limits' }).getByRole('listitem');
  await expect(pins).toHaveCount(3);
  await expect(pins.nth(0)).toContainText(/^Rail computers: at most 5 W/);
  await expect(pins.nth(1)).toContainText(/^Reserve computer: the sensor and the fans only/);
  await expect(pins.nth(2)).toContainText(/^Mara’s idea: both controllers deciding/);
  for (const pin of await pins.all()) await expectInWindow(page, pin, 'a pin with both conditions');
  // The deck: the criterion at the left, the strip and the pins at the right; at most 16 em tall, nothing scrolled.
  const criterion = await page.locator('[data-gauge="criterion"]').boundingBox();
  const air = await page.locator('.board-strip').boundingBox();
  const pinBox = await page.locator('[data-gauge="mara-limits"]').boundingBox();
  expect(air.x).toBeGreaterThan(criterion.x + criterion.width - 1);
  expect(pinBox.x).toBeGreaterThan(criterion.x + criterion.width - 1);
  expect(pinBox.y).toBeGreaterThanOrEqual(air.y + air.height - 1);
  const deck = page.locator('.board-bench');
  expect(await heightInEm(deck), 'the deck’s height in em').toBeLessThanOrEqual(16.05);
  expect(await deck.evaluate(box => box.scrollHeight <= box.clientHeight + 1), 'nothing on the deck scrolls').toBe(true);
  // The strip in phase 3: the air and who was on duty, no row per computer; its key behind "Key".
  await expect(page.locator('.board-air-row--part')).toHaveCount(0);
  await expect(page.locator('.board-air-keys > summary')).toHaveText('Key');
  await expect(page.locator('.board-air-legend')).toBeHidden();
  await expectKiteInWindow(page, 'phase 3 with the dial');
  await expectKeysWhole(page, 'phase 3');
  await checkpoint(page, 'console round 2, phase 3 two columns');
  const zooms = {};
  zooms['spare and watchdog on B'] = await deploymentZoom(page);
  await move(page, 'Watchdog', 'Rail A computer');
  zooms['spare on B'] = await deploymentZoom(page);
  await move(page, 'Watchdog', 'Rail B computer');
  await move(page, 'Primary controller', 'Rail B computer');
  zooms['all three on B'] = await deploymentZoom(page);
  await move(page, 'Watchdog', 'Reserve computer');
  zooms['watchdog on the reserve'] = await deploymentZoom(page);
  await move(page, 'Primary controller', 'Rail A computer');
  await move(page, 'Watchdog', 'Rail A computer');
  await move(page, 'Warm spare (move it here)', 'Rail A computer');
  zooms['as found'] = await deploymentZoom(page);
  test.info().annotations.push({ type: 'zoom', description: JSON.stringify(zooms) });
  for (const [design, zoom] of Object.entries(zooms)) expect(zoom, `Deployment, ${design}`).toBeGreaterThanOrEqual(80);
});

for (const { width, height, least } of [{ width: 1536, height: 730, least: 78 }, { width: 1280, height: 720, least: 75 }]) {
  test(`at ${width} by ${height} phase 3 Deployment with both conditions is at least ${least} %, and the stop and keys fit`, async ({ page }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width, height });
    await openBoard(page);
    await toDesign(page);
    await bothConditions(page);
    const zoom = await deploymentZoom(page);
    test.info().annotations.push({ type: 'zoom', description: `${width}x${height}: ${zoom} %` });
    expect(zoom).toBeGreaterThanOrEqual(least);
    await expectKeysWhole(page, `phase 3 at ${width}`);
    for (const cell of await page.getByRole('table', { name: 'Your criterion' }).getByRole('cell').all()) await expectInWindow(page, cell, 'a cell');
  });
}

// ---------------------------------------------------------------- Kite speaks his replies in phase 3 (design section 27)

test('in phase 3 Kite says his reply to a run once its replay has played, and “Hear again” plays it again', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  // Whatever he said on opening the phase ends first, so the voice heard next is the reply.
  await expect(emblem(page)).not.toHaveAttribute('data-speaking', '', { timeout: 60000 });
  await move(page, 'Warm spare (move it here)', 'Rail B computer');
  await runCriterion(page, 'It had power and never took over.');
  await expect(emblem(page)).toHaveAttribute('data-speaking', '', { timeout: 30000 });
  await expect(button(kite(page), 'Hear again')).toBeVisible();
});

// ---------------------------------------------------------------- Phase 2 keeps the diagram large until the measuring task (design section 27)

test('at 1360 by 860 phase 2 keeps Deployment at 78 % or more while the student selects what can fail, with the whole deck in view', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await playPhaseOne(page);
  await talk(page, 'the captain', []);
  await talk(page, 'Mara', []);
  await press(page, button(kite(page), 'Next'));
  const deckInView = async what => {
    await expectInWindow(page, page.locator('.board-bench'), what);
    const cut = await page.locator('.board-bench').evaluate(deck => deck.scrollHeight > deck.clientHeight + 1);
    expect(cut, `${what}: nothing in the deck cut off`).toBe(false);
  };
  expect(await studioZoom(page), 'Deployment at “what can fail”').toBeGreaterThanOrEqual(78);
  await deckInView('the deck at “what can fail”');
  const what = kite(page).getByRole('group', { name: 'What can fail' });
  for (const name of ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']) await press(page, button(what, name));
  await press(page, button(kite(page), 'Done'));
  expect(await studioZoom(page), 'Deployment at “conditions”').toBeGreaterThanOrEqual(78);
  await deckInView('the deck at “conditions”');
  // At the measuring task the strip takes the deck's full width again, with squares wide enough to press.
  await press(page, button(kite(page), 'Next'));
  const air = await page.locator('.board-strip').boundingBox();
  const deck = await page.locator('.board-bench').boundingBox();
  expect(air.width / deck.width).toBeGreaterThan(0.9);
  expect((await strip(page).nth(15).boundingBox()).width, 'a square of the strip').toBeGreaterThanOrEqual(12);
});

// ---------------------------------------------------------------- The readiness switch comes with Kite's introduction (design section 27)

test('a student who explores the timeout before going on meets the readiness switch only with Kite’s introduction, and keeps it after a reload', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare (move it here)', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  const switchControl = button(kite(page), 'Both controllers deciding');
  const hint = kite(page).getByRole('button', { name: /^Hint:/ });
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  // "Go on" is the way forward Kite just named: no switch yet, and no hint.
  await expect(button(kite(page), 'Go on')).toBeVisible();
  await expect(switchControl).toHaveCount(0);
  await expect(hint).toHaveCount(0);
  // The student tries a longer timeout instead, then goes back to 5.
  await dial(page, 7);
  await runCriterion(page, 'A longer timeout rides out the late heartbeats');
  await expect(switchControl).toHaveCount(0);
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  await expect(said(page)).not.toContainText('Still a warm spare');
  await expect(switchControl).toHaveCount(0);
  await press(page, button(kite(page), 'Go on'));
  await expect(said(page)).toContainText('The spare’s readiness is now a switch');
  await expect(switchControl).toBeVisible();
  await expect(hint).toHaveCount(1);
  await page.reload();
  await button(page, 'Skip intro').click().catch(() => {});
  await press(page, button(page, 'Continue'));
  await expect(button(kite(page), 'Both controllers deciding')).toBeVisible({ timeout: 30000 });
});

// ---------------------------------------------------------------- Instrument pages on short windows (design section 28; tests first)

/** The page the deck shows: the instrument whose key is pressed. */
async function expectShowing(page, name, words) {
  const key = instrumentKey(page, name);
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  if (words) await expect(key).toHaveAccessibleName(new RegExp(`^${name} ${words}`));
  await expect(instruments(page).getByRole('button', { pressed: true })).toHaveCount(1);
}
/** No page of the deck needs more room than it has, and the deck lies inside the window. */
async function expectDeckWhole(page, what) {
  await expectInWindow(page, page.locator('.board-bench'), what);
  const cut = await page.locator('.board-bench').evaluate(deck => [deck, ...[...deck.children].filter(item => !item.hidden)]
    .filter(item => item.scrollHeight > item.clientHeight + 1).map(item => item.className));
  expect(cut, `${what}: nothing on the deck cut off`).toEqual([]);
}

test('at 1280 by 720 the deck shows one instrument at a time: a key for each instrument met so far, the others hidden, a conversation in front and then the page before it', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page);
  // Phase 1 has the strip alone: no row of keys.
  await expect(instruments(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
  await playPhaseOne(page);
  // A conversation comes to the front, with a key for the strip beside it.
  await press(page, button(kite(page), 'Talk to the captain'));
  await expectShowing(page, 'Comms', 'Captain$');
  expect(await instruments(page).getByRole('button').count()).toBe(2);
  await expect(instrumentKey(page, 'Air strip')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('region', { name: 'Air strip' })).toHaveCount(0);
  await checkpoint(page, 'pages, a conversation');
  await press(page, button(crew(page), 'Go on'));
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
  // It closed: the strip again, alone, without keys.
  await expect(instruments(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
  // Mara pins her limits while she talks: their key appears, and her words stay in front until she is done.
  await press(page, button(kite(page), 'Talk to Mara'));
  await press(page, button(crew(page), 'Go on'));
  await expect(instrumentKey(page, 'Mara’s pins')).toBeVisible();
  await expectShowing(page, 'Comms', 'Mara$');
  await press(page, button(crew(page), 'And the second?'));
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
  // Both talks done, Kite introduces the criterion ("let’s build a criterion"): it appears in front, its key first.
  await expectShowing(page, 'Criterion', 'not set');
  expect(await instruments(page).getByRole('button').allInnerTexts()).toHaveLength(3);
  await expect(instruments(page).getByRole('button').first()).toHaveAccessibleName(/^Criterion/);
  await expect(page.getByRole('table', { name: 'Your criterion' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Mara’s limits' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toHaveCount(0);
  await checkpoint(page, 'pages, the criterion');
  // The student opens Mara's pins; that page stays while Kite's next lines name no instrument.
  await press(page, instrumentKey(page, 'Mara’s pins'));
  await expectShowing(page, 'Mara’s pins', 'not measured');
  await expect(page.getByRole('list', { name: 'Mara’s limits' })).toBeVisible();
  await press(page, button(kite(page), 'Next'));
  const what = kite(page).getByRole('group', { name: 'What can fail' });
  for (const name of ['Rail A computer’s power', 'Primary controller’s program']) await press(page, button(what, name));
  await expectShowing(page, 'Mara’s pins');
  await press(page, button(kite(page), 'Done'));
  // "Bracket that gap on the strip": the strip.
  await press(page, button(kite(page), 'Next'));
  await expectShowing(page, 'Air strip', 'air stopped');
  await strip(page).nth(15).click();
  await strip(page).nth(20).click();
  await press(page, button(kite(page), 'Try it on last night’s ship'));
  await expect(said(page)).toContainText('So this criterion would have caught last night.');
  await expectShowing(page, 'Criterion', '1 over');
  // The student's own choice stays; a conversation comes in front of it and gives it back when it closes.
  await press(page, instrumentKey(page, 'Air strip'));
  await expectShowing(page, 'Air strip');
  await expect(instrumentKey(page, 'Air strip')).toBeFocused();
  await press(page, button(kite(page), 'Show the captain'));
  await expectShowing(page, 'Comms', 'Captain$');
  await expect(crew(page)).toContainText('And if the other rail goes?');
  await press(page, button(kite(page).getByRole('group', { name: 'What can fail' }), 'Rail B computer’s power'));
  await expectShowing(page, 'Air strip');
  // Print styles the deck with every instrument and no keys. (The game prints without its exercise room, so this is
  // read from the deck's styles, not from a printed page.)
  await page.emulateMedia({ media: 'print' });
  const printed = await page.locator('.board-bench').evaluate(deck => Object.fromEntries([...deck.children]
    .map(item => [item.dataset.gauge ?? item.className.split(' ')[0], getComputedStyle(item).display])));
  expect(printed).toMatchObject({ 'board-deck-keys': 'none', criterion: 'block', 'mara-limits': 'block', 'board-strip': 'block' });
  await page.emulateMedia({ media: 'screen' });
});

test('at 1280 by 720 a run’s result shows its worst news: the criterion with the drills over the limit, or Mara’s pins with the pin over; a replay shows the strip', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare (move it here)', 'Rail B computer');
  await runCriterion(page, 'The spare is off the primary’s rail now');
  await expectShowing(page, 'Criterion', '1 over');
  await expect(page.getByRole('table', { name: 'Your criterion' })).toBeVisible();
  // The run's replay played on the strip out of sight: its key is marked until the strip is opened.
  await expect(instrumentKey(page, 'Air strip')).toHaveAccessibleName(/^Air strip air stopped changed$/);
  await checkpoint(page, 'pages, a failing run');
  // A needle replays its drill on the strip; the focus on the needle goes to the criterion's key.
  await press(page, page.getByRole('button', { name: /^A calm ship, rail A fails: 24 ticks, over/ }));
  await expectShowing(page, 'Air strip', 'air stopped');
  await expect(instrumentKey(page, 'Criterion')).toBeFocused();
  await expect(instrumentKey(page, 'Air strip')).toHaveAccessibleName(/^Air strip air stopped$/);
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await expectShowing(page, 'Criterion', 'all within');
  await press(page, button(kite(page), 'Go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  // Kite's column scrolls at this height: the key his block asks for comes into view with it.
  await expectInWindow(page, button(kite(page), 'Go on'), 'Go on after a pass');
  await press(page, button(kite(page), 'Go on'));
  await expectInWindow(page, button(kite(page), 'Flip the switch'), 'Flip the switch');
  await press(page, button(kite(page), 'Flip the switch'));
  await runCriterion(page, 'But the power pin reads 6 watts.');
  await expectInWindow(page, button(kite(page), 'Run my criterion'), 'Run my criterion after the pin is over');
  await expectShowing(page, 'Mara’s pins', '1 over');
  await expect(page.locator('.board-limit[data-pin="power"]')).toContainText('6 W, over');
  await expect(instrumentKey(page, 'Criterion')).toHaveAccessibleName(/^Criterion all within$/);
  await checkpoint(page, 'pages, both deciding');
});

for (const { width, height, deployment, phaseOne } of [{ width: 1280, height: 720, deployment: 75, phaseOne: 65 }, { width: 1536, height: 730, deployment: 78, phaseOne: 65 }]) {
  test(`at ${width} by ${height} the instrument pages keep Deployment at ${deployment} % or more in phases 2 and 3, phase 1’s views at ${phaseOne} %, and nothing of the deck cut off`, async ({ page }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width, height });
    await openBoard(page);
    const zooms = {};
    zooms['phase 1, Architecture'] = await studioZoom(page);
    for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next']) {
      await press(page, button(kite(page), act));
      if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
    }
    await expect(page.locator('.board-views').getByRole('button', { name: 'Availability', exact: true })).toHaveAttribute('aria-pressed', 'true');
    zooms['phase 1, Availability'] = await studioZoom(page);
    await expectDeckWhole(page, 'phase 1');
    for (const act of ['Next', 'Next', 'Run yesterday’s drill', 'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
      await press(page, button(kite(page), act));
      if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
    }
    await press(page, button(kite(page), 'Skip and replay'));
    await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
    await press(page, button(kite(page), 'Next'));
    await press(page, button(kite(page), 'Next'));
    await talk(page, 'the captain', ['What must never happen again?']);
    await talk(page, 'Mara', ['What would you build?']);
    await press(page, button(kite(page), 'Next'));
    zooms['phase 2, what can fail'] = await studioZoom(page);
    await expectDeckWhole(page, 'phase 2, what can fail');
    await expectKiteInWindow(page, 'phase 2, what can fail');
    const what = kite(page).getByRole('group', { name: 'What can fail' });
    for (const name of ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program', 'Watchdog’s program']) await press(page, button(what, name));
    await press(page, button(kite(page), 'Done'));
    await press(page, button(kite(page), 'Next'));
    await expect(strip(page).first()).toBeVisible();
    zooms['phase 2, measuring'] = await studioZoom(page);
    await expectDeckWhole(page, 'phase 2, measuring');
    await expectKiteInWindow(page, 'phase 2, measuring');
    for (const index of [0, 15, 40]) expect((await strip(page).nth(index).boundingBox()).width, 'a square of the strip').toBeGreaterThanOrEqual(12);
    await expect(page.locator('.board-air-legend')).toBeVisible();
    await strip(page).nth(15).click();
    await strip(page).nth(20).click();
    await press(page, button(kite(page), 'Try it on last night’s ship'));
    await expect(said(page)).toContainText('So this criterion would have caught last night.');
    await press(page, button(kite(page), 'Show the captain'));
    await press(page, button(kite(page), 'On to the design'));
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
    // The editor opens again for phase 3: measure once it has drawn the ship.
    await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 30000 });
    zooms['phase 3, as found'] = await studioZoom(page);
    await bothConditions(page);
    zooms['phase 3, both conditions'] = await deploymentZoom(page);
    // The tallest page: the criterion with two conditions and four failures, each needle's words on one line.
    await expectDeckWhole(page, 'phase 3, both conditions');
    const cells = page.getByRole('table', { name: 'Your criterion' }).getByRole('cell');
    expect(await cells.count()).toBe(8);
    for (const value of await page.locator('.board-needle-value').all()) expect(await value.evaluate(item => item.getBoundingClientRect().height < 1.6 * parseFloat(getComputedStyle(item).fontSize)), 'a needle’s words on one line').toBe(true);
    expect(await heightInEm(page.locator('.board-bench')), 'the deck’s height in em').toBeLessThanOrEqual(12.5);
    await expectKeysWhole(page, `pages at ${width}`);
    test.info().annotations.push({ type: 'zoom', description: `${width}x${height}: ${JSON.stringify(zooms)}` });
    for (const view of ['phase 1, Architecture', 'phase 1, Availability']) expect(zooms[view], view).toBeGreaterThanOrEqual(phaseOne);
    for (const view of ['phase 2, what can fail', 'phase 2, measuring', 'phase 3, as found', 'phase 3, both conditions']) expect(zooms[view], view).toBeGreaterThanOrEqual(deployment);
  });
}

test('at 1360 by 860 the deck has no keys and shows every instrument at once', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toTry(page);
  await expect(instruments(page)).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Your criterion' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Mara’s limits' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
});
