// Dead Air on one board (design section 25; js/voidbound/board-view.mjs, board-kite.mjs, board-air.mjs), phase 1
// "Understand", in the browser: Architecture Studio as the read-only stage, Kite's column beside it, the air strip
// under it. Kite's stop must be visible whole without scrolling and never cover the Studio; every press here is made
// by keyboard. The board's data and runs are tested in Node (scripts/tests/stargazer-board.test.js).
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const {
  button, kite, press, openBoard, crew, strip, said, sortCards, answerHeard, talk, move, dial, readiness, prediction,
  runCriterion, toWish, measureBothDeciding, sendRecommendation, recommendAndFinish, expectInWindow, debriefToRecord, signOff,
} = require('./stargazer-board-walk');

// The Studio's frame is audited by the Studio's own specs. Fitted to the board, its diagram's boxes and allocation
// rows can be smaller than 24 px; every one the board asks the student to act on has a full-size control in Kite's
// column (the pointing task's list), which is the equivalent 2.5.8 allows.
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound', exclude: '.board-studio iframe' });
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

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

/** The blueprint's labels that a key or a plate of the stage lies over, or nearly: the fitted diagram moves by some pixels with the deck's height. */
async function labelsUnderKeys(page) {
  const over = await page.locator('.board-stage-fit, .board-terminal-plate').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  const labels = await page.frameLocator('.board-studio iframe').locator('.blueprint-label').all();
  const boxes = await Promise.all(labels.map(async label => ({ text: await label.textContent(), ...await label.boundingBox() })));
  const air = 12;
  return boxes.filter(label => over.some(key => key.left < label.x + label.width && key.right > label.x && key.top - air < label.y + label.height && key.bottom + air > label.y)).map(label => label.text);
}

/** Phase 1's acts from the first stop to the pointing task: a Next for every stop without a task of its own. */
const PHASE_ONE_ACTS = ['Next', 'Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next', 'Next', 'Next', 'Next', 'Run yesterday’s drill',
  'Next', 'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next'];
const runs = { 'Run normal operation': /air kept moving/, 'Run yesterday’s drill': /waited 8 ticks for a command, and the air kept moving/,
  'Run the jump: rail A fails': /the air stopped at tick 26/ };

/** Phase 1 from the first stop to the pointing task, checking each stop in view. */
async function playToPick(page) {
  for (const act of PHASE_ONE_ACTS) {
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
    // From yesterday's drill on, the strip has a row per controller for who is on duty.
    await expect(page.locator('.board-air-row--duty-primary')).toBeVisible();
    await checkpoint(page, 'board, pointing task');
    // The ship behind the computers: which way the bow lies is not under the stage's own key.
    await expect(page.frameLocator('.board-studio iframe').locator('.blueprint-label--bow')).toBeVisible();
    await expect.poll(() => labelsUnderKeys(page)).toEqual([]);
    const group = kite(page).getByRole('group', { name: 'Parts you expect to lose power' });
    // With nothing picked, Commit says what is missing.
    await press(page, button(kite(page), 'Commit my answer'));
    await expect(kite(page).locator('.board-act-note').filter({ hasText: 'Nothing' })).toContainText('Nothing is picked yet.');
    await press(page, button(group, 'Primary controller'));
    await expect(button(group, 'Primary controller')).toHaveAttribute('aria-pressed', 'true');
    await press(page, button(kite(page), 'Commit my answer'));
    await expect(kite(page).locator('.board-kite-say')).toHaveText(
      'You expected the primary to lose power, and it did. The watchdog and the warm spare went dark too: they run on the rail A computer.', { timeout: 30000 });
    await expect(page.locator('.board-air-sentence')).toContainText('Lost power: the rail A computer, the watchdog, the primary, the warm spare.');
    const board = (await saved(page)).products['dead-air'].board;
    expect(board.picked).toEqual(['primary']);
    expect(board.expectation).toBe('committed');
    await press(page, button(kite(page), 'Next'));
    await expect(kite(page)).toContainText('single point of failure');
    await press(page, button(kite(page), 'Next'));
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('2. Requirements');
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
    for (const act of PHASE_ONE_ACTS) {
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
    for (const act of ['Next', 'Next', 'Next', 'Next']) await press(page, button(kite(page), act));
    await expect(kite(page).locator('.board-kite-say')).toContainText('The controller decides.');
    await page.reload();
    await expect(kite(page).locator('.board-kite-say')).toContainText('The controller decides.');
  });

  test('Kite’s speed is a labelled choice beside his voice, set by keyboard, at least 24 px, and kept after a reload', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 860 });
    await openBoard(page);
    const speed = kite(page).getByLabel('Kite’s speed');
    await expect(speed).toHaveValue('1');
    const box = await speed.boundingBox();
    expect(box.width, 'the speed choice’s width').toBeGreaterThanOrEqual(24);
    expect(box.height, 'the speed choice’s height').toBeGreaterThanOrEqual(24);
    // Typing an option's first characters chooses it on every platform (macOS opens the list on an arrow key instead).
    await speed.focus();
    await page.keyboard.type('1.2');
    await expect(speed).toHaveValue('1.25');
    await checkpoint(page, 'Kite’s speed chosen');
    await page.reload();
    await expect(kite(page).getByLabel('Kite’s speed')).toHaveValue('1.25');
  });

});

// ---------------------------------------------------------------- Phases 2 and 3 (written after their code)

/** The deck's row of instrument keys on a short window (design section 28), and one of its keys by its instrument. */
const instruments = page => page.getByRole('group', { name: 'Instruments' });
const instrumentKey = (page, name) => instruments(page).getByRole('button', { name: new RegExp('^' + name) });

