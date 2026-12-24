// Exercise 1 of Stargazer, Dead Air, played as five places on the ship (docs/superpowers/plans/
// 2026-12-21-stargazer-adventure-exercise-1.md, W1 to W5): the bridge, engineering, the software bay, the bridge again
// and the drill. Later places start from a saved voyage, the `stargazer-voyage` entry the game documents on /cookies/.
// It replaces stargazer-exercise-1.spec.js, which played the step views Dead Air no longer has.
const { test, expect } = require('@playwright/test');
// Parked (design section 25): Dead Air plays on one board now, not as five places. The tests marked test.skip in this
// file play the places, their software bay or their guide (dead-air-places.mjs), which stay in the repository unused;
// tests/stargazer-board.spec.js plays the board.
const { a11yCheckpoint } = require('./a11y-helpers');
const { paletteOf, contrast } = require('./print-helpers');
const {
  press, choose, openThing, openedPanel, crewTalk, setAlarm, tellPlan, setRack, playBridge, playEngineering, playSoftwareBay,
  playBridgeAgain, playDrill, exerciseRoom, finishedDeadAirVoyage, seedVoyage,
} = require('./helpers/stargazer');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const things = page => exerciseRoom(page).getByRole('navigation', { name: 'Things here' }).getByRole('button');
const thingsHere = page => exerciseRoom(page).getByRole('navigation', { name: 'Things here' });
const kite = page => exerciseRoom(page).getByRole('region', { name: 'Kite · Your guide' });
const panelStatus = page => openedPanel(page).locator('.ship-panel-status');
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

const PLACES = ['bridge', 'engineering', 'software-bay', 'bridge-again', 'drill'];
const HEADINGS = { bridge: 'Bridge', engineering: 'Engineering', 'software-bay': 'Software bay', 'bridge-again': 'Bridge again', drill: 'The drill' };

/**
 * A saved voyage that opens Dead Air at `placeId`: every place before it done as a student who answers right, nothing
 * after it. Kite's guide is at `guide` ('full' by default), his overview already seen.
 */
async function voyageAt(placeId, { guide = 'full' } = {}) {
  const voyage = await finishedDeadAirVoyage();
  const products = voyage.products['dead-air'];
  const { emptyProducts } = await import('../js/voidbound/voyage-save.mjs');
  const empty = emptyProducts();
  const cleared = { bridge: ['card', 'diagnose', 'design', 'decide', 'guard'], engineering: ['diagnose', 'design', 'decide', 'guard'],
    'software-bay': ['design', 'decide', 'guard'], 'bridge-again': ['decide', 'guard'], drill: ['guard'] }[placeId];
  for (const key of cleared) products[key] = empty[key];
  if (placeId === 'bridge') voyage.interviews['dead-air'] = { version: 1, speaker: null, met: [], history: [], pins: [], notes: '' };
  else voyage.interviews['dead-air'] = { version: 1, speaker: 'engineer', met: ['engineer', 'captain'], history: ['air-need', 'outage', 'coast'], pins: ['air-need', 'outage', 'coast'], notes: '' };
  Object.assign(voyage, { sheet: placeId === 'drill' ? voyage.sheet : [], checkIns: [], finished: [] });
  voyage.guide = { ...voyage.guide, setting: { 'dead-air': guide }, seen: ['overview', 'instrument-reading', 'studio-frame', 'studio-hosts'] };
  return voyage;
}

async function openDeadAir(page, voyage) {
  if (voyage) await seedVoyage(page, voyage);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(exerciseRoom(page)).toBeVisible();
}

const openAt = async (page, placeId, options) => {
  await openDeadAir(page, await voyageAt(placeId, options));
  await expect(exerciseRoom(page).getByRole('heading', { name: HEADINGS[placeId], exact: true })).toBeFocused();
};

/** Starts the game again in the same page with the voyage saved at `placeId`, as a student who reloads would. */
async function restartAt(page, placeId, options) {
  if (!page.url().includes('/games/stargazer/')) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/games/stargazer/');
  }
  await page.evaluate(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(await voyageAt(placeId, options)));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(exerciseRoom(page).getByRole('heading', { name: HEADINGS[placeId], exact: true })).toBeFocused();
}

