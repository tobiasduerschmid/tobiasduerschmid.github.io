// Moving freely between Dead Air's three phases and among the stops already seen (js/voidbound/board-navigation.mjs):
// what a student finds when they go back, go ahead, or change a criterion they had signed off. Every press is made by
// keyboard. The rules are tested in Node (scripts/tests/stargazer-board-navigation.test.js).
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound', exclude: '.board-studio iframe' });
const kite = page => page.locator('.board-kite');
const words = page => kite(page).locator('.board-kite-say');
const said = page => kite(page).locator('.board-play-lines');
const note = page => kite(page).locator('.board-kite-note');
const phases = page => page.getByRole('navigation', { name: 'Parts of this exercise' });
const phaseKey = (page, name) => phases(page).getByRole('button', { name: new RegExp(`^\\d\\. ${name}`) });
const board = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')).products['dead-air'].board);
const studio = page => page.frameLocator('.board-studio iframe');
const criterionTable = page => page.locator('.board-scenarios');

async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}
async function enterBoard(page) {
  await button(page, 'Skip intro').click().catch(() => {});
  await press(page, button(page, 'Continue'));
  await stageShown(page);
}
const stageShown = page => expect(studio(page).locator('[data-diagram-select-node="instance:sensor"]').first()).toBeVisible({ timeout: 30000 });

/** Opens the board on a saved state, as a student who left it there finds it. */
async function openBoard(page, state = null) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await press(page, button(page, 'Continue'));
  await stageShown(page);
  if (!state) return;
  // A first act saves the voyage, whose board then takes the state.
  await press(page, button(kite(page), 'Back').or(button(kite(page), 'Next')).first());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('stargazer-voyage'))).not.toBeNull();
  await resume(page, state);
}
/** The saved voyage's board becomes `state`, and the page is opened again. */
async function resume(page, state) {
  await page.evaluate(saved => {
    const voyage = JSON.parse(localStorage.getItem('stargazer-voyage'));
    voyage.products['dead-air'].board = saved;
    localStorage.setItem('stargazer-voyage', JSON.stringify(voyage));
  }, state);
  // From the bridge: a reload would keep the phase the address names.
  await page.goto('/games/stargazer/');
  await enterBoard(page);
}
async function goTo(page, name) {
  await press(page, phaseKey(page, name));
  await expect(phaseKey(page, name)).toHaveAttribute('aria-current', 'step');
  await stageShown(page);
}
/** Where a computer's part runs in the diagram on the stage. */
const partsOn = (page, part, host) => studio(page).locator(`[data-diagram-node="${part}"]`).first().evaluate((node, hostId) => {
  const inside = node.getBoundingClientRect(), box = node.ownerDocument.querySelector(`[data-diagram-node="host:${hostId}"]`).getBoundingClientRect();
  return inside.left >= box.left - 1 && inside.right <= box.right + 1;
}, host);
async function move(page, part, host) {
  await kite(page).getByLabel('Part', { exact: true }).selectOption({ label: part });
  await kite(page).getByLabel('Runs on').selectOption({ label: host });
  await press(page, button(kite(page), 'Move'));
}
async function runCriterion(page) {
  await press(page, button(kite(page), 'Run my scenarios'));
  const skip = kite(page).getByRole('group', { name: 'Which needle do you expect over the limit?' }).getByRole('button', { name: 'Skip' });
  await skip.or(criterionTable(page).locator('.board-needle').first()).first().waitFor();
  if (await skip.isVisible()) await press(page, skip);
  await expect(criterionTable(page).locator('.board-needle').first()).toBeVisible({ timeout: 30000 });
}

/** The criterion tried on the ship as it was, read by the captain, and on to the design. */
async function signOff(page) {
  await press(page, button(kite(page), 'Try them on the ship as it was'));
  await press(page, button(kite(page), 'Show the captain'));
  await press(page, button(page.getByRole('region', { name: 'Conversation' }), 'Go on'));
  await press(page, button(kite(page), 'On to the design'));
}