/** Phase 1 the short way: the runs, and a skipped guess. */
async function playPhaseOne(page) {
  for (const act of PHASE_ONE_ACTS) {
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  await press(page, button(kite(page), 'Skip and replay'));
  await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
}

test.describe('Dead Air phases 2 and 3 on the board', () => {
  test('a careful student builds the scenarios on the instruments and designs until every needle and pin passes, at 1366 by 860', async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 1366, height: 860 });
    await openBoard(page);
    await playPhaseOne(page);
    // The captain lists no failures: the student finds them on the Deployment view.
    await press(page, button(kite(page), 'Talk to the captain'));
    await press(page, button(crew(page), 'Go on'));
    // His answer on proof is two lines, the story and then the ask, the second behind "Go on".
    for (const question of ['What must never happen again?', 'How will you know a fix works?']) {
      await press(page, button(crew(page), question));
      await answerHeard(page);
    }
    await expect(crew(page)).toContainText('So show me a test that would have failed yesterday. That’s how I’ll know.');
    await checkpoint(page, 'board, a conversation on the bench');
    await press(page, button(crew(page), 'That’s all for now'));
    await expect(crew(page)).toContainText('Bring me what you come up with.');
    await press(page, button(crew(page), 'Go on'));
    await expect(crew(page)).toHaveCount(0);
    await talk(page, 'Mara', ['What would you build?', 'How would you check a fix?']);
    const limits = page.getByRole('list', { name: 'Mara’s technical constraints' });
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
    await expect(page.locator('.board-scenarios-sentence')).toContainText('Assumes the reserve computer has power.');
    await press(page, button(kite(page), 'Done'));
    await press(page, button(kite(page), 'Next'));
    // The measure: a press inside a short gap is not the jump's gap; a press inside the long one brackets it.
    await strip(page).nth(1).click();
    await expect(kite(page).locator('.board-act-note').filter({ hasText: 'That gap' })).toContainText('That gap between commands is 2 ticks.');
    await strip(page).nth(15).click();
    await strip(page).nth(25).click();
    await expect(page.locator('.board-scenarios-sentence')).toContainText('The fans shall never wait more than 16 ticks for a command.');
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText('So these scenarios would have caught it before the jump.');
    await expect(page.getByRole('button', { name: 'A calm ship, rail A fails: up to 26 ticks, over the limit of 16. Replay it on the strip.' })).toBeVisible();
    await press(page, button(kite(page), 'Show the captain'));
    await expect(crew(page)).toContainText('Either rail, or a program');
    await checkpoint(page, 'board, phase 2 scenarios');
    await press(page, button(crew(page), 'Go on'));
    await expect(said(page)).toContainText('He signed it off.');
    await press(page, button(kite(page), 'On to the design'));
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');

    await move(page, 'Warm spare', 'Rail B computer');
    await move(page, 'Watchdog', 'Rail B computer');
    await runCriterion(page, 'Every needle is inside your limit: the longest wait was 10 ticks.');
    await expect(said(page)).toContainText('Want to see the run you skipped?');
    await checkpoint(page, 'board, phase 3 first pass');
    await press(page, button(kite(page), 'Run it'));
    await expect(said(page)).toContainText('the watchdog never woke the ready spare: 26 ticks', { timeout: 30000 });
    await press(page, button(kite(page), 'Show me the log'));
    await expect(kite(page).locator('.board-log')).toContainText('stalled');
    await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
    await runCriterion(page, 'Same design, new condition. Just after a jump, with rail B down, the fans went 30 ticks', 'Just after a jump: Rail B fails');
    await expect(said(page)).toContainText('As you expected.');
    await expect(page.locator('.board-air-row--duty').first()).toBeVisible();
    await dial(page, 7);
    await runCriterion(page, 'But the watchdog counts from the last heartbeat it hears, and after a jump those arrive late.');
    await dial(page, 5);
    await runCriterion(page, 'A timeout of 5 sits between the two.');
    await press(page, button(kite(page), 'Go on'));
    await expect(said(page)).toContainText('16 ticks against a limit of 16: inside, with no margin.');
    await press(page, button(kite(page), 'Go on'));
    await expect(said(page)).toContainText('His four ticks are a need, not a requirement yet: a second gauge holds them.');
    // His four ticks are a white mark on each needle; the needles keep "within 16"; no Finish before a recommendation.
    await expect(page.locator('.board-needle-wish').first()).toBeVisible();
    await expect(button(kite(page), 'Finish')).toHaveCount(0);
    await checkpoint(page, 'board, the captain’s wish');
    await runCriterion(page, 'This warm spare waits up to 16 ticks, over the captain’s four.', 'None');
    await expect(said(page)).toContainText('As you expected.');
    // A radio button is chosen with Space.
    await measureBothDeciding(page);
    await expect(page.locator('.board-limit[data-pin="power"]')).toContainText('6 W, over');
    await checkpoint(page, 'board, the recommendation');
    await press(page, button(kite(page), 'Recommend both deciding'));
    const proposal = page.locator('.board-cover');
    await press(page, proposal.getByText('Worked example'));
    await expect(proposal).toContainText('Our shift lasts 8 hours');
    await press(page, proposal.getByRole('button', { name: /stay within Mara/ }));
    await expect(proposal.getByRole('status')).toContainText('Which target does it meet?');
    await checkpoint(page, 'board, choosing a reason for the recommendation');
    await press(page, button(proposal, 'Change my choice'));
    await recommendAndFinish(page, 'passive');
    const feedback = kite(page).locator('.board-question-feedback');
    await press(page, button(kite(page), 'The standby takes over within seconds.'));
    await expect(feedback).toContainText('rail A powered the primary and the watchdog');
    await press(page, button(kite(page), 'The shop stays down.'));
    await expect(feedback).toContainText('Right.');
    await press(page, button(kite(page), 'Next'));
    await expect(said(page)).toContainText('A load balancer');
    await press(page, button(kite(page), 'The server crashes.'));
    await expect(feedback).toContainText('A stopped controller sends no more heartbeats. A late heartbeat still arrives.');
    await press(page, button(kite(page), 'The server is dropped although nothing failed.'));
    await expect(feedback).toContainText('Right.');
    await checkpoint(page, 'board, transfer case with feedback');
    await debriefToRecord(page);
    await expect(page.getByRole('heading', { name: 'Architecture decision record' })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.board-cover .board-record-lines')).toContainText('a heartbeat timeout of 5 ticks');
    await expect(page.locator('.board-cover .board-record-lines')).toContainText('Chosen: the warm spare. Given up: both deciding’s 2 ticks, 14 fewer than ours');
    await expect(page.locator('.board-cover .board-record-lines')).toContainText('Every program on a computer loses power with it.');
    await expect(page.getByLabel('What we gave up')).toHaveValue(/4 W instead of 6 W.*fans can coast for 16 ticks/);
    await checkpoint(page, 'board, decision record');
    await press(page, page.getByRole('button', { name: 'Save the record' }));
    await expect(page.locator('.board-record-pair')).toContainText('We kept the warm spare');
    await press(page, button(proposal, 'Revise my sentence'));
    await expect(page.getByLabel('What we gave up')).toBeFocused();
    await page.getByLabel('What we gave up').clear();
    await press(page, page.getByRole('button', { name: 'Save the record' }));
    await expect(page.locator('.board-cover .board-act-note').filter({ hasText: 'Write' })).toContainText('Write the sentence first');
    await page.getByLabel('What we gave up').fill('We give up a shorter wait to keep Mara’s five watts.');
    await press(page, page.getByRole('button', { name: 'Save the record' }));
    await expect(page.locator('.board-record-pair')).toContainText('We kept the warm spare: 16 ticks is within our limit of 16');
    await expect(page.getByRole('list', { name: 'Check your sentence against it' }).getByRole('listitem')).toHaveCount(3);
    await checkpoint(page, 'board, the record saved beside a model sentence');
    await press(page, button(page.locator('.board-cover'), 'Finish'));
    await expect.poll(async () => (await saved(page)).finished).toContain('dead-air');
  });

  test('at 375 px by keyboard, a student who tests only the program stop is shown by the runs what the scenarios miss', async ({ page }) => {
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
    const ticks = page.getByRole('slider', { name: /The jump’s strip/ });
    await ticks.focus();
    for (let step = 0; step < 15; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await ticks.focus();
    await page.keyboard.press('Home');
    for (let step = 0; step < 39; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText('You chose yesterday’s drill, and the ship as it was passes it again');
    await press(page, button(what, 'Rail A computer’s power'));
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText('your limit allows 30');
    await checkpoint(page, 'board narrow, scenarios');
    await press(page, button(what, 'Rail B computer’s power'));
    await press(page, button(kite(page), 'Mark the limit again'));
    await expect(ticks).toBeFocused();
    await page.keyboard.press('Home');
    for (let step = 0; step < 25; step++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText('So these scenarios would have caught it before the jump.');
    await signOff(page);
    // Every edit has its control in Kite's column: the Studio takes no input at this width.
    await page.getByLabel('Part', { exact: true }).selectOption({ label: 'Watchdog' });
    await page.getByLabel('Runs on').selectOption({ label: 'Rail B computer' });
    await press(page, button(kite(page), 'Move'));
    await runCriterion(page, 'You moved the watchdog, so it kept its power');
    await checkpoint(page, 'board narrow, design');
  });
});

// ---------------------------------------------------------------- The board's layout in phases 2 and 3 (tests first)

/** The Studio's zoom now, in percent. */
async function studioZoom(page) {
  // Design opens the Studio again in a frame of its own: the stage is there once that one has loaded and drawn.
  await expect(page.locator('.board-studio iframe:not(.is-loading)')).toBeVisible({ timeout: 30000 });
  const frame = page.frames().find(item => item.url().includes('architecture-studio'));
  // The board hides the Studio's zoom row (board-studio-fallbacks.mjs); its Fit is still the Studio's own.
  await frame.locator('[data-studio-diagram-fit]').evaluate(fit => fit.click());
  await page.waitForTimeout(400);
  return frame.evaluate(() => Number(document.querySelector('[data-studio-diagram-zoom-out]').parentElement.textContent.match(/(\d+)%/)[1]));
}

/**
 * From the board's first stop to phase 2's "try it" stop, the careful way, checking the conversation's replies and the
 * strip on the way: the criterion tried on the ship as it was.
 */
async function toTry(page, failures) {
  await playPhaseOne(page);
  await tryTheCriterion(page, failures);
}

/** Phase 2 from its first stop to its "try it" stop (toTry without phase 1). */
async function tryTheCriterion(page, failures = ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']) {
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
  await squares.nth(25).click();
  await press(page, button(kite(page), 'Try them on the ship as it was'));
  await expect(said(page)).toContainText('So these scenarios would have caught it before the jump.');
}

/** From the board's first stop to phase 3 (toTry, then the captain's reading). */
async function toDesign(page, failures) {
  await toTry(page, failures);
  await signOff(page);
  await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
}

for (const size of [{ width: 1360, height: 860 }, { width: 1280, height: 720 }]) {
  test(`at ${size.width} by ${size.height} the bench shows a run's whole result, and the stage holds the pictures and the record`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize(size);
    await openBoard(page);
    await toDesign(page);
    if (size.width === 1360) expect(await studioZoom(page), 'Deployment in phase 3, as found').toBeGreaterThanOrEqual(80);
    await move(page, 'Warm spare', 'Rail B computer');
    await move(page, 'Watchdog', 'Rail B computer');
    await runCriterion(page, 'Every needle is inside your limit');
    if (size.width === 1360) expect(await studioZoom(page), 'Deployment in phase 3, spare and watchdog on rail B').toBeGreaterThanOrEqual(80);
    const table = page.getByRole('table', { name: 'Your scenarios' });
    const cells = table.getByRole('cell');
    expect(await cells.count()).toBe(3);
    for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell of the criterion');
    // On a short window the deck shows one instrument at a time (design section 28): Mara's pins have their own page.
    if (size.height < 840) await press(page, instrumentKey(page, 'Mara’s pins'));
    const limits = page.getByRole('list', { name: 'Mara’s technical constraints' }).getByRole('listitem');
    expect(await limits.count()).toBeGreaterThanOrEqual(2);
    for (const chip of await limits.all()) await expectInWindow(page, chip, 'a limit of Mara’s');
    // Kite's words, the task and the primary act stay in view in phase 3.
    await expectInWindow(page, button(kite(page), 'Run my scenarios'), 'Run my scenarios');
    await press(page, button(kite(page), 'No, go on'));
    await press(page, button(kite(page), 'Show me the log'));
    await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
    await dial(page, 5);
    await runCriterion(page, 'Every needle passes');
    expect(await cells.count()).toBe(6);
    for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell of the criterion with the jump');
    await toWish(page);
    await measureBothDeciding(page);
    await recommendAndFinish(page, 'passive');
    await press(page, button(kite(page), 'Review all explanations'));
    const picture = page.locator('.board-stage-picture');
    await expect(picture).toBeVisible({ timeout: 30000 });
    const stage = await page.locator('.board-stage').boundingBox();
    expect((await picture.boundingBox()).width, 'a debrief picture').toBeGreaterThanOrEqual(stage.width * 0.6);
    await debriefToRecord(page);
    const save = page.getByRole('button', { name: 'Save the record' });
    await expect(save).toBeVisible({ timeout: 30000 });
    await expectInWindow(page, save, 'Save the record');
    await expectInWindow(page, page.getByLabel('What we gave up'), 'the record’s sentence');
  });
}

/** Whether two computers of the open Deployment view are drawn over each other. */
const computersOverlap = page => page.frameLocator('.board-studio iframe').locator('.studio-diagram-viewport:visible').first().evaluate(viewport => {
  const boxes = [...viewport.querySelectorAll('[data-diagram-node^="host:"]')].map(node => node.getBoundingClientRect());
  return boxes.some((one, index) => boxes.slice(index + 1).some(other => one.left < other.right - 1 && other.left < one.right - 1 && one.top < other.bottom - 1 && other.top < one.bottom - 1));
});

/** The computer the Studio draws a node inside, in the open Deployment view. */
const hostOfPart = (page, nodeId) => page.frameLocator('.board-studio iframe').locator(`[data-diagram-node="${nodeId}"]`)
  .evaluate(node => node.parentElement.closest('[data-diagram-node^="host:"]')?.dataset.diagramNode.slice(5) ?? null);

test('the warm spare is dragged onto the rail B computer like the other parts; the board is whole again at once, one Undo takes it back, and a refusal is said', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  const frame = page.frameLocator('.board-studio iframe');
  const spare = await frame.locator('[data-diagram-node="replica:spare"]').boundingBox();
  const railB = await frame.locator('[data-diagram-node="host:RailB"]').boundingBox();
  const railBBefore = await frame.locator('[data-diagram-select-node="host:RailB"]').boundingBox();
  // Pressed on the card's body, as a student grabs it, and dropped inside the rail B computer.
  const [fromX, fromY] = [spare.x + 30, spare.y + 30];
  const [toX, toY] = [railB.x + railB.width / 2, railB.y + railB.height - 15];
  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  for (let step = 1; step <= 14; step++) await page.mouse.move(fromX + (toX - fromX) * step / 14, fromY + (toY - fromY) * step / 14);
  await page.mouse.up();
  await expect.poll(() => hostOfPart(page, 'replica:spare'), { timeout: 15000 }).toBe('RailB');
  expect(Math.abs((await frame.locator('[data-diagram-select-node="host:RailB"]').boundingBox()).y - railBBefore.y), 'the drag moved the spare, not the diagram')
    .toBeLessThan(120);
  // Move a part lists the spare as it lists the other parts, and shows where it runs now.
  await expect(page.getByLabel('Part', { exact: true }).getByRole('option', { name: 'Warm spare', exact: true })).toHaveCount(1);
  await page.getByLabel('Part', { exact: true }).selectOption({ label: 'Warm spare' });
  await expect(page.getByLabel('Runs on')).toHaveValue('RailB');
  // The board is whole again at once: no computer over another, every part in the canvas.
  await expect.poll(() => diagramWhole(page), { message: 'the diagram after the drag' }).toBe(true);
  await expect.poll(() => computersOverlap(page), { message: 'computers drawn over each other after the drag' }).toBe(false);
  // One Undo takes the move back, tidying and all.
  await press(page, button(kite(page), 'Undo'));
  await expect.poll(() => hostOfPart(page, 'replica:spare')).toBe('RailA');
  await expect.poll(() => diagramWhole(page), { message: 'the diagram after Undo' }).toBe(true);
  // A drag the Studio refuses says why in Kite's status note.
  const sensor = await frame.locator('[data-diagram-node="instance:sensor"]').boundingBox();
  const railA = await frame.locator('[data-diagram-node="host:RailA"]').boundingBox();
  await page.mouse.move(sensor.x + 30, sensor.y + 15);
  await page.mouse.down();
  for (let step = 1; step <= 14; step++) await page.mouse.move(sensor.x + 30 + (railA.x + railA.width / 2 - sensor.x - 30) * step / 14, sensor.y + 15 + (railA.y + railA.height - 15 - sensor.y - 15) * step / 14);
  await page.mouse.up();
  await expect(kite(page).getByRole('status').filter({ hasText: 'Given by the exercise: the air sensor cannot be changed here.' })).toHaveCount(1);
});