/** Whether the place scrolls sideways: the room's scroll area and the page. */
const scrollsSideways = page => page.evaluate(() => {
  const body = document.querySelector('#exercise-room .exercise-body');
  return body.scrollWidth > body.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1;
});

/** What is under the middle of the backdrop: a control would be something found only by pointing at a picture. */
const backdropHit = page => page.evaluate(() => {
  const place = document.querySelector('.place');
  place.scrollIntoView({ block: 'start' });
  const box = place.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 3);
  return { inside: place.contains(hit), control: Boolean(hit?.closest('button, a, input, select, textarea, [tabindex]')) };
});

// ---------------------------------------------------------------- Arriving

test.skip('arriving on the bridge shows the things and the objective', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openDeadAir(page);
  const room = exerciseRoom(page);
  await expect(room.getByRole('navigation', { name: 'Exercise steps' }).getByRole('button'))
    .toHaveText([/^Bridge/, /^Engineering/, /^Software bay/, /^Bridge again/, /^The drill/]);
  await expect(room.getByRole('heading', { name: 'Bridge', exact: true })).toBeFocused();
  await expect(room.locator('.place-objective')).toHaveText('Objective: Set the life-support alarm so a test can tell when the air is in danger.');
  await expect(things(page)).toHaveText(['Captain Minho Ko', 'Intercom: Mara Chawla', 'Life-support panel', 'Notebook']);
  // One "Where are we?", beside the objective; the room's Now line and Continue give way to the place.
  await expect(room.getByText('Where are we?', { exact: true })).toHaveCount(1);
  await expect(button(room, 'Continue')).toBeHidden();
  await expect(room.locator('#exercise-now')).toBeHidden();
  await expect(button(room, 'Go to engineering')).toBeVisible();
});

// ---------------------------------------------------------------- The whole exercise by keyboard

test.skip('a keyboard walk through all five places making every decision, at 375 px wide', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 375, height: 812 });
  await openDeadAir(page);
  const room = exerciseRoom(page);
  const arrived = async placeId => {
    await expect(room.getByRole('heading', { name: HEADINGS[placeId], exact: true })).toBeFocused();
    expect(await scrollsSideways(page), placeId + ' scrolls sideways').toBe(false);
    expect(await backdropHit(page), placeId + ': the backdrop holds no control').toEqual({ inside: true, control: false });
  };
  await arrived('bridge');
  // Leaving early says what is missing, and points at it.
  await press(page, button(room, 'Go to engineering'));
  await expect(room.locator('.place-leave-note')).toHaveText('Not yet. The alarm needs the crew’s numbers. Ask Mara first.');
  await playBridge(page);
  await arrived('engineering');
  await playEngineering(page);
  await arrived('software-bay');
  await playSoftwareBay(page);
  await arrived('bridge-again');
  await playBridgeAgain(page, { cost: 'An 8-tick wait for a fan command after a rail fails.' });
  await arrived('drill');
  await playDrill(page);
  await press(page, button(room, 'Dead Air is done. Continue to the bridge.'));
  await expect(room).toBeHidden();
  const voyage = await saved(page);
  expect(voyage.finished).toContain('dead-air');
  const products = voyage.products['dead-air'];
  expect(products.design.plans).toEqual([{ rail: 'RailB', reason: 'no-shared-rail' }]);
  expect(products.design.optionId).toBe('passive-redundancy');
  expect(products.decide.record.cost).toBe('An 8-tick wait for a fan command after a rail fails.');
  // The review cites the crew's words the student heard, as the notebook's clues do.
  const review = products.design.model.review.requirements.find(item => item.id === 'dead-air-brief');
  expect(review.markdown).toContain('Mara Chawla — The fans coast for ten ticks after their last command.');
  // The ship log has the exercise with its plan.
  await press(page, button(page, 'Enter bridge'));
  await press(page, page.getByRole('button', { name: 'Ship log' }));
  await expect(page.getByRole('dialog', { name: /Ship log/ })).toContainText('The second controller runs on rail B');
});

// ---------------------------------------------------------------- Talking with the crew face to face

const dock = page => exerciseRoom(page).locator('.place-talk-dock');
const caption = page => crewTalk(page).locator('[data-stage-caption]');