/** The state of a student who played phases 1 and 2 through, built from the exercise's own data and runs. */
async function playedToDesign() {
  const { deadAirBoard } = await import('../js/voidbound/exercises/dead-air-board.mjs');
  const { boardRuns } = await import('../js/voidbound/exercises/dead-air-board-runs.mjs');
  const { stopsOf } = await import('../js/voidbound/board-navigation.mjs');
  const runs = {};
  for (const id of ['normal', 'program-stop', 'rail-a']) runs[id] = await boardRuns.runInPage(boardRuns.design(), id);
  const criterion = { conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop'], measure: 'longest-silence', limitTicks: 16, assumptions: [] };
  return {
    done: ['understand', 'criteria'].flatMap(phase => stopsOf(deadAirBoard, phase).map(item => item.key)), runs, picked: ['primary'], expectation: 'committed',
    crit: { talks: { captain: { asked: ['cap-q-never'], opened: true, closed: true }, mara: { asked: ['mara-q-build'], opened: true, closed: true } },
      sorted: { 'never-again': 'need', 'five-watts': 'limit', 'reserve-only': 'limit', 'both-deciding': 'idea' },
      pins: ['power', 'reserve-only-loop'], idea: true, criterion, bracket: { from: 9, to: 33 }, mark: 25, verdict: 'catches', captain: 'covers' },
  };
}

for (const size of [{ width: 1360, height: 860 }, { width: 1280, height: 720 }]) {
  test(`at ${size.width} by ${size.height} a student goes from Design back to Understand and Requirements and forward again, and finds each as they left it`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize(size);
    await openBoard(page, await playedToDesign());
    await move(page, 'Warm spare', 'Rail B computer');
    await expect.poll(() => partsOn(page, 'replica:spare', 'RailB')).toBe(true);
    await runCriterion(page);
    const needles = await criterionTable(page).locator('.board-needle-value').allInnerTexts();
    // A change not run yet belongs to the design too.
    await move(page, 'Watchdog', 'Rail B computer');
    await expect(kite(page)).toContainText('You changed the design since the last run.');

    await goTo(page, 'Understand');
    await expect(phaseKey(page, 'Understand')).toHaveAccessibleName('1. Understand done');
    await expect(phaseKey(page, 'Design')).toHaveAccessibleName('3. Design now');
    await expect(words(page)).toContainText('a single point of failure');
    await expect(words(page)).toBeFocused();
    // The ship as it was, not the student's later design, with the replay the words are about.
    expect(await partsOn(page, 'replica:spare', 'RailA')).toBe(true);
    await expect(page.locator('.board-air-sentence')).toContainText('the air stopped at tick 26');
    await checkpoint(page, `Understand reopened, ${size.width}`);
    // Back to the guess: it stands, and its replay can be seen again.
    await press(page, button(kite(page), 'Back'));
    await press(page, button(kite(page), 'Back'));
    await expect(button(kite(page), 'Replay the jump')).toBeVisible();
    await expect(button(kite(page), 'Primary controller')).toBeDisabled();
    await expect(button(kite(page), 'Primary controller')).toHaveAttribute('aria-pressed', 'true');

    await goTo(page, 'Requirements');
    await expect(words(page)).toContainText('Now try your scenarios on the ship as it was.');
    await expect(criterionTable(page).locator('.board-needle-value').first()).toContainText('26 ticks');
    // Mara's pins as she set them, not as Design's runs judged them.
    await expect(page.locator('.board-limit-state')).toHaveCount(0);
    await checkpoint(page, `Requirements reopened, ${size.width}`);

    await goTo(page, 'Design');
    await expect(kite(page)).toContainText('You changed the design since the last run.', { timeout: 30000 });
    expect(await partsOn(page, 'instance:monitor', 'RailB')).toBe(true);
    expect(await criterionTable(page).locator('.board-needle-value').allInnerTexts()).toEqual(needles);
    // Where each phase was left is remembered.
    await goTo(page, 'Understand');
    await expect(button(kite(page), 'Replay the jump')).toBeVisible();
  });
}

test('in the phase in progress, Back and Next re-read the stops seen, each with its own run on the strip, and come back to the open stop', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await expect(button(kite(page), 'Back')).toBeHidden();
  for (let count = 0; count < 6; count++) await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Run normal operation'));
  await expect(words(page)).toContainText('A command reached the fans', { timeout: 30000 });
  await press(page, button(kite(page), 'Next'));
  const open = await words(page).innerText();
  const done = (await board(page)).done;

  await press(page, button(kite(page), 'Back'));
  await expect(words(page)).toContainText('A command reached the fans');
  await expect(page.locator('.board-air-sentence')).toContainText('the air kept moving');
  await press(page, button(kite(page), 'Back'));
  // The run can be made again; it shows, and Next moves on.
  await press(page, button(kite(page), 'Run normal operation'));
  await expect(button(kite(page), 'Run normal operation')).toBeEnabled({ timeout: 30000 });
  await expect(words(page)).toContainText('Let’s watch it run.');
  await press(page, button(kite(page), 'Back'));
  await expect(words(page)).toContainText('The fans obey');
  // Before the first run the strip shows none.
  await expect(page.locator('.board-air-cell')).toHaveCount(0);
  // The Availability view, met since, stays one press away.
  await expect(page.getByRole('group', { name: 'Diagram views' }).getByRole('button', { name: 'Availability' })).toBeVisible();
  for (let count = 0; count < 3; count++) await press(page, button(kite(page), 'Next'));
  await expect(words(page)).toHaveText(open);
  expect((await board(page)).done).toEqual(done);
});

test('going back, Kite shows a stop without saying it again, and “Hear again” says it', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.addInitScript(() => {
    window.started = 0;
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () { if (/kite/.test(this.currentSrc || this.src)) window.started += 1; return play.call(this); };
  });
  await openBoard(page);
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Back'));
  await expect(words(page)).toContainText('I’m Kite');
  const before = await page.evaluate(() => window.started);
  await press(page, button(kite(page), 'Next'));
  await press(page, button(kite(page), 'Back'));
  await expect(words(page)).toContainText('I’m Kite');
  expect(await page.evaluate(() => window.started)).toBe(before);
  await press(page, button(kite(page), 'Hear again'));
  await expect.poll(() => page.evaluate(() => window.started)).toBeGreaterThan(before);
});