/** Every part of the open diagram lies inside the Studio's canvas. */
const diagramWhole = page => page.frameLocator('.board-studio iframe').locator('.studio-diagram-viewport:visible').first().evaluate(viewport => {
  const box = viewport.getBoundingClientRect();
  return [...viewport.querySelectorAll('.studio-diagram-node')].every(node => {
    const part = node.getBoundingClientRect();
    return !part.width || (part.left >= box.left - 1 && part.top >= box.top - 1 && part.right <= box.right + 1 && part.bottom <= box.bottom + 1);
  });
});

test('after the wheel loses the diagram, “Whole diagram” and every view key bring all of it back, and Architecture opens whole in phase 3 and after a reload', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  // The board refits when its frame settles after a change; the wheel is turned again until the diagram is cut off.
  const zoomIn = where => expect(async () => {
    const stage = await page.locator('.board-studio iframe').boundingBox();
    await page.mouse.move(stage.x + stage.width * 0.7, stage.y + stage.height * 0.3);
    await page.mouse.wheel(0, 240);
    await page.mouse.wheel(240, 0);
    expect(await diagramWhole(page), `the wheel cut the diagram off: ${where}`).toBe(false);
  }).toPass({ timeout: 15000 });
  await zoomIn('phase 1');
  const whole = page.locator('.board-stage').getByRole('button', { name: 'Whole diagram', exact: true });
  await press(page, whole);
  await expect.poll(() => diagramWhole(page)).toBe(true);
  await expect(whole).toBeFocused();
  await toDesign(page);
  for (const view of ['Architecture', 'Availability', 'Deployment']) {
    await press(page, page.locator('.board-views').getByRole('button', { name: view, exact: true }));
    await expect.poll(() => diagramWhole(page), { message: `${view} opens whole in phase 3` }).toBe(true);
    await zoomIn(view);
    await press(page, page.locator('.board-views').getByRole('button', { name: view, exact: true }));
    await expect.poll(() => diagramWhole(page), { message: `${view}’s key fits it again` }).toBe(true);
  }
  await press(page, page.locator('.board-views').getByRole('button', { name: 'Architecture', exact: true }));
  await page.reload();
  await expect(page.frameLocator('.board-studio iframe').locator('.studio-diagram-node').first()).toBeVisible({ timeout: 30000 });
  await expect.poll(() => diagramWhole(page), { message: 'the diagram after a reload in phase 3' }).toBe(true);
});

test('in the pointing task a click in the diagram only adds to the guess, the warm spare included, and each pick carries a tag on the stage', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await playToPick(page);
  const frame = page.frameLocator('.board-studio iframe');
  const list = kite(page).getByRole('group', { name: 'Parts you expect to lose power' });
  const tags = page.locator('.board-pick-tags .board-pin-tag');
  await frame.locator('[data-diagram-select-node="instance:primary"]').click();
  await expect(button(list, 'Primary controller')).toHaveAttribute('aria-pressed', 'true');
  await frame.locator('[data-diagram-select-node="replica:spare"]').click();
  await expect(button(list, 'Warm spare')).toHaveAttribute('aria-pressed', 'true');
  await expect(tags).toHaveCount(2);
  // A second click on a picked part keeps it, and says where it is taken out.
  await frame.locator('[data-diagram-select-node="instance:primary"]').click();
  await expect(button(list, 'Primary controller')).toHaveAttribute('aria-pressed', 'true');
  await expect(kite(page).getByRole('status').filter({ hasText: 'To take it out, press it in the list.' })).toHaveCount(1);
  await press(page, button(list, 'Primary controller'));
  await expect(button(list, 'Primary controller')).toHaveAttribute('aria-pressed', 'false');
  await expect(tags).toHaveCount(1);
});

test('no corner icon, context menu or tactic row leads from the diagram into the full Studio', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const frame = page.frameLocator('.board-studio iframe');
  await expect(frame.locator('[data-diagram-open="instance:primary"]')).toBeHidden();
  await frame.locator('[data-diagram-select-node="instance:primary"]').click({ button: 'right' });
  await expect(frame.locator('.studio-context-menu:visible')).toHaveCount(0);
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next']) {
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  // The Availability view shows the primary's tactic row: a press on it stays on the diagram.
  const row = frame.locator('.studio-diagram-overlay-link').first();
  await expect(row).toBeVisible();
  expect(await row.evaluate(element => getComputedStyle(element).pointerEvents)).toBe('none');
});

test('marking the limit: the squares after the last command are numbered, a press shows its limit first, and the last moving square sets Kite’s 16', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await playPhaseOne(page);
  // Stop before the marking task (tryTheCriterion without its last two presses).
  await press(page, button(kite(page), 'Talk to the captain'));
  await press(page, button(crew(page), 'Go on'));
  const conversation = page.getByRole('region', { name: 'Conversation' });
  await press(page, button(conversation, 'What must never happen again?'));
  await press(page, button(conversation, 'That’s all for now'));
  await press(page, button(conversation, 'Go on'));
  await talk(page, 'Mara', ['How would you check a fix?']);
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page).getByRole('group', { name: 'What can fail' }), 'Rail A computer’s power'));
  await press(page, button(kite(page), 'Done'));
  await press(page, button(kite(page), 'Next'));
  const squares = strip(page);
  await squares.nth(15).click();
  // Sixteen coasting squares after the last command at tick 9, numbered 1 to 16; the 17th is where the air stopped.
  const numbers = page.locator('.board-air-number');
  await expect(numbers.first()).toHaveText('1');
  await squares.nth(25).hover();
  await expect(page.getByRole('slider', { name: /The jump’s strip/ })).toContainText('Limit: 16 ticks');
  await squares.nth(25).click();
  await expect(page.locator('.board-air-mark')).toHaveText('16');
  await expect(numbers).toHaveCount(0);
  await expect.poll(async () => (await saved(page)).products['dead-air'].board.crit.criterion.limitTicks).toBe(16);
});

test('the decision record closed by “Back to the diagram” opens again with its draft, and comes back after a reload', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  await toWish(page);
  await measureBothDeciding(page);
  await recommendAndFinish(page, 'passive');
  await press(page, button(kite(page), 'Review all explanations'));
  // A debrief picture closed is one press from coming back.
  await expect(page.locator('.board-stage-picture')).toBeVisible({ timeout: 30000 });
  await press(page, page.getByRole('button', { name: 'Back to the diagram' }));
  await expect(page.locator('.board-stage-picture')).toBeHidden();
  await press(page, button(kite(page), 'Show the picture'));
  await expect(page.locator('.board-stage-picture')).toBeVisible();
  await debriefToRecord(page);
  const field = page.getByLabel('What we gave up');
  await expect(field).toBeVisible({ timeout: 30000 });
  await field.fill('One more watt on rail B, which the crew can spare.');
  await press(page, page.getByRole('button', { name: 'Back to the diagram' }));
  await expect(field).toBeHidden();
  const reopen = button(kite(page), 'Open the decision record');
  await expect(reopen).toBeFocused();
  await press(page, reopen);
  await expect(field).toHaveValue('One more watt on rail B, which the crew can spare.');
  // After a reload the record comes back, not the debrief's first picture.
  await page.reload();
  await expect(page.getByLabel('What we gave up')).toHaveValue('One more watt on rail B, which the crew can spare.', { timeout: 60000 });
  await expect(page.locator('.board-stage-picture')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Run my scenarios' }), 'the design controls stay away during the ending').toHaveCount(0);
});