test.skip('pressing Mara on the bridge turns to her face; her answer starts by itself and its clue reaches the notebook', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  // Motion is allowed here, so a line plays as soon as it is chosen.
  await seedVoyage(page, await voyageAt('bridge'));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await openThing(page, 'Intercom: Mara Chawla');
  const talk = crewTalk(page);
  // Her face, small, with her name under it, at the foot of the bridge's picture; no "Play voice" anywhere.
  await expect(talk.locator('[data-interview-stage]')).toHaveAttribute('data-person', 'engineer');
  await expect(talk.locator('.crew-speaker')).toContainText('Mara Chawla');
  const face = await talk.locator('.interview-stage__scene').boundingBox();
  expect(face.width).toBeGreaterThanOrEqual(150);
  expect(face.width).toBeLessThanOrEqual(230);
  await expect(exerciseRoom(page).getByRole('button', { name: 'Play voice' })).toHaveCount(0);
  await expect(talk.getByRole('button', { name: 'Play voice' })).toHaveCount(0);
  // Her opening line is there at once, and only this beat's first question is offered.
  await expect(caption(page)).toHaveText(/^The spare came on during yesterday’s drill/);
  await expect(talk.locator('[data-choices] button')).toHaveText(['What went dark during the jump?']);
  // The question's answer is shown without a further press; the next question follows.
  await press(page, button(talk, 'What went dark during the jump?'));
  await expect(caption(page)).toHaveText('The air stopped moving during the jump. Rail A had tripped. Rail B stayed live the whole time.');
  await expect(button(talk, 'How long do the fans keep the air moving without a command?')).toBeFocused();
  await press(page, button(talk, 'How long do the fans keep the air moving without a command?'));
  await expect(caption(page)).toHaveText(/^The fans coast for ten ticks after their last command/);
  await expect(talk.locator('[data-choices] button')).toHaveCount(0);
  // The things of the place stay where they were: the notebook is one press away, with her clue pinned in it.
  await openThing(page, 'Notebook');
  const notebook = page.getByRole('dialog', { name: 'Notebook' });
  await press(page, button(notebook, 'Clues'));
  await expect(notebook).toContainText('The fans coast for ten ticks after their last command.');
  await page.keyboard.press('Escape');
  await expect(dock(page)).toBeVisible();
  expect((await saved(page)).interviews['dead-air'].pins).toEqual(expect.arrayContaining(['outage', 'coast']));
});

test.skip('a recorded reply plays as soon as its question is chosen', async ({ page }) => {
  await seedVoyage(page, await voyageAt('bridge'));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await openThing(page, 'Captain Minho Ko');
  const talk = crewTalk(page);
  await press(page, button(talk, 'If one rail fails again, what must still work?'));
  const audio = talk.locator('[data-stage-audio]');
  await expect.poll(() => audio.evaluate(player => player.currentTime > 0 || !player.paused)).toBe(true);
  await expect(talk.getByRole('button', { name: 'Play voice' })).toHaveCount(0);
});

test.skip('by keyboard: Kite rings the talk, Escape and the way back return to the person, at 375 px with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openAt(page, 'bridge');
  await openThing(page, 'Intercom: Mara Chawla');
  const talk = crewTalk(page);
  await expect(button(talk, 'What went dark during the jump?')).toBeFocused();
  // Kite's guide finds the talk by the person's id while it is open.
  await expect(dock(page)).toHaveAttribute('data-thing-panel', 'mara');
  expect(await scrollsSideways(page)).toBe(false);
  // On a phone the face sits small above the caption.
  const face = await talk.locator('.interview-stage__scene').boundingBox();
  const strip = await talk.locator('.interview-stage__speech').boundingBox();
  expect(face.width).toBeLessThanOrEqual(120);
  expect(face.y + face.height).toBeLessThanOrEqual(strip.y + 1);
  await page.keyboard.press('Escape');
  await expect(dock(page)).toBeHidden();
  await expect(button(thingsHere(page), 'Intercom: Mara Chawla')).toBeFocused();
  await expect(button(thingsHere(page), 'Intercom: Mara Chawla')).toHaveAttribute('aria-expanded', 'false');
  await openThing(page, 'Captain Minho Ko');
  await press(page, crewTalk(page).getByRole('link', { name: 'Back to the bridge' }));
  await expect(dock(page)).toBeHidden();
  await expect(button(thingsHere(page), 'Captain Minho Ko')).toBeFocused();
});

