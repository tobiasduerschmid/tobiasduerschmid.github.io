// Exercise 1 of Stargazer, Dead Air: the exercise room and its steps, played
// from the bridge. Later steps start from a saved voyage, the
// `stargazer-voyage` entry the game documents on /cookies/.
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { paletteOf, contrast } = require('./print-helpers');
const { pinFourQuotes, completeDeadAir } = require('./helpers/stargazer');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const room = page => page.getByRole('dialog', { name: /Dead Air/ });
const right = choice => ({ choice, correct: true, tries: 1 });

// A voyage whose Listen step is complete: four quotes pinned, the right stimulus and quality.
function listenedVoyage() {
  const products = {
    card: { stimulus: right('any-rail'), quality: right('availability') },
    diagnose: { prediction: null, ranBroken: false, loopPart: null, blocker: null },
    design: { model: null, readiness: 'passive', readinessChosen: false, optionId: null, meetsCard: false, spareHostAnswer: null, why: null },
    decide: { tableAnswer: null, draft: null, record: null, sheetWritten: false },
    guard: { brokenLine: null, checks: [], done: false },
  };
  return {
    version: 1, products: { 'dead-air': products }, sheet: [], handbook: { arrived: ['scenario'], unread: [] }, checkIns: [],
    interviews: { 'dead-air': { version: 1, speaker: 'engineer', met: ['engineer', 'captain'],
      history: ['outage', 'air-need', 'deck', 'wiring', 'coast'], pins: ['outage', 'air-need', 'wiring', 'coast'], notes: '' } },
  };
}