test('a press on the strip while the jump’s run replays ends the replay and counts', async ({ page }) => {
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
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await expect(button(kite(page), 'Show me the log')).toBeVisible();
  await page.reload();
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
  for (const label of ['Fans', 'Rail A', 'Rail B', 'Battery']) await expect(signal(page, label)).toBeHidden();
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Next']) await press(page, button(kite(page), act));
  await press(page, button(kite(page), 'Run normal operation'));
  await expect(signal(page, 'Fans')).toContainText('Driven', { timeout: 30000 });
  await expect(signal(page, 'Rail A')).toBeHidden();
  for (const act of ['Next', 'Next', 'Next', 'Next']) await press(page, button(kite(page), act));
  await press(page, button(kite(page), 'Run yesterday’s drill'));
  await expect(page.locator('.board-air-sentence')).toContainText('the air kept moving', { timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
  await expect(signal(page, 'Rail A')).toContainText('On');
  await expect(signal(page, 'Rail B')).toContainText('On');
  await expect(signal(page, 'Battery')).toBeHidden();
  await press(page, button(kite(page), 'Run the jump: rail A fails'));
  await expect(page.locator('.board-air-sentence')).toContainText('the air stopped', { timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
  await expect(signal(page, 'Battery')).toContainText('On');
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
  // Moving the strip's tick control: the signals follow the jump's run.
  const ticks = page.getByRole('slider', { name: /The jump’s strip/ });
  const at = async tick => {
    await ticks.focus();
    await page.keyboard.press('Home');
    for (let step = 0; step < tick; step++) await page.keyboard.press('ArrowRight');
  };
  await at(5);
  await expect(signal(page, 'Rail A')).toContainText('On');
  await expect(signal(page, 'Fans')).toContainText('Driven');
  await at(15);
  await expect(signal(page, 'Rail A')).toContainText('Off');
  await expect(signal(page, 'Fans')).toContainText('Coasting');
  await at(27);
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
    await part.selectOption({ label: 'Warm spare' });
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
    await move(page, 'Warm spare', 'Rail B computer');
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
    for (const heading of await page.locator('.board-scenarios th').all()) await expectWordsWhole(heading, 'a heading of the table');
    const cells = page.getByRole('table', { name: 'Your scenarios' }).getByRole('cell');
    const pins = page.getByRole('list', { name: 'Mara’s technical constraints' }).getByRole('listitem');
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
  await move(page, 'Warm spare', 'Rail B computer');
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

test('the ship’s signals sit in the top rail; the power lamps say “Off” and keep “On” for a screen reader', async ({ page }) => {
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
  for (const act of PHASE_ONE_ACTS) {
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
  await expect(railA).toContainText('On');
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

for (const width of [1280, 1360]) {
  test(`at ${width} px wide the top rail stays one line with every signal in its longest state word, so the board never moves`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await openBoard(page);
    const rail = page.locator('#exercise-room .mission-bar');
    // The exercise is still named in full for a screen reader.
    await expect(rail.getByRole('heading', { name: 'Exercise 1: Dead Air' })).toBeVisible();
    const before = { rail: (await rail.boundingBox()).height, board: (await page.locator('.board-phases').boundingBox()).y };
    // Every signal shown at once, each in the longest words its states have (dead-air-board-signals.mjs): the widest
    // the rail can be. Set on the page, as no run darkens all three computers at once.
    await page.evaluate(() => {
      const longest = { 'cabin-air': ['warn', 'Reserve air'], fans: ['warn', 'Coasting'], 'rail-a': ['off', 'Off'], 'rail-b': ['off', 'Off'], reserve: ['off', 'Off'] };
      const list = document.querySelector('.board-rail-signals .ship-signals');
      list.hidden = false;
      for (const item of list.querySelectorAll('.ship-signal')) {
        const [tone, words] = longest[item.dataset.signal];
        item.hidden = false;
        item.dataset.tone = tone;
        const state = item.querySelector('.ship-signal-state');
        state.textContent = words;
        state.classList.toggle('is-quiet', item.dataset.quiet === tone);
      }
    });
    const keys = await rail.locator(':scope > :not([hidden])').evaluateAll(items => items.map(item => {
      const box = item.getBoundingClientRect();
      return Math.round(box.top + box.height / 2);
    }));
    expect(Math.max(...keys) - Math.min(...keys), 'every key and signal on the rail’s one line').toBeLessThan(8);
    expect((await rail.boundingBox()).height, 'the rail’s height').toBeCloseTo(before.rail, 0);
    expect((await page.locator('.board-phases').boundingBox()).y, 'the board under the rail').toBeCloseTo(before.board, 0);
    for (const key of await rail.getByRole('button').all()) expect((await key.boundingBox()).height).toBeGreaterThanOrEqual(24);
  });
}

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
  test(`at ${size.width} by ${size.height} phase 2’s deck holds the scenarios and Mara’s pins over the full-width strip, and Kite’s “try it” stop fits`, async ({ page }) => {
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
    for (const cell of await page.getByRole('table', { name: 'Your scenarios' }).getByRole('cell').all()) await expectInWindow(page, cell, 'a cell in phase 2');
    for (const chip of await page.getByRole('list', { name: 'Mara’s technical constraints' }).getByRole('listitem').all()) await expectInWindow(page, chip, 'a pin in phase 2');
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
  const table = page.getByRole('table', { name: 'Your scenarios' });
  // Two levels of column headings: what fails, then which.
  const groups = table.locator('thead th[scope="colgroup"]');
  await expect(groups).toHaveText(['Power fails', 'Program stops']);
  for (const group of await groups.all()) await expect(group).toHaveAttribute('colspan', '2');
  await expect(table.locator('thead tr').nth(1).locator('th[scope="col"]')).toHaveText(['Rail A', 'Rail B', 'Primary', 'Watchdog']);
  await expect(table.locator('tbody th[scope="row"]').nth(1)).toContainText('the rail link stalls 4 ticks');
  const firstColumn = await table.locator('tbody th[scope="row"]').first().evaluate(cell => cell.getBoundingClientRect().width / parseFloat(getComputedStyle(cell).fontSize));
  expect(firstColumn, 'the first column in em').toBeGreaterThanOrEqual(12.5);
  await expect(page.getByRole('button', { name: /^Just after a jump, the watchdog’s program stops: up to \d+ ticks/ })).toBeVisible();
  const cells = table.getByRole('cell');
  expect(await cells.count()).toBe(8);
  for (const cell of await cells.all()) await expectInWindow(page, cell, 'a cell with both conditions and four failures');
  const pins = page.getByRole('list', { name: 'Mara’s technical constraints' }).getByRole('listitem');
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
  await move(page, 'Warm spare', 'Rail A computer');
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
    for (const cell of await page.getByRole('table', { name: 'Your scenarios' }).getByRole('cell').all()) await expectInWindow(page, cell, 'a cell');
  });
}

// ---------------------------------------------------------------- Architecture and Availability readable (review E-09)

/**
 * The lines of the diagram the stage shows, against its cards: each line that runs through a card other than its two
 * ends, and each pair of lines that cross (lines that share an end may meet there). Read in the page's pixels.
 */
const diagramLines = page => page.frameLocator('.board-studio iframe').locator('.studio-diagram-viewport:visible').first().evaluate(viewport => {
  const cards = [...viewport.querySelectorAll('.studio-diagram-node')].filter(card => card.getClientRects().length)
    .map(card => ({ id: card.dataset.diagramNode, box: card.getBoundingClientRect() }));
  const lines = [...viewport.querySelectorAll('path.studio-diagram-route')].filter(path => path.getClientRects().length).map(path => {
    const matrix = path.getScreenCTM();
    const points = [];
    let x = 0, y = 0;
    for (const [, command, value] of path.getAttribute('d').matchAll(/([MHVL])\s*([-\d.]+(?:[ ,][-\d.]+)?)/g)) {
      const numbers = value.split(/[ ,]/).map(Number);
      if (command === 'M' || command === 'L') [x, y] = numbers;
      else if (command === 'H') x = numbers[0];
      else y = numbers[0];
      const point = new DOMPoint(x, y).matrixTransform(matrix);
      points.push({ x: point.x, y: point.y });
    }
    return points;
  });
  const near = (point, card) => point.x >= card.box.left - 4 && point.x <= card.box.right + 4 && point.y >= card.box.top && point.y <= card.box.bottom;
  const through = [];
  const ends = lines.map(points => [cards.find(card => near(points[0], card))?.id, cards.find(card => near(points.at(-1), card))?.id]);
  lines.forEach((points, index) => {
    for (let at = 1; at < points.length; at++) {
      const [a, b] = [points[at - 1], points[at]];
      for (const card of cards) {
        // Its own two cards hold only its first and last stretch, by the few pixels a port sits inside the edge.
        const own = (at === 1 && near(a, card)) || (at === points.length - 1 && near(b, card));
        const edge = own ? 8 : 1;
        const inside = Math.max(a.x, b.x) > card.box.left + edge && Math.min(a.x, b.x) < card.box.right - edge && Math.max(a.y, b.y) > card.box.top + 1 && Math.min(a.y, b.y) < card.box.bottom - 1;
        if (inside) through.push(`${ends[index].join(' → ')} through ${card.id}`);
      }
    }
  });
  const segments = points => points.slice(1).map((point, at) => [points[at], point]);
  const crossings = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    if (ends[i][0] === ends[j][0] || ends[i][1] === ends[j][1]) continue;
    for (const [a, b] of segments(lines[i])) for (const [c, d] of segments(lines[j])) {
      const [h, v] = Math.abs(a.y - b.y) < .5 ? [[a, b], [c, d]] : [[c, d], [a, b]];
      if (Math.abs(h[0].y - h[1].y) > .5 || Math.abs(v[0].x - v[1].x) > .5) continue;
      const x = v[0].x, y = h[0].y;
      if (x > Math.min(h[0].x, h[1].x) + .5 && x < Math.max(h[0].x, h[1].x) - .5 && y > Math.min(v[0].y, v[1].y) + .5 && y < Math.max(v[0].y, v[1].y) - .5) {
        crossings.push(`${ends[i].join(' → ')} × ${ends[j].join(' → ')}`);
      }
    }
  }
  return { through, crossings };
});

// The four parts of the loop stand in four columns, the least the Studio's straight lines allow, so the views are fitted
// by width; both deciding in Availability, with two controllers stacked, by height (dead-air-board-design.mjs).
for (const { width, height, least, tallest } of [{ width: 1360, height: 860, least: 79, tallest: 68 }, { width: 1280, height: 720, least: 72, tallest: 63 }]) {
  test(`at ${width} by ${height} Architecture and Availability fit at ${least} % or more in phases 1 and 3 (both deciding in Availability ${tallest} %), with no line through a card and no new crossing`, async ({ page }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width, height });
    await openBoard(page);
    const views = page.locator('.board-views');
    const zooms = {};
    const lines = {};
    const read = async label => {
      zooms[label] = await studioZoom(page);
      lines[label] = await diagramLines(page);
    };
    await read('phase 1, Architecture');
    // Phase 1 the short way (playPhaseOne), stopping where Availability opens.
    const toAvailability = PHASE_ONE_ACTS.indexOf('Run normal operation') + 2;
    const act = async name => {
      await press(page, button(kite(page), name));
      if (runs[name]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[name], { timeout: 30000 });
    };
    for (const name of PHASE_ONE_ACTS.slice(0, toAvailability)) await act(name);
    await expect(views.getByRole('button', { name: 'Availability', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await read('phase 1, Availability');
    for (const name of PHASE_ONE_ACTS.slice(toAvailability)) await act(name);
    await press(page, button(kite(page), 'Skip and replay'));
    await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
    await press(page, button(kite(page), 'Next'));
    await press(page, button(kite(page), 'Next'));
    await tryTheCriterion(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program', 'Watchdog’s program']);
    await signOff(page);
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
    for (const view of ['Architecture', 'Availability']) {
      await press(page, views.getByRole('button', { name: view, exact: true }));
      await read(`phase 3 as found, ${view}`);
    }
    await bothConditions(page);
    await toWish(page);
    await readiness(page, 'Both deciding').focus();
    await page.keyboard.press('Space');
    await expect(readiness(page, 'Both deciding')).toBeChecked();
    for (const view of ['Architecture', 'Availability']) {
      await press(page, views.getByRole('button', { name: view, exact: true }));
      await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="instance:spare"]')).toBeVisible();
      await read(`phase 3 both deciding, ${view}`);
    }
    test.info().annotations.push({ type: 'zoom', description: `${width}x${height}: ${JSON.stringify(zooms)}` });
    for (const [label, zoom] of Object.entries(zooms)) expect(zoom, label).toBeGreaterThanOrEqual(label === 'phase 3 both deciding, Availability' ? tallest : least);
    for (const [label, { through, crossings }] of Object.entries(lines)) {
      expect(through, `${label}: a line through a card`).toEqual([]);
      // Both deciding in Availability keeps its one crossing: each controller sends commands to the fans above and
      // heartbeats to the watchdog below, so one heartbeat line crosses one command line (dead-air-board-design.mjs).
      expect(crossings.length, `${label}: crossing lines ${crossings.join('; ')}`).toBeLessThanOrEqual(label === 'phase 3 both deciding, Availability' ? 1 : 0);
    }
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
  await move(page, 'Warm spare', 'Rail B computer');
  await runCriterion(page, 'The spare is off the primary’s rail now, so you expected it to take over.');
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
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  const switchControl = kite(page).getByRole('group', { name: /^Readiness switch/ });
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
  await expect(switchControl).toHaveCount(0);
  await press(page, button(kite(page), 'Go on'));
  await expect(said(page)).toContainText('The spare’s readiness is now a switch');
  await expect(switchControl).toBeVisible();
  await expect(hint).toHaveCount(1);
  await page.reload();
  await expect(kite(page).getByRole('group', { name: /^Readiness switch/ })).toBeVisible({ timeout: 30000 });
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

test('at 1280 by 720 the deck shows one instrument at a time: a key for each instrument met so far, the others hidden; a conversation takes Kite’s place and leaves the deck in view', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page);
  // Phase 1 has the strip alone: no row of keys.
  await expect(instruments(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
  await playPhaseOne(page);
  // A conversation takes the place of Kite's column: the strip stays on the deck.
  await press(page, button(kite(page), 'Talk to the captain'));
  await expect(crew(page)).toContainText('Captain Minho Ko');
  await expect(instruments(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
  await checkpoint(page, 'pages, a conversation');
  await press(page, button(crew(page), 'Go on'));
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
  // Mara pins her limits while she talks: they come to the front of the deck under her.
  await press(page, button(kite(page), 'Talk to Mara'));
  await press(page, button(crew(page), 'Go on'));
  await expectShowing(page, 'Mara’s pins', 'not measured');
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toBeVisible();
  await expect(crew(page)).toContainText('Mara Chawla');
  await press(page, button(crew(page), 'And the second?'));
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
  // Both talks done, the student sorts what was said; then Kite introduces the criterion ("let’s build a criterion"):
  // it appears in front, its key first.
  await sortCards(page);
  await expectShowing(page, 'Scenarios', 'not set');
  expect(await instruments(page).getByRole('button').allInnerTexts()).toHaveLength(3);
  await expect(instruments(page).getByRole('button').first()).toHaveAccessibleName(/^Scenarios/);
  await expect(page.getByRole('table', { name: 'Your scenarios' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Air strip' })).toHaveCount(0);
  await checkpoint(page, 'pages, the scenarios');
  // The student opens Mara's pins; that page stays while Kite's next lines name no instrument.
  await press(page, instrumentKey(page, 'Mara’s pins'));
  await expectShowing(page, 'Mara’s pins', 'not measured');
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toBeVisible();
  await press(page, button(kite(page), 'Next'));
  const what = kite(page).getByRole('group', { name: 'What can fail' });
  for (const name of ['Rail A computer’s power', 'Primary controller’s program']) await press(page, button(what, name));
  await expectShowing(page, 'Mara’s pins');
  await press(page, button(kite(page), 'Done'));
  // "Bracket that gap on the strip": the strip.
  await press(page, button(kite(page), 'Next'));
  await expectShowing(page, 'Air strip', 'air stopped');
  await strip(page).nth(15).click();
  await strip(page).nth(25).click();
  await press(page, button(kite(page), 'Try them on the ship as it was'));
  await expect(said(page)).toContainText('So these scenarios would have caught it before the jump.');
  await expectShowing(page, 'Scenarios', '1 over');
  // The student's own choice stays, through a conversation too.
  await press(page, instrumentKey(page, 'Air strip'));
  await expectShowing(page, 'Air strip');
  await expect(instrumentKey(page, 'Air strip')).toBeFocused();
  await press(page, button(kite(page), 'Show the captain'));
  await expect(crew(page)).toContainText('And if the other rail goes?');
  await expectShowing(page, 'Air strip');
  await press(page, button(crew(page), 'Go on'));
  await expect(said(page)).toContainText('Add what he asked for');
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

test('at 1280 by 720 a run’s result shows its worst news: the scenarios with the drills over the limit, or Mara’s pins with the pin over; a replay shows the strip', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await runCriterion(page, 'The spare is off the primary’s rail now');
  await expectShowing(page, 'Scenarios', '1 over');
  await expect(page.getByRole('table', { name: 'Your scenarios' })).toBeVisible();
  // The run's replay played on the strip out of sight: its key is marked until the strip is opened.
  await expect(instrumentKey(page, 'Air strip')).toHaveAccessibleName(/^Air strip air stopped changed$/);
  await checkpoint(page, 'pages, a failing run');
  // A needle replays its drill on the strip; the focus on the needle goes to the criterion's key.
  await press(page, page.getByRole('button', { name: /^A calm ship, rail A fails: up to 26 ticks, over/ }));
  await expectShowing(page, 'Air strip', 'air stopped');
  await expect(instrumentKey(page, 'Scenarios')).toBeFocused();
  await expect(instrumentKey(page, 'Air strip')).toHaveAccessibleName(/^Air strip air stopped$/);
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await expectShowing(page, 'Scenarios', 'all within');
  await press(page, button(kite(page), 'Go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  // Kite's column scrolls at this height: the key his block asks for comes into view with it.
  await expectInWindow(page, button(kite(page), 'Go on'), 'Go on after a pass');
  await press(page, button(kite(page), 'Go on'));
  await expectInWindow(page, button(kite(page), 'Go on'), 'Go on after the captain’s wish');
  await press(page, button(kite(page), 'Go on'));
  // The prediction before the step's first run shows the criterion's page.
  await press(page, button(kite(page), 'Run my scenarios'));
  await expectShowing(page, 'Scenarios', 'all within');
  await press(page, button(prediction(page), 'Skip'));
  await expect(said(page)).toContainText('This warm spare waits up to 16 ticks', { timeout: 30000 });
  await expectInWindow(page, readiness(page, 'Both deciding'), 'the readiness switch');
  await readiness(page, 'Both deciding').focus();
  await page.keyboard.press('Space');
  await runCriterion(page, 'The price: 6 watts, over Mara’s 5.');
  await expectInWindow(page, button(kite(page), 'Run my scenarios'), 'Run my scenarios after the pin is over');
  await expectShowing(page, 'Mara’s pins', '1 over');
  await expect(page.locator('.board-limit[data-pin="power"]')).toContainText('6 W, over');
  await expect(instrumentKey(page, 'Scenarios')).toHaveAccessibleName(/^Scenarios all within$/);
  await checkpoint(page, 'pages, both deciding');
});

for (const { width, height, deployment, phaseOne } of [{ width: 1280, height: 720, deployment: 75, phaseOne: 65 }, { width: 1536, height: 730, deployment: 78, phaseOne: 65 }]) {
  test(`at ${width} by ${height} the instrument pages keep Deployment at ${deployment} % or more in phases 2 and 3, phase 1’s views at ${phaseOne} %, and nothing of the deck cut off`, async ({ page }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width, height });
    await openBoard(page);
    const zooms = {};
    zooms['phase 1, Architecture'] = await studioZoom(page);
    for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation', 'Next']) {
      await press(page, button(kite(page), act));
      if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
    }
    await expect(page.locator('.board-views').getByRole('button', { name: 'Availability', exact: true })).toHaveAttribute('aria-pressed', 'true');
    zooms['phase 1, Availability'] = await studioZoom(page);
    await expectDeckWhole(page, 'phase 1');
    for (const act of ['Next', 'Next', 'Next', 'Run yesterday’s drill', 'Next', 'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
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
    await strip(page).nth(25).click();
    await press(page, button(kite(page), 'Try them on the ship as it was'));
    await expect(said(page)).toContainText('So these scenarios would have caught it before the jump.');
    await signOff(page);
    await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
    // The editor opens again for phase 3: measure once it has drawn the ship.
    await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 30000 });
    zooms['phase 3, as found'] = await studioZoom(page);
    await bothConditions(page);
    zooms['phase 3, both conditions'] = await deploymentZoom(page);
    // The tallest page: the criterion with two conditions and four failures, each needle's words on one line.
    await expectDeckWhole(page, 'phase 3, both conditions');
    const cells = page.getByRole('table', { name: 'Your scenarios' }).getByRole('cell');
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
  await expect(page.getByRole('table', { name: 'Your scenarios' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Air strip' })).toBeVisible();
});

// ---------------------------------------------------------------- The stage while the Studio loads (tests first)

// What of the Studio's own interface the student must never see on the board: the stage shows the board's loading
// state or the diagram alone. The Studio's own markup names them (SEBook/tools/architecture-studio).
const STUDIO_CHROME = {
  'site bar': '#navnav',
  'design and menu toolbar': '[data-studio-float="menu"]',
  'views toolbar': '[data-studio-float="views"]',
  'run toolbar': '[data-studio-float="run"]',
  'Find': '[data-studio-find]',
  'Run readiness': '[data-studio-readiness]',
  'parts key': '[data-studio-float="build"]',
};

/**
 * From each navigation on, every animation frame of the page looks at the Studio's frame and notes each part of
 * STUDIO_CHROME the student could see: the frame shown, the part rendered inside it, and nothing of the page over it
 * (the topmost element there is the frame or a box around it).
 * `seenChrome(page)` reads the names noted since the last navigation.
 */
async function watchStudioChrome(page) {
  await page.addInitScript(chrome => {
    if (window !== window.top) return;
    const seen = new Set();
    window.studioChromeSeen = () => [...seen];
    const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const look = () => {
      const frame = document.querySelector('.board-studio iframe');
      const inner = frame?.contentDocument;
      if (inner && shown(frame)) {
        const at = frame.getBoundingClientRect();
        for (const [name, selector] of Object.entries(chrome)) {
          for (const part of inner.querySelectorAll(selector)) {
            const box = part.getBoundingClientRect();
            if (!box.width || !box.height || !shown(part)) continue;
            const x = at.left + Math.min(Math.max(box.left + box.width / 2, 1), at.width - 1);
            const y = at.top + Math.min(Math.max(box.top + box.height / 2, 1), at.height - 1);
            // An inert frame takes no hits, so the frame or its own box being on top counts as nothing covering it.
            const top = document.elementFromPoint(x, y);
            if (box.right > 0 && box.bottom > 0 && box.left < at.width && box.top < at.height && top?.contains(frame)) seen.add(name);
          }
        }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, STUDIO_CHROME);
}
const seenChrome = page => page.evaluate(() => window.studioChromeSeen());

/** A slow connection (about 4 Mbit/s, 150 ms each way) with the cache off, or the normal one again. */
async function throttle(page, on = true) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: on });
  await cdp.send('Network.emulateNetworkConditions', on
    ? { offline: false, latency: 150, downloadThroughput: 4e6 / 8, uploadThroughput: 1e6 / 8 }
    : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
}

/** The stage shows the Studio's frame, and the frame has drawn the design. */
async function expectStage(page) {
  await expect(page.locator('.board-studio iframe')).toBeVisible({ timeout: 180000 });
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node]').first()).toBeVisible({ timeout: 180000 });
}

/** After a reload: past the intro, if it plays again, into the exercise. */
async function backToBoard(page) {
  // A reload lands on the board itself (tests/stargazer-address.spec.js).
  await expect(page.locator('#exercise-room.is-board')).toBeVisible({ timeout: 180000 });
}

test('on a slow first load the stage shows the board’s loading state, never the Studio’s own interface, until the diagram is drawn', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchStudioChrome(page);
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await throttle(page);
  await press(page, button(page, 'Continue'));
  // While the Studio loads, the board says so once, and the keyboard does not reach the frame. The board's own scripts
  // come over the slow line first.
  await expect(page.getByRole('status').filter({ hasText: 'Loading Architecture Studio' })).toHaveCount(1, { timeout: 60000 });
  await page.keyboard.press('Tab');
  await expect(page.locator('.board-studio iframe')).not.toBeFocused();
  await expectStage(page);
  expect(await seenChrome(page), 'parts of the Studio the student saw while it loaded').toEqual([]);
});

test('after a reload in phase 2, as phase 3 opens the Studio again, and after a reload in phase 3, the stage never shows the Studio’s own interface, nor when the view changes', async ({ page }) => {
  test.setTimeout(600000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await watchStudioChrome(page);
  await openBoard(page);
  await playPhaseOne(page);
  await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('2. ');

  await throttle(page);
  await page.reload();
  await backToBoard(page);
  await expectStage(page);
  expect(await seenChrome(page), 'after a reload in phase 2').toEqual([]);
  await throttle(page, false);

  await tryTheCriterion(page);
  await signOff(page);
  await expect(page.locator('.board-phase[aria-current="step"]')).toContainText('3. Design');
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 60000 });
  expect(await seenChrome(page), 'as phase 3 opens the Studio again').toEqual([]);

  await throttle(page);
  await page.reload();
  await backToBoard(page);
  await expectStage(page);
  await throttle(page, false);
  const views = page.getByRole('button', { name: /^(Architecture|Availability|Deployment)$/ });
  for (const view of await views.all()) {
    await press(page, view);
    await expect(view).toHaveAttribute('aria-pressed', 'true');
  }
  await expectStage(page);
  expect(await seenChrome(page), 'after a reload in phase 3 and through every view').toEqual([]);
});

// ---------------------------------------------------------------- Phase 3's design controls (tests first)

/** Phase 3 from its start to Mara's idea measured: both deciding, over her power pin, with the dial at 5. */
async function toBothDecidingOverPower(page, { beforeFlip = async () => {} } = {}) {
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  await toWish(page);
  await beforeFlip();
  await readiness(page, 'Both deciding').focus();
  await page.keyboard.press('Space');
  await runCriterion(page, 'The price: 6 watts, over Mara’s 5.');
}

test('the readiness switch is marked as next when Kite’s hint asks for it, names “Warm spare”, and flips back to it', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const switchGroup = kite(page).getByRole('group', { name: /^Readiness switch/ });
  const hint = kite(page).getByRole('button', { name: /^Hint:/ });
  // Before Mara's idea is measured, the hints point at it; the strongest asks for the switch.
  await toBothDecidingOverPower(page, { beforeFlip: async () => {
    for (let taken = 0; taken < 3; taken++) await press(page, hint);
    await expect(kite(page).locator('.board-hint')).toHaveText('Flip the switch to both deciding and run your scenarios.');
    await expect(switchGroup, 'the switch Kite asks for is marked as next').toHaveAccessibleName(/next/);
  } });
  await expect(readiness(page, 'Both deciding')).toBeChecked();
  await expect(readiness(page, 'Warm spare')).not.toBeChecked();
  // With both numbers measured, the hint points at the recommendation.
  await press(page, button(kite(page), 'Go on'));
  await press(page, hint);
  await expect(kite(page).locator('.board-hint')).toHaveText('You have both numbers. Which design do you recommend? Your reason goes into the decision record, for the next engineer.');
  for (const side of ['Warm spare', 'Both deciding']) {
    const box = await readiness(page, side).locator('xpath=..').boundingBox();
    expect(box.height, `the “${side}” choice’s height`).toBeGreaterThanOrEqual(24);
  }
  // Arrow keys move between the two sides of the switch.
  await readiness(page, 'Both deciding').focus();
  await page.keyboard.press('ArrowUp');
  await expect(readiness(page, 'Warm spare')).toBeChecked();
  await expect(switchGroup, 'used, the switch is no longer marked').not.toHaveAccessibleName(/next/);
  await expect(kite(page).getByText('You changed the design since the last run.')).toBeVisible();
  await runCriterion(page, 'This warm spare waits up to 16 ticks, over the captain’s four.');
  await expect(kite(page).getByText('You changed the design since the last run.')).toHaveCount(0);
  // The recommendation stays offered after later runs.
  await expect(button(kite(page), 'Recommend both deciding')).toBeVisible();
});

test('phase 3’s controls under Kite’s words are named as he names them, in the order of use, with Run my scenarios last and the one primary key', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toBothDecidingOverPower(page);
  const controls = kite(page).locator('.board-design-controls');
  for (const name of ['Move a part', /^Timeout dial/, /^Readiness switch/]) await expect(controls.getByRole('group', { name })).toBeVisible();
  const keys = await controls.getByRole('button').allInnerTexts();
  expect(keys.at(-1), 'the last key of the controls').toBe('Run my scenarios');
  expect(keys.at(-2), 'beside it').toBe('Undo');
  expect(await controls.locator('button.action').allInnerTexts(), 'the one primary key').toEqual(['Run my scenarios']);
  await checkpoint(page, 'phase 3 controls, both deciding');
});

test('at about 2000 px wide, flipping the switch to both deciding with Deployment open leaves every computer inside the stage', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 2048, height: 1080 });
  await openBoard(page);
  await toBothDecidingOverPower(page, { beforeFlip: () => press(page, page.getByRole('button', { name: 'Deployment', exact: true })) });
  await expectHostsInStage(page);
});

/** Every computer of the open diagram lies inside the stage's frame. */
async function expectHostsInStage(page) {
  const frame = page.frameLocator('.board-studio iframe');
  for (const host of ['RailA', 'RailB']) {
    // The computer's whole box, as the board finds it for Mara's pins (board-studio-fallbacks.mjs hostBox).
    await expect.poll(() => frame.locator(`[data-diagram-select-node="host:${host}"]`).evaluate(label => {
      const box = (label.closest('[data-diagram-node], g, .studio-diagram-node') ?? label).getBoundingClientRect();
      return box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
    }), { message: `the ${host} computer inside the stage`, timeout: 10000 }).toBe(true);
  }
}

// ---------------------------------------------------------------- Mara's pins follow the diagram (tests first)

/**
 * On the next animation frame, how far each of Mara's tags on the stage lies from its place: just under the box of a
 * computer she pinned, at its left edge. Each tag is matched to the nearest such place.
 */
const pinOffsets = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
  const frame = document.querySelector('.board-studio iframe');
  const at = frame.getBoundingClientRect();
  const places = ['RailA', 'RailB', 'Reserve'].map(host => frame.contentDocument.querySelector(`[data-diagram-select-node="host:${host}"]`))
    .filter(Boolean).map(label => (label.closest('.studio-diagram-node') ?? label).getBoundingClientRect())
    .map(box => ({ x: at.left + box.left, y: at.top + box.bottom + 4 }));
  resolve([...document.querySelectorAll('.board-mara-tags .board-pin-tag')].map(tag => {
    const box = tag.getBoundingClientRect();
    return Math.min(...places.map(place => Math.hypot(box.left - place.x, box.top - place.y)));
  }));
})));

test('while the student drags the diagram, each of Mara’s pins stays on its computer in the same frame', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toTry(page);
  await press(page, page.getByRole('button', { name: 'Deployment', exact: true }));
  await expect(page.locator('.board-mara-tags .board-pin-tag')).toHaveCount(3);
  await expect.poll(async () => Math.max(...await pinOffsets(page)), { message: 'the pins at rest' }).toBeLessThanOrEqual(2);
  // Zoomed in (the fitted diagram has no room to pan), a press on an empty spot of the canvas, dragged in small steps,
  // pans the diagram.
  const stage = await page.locator('.board-studio iframe').boundingBox();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.keyboard.down('Control');
  for (let notch = 0; notch < 3; notch++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  const railA = page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]');
  const before = await railA.boundingBox();
  const empty = await page.frameLocator('.board-studio iframe').locator('[data-studio-viewport]').evaluate(viewport => {
    const box = viewport.getBoundingClientRect();
    for (let y = box.top + 20; y < box.bottom - 20; y += 16) {
      for (let x = box.left + 20; x < box.left + box.width / 2; x += 16) {
        const hit = document.elementFromPoint(x, y);
        if (viewport.contains(hit) && !hit.closest('[data-diagram-node], [data-diagram-edge], button')) return { x, y };
      }
    }
    return null;
  });
  expect(empty, 'an empty spot on the canvas').not.toBeNull();
  await page.mouse.move(stage.x + empty.x, stage.y + empty.y);
  await page.mouse.down();
  const offsets = [];
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(stage.x + empty.x + step * 10, stage.y + empty.y + step * 4);
    offsets.push(Math.max(...await pinOffsets(page)));
  }
  await page.mouse.up();
  expect((await railA.boundingBox()).x - before.x, 'the diagram moved with the drag').toBeGreaterThan(60);
  expect(offsets.map(offset => offset <= 2), `each pin’s distance from its computer during the drag, in px: ${offsets.map(Math.round)}`)
    .toEqual(offsets.map(() => true));
});

/** The strip's rows as the student sees them: each row's label and, per square, whether it is filled. */
const stripRows = page => page.locator('.board-air-row').evaluateAll(rows => rows.filter(row => row.checkVisibility()).map(row => ({
  label: row.querySelector('.board-air-label').textContent,
  serving: [...row.querySelectorAll('.board-air-cell')].map(cell => /--duty-(primary|spare)/.test(cell.className)),
})));
/** The strip's line of who was on duty, the key that opens and folds its rows. */
const dutyKey = page => page.locator('.board-strip').getByRole('button', { name: /^On duty: / });

test('in phase 3 at rest the strip folds who was on duty into one line with a key; the student opens and folds the rows at any time, and Kite’s question finds them open', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await expect(page.locator('.board-air-now')).toContainText('played', { timeout: 30000 });
  // At rest: the air row and one line of who was on duty, read from the run.
  await expect.poll(async () => (await stripRows(page)).map(row => row.label)).toEqual(['Air']);
  await expect(dutyKey(page)).toHaveText(/^On duty: primary 0–\d+/);
  expect(await dutyKey(page).evaluate(line => line.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(line).lineHeight)), 'the summary on one line').toBe(true);
  await expect(dutyKey(page)).toHaveAttribute('aria-expanded', 'false');
  expect((await dutyKey(page).boundingBox()).height).toBeGreaterThanOrEqual(24);
  // The student opens the rows, and they stay open through another run until the student folds them.
  await press(page, dutyKey(page));
  await expect.poll(async () => (await stripRows(page)).map(row => row.label)).toEqual(['Events', 'Air', 'Primary on duty', 'Spare on duty', 'Tick']);
  await expect(dutyKey(page)).toHaveAttribute('aria-expanded', 'true');
  // Opened, they are at full size: the strip over the deck's width, their key open.
  expect((await strip(page).first().boundingBox()).width, 'a tick of the open rows').toBeGreaterThanOrEqual(10);
  await expect(page.locator('.board-air-legend')).toBeVisible();
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await press(page, dutyKey(page));
  await expect.poll(async () => (await stripRows(page)).map(row => row.label)).toEqual(['Air']);
  // Kite's question about who was on duty opens them, whatever the student chose.
  await runCriterion(page, 'The duty row has the answer: who was on duty when rail B failed?');
  await expect.poll(async () => (await stripRows(page)).map(row => row.label)).toContain('Primary on duty');
  await expect(dutyKey(page)).toHaveAttribute('aria-expanded', 'true');
  await checkpoint(page, 'strip, duty rows open by Kite’s question');
});

test('who was on duty: from phase 1’s drill on, one row per controller in its own fill, the events labelled, every tenth tick numbered, the key open and the strip full width', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  // The student has read who was on duty since phase 1's drill: every replay of phase 3 says it, in one line at rest.
  await expect(dutyKey(page)).toHaveText(/^On duty: primary 0–/, { timeout: 30000 });
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await runCriterion(page, 'The duty row has the answer: who was on duty when rail B failed?');
  await expect(page.locator('.board-air-now')).toContainText('played', { timeout: 30000 });
  const rows = await stripRows(page);
  expect(rows.map(row => row.label)).toEqual(['Events', 'Air', 'Primary on duty', 'Spare on duty', 'Tick']);
  // The primary serves until the stall, the spare from its takeover: each in its own row.
  expect(rows[2].serving[5]).toBe(true);
  expect(rows[3].serving[5]).toBe(false);
  expect(rows[3].serving.some(Boolean)).toBe(true);
  // Fills of their own: not the air row's cyan or gold.
  const fill = selector => page.locator(selector).first().evaluate(cell => getComputedStyle(cell).backgroundImage + getComputedStyle(cell).backgroundColor);
  const airFills = [await fill('.board-air-cell--driven'), await fill('.board-air-cell--coasting')];
  for (const duty of ['.board-air-row--duty-primary .board-air-cell--duty-primary', '.board-air-row--duty-spare .board-air-cell--duty-spare']) {
    expect(airFills).not.toContain(await fill(duty));
  }
  const events = page.locator('.board-air-event');
  await expect(events).toHaveText(['Link stalls', 'Warm spare takes over', 'Rail B computer fails']);
  // No label covers another.
  const boxes = await page.locator('.board-air-event-words').evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
  for (const [index, box] of boxes.entries()) for (const other of boxes.slice(index + 1)) {
    expect(box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top, 'two labels overlap').toBe(true);
  }
  await expect(page.locator('.board-air-scale-number')).toHaveText(['0', '10', '20', '30', '40', '50']);
  // The key opened the first time the rows showed, at yesterday's drill in phase 1; its words are there.
  await expect(page.locator('.board-air-legend')).toContainText('Spare on duty');
  // While Kite's line names it, the strip takes the deck's full width: a tick is wide enough to read.
  const square = await strip(page).first().boundingBox();
  expect(square.width).toBeGreaterThanOrEqual(10);
});

test('“The run tick by tick” opens under the strip’s sentence in a box of its own height that scrolls, and the stage keeps its height', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation']) await press(page, button(kite(page), act));
  await expect(page.locator('.board-air-sentence')).toHaveText(runs['Run normal operation'], { timeout: 30000 });
  const stage = page.locator('.board-stage');
  const before = (await stage.boundingBox()).height;
  await press(page, page.locator('.board-air-table summary'));
  const box = page.getByRole('region', { name: 'The run tick by tick' });
  await expect(box).toBeVisible();
  expect((await stage.boundingBox()).height).toBeCloseTo(before, 0);
  // Both at one moment: opening the table scrolls the deck.
  expect(await box.evaluate(element => element.getBoundingClientRect().top - document.querySelector('.board-air-sentence').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(-1);
  const table = await box.boundingBox();
  expect(table.height / 16).toBeLessThanOrEqual(14);
  expect(await box.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  // Closed again, the deck is as before.
  await press(page, page.locator('.board-air-table summary'));
  expect((await stage.boundingBox()).height).toBeCloseTo(before, 0);
});

/** The page reloaded and the board opened again from the bridge. */
async function reloadBoard(page) {
  await page.reload();
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node]').first()).toBeVisible({ timeout: 30000 });
}

test('after a reload the strip, the needles and Mara’s pins show the last run again, so Kite’s words about it keep their evidence', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  for (const act of ['Next', 'Next', 'Next', 'Next', 'Next', 'Next', 'Run normal operation']) await press(page, button(kite(page), act));
  await expect(page.locator('.board-air-sentence')).toHaveText(runs['Run normal operation'], { timeout: 30000 });
  await reloadBoard(page);
  await expect(page.locator('.board-air-sentence')).toHaveText(runs['Run normal operation']);
  // Phase 2, the criterion tried on the ship as it was: its needles and Mara's pins come back.
  await press(page, button(kite(page), 'Next'));
  for (const act of ['Next', 'Next', 'Next', 'Run yesterday’s drill', 'Next', 'Next', 'Run the jump: rail A fails', 'Next', 'Next', 'Next']) {
    await press(page, button(kite(page), act));
    if (runs[act]) await expect(page.locator('.board-air-sentence')).toHaveText(runs[act], { timeout: 30000 });
  }
  await press(page, button(kite(page), 'Skip and replay'));
  await expect(button(kite(page), 'Next')).toBeVisible({ timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Next'));
  await tryTheCriterion(page);
  const needles = page.getByRole('table', { name: 'Your scenarios' }).locator('.board-needle');
  const pins = page.getByRole('list', { name: 'Mara’s technical constraints' }).getByRole('listitem');
  const before = { needles: await needles.allInnerTexts(), pins: await pins.allInnerTexts() };
  expect(before.needles.length).toBeGreaterThan(0);
  await reloadBoard(page);
  await expect(said(page).or(kite(page).locator('.board-kite-say'))).not.toHaveCount(0);
  await expect(needles).toHaveText(before.needles);
  await expect(pins).toHaveText(before.pins);
  // Phase 3, after a run: its needles, its worst drill on the strip and Mara's pins as it judged them.
  await signOff(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await expect(page.locator('.board-air-now')).toContainText('played', { timeout: 30000 });
  const after = { needles: await needles.allInnerTexts(), pins: await pins.allInnerTexts(), strip: await page.locator('.board-air-sentence').innerText() };
  await reloadBoard(page);
  await expect(said(page)).toContainText('Every needle is inside your limit');
  await expect(needles).toHaveText(after.needles);
  await expect(pins).toHaveText(after.pins);
  await expect(page.locator('.board-air-sentence')).toHaveText(after.strip, { timeout: 30000 });
});

test('a student who runs before asking for Malik’s log still gets it, and the log stays open-able beside its condition’s row', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page, ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await expect(button(kite(page), 'Show me the log')).toBeVisible();
  // The student runs instead of asking for the log.
  await runCriterion(page, 'Add “just after a jump” to your conditions first');
  // Focus goes from the run key to Kite's reply.
  await expect(said(page)).toBeFocused();
  await expect(kite(page).locator('.board-log')).toContainText('Messages across it arrived 4 ticks late.');
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  // From now on hints refer to the log: it opens from the note of the row it brought.
  const row = page.getByRole('table', { name: 'Your scenarios' }).getByRole('rowheader', { name: /^Just after a jump/ });
  const note = row.locator('summary');
  await expect(note).toHaveText('Malik’s log: the rail link stalls 4 ticks');
  await press(page, note);
  await expect(row.locator('.board-log')).toBeVisible();
  await expect(row.locator('.board-log')).toContainText('Messages across it arrived 4 ticks late.');
});

test('the captain’s four ticks are the third step: his four ticks a mark of their own beside “within 16”, Undo and hints throughout, and recommending both deciding moves Mara’s pin through to the record', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 6);
  await runCriterion(page, 'Every needle passes');
  await toWish(page);
  await expect(button(kite(page), 'Finish'), 'no Finish before a recommendation').toHaveCount(0);
  await expect(button(kite(page), 'Undo')).toBeVisible();
  await expect(kite(page).locator('#board-hint-button')).toBeVisible();
  // The needles keep the criterion's limit; his ticks are the white mark the sentence names.
  const needles = page.getByRole('table', { name: 'Your scenarios' }).locator('.board-needle-value');
  for (const value of await needles.allInnerTexts()) expect(value).toMatch(/within 16$/);
  await expect(page.locator('.board-scenarios-sentence')).toContainText('White marks: the captain’s new need, 4 ticks.');
  await expect(page.locator('.board-needle-wish')).toHaveCount(await needles.count());
  await expect(page.getByRole('button', { name: /over the captain’s 4\. Replay it on the strip\.$/ }).first()).toBeVisible();
  await measureBothDeciding(page);
  await expect(kite(page).locator('#board-hint-button')).toBeVisible();
  await sendRecommendation(page, 'active');
  await expect(kite(page).locator('.board-remark').filter({ hasText: 'Mara' })).toContainText('Then I move my pin to six watts, for the air loop only.');
  const pin = page.locator('.board-limit[data-pin="power"]');
  await expect(pin).toContainText('at most 6 W, moved from 5 W');
  await expect(pin).toContainText('6 W, holds');
  await press(page, button(kite(page), 'Go on'));
  await expect(said(page)).toContainText('That’s the job');
  await expect(readiness(page, 'Both deciding')).toBeChecked();
  await press(page, button(kite(page), 'Finish'));
  await press(page, button(kite(page), 'Review all explanations'));
  await expect(page.locator('.board-stage-picture')).toBeVisible({ timeout: 30000 });
  await checkpoint(page, 'board, a picture on the stage');
  // At the scenario's stop the stage shows the student's own criterion table; at the views and measured stops, none.
  const heard = [];
  for (let segment = 0; segment < 20 && await button(kite(page), 'Next').count(); segment++) {
    const words = await said(page).innerText();
    heard.push(words);
    if (/quality attribute scenario/.test(words)) {
      await expect(page.locator('.board-stage-picture').getByRole('table', { name: 'Your scenarios, as last run' })).toBeVisible();
      await expect(said(page).getByRole('link', { name: 'SE Book: Quality attribute scenarios' })).toBeVisible();
    }
    // At the scenario's later stops the copy's caption names its parts as Kite has said them.
    if (/the fault is the stimulus/.test(words)) {
      await expect(page.locator('.board-stage-picture caption')).toHaveText('Your scenarios, as last run. Each column is a stimulus, each row an environment.');
    }
    if (/No single view held the answer|Every number here was measured/.test(words)) await expect(page.locator('.board-stage-picture')).toBeHidden();
    await press(page, button(kite(page), 'Next'));
  }
  expect(heard.join(' ')).toContain('Both deciding, your choice, is active redundancy: both work on every reading');
  expect(heard.join(' ')).toContain('you recommended both deciding.');
  expect(heard.join(' ')).not.toContain('Keeping a warm spare is passive redundancy');
  await press(page, button(kite(page), 'On to the record'));
  const lines = page.locator('.board-cover .board-record-lines');
  await expect(lines).toContainText('Decision: both controllers deciding, one on each rail computer; the watchdog on the rail B computer.', { timeout: 30000 });
  await expect(lines).toContainText('her pin on the rail computers moved from 5 W to 6 W for the air loop, measured 6 W');
  await expect(lines).toContainText('Chosen: both deciding. Given up: the warm spare’s 4 W, 2 W less than ours');
  await expect(page.getByLabel('What we gave up')).toHaveValue(/2 ticks instead of 16.*slower charging/);
  await press(page, page.getByRole('button', { name: 'Save the record' }));
  await expect(page.locator('.board-record-pair')).toContainText('We gave up 2 W and some speed on every jump for a wait of 2 ticks instead of 16');
  // The closing scene opens at once: Kite starts nothing it would cut off.
  const begun = [];
  page.on('request', request => { if (/\/kite-[^/]+\.mp3/.test(request.url())) begun.push(request.url().split('/').at(-1)); });
  const unfinished = await page.evaluate(() => localStorage.getItem('stargazer-voyage'));
  await press(page, button(page.locator('.board-cover'), 'Finish'));
  await expect.poll(async () => (await saved(page)).finished).toContain('dead-air');
  // Nobody has said yet whether to hear the film, so its cover asks. The address holds the place.
  await expect(button(page, 'Play clip')).toBeVisible({ timeout: 30000 });
  expect(begun).toEqual([]);
  await expect(page).toHaveURL(/\?clip=dead-air$/);
  await page.reload();
  await press(page, button(page, 'Skip clip'));
  await expect(page.getByRole('heading', { name: 'A New Instrument Before Dawn' })).toBeFocused();

  // The same end for someone who has switched the voices on and the music off. With reduced motion
  // the film still waits for Play. Space pauses it, and it brings no music.
  await page.evaluate(voyage => localStorage.setItem('stargazer-voyage', voyage), unfinished);
  await page.goto('/games/stargazer/?screen=bridge');
  const music = button(page, 'Background music');
  await press(page, button(page, 'Automatic crew voices'));
  await press(page, music);
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await press(page, music);
  await press(page, button(page, 'Continue'));
  await press(page, button(page.locator('.board-cover'), 'Finish'));
  const film = page.getByRole('dialog', { name: 'Eyes on the star', exact: true });
  await press(page, button(film, 'Play clip'));
  await expect(button(film, 'Pause')).toBeVisible({ timeout: 30000 });
  await page.keyboard.press('Space');
  await expect(button(film, 'Play')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(film.locator('[data-film-caption]')).toContainText('Rail A is off.', { timeout: 20000 });
  expect(await film.locator('[data-film-music]').evaluate(({ muted }) => muted)).toBe(true);
  await expect(music).toHaveAttribute('aria-pressed', 'false');
});

/** A game saved by the old board in its optional stretch, opened by this one. */
test('a needle says “up to” its longest wait, and pressing it replays the moment of that wait, the fault in the tick it struck', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 6);
  await runCriterion(page, 'Every needle passes');
  // Each scenario tried its fault at many moments (design section 40): the longest wait is the stopped program just
  // after a jump, 16 ticks, with the stall from tick 10.8 and the program stopping at tick 11.1.
  const sentence = page.locator('.board-air-sentence');
  const worst = page.getByRole('button', { name: 'Just after a jump, the primary’s program stops: up to 16 ticks, within the limit of 16. Replay it on the strip.' });
  await expect(worst).toBeVisible();
  await expect(worst.locator('.board-needle-value')).toHaveText('16 ticks, within 16');
  // The replay after the run is that scenario at that moment.
  await expect(sentence).toContainText('then the primary’s program stops at tick 11. The fans waited 16 ticks for a command', { timeout: 30000 });
  // Another needle replays its own longest wait: rail A on a calm ship, struck at tick 11.1.
  await press(page, page.getByRole('button', { name: 'A calm ship, rail A fails: up to 12 ticks, within the limit of 16. Replay it on the strip.' }));
  await expect(sentence).toContainText('at tick 11. The fans waited 12 ticks for a command', { timeout: 30000 });
  await press(page, worst);
  await expect(sentence).toContainText('stalls from tick 10 to tick 14, then the primary’s program stops at tick 11. The fans waited 16 ticks', { timeout: 30000 });
});

test('a game saved in the old optional stretch opens in the third step, with the recommendation offered and the stale words gone', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await move(page, 'Warm spare', 'Rail B computer');
  await move(page, 'Watchdog', 'Rail B computer');
  await runCriterion(page, 'Every needle is inside your limit');
  await press(page, button(kite(page), 'No, go on'));
  await press(page, button(kite(page), 'Show me the log'));
  await press(page, page.getByRole('button', { name: 'Add “just after a jump”' }));
  await dial(page, 5);
  await runCriterion(page, 'Every needle passes');
  await toWish(page);
  await measureBothDeciding(page);
  // Rewrite the save as the old board left it: its runs against his four ticks, its events, and a block of words now gone.
  await page.evaluate(() => {
    const voyage = JSON.parse(localStorage.getItem('stargazer-voyage'));
    const design = voyage.products['dead-air'].board.design;
    const events = design.history.events.filter(event => event.kind !== 'predicted' && event.kind !== 'readiness-revealed');
    const runsSoFar = events.filter(event => event.kind === 'run');
    design.history.events = [...events, { kind: 'stretch-opened' }, ...runsSoFar.slice(-2).map(event => ({ ...event, record: { ...event.record, purpose: 'stretch' } }))];
    design.blocks = [{ lines: [{ id: 'st-kite', speaker: 'Kite', text: 'A second gauge now holds his four ticks. Try designs against it, then bring both numbers to him and Mara.' }], act: { kind: 'edit' } }];
    localStorage.setItem('stargazer-voyage', JSON.stringify(voyage));
  });
  await page.reload();
  await expect(button(kite(page), 'Recommend both deciding')).toBeVisible({ timeout: 60000 });
  await expect(said(page)).not.toContainText('Try designs against it');
  await expect(button(kite(page), 'Run against his four ticks')).toHaveCount(0);
  await expect(kite(page).getByRole('group', { name: /^Readiness switch/ })).toBeVisible();
});

test('Kite’s explanations are one press from coming back: the offer says where, his header has “Explain again”, and his setting is on the board', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  const setting = kite(page).getByLabel('How much I say');
  await expect(setting).toHaveValue('full');
  await expect(button(kite(page), 'Explain again')).toBeHidden();
  // Three explanations skipped in a row bring his offer; a run on the way is made.
  for (let step = 0; step < 10 && !await button(kite(page), 'Just tell me what to do next').isVisible(); step++) {
    const run = kite(page).locator('.board-act-run');
    if (await button(kite(page), 'I know this').isVisible()) await press(page, button(kite(page), 'I know this'));
    else if (await run.isVisible()) {
      await press(page, run);
      await expect(page.locator('.board-air-sentence')).not.toBeEmpty({ timeout: 30000 });
    }
  }
  const offer = kite(page).locator('.board-kite-offer');
  await expect(offer).toContainText('“Explain again” in my header brings the explanations back.');
  await press(page, button(offer, 'Just tell me what to do next'));
  const explain = kite(page).locator('.board-kite-header').getByRole('button', { name: 'Explain again' });
  await expect(explain).toBeVisible();
  await expect(setting).toHaveValue('instructions');
  await press(page, explain);
  await expect(explain).toBeHidden();
  await expect(setting).toHaveValue('full');
  // The same setting from the board, kept with the voyage.
  await setting.selectOption('off');
  await expect(explain).toBeVisible();
  expect((await saved(page)).guide.setting['dead-air']).toBe('off');
});