test.skip('the captain’s five questions, answered face to face, fill the decision record', async ({ page }) => {
  await openAt(page, 'bridge-again');
  await playBridgeAgain(page, { cost: 'An 8-tick wait for a fan command after a rail fails.' });
  const products = (await saved(page)).products['dead-air'];
  expect(products.decide.record).toMatchObject({ cost: 'An 8-tick wait for a fan command after a rail fails.', revisitIf: ['both-rails'] });
  expect(products.decide.sheetWritten).toBe(true);
});

// ---------------------------------------------------------------- Settings the student makes

test.skip('wrong alarm settings are refused on the panel, each with its reason', async ({ page }) => {
  await openAt(page, 'bridge');
  // Until the crew is heard, the panel says who knows.
  await openThing(page, 'Life-support panel');
  await expect(openedPanel(page)).toContainText('The captain knows what the crew must live through.');
  await expect(openedPanel(page)).toContainText('Mara knows how long the fans coast.');
  await openThing(page, 'Captain Minho Ko');
  await press(page, button(crewTalk(page), 'If one rail fails again, what must still work?'));
  await openThing(page, 'Intercom: Mara Chawla');
  await press(page, button(crewTalk(page), 'What went dark during the jump?'));
  await press(page, button(crewTalk(page), 'How long do the fans keep the air moving without a command?'));
  await openThing(page, 'Life-support panel');
  const cases = [
    [{ test: 'Either rail fails', count: 'No count: ring when the air stops', ticks: 10 }, /names nothing to count and no limit/],
    [{ count: 'Since a rail failed' }, /Counted from the failure, the air could stop before the alarm rings/],
    [{ count: 'Since the fans’ last command', ticks: 9 }, /^Too early\. At 9 ticks the fans still turn/],
    [{ ticks: 11 }, /^Refused\. The fans coast 10 ticks\. At 11, the air would stand still for 1 tick/],
    [{ test: 'Rail A fails', ticks: 10 }, /Rail B can fail too/],
    [{ test: 'A controller’s program stops, as in yesterday’s drill' }, /That was yesterday’s drill, and it passed/],
  ];
  for (const [setting, reason] of cases) {
    await setAlarm(page, setting);
    await expect(panelStatus(page)).toHaveText(reason);
    await expect(panelStatus(page)).toHaveAttribute('data-tone', 'refused');
  }
  // Every refusal leaves the bridge open.
  await expect(button(exerciseRoom(page), 'Go to engineering')).toHaveAttribute('aria-disabled', 'true');
  await setAlarm(page, { test: 'Either rail fails' });
  await expect(panelStatus(page)).toHaveText('Armed: either rail, 10 ticks after the fans’ last command.');
  const card = (await saved(page)).products['dead-air'].card;
  expect(card.stimulus).toMatchObject({ choice: 'any-rail', correct: true });
  expect(card.measure).toMatchObject({ choice: 'from-last-command', correct: true });
});

test.skip('a lost bet: the pull settles it with what the ship did', async ({ page }) => {
  await openAt(page, 'engineering');
  await openThing(page, 'Mara Chawla');
  await choose(page, crewTalk(page).getByRole('radio', { name: 'You’re right: the spare takes over', exact: true }));
  // Before the pull nothing says what both controllers share (D2).
  await openThing(page, 'Breaker panel');
  await expect(openedPanel(page)).not.toContainText(/both controllers|share/i);
  await expect(openedPanel(page).locator('.breaker-lamp')).toHaveText([/Primary controller\s*on/, /Spare controller\s*on/, /Air sensor\s*on/, /Fans\s*on/]);
  await press(page, button(openedPanel(page), 'Pull rail A'));
  await expect(openedPanel(page).locator('.breaker-lamp')).toHaveText([/Primary controller\s*off/, /Spare controller\s*off/, /Air sensor\s*on/, /Fans\s*on/]);
  await expect(openedPanel(page).locator('.breaker-bet')).toHaveText(/^The air does not keep moving: the instrument shows that no controller has power after the cut\./);
  await expect(openedPanel(page)).toContainText('Rail A fails at tick 10. No controller has power.');
  // The loop schematic appears in its place among the things.
  await expect(things(page)).toHaveText(['Mara Chawla', 'Breaker panel', 'Loop schematic', 'Notebook']);
});