// The same voyage with Diagnose and Design done for `optionId`.
function designedVoyage(optionId) {
  const voyage = listenedVoyage();
  const products = voyage.products['dead-air'];
  products.diagnose = { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') };
  Object.assign(products.design, {
    readiness: optionId === 'active-redundancy' ? 'active' : 'passive', readinessChosen: true, optionId, meetsCard: true,
    spareHostAnswer: right('RailA'), why: right('different-rails'),
  });
  voyage.handbook = { arrived: ['scenario', 'process-control', 'fault-isolation'], unread: [] };
  return voyage;
}

async function openRoom(page, voyage) {
  // Seeded once: a reload keeps what the game saved since.
  if (voyage) {
    await page.addInitScript(saved => {
      if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
    }, JSON.stringify(voyage));
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(room(page)).toBeVisible();
}

async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

async function finishDiagnose(page) {
  const step = room(page);
  await step.getByRole('group', { name: /Rail A trips again/ }).getByLabel(/^The fans coast for ten ticks/).check();
  await button(step, 'Run the rail A failure').click();
  await step.getByRole('group', { name: /which part did rail A take out/ }).getByLabel('Controller: the oxygen controllers').check();
  await step.getByRole('group', { name: 'What blocks the response measure?' })
    .getByLabel('The two controllers share rail A, so one fault stops both.').check();
}

async function completeRecord(page) {
  const step = room(page);
  await step.getByRole('group', { name: /What does yours give up/ })
    .getByLabel('A 6-tick gap after a rail fails, and a takeover that runs only in a failure').check();
  const record = step.getByRole('form', { name: 'Decision record' });
  await record.getByLabel('Both rails fail together').check();
  await record.getByLabel('Your reason, in your own words').fill('A 6-tick gap is inside the fans’ 10-tick coast, and a warm spare draws a third of the power.');
  await button(record, 'Save decision record').click();
}

test('the room shows five steps, the Now line and a disabled Continue', async ({ page }) => {
  await openRoom(page);
  const steps = room(page).getByRole('navigation', { name: 'Exercise steps' }).getByRole('button');
  await expect(steps).toHaveText([/Listen\s+open/, /Diagnose\s+locked/, /Design\s+locked/, /Decide\s+locked/, /Guard\s+locked/]);
  await expect(page.locator('#exercise-now')).toContainText('Next: ask Mara what stopped when rail A tripped');
  await expect(button(room(page), 'Continue')).toBeDisabled();
  await expect(room(page).getByRole('heading', { name: 'Listen' })).toBeFocused();
  await checkpoint(page, 'Exercise room');
});

test('a locked step says which step opens it', async ({ page }) => {
  await openRoom(page);
  await press(page, room(page).getByRole('navigation', { name: 'Exercise steps' }).getByRole('button', { name: /Diagnose/ }));
  await expect(room(page).getByRole('status').filter({ hasText: 'Diagnose opens after Listen.' })).toBeVisible();
  await expect(room(page).getByRole('heading', { name: 'Listen' })).toBeVisible();
});

test('Listen fills the card from four pins and needs the right stimulus and quality', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  await pinFourQuotes(page);

  const step = room(page);
  await expect(step.locator('.scenario-card')).toContainText('The fans coast for ten ticks after their last command.');
  const stimulus = step.getByRole('group', { name: /Stimulus: which failure/ });
  await stimulus.getByLabel('Rail A fails.').check();
  await expect(stimulus.getByRole('status')).toContainText('either rail');
  await stimulus.getByLabel('Any one power rail fails, A or B.').check();
  await step.getByRole('group', { name: /Quality:/ }).getByLabel('Availability').check();
  await expect(button(step, 'Continue')).toBeEnabled();
  await checkpoint(page, 'Listen complete');
});

test('Diagnose runs the broken design before naming the blocker', async ({ page }) => {
  await openRoom(page, listenedVoyage());
  const step = room(page);
  const blocker = step.getByRole('group', { name: 'What blocks the response measure?' });
  await expect(blocker).toBeHidden();
  await step.getByRole('group', { name: /Rail A trips again/ }).getByLabel(/^The spare takes over/).check();
  await button(step, 'Run the rail A failure').click();
  await expect(step.getByRole('status').filter({ hasText: /^Rail A fails at tick 10/ }))
    .toHaveText(/the air stops from tick 19 until rail A returns at tick 30\.$/);
  await step.getByRole('group', { name: /which part did rail A take out/ }).getByLabel('Controller: the oxygen controllers').check();
  await blocker.getByLabel('The spare starts too slowly.').check();
  await expect(blocker.getByRole('status')).toContainText('never starts');
  await blocker.getByLabel('The two controllers share rail A, so one fault stops both.').check();
  await expect(button(step, 'Handbook 1 new')).toBeVisible();
  await checkpoint(page, 'Diagnose complete');
});

test('a card arrives after Diagnose and its popover closes with Escape, returning focus', async ({ page }) => {
  await openRoom(page, listenedVoyage());
  await finishDiagnose(page);
  const answer = room(page).getByLabel('The two controllers share rail A, so one fault stops both.');
  const card = room(page).locator('.term-popover:popover-open');
  await expect(card).toContainText('Fault isolation');
  await expect(answer).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(room(page)).toBeVisible();
  await expect(answer).toBeFocused();
});

test('Decide fills costs from the table and needs a reason', async ({ page }) => {
  await openRoom(page, designedVoyage('passive-redundancy'));
  const step = room(page);
  const table = step.getByRole('table', { name: /Quality impact/ });
  await expect(table.getByRole('rowheader', { name: /Passive redundancy on two rails/ })).toContainText('Your design');
  await expect(table.getByRole('rowheader', { name: /as found/ })).toContainText('Fails the card');
  await step.getByRole('group', { name: /What does yours give up/ })
    .getByLabel('A 6-tick gap after a rail fails, and a takeover that runs only in a failure').check();
  const record = step.getByRole('form', { name: 'Decision record' });
  await expect(record).toContainText('Air gap after a rail fails: 6 ticks (measured), against None with Active redundancy on two rails');
  await record.getByLabel('Both rails fail together').check();
  await button(record, 'Save decision record').click();
  await expect(record.getByRole('alert')).toHaveText('Write your reason in your own words.');
  await checkpoint(page, 'Decision record with a problem');
  await completeRecord(page);
  await expect(button(step, 'Continue')).toBeEnabled();
  await button(step, 'Quality sheet').click();
  const sheet = page.getByRole('dialog', { name: 'Ship’s quality sheet' });
  await expect(sheet.getByRole('row', { name: /Air gap after a rail fails/ }).getByRole('cell'))
    .toHaveText(['Availability', 'Air gap after a rail fails', '6 ticks', 'measured', 'Dead Air', 'Passive redundancy on two rails']);
});

test('the handbook shows the student’s own numbers and links to the SE Book', async ({ page }) => {
  await openRoom(page, designedVoyage('passive-redundancy'));
  await completeRecord(page);
  await button(room(page), /^Handbook/).click();
  const handbook = page.getByRole('dialog', { name: 'Handbook' });
  await expect(handbook.getByRole('heading', { name: 'Exercise 1: Dead Air' })).toBeFocused();
  await handbook.getByRole('button', { name: /^Trade-off/ }).click();
  await expect(handbook).toContainText('Your decision record for Dead Air');
  await button(handbook, 'All cards for Dead Air').click();
  await handbook.getByRole('button', { name: /^Fault isolation/ }).click();
  await expect(handbook).toContainText('Dead Air: Air gap after a rail fails: 6 ticks');
  await expect(handbook.getByRole('link', { name: /Read in the SE Book/ }))
    .toHaveAttribute('href', /\/SEBook\/architectural_tactics\.html#redundancy$/);
  await checkpoint(page, 'Handbook card');
});

test('the variation puts the primary on rail B', async ({ page }) => {
  await openRoom(page, designedVoyage('passive-redundancy'));
  await button(room(page), /^Handbook/).click();
  await button(page.getByRole('dialog', { name: 'Handbook' }), 'Try a variation').click();
  const drill = page.getByRole('dialog', { name: /Trip the breakers/ });
  await expect(drill).toContainText('The primary oxygen controller runs on rail B.');
  await button(drill, 'Trip rail B').click();
  await expect(drill.getByRole('status')).toContainText('Rail B took both copies down.');
});

test('the quality sheet prints in the light palette', async ({ page }) => {
  await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: 'http://127.0.0.1' }]);
  await openRoom(page, designedVoyage('passive-redundancy'));
  await completeRecord(page);
  await button(room(page), 'Quality sheet').click();
  await page.emulateMedia({ media: 'print' });
  const value = page.getByRole('dialog', { name: 'Ship’s quality sheet' }).getByRole('cell', { name: '6 ticks' });
  await expect(value).toBeVisible();
  const { text, background } = await paletteOf(value);
  expect(background, 'the sheet prints on white').toEqual([255, 255, 255]);
  expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  await expect(page.locator('#exercise-room')).toBeHidden();
});