test('“How to play” describes Dead Air’s board: its three phases and Kite’s column with the next key', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await page.locator('#help').click();
  const panel = page.getByRole('dialog', { name: 'How to play' });
  await expect(panel.locator('.steps:visible li')).toHaveText([
    'Understand. Kite walks you through the air system and what failed in the jump.',
    'Requirements. Talk to the captain and Mara, then turn what they need into tests a run can check.',
    'Design. Change the design, run those tests after each change, and record your decision.',
  ]);
  await expect(panel).toContainText('Kite’s column on the right always holds the next key.');
  await expect(panel).not.toContainText('Interview the crew and pin a quote', { useInnerText: true });
  await expect(panel).not.toContainText('The Now line in the exercise', { useInnerText: true });
});

const focusedIn = (page, selector) => page.evaluate(sel => Boolean(document.activeElement?.closest(sel)), selector);

test('focus moves with the act: into a talk and back, on the strip’s control through bracketing and marking, to Kite’s reply after “Try it”; skip keys, and a named, described stage', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  // The stage: a named region whose frame is described by where each part runs.
  const stage = page.getByRole('region', { name: 'Design terminal' });
  await expect(stage).toBeVisible();
  const describedBy = await page.locator('.board-studio iframe').getAttribute('aria-describedby');
  await expect(page.locator('#' + describedBy)).toHaveText(/^Deployment: the reserve computer runs the air sensor, the cabin air and the fan drive; the rail A computer runs the watchdog, the primary and the warm spare; /);
  // From Kite's column past the diagram to the instruments, and back.
  await press(page, kite(page).getByRole('button', { name: 'Skip to the instruments' }));
  expect(await page.evaluate(() => document.activeElement.id)).toBe('board-deck');
  await press(page, page.locator('#board-deck').getByRole('button', { name: 'Back to Kite' }));
  expect(await focusedIn(page, '.board-kite')).toBe(true);
  await playPhaseOne(page);
  // A talk: focus on the first reply as it opens and after each turn, back in Kite's column as it closes.
  await press(page, button(kite(page), 'Talk to the captain'));
  await expect(page.locator('.board-crew-reply').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.board-crew-reply').first()).toBeFocused();
  await press(page, button(crew(page), 'That’s all for now'));
  await expect(button(crew(page), 'Go on')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await focusedIn(page, '.board-kite')).toBe(true);
  await talk(page, 'Mara', ['How would you check a fix?']);
  await press(page, button(kite(page), 'Next'));
  const what = kite(page).getByRole('group', { name: 'What can fail' });
  for (const name of ['Rail A computer’s power', 'Rail B computer’s power', 'Primary controller’s program']) await press(page, button(what, name));
  await press(page, button(kite(page), 'Done'));
  await press(page, button(kite(page), 'Next'));
  // Bracketing and marking by keyboard: focus stays on the strip's tick control.
  const control = page.getByRole('slider', { name: 'The jump’s strip: choose a tick' });
  await control.focus();
  for (let step = 0; step < 15; step++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const marking = page.getByRole('slider', { name: 'The jump’s strip: mark the limit' });
  await expect(marking).toBeVisible();
  await expect(marking).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(button(kite(page), 'Try them on the ship as it was')).toBeVisible();
  await expect(page.locator('.board-air-cursor')).toBeFocused();
  await press(page, button(kite(page), 'Try them on the ship as it was'));
  await expect(said(page)).toBeFocused();
});

/** Whether “Hear again” stands above Kite's words now on screen (his stop's, or his reply in an act). */
const hearAgainAbove = page => kite(page).evaluate(column => {
  const hear = column.querySelector('.board-kite-replay');
  const words = [...column.querySelectorAll('.board-kite-say, .board-play-lines')].find(item => item.getClientRects().length && item.textContent.trim());
  return hear.getBoundingClientRect().bottom <= words.getBoundingClientRect().top + 1;
});

test('“Hear again” heads Kite’s words in every phase, and Undo with nothing to undo shows as unavailable and says so', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await expect(button(kite(page), 'Hear again')).toBeVisible();
  expect(await hearAgainAbove(page)).toBe(true);
  await toDesign(page);
  const undo = button(kite(page), 'Undo');
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await press(page, undo);
  await expect(kite(page).locator('.board-act-note')).toHaveText('Nothing to undo yet.');
  await move(page, 'Warm spare', 'Rail B computer');
  await expect(undo).toHaveAttribute('aria-disabled', 'false');
  await runCriterion(page, 'The spare is off the primary’s rail now, so you expected it to take over.');
  await expect(button(kite(page), 'Hear again')).toBeVisible();
  expect(await hearAgainAbove(page)).toBe(true);
});