test('a fresh game goes straight to Design with the crew’s scenarios, runs them, and later builds its own, which asks before it clears the needles', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await goTo(page, 'Design');
  await expect(phaseKey(page, 'Understand')).toHaveAccessibleName('1. Understand skipped');
  await expect(phaseKey(page, 'Requirements')).toHaveAccessibleName('2. Requirements skipped');
  await expect(note(page)).toContainText('You skipped Understand and Requirements. I’m using the crew’s scenarios, each one fault on a calm ship and what the ship shall still do, in a form a run can fail: rail A, rail B and the primary’s program, at most 16 ticks each.');
  await expect(page.locator('.board-gauge[data-gauge="criterion"] .board-panel-title')).toHaveText('The crew’s scenarios');
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toContainText('at most 5 W');
  await checkpoint(page, 'Design first');
  await runCriterion(page);
  await expect(criterionTable(page).locator('[data-within="false"]')).toHaveCount(1);

  await goTo(page, 'Requirements');
  await expect(note(page)).toContainText('You skipped Understand.');
  await expect(button(kite(page), 'Talk to the captain')).toBeVisible();
  // To the last stop of Requirements, with the watchdog's program added to what the crew would test.
  const state = await board(page);
  const played = await playedToDesign();
  state.done = played.done.filter(key => /^(talk|criterion)\//.test(key) && key !== 'criterion/try');
  state.crit = { ...played.crit, criterion: { ...played.crit.criterion, failures: [...played.crit.criterion.failures, 'watchdog-stop'] }, verdict: null, captain: null };
  await resume(page, state);
  await expect(phaseKey(page, 'Requirements')).toHaveAttribute('aria-current', 'step');
  await signOff(page);
  await expect(kite(page)).toContainText('Using your own scenarios clears the needles in Design. Your design stays.');
  await press(page, button(kite(page), 'Not yet'));
  await press(page, button(kite(page), 'On to the design'));
  await press(page, button(kite(page), 'Use them in Design'));
  await expect(phaseKey(page, 'Design')).toHaveAttribute('aria-current', 'step');
  await expect(phaseKey(page, 'Requirements')).toHaveAccessibleName('2. Requirements done');
  await expect(note(page)).toContainText('Your scenarios changed.');
  await expect(page.locator('.board-gauge[data-gauge="criterion"] .board-panel-title')).toHaveText('Your scenarios');
  await expect(criterionTable(page).getByText('not run yet')).toHaveCount(4);
});

test('signed-off scenarios can be changed, or kept as they were, and the design and its step stay', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, await playedToDesign());
  await move(page, 'Warm spare', 'Rail B computer');
  await expect.poll(() => partsOn(page, 'replica:spare', 'RailB')).toBe(true);
  await runCriterion(page);
  await goTo(page, 'Requirements');
  await press(page, button(kite(page), 'Change my scenarios'));
  await press(page, button(kite(page), 'Watchdog’s program'));
  await expect(criterionTable(page)).toContainText('Watchdog');
  await press(page, button(kite(page), 'Keep my scenarios as they were'));
  await expect(criterionTable(page)).not.toContainText('Watchdog');
  await expect(button(kite(page), 'Change my scenarios')).toBeFocused();

  await press(page, button(kite(page), 'Change my scenarios'));
  await press(page, button(kite(page), 'Watchdog’s program'));
  // Until it is signed off, Design keeps the criterion it had.
  await goTo(page, 'Design');
  await expect(criterionTable(page).locator('.board-needle')).toHaveCount(3);
  await goTo(page, 'Requirements');
  await signOff(page);
  await expect(kite(page)).toContainText('Changing your scenarios clears the needles in Design. Your design stays.');
  await checkpoint(page, 'the cost of changed scenarios');
  await press(page, button(kite(page), 'Use them in Design'));
  await expect(criterionTable(page).getByText('not run yet')).toHaveCount(4);
  await stageShown(page);
  expect(await partsOn(page, 'replica:spare', 'RailB')).toBe(true);
  await expect(said(page)).toContainText('Press Run my scenarios');
  await runCriterion(page);
  await expect(criterionTable(page).locator('.board-needle')).toHaveCount(4);
  await expect(note(page)).toBeHidden();
});

test('a reload comes back to the phase and stop on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, await playedToDesign());
  await goTo(page, 'Understand');
  for (let count = 0; count < 3; count++) await press(page, button(kite(page), 'Back'));
  const reread = await words(page).innerText();
  await page.reload();
  await stageShown(page);
  await expect(words(page)).toHaveText(reread);
  await expect(phaseKey(page, 'Understand')).toHaveAttribute('aria-current', 'step');
  await goTo(page, 'Design');
  await expect(button(kite(page), 'Run my scenarios')).toBeVisible({ timeout: 30000 });
});