test('after Dead Air, The Signal opens in its present form', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await completeDeadAir(page);
  await expect(page.locator('#mission-number')).toHaveText('Mission 02 / 04');
  await button(page, 'Interview crew').click();
  await expect(page.frameLocator('iframe[title="Crew interviews"]').getByRole('button', { name: 'Walk me through the last beacon pulse.' })).toBeVisible();
});

test('a finished Dead Air reopens the bridge at mission 2 after a reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await completeDeadAir(page, { readiness: 'active' });
  await page.reload();
  await button(page, 'Skip intro').click();
  await expect(page.locator('#mission-number')).toHaveText('Mission 02 / 04');
  await button(page, 'Ship log').click();
  const log = page.getByRole('dialog', { name: 'Ship log' });
  await expect(log.getByRole('table', { name: 'What each decision did to each quality' }).getByRole('row', { name: /Air gap/ }))
    .toContainText('Active redundancy on two rails');
});

// ---------------------------------------------------------------- Resuming, keyboard, themes and motion

const spareOnB = 'Rail A fails at tick 10. The spare on rail B takes over at tick 16, 6 ticks later. The air never stops.';
const instrumentSentence = page => page.locator('#exercise-instrument').getByRole('status').filter({ hasText: /fails at tick/ });

function diagnosedVoyage() {
  const voyage = listenedVoyage();
  voyage.products['dead-air'].diagnose = { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') };
  return voyage;
}

/** Presses Tab until `control` has focus, as a keyboard user moves through the page. */
async function tabTo(page, control, limit = 250) {
  for (let step = 0; step < limit; step++) {
    if (await control.evaluate(element => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control');
}

/** Tabs into a radio group and moves the selection with the arrow keys until `choice` is checked. */
async function chooseByKeyboard(page, group, choice) {
  await tabTo(page, group.getByRole('radio').first());
  for (let step = 0; step < 8 && !(await choice.isChecked()); step++) await page.keyboard.press('ArrowDown');
  await expect(choice).toBeChecked();
}

test('reload resumes Design with the moved spare', async ({ page }) => {
  await openRoom(page, diagnosedVoyage());
  await expect(room(page).getByRole('heading', { name: 'Design' })).toBeFocused();
  const toggle = button(room(page), 'Use simple controls');
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
  await button(room(page).getByRole('group', { name: 'Simple controls' }), 'Different rails, warm spare').click();
  await expect(instrumentSentence(page)).toHaveText(spareOnB);
  await page.reload();
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(room(page).getByRole('heading', { name: 'Design' })).toBeFocused();
  await expect(instrumentSentence(page)).toHaveText(spareOnB);
});

test('the whole of Dead Air by keyboard', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await tabTo(page, button(page, 'Continue'));
  await page.keyboard.press('Enter');
  const step = room(page);
  await tabTo(page, button(step, 'Crew interviews'));
  await page.keyboard.press('Enter');
  await pinFourQuotes(page);
  await chooseByKeyboard(page, step.getByRole('group', { name: /Stimulus:/ }), step.getByLabel('Any one power rail fails, A or B.'));
  await chooseByKeyboard(page, step.getByRole('group', { name: /Quality:/ }), step.getByLabel('Availability'));
  await checkpoint(page, 'Keyboard: Listen');
  await tabTo(page, button(step, 'Continue'));
  await page.keyboard.press('Enter');

  await chooseByKeyboard(page, step.getByRole('group', { name: /Rail A trips again/ }), step.getByLabel(/^The fans coast for ten ticks/));
  await tabTo(page, button(step, 'Run the rail A failure'));
  await page.keyboard.press('Enter');
  await chooseByKeyboard(page, step.getByRole('group', { name: /which part did rail A take out/ }), step.getByLabel('Controller: the oxygen controllers'));
  await chooseByKeyboard(page, step.getByRole('group', { name: 'What blocks the response measure?' }),
    step.getByLabel('The two controllers share rail A, so one fault stops both.'));
  await checkpoint(page, 'Keyboard: Diagnose');
  await page.keyboard.press('Escape');
  await tabTo(page, button(step, 'Continue'));
  await page.keyboard.press('Enter');

  const toggle = button(step, 'Use simple controls');
  if (await toggle.getAttribute('aria-pressed') !== 'true') {
    await tabTo(page, toggle);
    await page.keyboard.press('Space');
  }
  const coach = step.getByRole('complementary', { name: 'Coach' });
  await chooseByKeyboard(page, coach.getByRole('group', { name: /Which host runs the spare/ }), coach.getByRole('radio', { name: 'RailA', exact: true }));
  await tabTo(page, button(step, 'Different rails, warm spare'));
  await page.keyboard.press('Enter');
  await chooseByKeyboard(page, coach.getByRole('group', { name: /Why does your design survive/ }), coach.getByRole('radio', { name: /draw power from different rails/ }));
  await checkpoint(page, 'Keyboard: Design');
  await tabTo(page, button(step, 'Continue'));
  await page.keyboard.press('Enter');

  await chooseByKeyboard(page, step.getByRole('group', { name: /What does yours give up/ }), step.getByLabel(/^A 6-tick gap/));
  const record = step.getByRole('form', { name: 'Decision record' });
  await tabTo(page, record.getByLabel('Both rails fail together'));
  await page.keyboard.press('Space');
  await tabTo(page, record.getByLabel('Your reason, in your own words'));
  await page.keyboard.type('One rail failure can no longer stop both controllers.');
  await tabTo(page, button(record, 'Save decision record'));
  await page.keyboard.press('Enter');
  await checkpoint(page, 'Keyboard: Decide');
  await tabTo(page, button(step, 'Continue'));
  await page.keyboard.press('Enter');

  await chooseByKeyboard(page, step.getByRole('group', { name: /Which line of your decision record/ }), step.getByRole('radio', { name: /^Decision:/ }));
  await tabTo(page, button(step, 'Cut each rail in turn'));
  await page.keyboard.press('Enter');
  await tabTo(page, button(step, 'Ask Kite to repair'));
  await page.keyboard.press('Enter');
  await expect(step.getByText(/back on rail B/)).toBeVisible();
  await checkpoint(page, 'Keyboard: Guard');
  await tabTo(page, button(step, 'Continue'));
  await page.keyboard.press('Enter');
  await tabTo(page, button(page, 'Enter bridge'));
  await page.keyboard.press('Enter');
  await expect(page.locator('#mission-number')).toHaveText('Mission 02 / 04');
});

for (const theme of ['light', 'dark']) {
  test(`room and handbook in the ${theme} site theme`, async ({ page, context, baseURL }) => {
    if (theme === 'dark') await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
    await openRoom(page, designedVoyage('passive-redundancy'));
    for (const text of [page.locator('#exercise-now'), room(page).getByRole('heading', { name: 'Decide' })]) {
      const { text: ink, background } = await paletteOf(text);
      expect(contrast(ink, background), 'room text is readable').toBeGreaterThanOrEqual(4.5);
    }
    await checkpoint(page, `Exercise room, ${theme} site theme`);
    await button(room(page), 'Handbook').click();
    const handbook = page.getByRole('dialog', { name: 'Handbook' });
    await handbook.getByRole('button', { name: /^Fault isolation/ }).click();
    const { text: ink, background } = await paletteOf(handbook.getByText('Also called: Failure domain'));
    expect(contrast(ink, background), 'handbook text is readable').toBeGreaterThanOrEqual(4.5);
    await checkpoint(page, `Handbook, ${theme} site theme`);
  });
}

test('the instrument never animates under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openRoom(page, diagnosedVoyage());
  await expect(instrumentSentence(page)).toBeVisible();
  await button(room(page), 'Cut rail B').click();
  await expect(instrumentSentence(page)).toHaveText(/^Rail B fails at tick 10/);
  expect(await page.locator('#exercise-instrument').evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
});

// ---------------------------------------------------------------- First interview, sound and an unfinished step

test('after an answer the first interview offers the next open question', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await button(crew, 'What went dark during the jump?').click();
  // The guided first interview names its question group after the crew member: Ask Mara.
  const turns = crew.getByRole('group', { name: /^(Ask |Your next turn)/ }).getByRole('button');
  await expect(turns.filter({ hasNotText: 'Asked' }).first(), 'an unasked question is offered').toBeVisible();
  await expect(button(crew, 'Pin quote to notebook')).toBeVisible();
});

async function trackPlayers(page) {
  await page.addInitScript(() => {
    window.players = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!window.players.includes(this)) window.players.push(this);
      return play.call(this);
    };
  });
}
const playing = (page, pattern) => page.evaluate(source => window.players
  .some(player => new RegExp(source).test(player.src) && !player.paused), pattern.source);