test.skip('a wrong plan is revised: the first plan stays on record', async ({ page }) => {
  await openAt(page, 'software-bay');
  await tellPlan(page, { rail: 'rail A', reason: 'that computer has more free capacity' });
  await openThing(page, 'Controller rack');
  await choose(page, openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: 'Rail A', exact: true }));
  await expect(openedPanel(page).locator('.place-instrument')).toContainText('No controller has power');
  await expect(kite(page)).toContainText('Your plan keeps both on one rail.');
  // A revised plan, told to Kite again: the right rail, for another reason.
  await tellPlan(page, { reason: 'a spare there would take over faster' });
  await openThing(page, 'Controller rack');
  await setRack(page);
  const design = (await saved(page)).products['dead-air'].design;
  expect(design.plans).toEqual([{ rail: 'RailA', reason: 'more-capacity' }, { rail: 'RailB', reason: 'faster-takeover' }]);
  // A plan with another reason meets Kite's why question.
  await expect(things(page)).toContainText(['Kite: one more question']);
  await openThing(page, 'Kite: one more question');
  await choose(page, openedPanel(page).getByRole('radio', { name: /draw power from different rails/ }));
  await openThing(page, 'Notebook');
  const notebook = page.getByRole('dialog', { name: 'Notebook' });
  await press(page, button(notebook, 'Clues'));
  await expect(notebook).toContainText('Rail A fails at tick 10.');
});

test.skip('the dial redraws the longest wait from the Studio run', async ({ page }) => {
  await openAt(page, 'software-bay');
  await tellPlan(page);
  await openThing(page, 'Controller rack');
  await setRack(page);
  const panel = openedPanel(page);
  const slider = panel.getByRole('slider', { name: 'Heartbeat timeout' });
  await expect(slider).toHaveAttribute('aria-valuetext', '4 ticks');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(panelStatus(page)).toHaveText('Heartbeat timeout 2 ticks: longest wait over both cuts 6 ticks, power 4 W.');
  await expect(panelStatus(page)).not.toHaveAttribute('data-tone', 'refused');
  for (let n = 2; n < 7; n += 1) await page.keyboard.press('ArrowRight');
  await expect(panelStatus(page)).toHaveText('Heartbeat timeout 7 ticks: longest wait over both cuts 12 ticks, power 4 W. The fans would wait 12 ticks, past their 10.');
  expect((await saved(page)).products['dead-air'].design.controls).toEqual({ readiness: 'passive', timeout: 7 });
  // Both deciding has no dial.
  await choose(page, panel.getByRole('radio', { name: 'Both decide', exact: true }));
  await expect(slider).toBeHidden();
});

test.skip('the weak drill passes and the right breaker catches the patch', async ({ page }) => {
  await openAt(page, 'drill');
  await openThing(page, 'Kite’s patch');
  // The record's own lines stand beside the keys that mark them.
  await expect(openedPanel(page).locator('.patch-row').filter({ hasText: /^Decision/ })).toContainText('Run the controllers on different rails');
  await press(page, button(openedPanel(page), 'Decision'));
  await openThing(page, 'Breaker panel');
  const panel = openedPanel(page);
  await press(page, button(panel, 'Watch Mara’s drill'));
  await expect(panelStatus(page)).toHaveText('Passed. The spare took over.');
  await press(page, button(panel, 'Pull rail B'));
  await expect(panelStatus(page)).toHaveText(/^Passed\. This check never cuts rail A/);
  await expect(kite(page)).toContainText('A pass means the pull never caused the failure.');
  await expect(button(panel, 'Ask Kite to repair')).toBeHidden();
  await press(page, button(panel, 'Pull each rail in turn'));
  await expect(panelStatus(page)).toHaveText('Failed on rail A: no controller has power until the rail returns.');
  await expect(kite(page)).toContainText('Ask me to repair it.');
  await press(page, button(panel, 'Ask Kite to repair'));
  await expect(panelStatus(page)).toContainText('Kite’s repair passed');
  await expect(panel.locator('.breaker-kite')).toContainText('You caught a shared power rail.');
  await expect(button(exerciseRoom(page), 'Dead Air is done. Continue to the bridge.')).toHaveAttribute('aria-disabled', 'false');
});