test('choosing a question plays its answer at once after the intro was skipped', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await expect(crew.getByRole('checkbox', { name: 'Read dialogue aloud' })).toBeChecked();
  await button(crew, 'What went dark during the jump?').click();
  const audio = crew.locator('audio[data-stage-audio]');
  await expect(audio).toHaveAttribute('src', /outage\.mp3/);
  await expect(audio).toHaveJSProperty('paused', false);
});

test('a student who chose to read silently hears no crew voice in the interview', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Read silently').click();
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await expect(crew.getByRole('checkbox', { name: 'Read dialogue aloud' })).not.toBeChecked();
});

test('the crew interview has the background music after the intro was skipped', async ({ page }) => {
  await trackPlayers(page);
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await expect(button(crew, 'Music')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => playing(page, /\/music\//), { message: 'the score plays under the interview' }).toBe(true);
  await button(crew, 'Music').click();
  await expect.poll(() => playing(page, /\/music\//), { message: 'the Music switch still stops it' }).toBe(false);
});

test('Continue on an unfinished step says what is missing and where', async ({ page }) => {
  const voyage = listenedVoyage();
  voyage.interviews['dead-air'].pins = [];
  voyage.products['dead-air'].card = { stimulus: null, quality: null };
  await openRoom(page, voyage);
  const next = button(room(page), 'Continue');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await press(page, next);
  await expect(room(page).getByRole('status').filter({ hasText: /^Listen is not finished/ }))
    .toHaveText('Listen is not finished. The card needs a crew quote: ask Mara what stopped when rail A tripped.');
  await expect(room(page).locator('.scenario-card').getByText(/^To fill this part, ask Mara what stopped/)).toBeFocused();
  await expect(room(page).getByRole('group', { name: /Stimulus:/ })).toBeHidden();
});

// ---------------------------------------------------------------- Wording and wayfinding around the room

test('the interview opened from Dead Air says it returns there', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const back = page.frameLocator('iframe[title="Crew interviews"]').getByRole('link', { name: /Back to Dead Air/ });
  await back.click();
  await expect(room(page).getByRole('heading', { name: 'Listen' })).toBeVisible();
});

test('How to play describes the five steps during Dead Air', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'How to play').click();
  const guide = page.getByRole('dialog', { name: 'How to play' });
  await expect(guide.locator('ol.steps:visible strong')).toHaveText(['Listen.', 'Diagnose.', 'Design.', 'Decide.', 'Guard.']);
  await expect(guide.getByText('Record decision.', { exact: true })).toBeHidden();
});

test('an empty card part says how to fill it, and warns only after the first quote', async ({ page }) => {
  await openRoom(page);
  const card = room(page).locator('.scenario-card');
  await expect(card.getByText('To fill this part, ask Mara what stopped when rail A tripped.')).toBeVisible();
  await expect(card).not.toContainText('Without');
});

test('one quote fills the card and says which parts no quote backs yet', async ({ page }) => {
  const voyage = listenedVoyage();
  voyage.interviews['dead-air'].pins = ['outage'];
  voyage.products['dead-air'].card = { stimulus: null, quality: null };
  await openRoom(page, voyage);
  const card = room(page).locator('.scenario-card');
  await expect(card).toContainText('The cabin air control loop: the oxygen controllers and the fans they command');
  await expect(card).toContainText('No crew quote backs this part yet. To find one, ask the captain what he saw on the cabin deck, then ask Mara what the two controllers share.');
  await expect(card).not.toContainText('Without an artifact');
  await expect(room(page).getByRole('group', { name: /Stimulus:/ })).toBeVisible();
});

test('one pinned quote opens the scenario card from the crew interviews', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await button(crew, 'What went dark during the jump?').click();
  await expect(button(crew, 'Build the scenario card')).toBeHidden();
  await button(crew, 'Pin quote to notebook').click();
  await button(crew, 'Build the scenario card').click();
  await expect(room(page).getByRole('group', { name: /Stimulus:/ })).toBeVisible();
});

test('the bridge shows the Now line in sentence case', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await expect(page.locator('#next-step')).toHaveCSS('text-transform', 'none');
});

test('an answer with no quote names the question that fills a card part', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await button(crew, 'All questions').click();
  await button(crew, 'How did you test the spare yesterday?').click();
  await expect(crew.locator('[data-crew-guidance]')).toContainText('That reply gives you context. To find a quote, ask Mara');
  await expect(crew.locator('[data-crew-guidance]')).toContainText('“What went dark during the jump?”');
});

test('after the first pin the guide shows the lead and the speaker’s own next question', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await button(crew, 'What went dark during the jump?').click();
  await button(crew, 'Pin quote to notebook').click();
  await expect(button(crew, /^Follow lead with /)).toBeVisible();
  await expect(button(crew, 'How long do the fans keep the air moving without a command?')).toBeVisible();
});

test('the guide says when it hands over to the full roster', async ({ page }) => {
  await openRoom(page);
  await button(room(page), 'Crew interviews').click();
  const crew = page.frameLocator('iframe[title="Crew interviews"]');
  await button(crew, 'What went dark during the jump?').click();
  await button(crew, 'Pin quote to notebook').click();
  await button(crew, /^Follow lead with /).click();
  await page.keyboard.press('Enter');
  await button(crew, 'Pin quote to notebook').click();
  await expect(crew.getByText('You have the quotes the guide led you to. Every question is now open.')).toBeVisible();
});