// ---------------------------------------------------------------- Kite, the notebook and reloads

test.skip('the guide’s three settings: full explains, instructions only instruct, off leaves the place', async ({ page }) => {
  await openAt(page, 'engineering');
  await expect(kite(page).getByRole('heading', { name: 'What you are seeing' })).toBeVisible();
  await expect(kite(page)).toContainText('Mara has a bet. Take a side, then pull the breaker.');
  await openThing(page, 'Mara Chawla');
  await choose(page, crewTalk(page).getByRole('radio', { name: 'It happens again: the fans coast, then the air stops', exact: true }));
  await expect(kite(page)).toContainText('It showed: Bet taken.');
  // Kite points at what the instruction is about: the thing in the place.
  await expect(exerciseRoom(page).locator('[data-thing="breakers"]')).toHaveClass(/kite-pointed/);

  await page.evaluate(() => {
    const voyage = JSON.parse(localStorage.getItem('stargazer-voyage'));
    voyage.guide.setting['dead-air'] = 'instructions';
    localStorage.setItem('stargazer-voyage', JSON.stringify(voyage));
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(kite(page)).toContainText('Pull rail A.');
  await expect(kite(page).getByRole('heading', { name: 'What you are seeing' })).toBeHidden();

  await page.evaluate(() => {
    const voyage = JSON.parse(localStorage.getItem('stargazer-voyage'));
    voyage.guide.setting['dead-air'] = 'off';
    localStorage.setItem('stargazer-voyage', JSON.stringify(voyage));
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(kite(page)).toBeHidden();
  await expect(exerciseRoom(page).locator('.place-objective')).toBeVisible();
  const where = exerciseRoom(page).getByText('Where are we?', { exact: true });
  await expect(where).toHaveCount(1);
  await where.click();
  await expect(exerciseRoom(page).locator('.place-where-text')).toContainText('Rail A tripped during the jump and the air stopped moving');
  // Without Kite the student still finishes.
  await openThing(page, 'Breaker panel');
  await press(page, button(openedPanel(page), 'Pull rail A'));
  await openThing(page, 'Loop schematic');
  await press(page, button(openedPanel(page), 'Controller: the oxygen controllers'));
  await openThing(page, 'Mara Chawla');
  await choose(page, crewTalk(page).getByRole('radio', { name: 'The two controllers share rail A, so one fault stops both.' }));
  await press(page, button(exerciseRoom(page), 'Go to the software bay'));
  await expect(exerciseRoom(page).getByRole('heading', { name: 'Software bay', exact: true })).toBeFocused();
});

test.skip('a background opens after its moment, with its picture named by what it shows; the place holds still meanwhile', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  // Motion is allowed here, so the picture plays.
  await seedVoyage(page, await voyageAt('engineering'));
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  // Before the pull nothing offers the background of a shared cause.
  await expect(button(kite(page), 'Background: Single point of failure')).toHaveCount(0);
  await playEngineering(page);
  await expect(exerciseRoom(page).getByRole('heading', { name: 'Software bay', exact: true })).toBeFocused();
  await press(page, kite(page).getByRole('button', { name: 'Single point of failure' }));
  const figure = kite(page).locator('.kite-guide-picture');
  await expect(figure).toBeVisible();
  await expect(figure).toHaveAttribute('aria-label', /one cause reaches both copies/);
  await expect(exerciseRoom(page)).toHaveClass(/kite-picture-playing/);
  await expect(exerciseRoom(page)).not.toHaveClass(/kite-picture-playing/, { timeout: 20000 });
});

test.skip('reloading in the middle of each place returns to the same beat with nothing lost', async ({ page }) => {
  test.setTimeout(120000);
  const reopen = async () => {
    await page.goto('/games/stargazer/');
    await button(page, 'Skip intro').click();
    await button(page, 'Continue').click();
  };
  await openAt(page, 'bridge');
  await openThing(page, 'Captain Minho Ko');
  await press(page, button(crewTalk(page), 'If one rail fails again, what must still work?'));
  await reopen();
  await expect(exerciseRoom(page).getByRole('heading', { name: 'Bridge', exact: true })).toBeFocused();
  await openThing(page, 'Captain Minho Ko');
  // The talk opens on his last reply, with nothing left to ask in this place.
  await expect(crewTalk(page).locator('[data-stage-caption]')).toContainText('At least one oxygen controller must stay on');
  await expect(crewTalk(page).locator('[data-choices] button')).toHaveCount(0);
  await openThing(page, 'Notebook');
  await expect(page.getByRole('dialog', { name: 'Notebook' })).toContainText('At least one oxygen controller must stay on');
  await page.keyboard.press('Escape');

  await restartAt(page, 'software-bay');
  await tellPlan(page);
  await openThing(page, 'Controller rack');
  await choose(page, openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: 'Rail B', exact: true }));
  await reopen();
  await expect(exerciseRoom(page).getByRole('heading', { name: 'Software bay', exact: true })).toBeFocused();
  await expect(kite(page)).toContainText('Plug in as your plan says, then cut each rail.');
  await openThing(page, 'Controller rack');
  await expect(openedPanel(page).getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: 'Rail B', exact: true })).toBeChecked();

  await restartAt(page, 'drill');
  await openThing(page, 'Kite’s patch');
  await press(page, button(openedPanel(page), 'Decision'));
  await reopen();
  await expect(kite(page)).toContainText('Watch Mara’s drill on the breaker panel.');
  await openThing(page, 'Kite’s patch');
  await expect(button(openedPanel(page), 'Decision')).toHaveAttribute('aria-pressed', 'true');
});