test('the Quality row warns only once its question can be answered', async ({ page }) => {
  const voyage = listenedVoyage();
  voyage.products['dead-air'].card = { stimulus: null, quality: null };
  await openRoom(page, voyage);
  const card = room(page).locator('.scenario-card');
  await expect(card).not.toContainText('Until the quality is named');
  await room(page).getByRole('group', { name: /Stimulus:/ }).getByLabel('Any one power rail fails, A or B.').check();
  await expect(card).toContainText('Until the quality is named');
});

test('the Design coach says where rail B is until the student acts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const voyage = listenedVoyage();
  voyage.products['dead-air'].diagnose = { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') };
  await openRoom(page, voyage);
  const note = room(page).getByText('Rail B is below rail A: scroll the diagram down.');
  await expect(note).toBeVisible();
  await button(room(page), 'Use simple controls').click();
  await expect(note).toBeHidden();
});

// ---------------------------------------------------------------- One clear next action in Diagnose, Decide and Guard

test('a wrong prediction is told plainly that the air does not keep moving', async ({ page }) => {
  await openRoom(page, listenedVoyage());
  const prediction = room(page).getByRole('group', { name: /Rail A trips again/ });
  await prediction.getByLabel(/^The spare takes over/).check();
  await button(room(page), 'Run the rail A failure').click();
  await expect(prediction.getByRole('status')).toHaveText(/^The air does not keep moving\./);
});