test.skip('the notebook prints light with the dark theme saved, every page at AA contrast', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  const voyage = await voyageAt('drill');
  voyage.guide.opened = ['shared-cause'];
  await openDeadAir(page, voyage);
  await openThing(page, 'Notebook');
  const notebook = page.getByRole('dialog', { name: 'Notebook' });
  await expect(notebook).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  for (const page1 of ['clues', 'alarm', 'designs', 'record', 'concepts']) {
    const section = notebook.locator(`[data-page="${page1}"]`);
    await expect(section).toBeVisible();
    const { text, background } = await paletteOf(section.locator('h3'));
    expect(contrast(text, background), page1 + ' heading prints readable').toBeGreaterThanOrEqual(4.5);
  }
  const description = notebook.locator('.notebook-picture-description');
  const { text, background } = await paletteOf(description);
  expect(contrast(text, background), 'the picture’s description prints readable').toBeGreaterThanOrEqual(4.5);
  expect(background).toEqual([255, 255, 255]);
});

// ---------------------------------------------------------------- Layout and accessibility

for (const viewport of [{ width: 1360, height: 860 }, { width: 1024, height: 768 }]) {
  test.skip(`Kite's whole stop is in view at ${viewport.width} by ${viewport.height} and never covers what he points at`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const placeId of PLACES) {
      await restartAt(page, placeId);
      const stop = kite(page).locator('.kite-guide-stop');
      await expect(stop).toBeVisible();
      const geometry = await page.evaluate(() => {
        const box = element => element?.getBoundingClientRect();
        const stopBox = box(document.querySelector('.kite-guide-stop'));
        const panel = box(document.querySelector('.kite-guide'));
        const pointed = box(document.querySelector('.kite-pointed'));
        const overlaps = pointed && !(pointed.right <= panel.left || pointed.left >= panel.right || pointed.bottom <= panel.top || pointed.top >= panel.bottom);
        return { inView: stopBox.top >= 0 && stopBox.bottom <= innerHeight, overlaps: Boolean(overlaps), pointed: Boolean(pointed) };
      });
      expect(geometry, placeId).toEqual({ inView: true, overlaps: false, pointed: true });
    }
  });
}

for (const dark of [false, true]) {
  for (const width of [1366, 375]) {
    test.skip(`every place passes axe ${dark ? 'in dark mode' : 'in light mode'} at ${width} px`, async ({ page, context, baseURL }) => {
      test.setTimeout(120000);
      if (dark) await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      for (const placeId of PLACES) {
        await restartAt(page, placeId);
        const first = things(page).first();
        await press(page, first);
        await checkpoint(page, `${placeId} at ${width} px, ${dark ? 'dark' : 'light'}`);
      }
    });
  }
}