test('after the run Diagnose offers a rerun, not a second primary action, and no power reading', async ({ page }) => {
  await openRoom(page, listenedVoyage());
  await room(page).getByRole('group', { name: /Rail A trips again/ }).getByLabel(/^The fans coast/).check();
  await button(room(page), 'Run the rail A failure').click();
  const again = button(room(page), 'Run it again');
  await expect(again).toBeVisible();
  await expect(again).not.toHaveClass(/\baction\b/);
  await expect(room(page).getByText('Power for life support')).toBeHidden();
});

test('Decide has one primary button at a time and moves on only on Continue', async ({ page }) => {
  await openRoom(page, designedVoyage('passive-redundancy'));
  const save = button(room(page), 'Save decision record');
  const next = button(room(page), 'Continue');
  await room(page).getByRole('group', { name: /What does yours give up/ }).getByLabel(/^A 6-tick gap/).check();
  await expect(save).toHaveClass(/\baction\b/);
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await completeRecord(page);
  await expect(save).not.toHaveClass(/\baction\b/);
  await expect(next).toHaveAttribute('aria-disabled', 'false');
  await expect(page.locator('#exercise-now')).toContainText('Decide is done. Continue to Guard.');
  await next.click();
  await expect(page.locator('#exercise-now')).toContainText('Next: read Kite’s patch');
});

test('Kite’s question about the check sits directly above the checks', async ({ page }) => {
  const voyage = designedVoyage('passive-redundancy');
  await openRoom(page, voyage);
  await completeRecord(page);
  await button(room(page), 'Continue').click();
  const step = room(page);
  await expect(step.locator('.kite-channel').first()).not.toContainText('Which check');
  await step.getByRole('radio', { name: /^Decision:/ }).check();
  const checks = step.getByRole('group', { name: 'Which check should I run before we go live?' });
  await expect(checks.getByRole('button', { name: 'Cut each rail in turn' })).toBeVisible();
});

test('the Design coach tells the student to ignore the Studio’s own step guide', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const voyage = listenedVoyage();
  voyage.products['dead-air'].diagnose = { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') };
  await openRoom(page, voyage);
  await expect(room(page).getByRole('complementary', { name: 'Coach' })).toContainText('is not part of this exercise. You can ignore it.');
});
