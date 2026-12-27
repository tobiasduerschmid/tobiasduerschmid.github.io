// Walking through Dead Air's board as a student does, by keyboard: the parts of the page and the acts of phases 2 and 3
// that the board's specs share (stargazer-board.spec.js, stargazer-board-in-view.spec.js).
const { expect } = require('@playwright/test');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const kite = page => page.locator('.board-kite');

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
const crew = page => page.locator('.board-crew');
const strip = page => page.locator('.board-air-row--air .board-air-cell');
const said = page => kite(page).locator('.board-play-lines');
/** Phase 2's sorting act: each card under its group by its keys, then "Go on" past Kite's summary and his two lines on requirements. */
const SORTED = { 'The air must never stop again.': 'Need', 'At most 5 watts on the rail computers.': 'Technical constraint',
  'Only the sensor and the fans on the reserve computer.': 'Technical constraint', 'Both controllers deciding.': 'Idea' };

async function sortCards(page) {
  for (const [card, group] of Object.entries(SORTED)) await press(page, kite(page).getByRole('group', { name: card }).getByRole('button', { name: group, exact: true }));
  await expect(kite(page)).toContainText('That’s all four.');
  await press(page, button(kite(page), 'Go on'));
  await expect(kite(page)).toContainText('We turn the captain’s need into requirements.');
  await press(page, button(kite(page), 'Go on'));
  await expect(kite(page)).toContainText('A quality attribute requirement says how well');
  await press(page, button(kite(page), 'Go on'));
}

/**
 * After a question, the answer's lines one at a time: "Go on" after each but the last, until the questions are back.
 * A recorded line shows its key once its clip is ready, so the key is waited for, not counted at once.
 */
async function answerHeard(page) {
  const goOn = button(crew(page), 'Go on');
  const done = button(crew(page), 'That’s all for now');
  for (let line = 0; line < 4; line++) {
    await expect(goOn.or(done).first()).toBeVisible({ timeout: 30000 });
    if (!await goOn.isVisible()) return;
    const said = await crew(page).getByRole('status').innerText();
    await press(page, goOn);
    await expect(crew(page).getByRole('status')).not.toHaveText(said, { timeout: 30000 });
  }
}

/** Talks to the captain and Mara, asking `asks` of each; after the second talk, the sorting act. */
async function talk(page, person, asks) {
  const last = await kite(page).getByRole('button', { name: 'Talked to ' + (person === 'Mara' ? 'the captain' : 'Mara') }).count() > 0;
  await press(page, button(kite(page), 'Talk to ' + person));
  await press(page, button(crew(page), 'Go on'));
  if (person === 'Mara') await press(page, button(crew(page), 'And the second?'));
  for (const question of asks) {
    await press(page, button(crew(page), question));
    await answerHeard(page);
  }
  await press(page, button(crew(page), 'That’s all for now'));
  await press(page, button(crew(page), 'Go on'));
  if (last) await sortCards(page);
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
/** One side of the readiness switch under Kite's words: "Warm spare" or "Both deciding". */
const readiness = (page, side) => kite(page).getByRole('group', { name: /^Readiness switch/ }).getByRole('radio', { name: side });
/** Kite's question before a step's first run, and its answers. */
const prediction = page => kite(page).getByRole('group', { name: 'Which needle do you expect over the limit?' });

/** Runs the criterion; before a step's first run, answers Kite's prediction with `answer` (by default, skips it). */
async function runCriterion(page, expected, answer = 'Skip') {
  await press(page, button(kite(page), 'Run my scenarios'));
  if (await prediction(page).count()) await press(page, button(prediction(page), answer));
  await expect(said(page)).toContainText(expected, { timeout: 30000 });
}

/** From the pass with the jump's condition to the third step: the pass, then the margin and the captain, then his gauge. */
async function toWish(page) {
  await press(page, button(kite(page), 'Go on'));
  await expect(kite(page).locator('.board-remark')).toContainText('I’d sleep better at four ticks or less.');
  await press(page, button(kite(page), 'Go on'));
  await expect(said(page)).toContainText('His four ticks are a need, not a requirement yet: a second gauge holds them.');
}

/** In the third step: both deciding run within four ticks, Mara's sixth watt, and the recommendation's keys. */
async function measureBothDeciding(page) {
  await readiness(page, 'Both deciding').focus();
  await page.keyboard.press('Space');
  await runCriterion(page, 'The price: 6 watts, over Mara’s 5.');
  await press(page, button(kite(page), 'Go on'));
  await expect(kite(page).locator('.board-remark')).toContainText('I can find a sixth watt, but only from the jump drive’s charger.');
  await expect(button(kite(page), 'Recommend the warm spare')).toBeVisible();
}

/** Match a benefit and a cost to the two runs before the crew give their answer. */
async function sendRecommendation(page, choice) {
  await press(page, button(kite(page), choice === 'active' ? 'Recommend both deciding' : 'Recommend the warm spare'));
  const cover = page.locator('.board-cover');
  const readings = cover.getByRole('list', { name: 'Your two runs, the captain’s need and Mara’s budget' });
  await expect(readings).toContainText('Warm spare · longest wait 16 ticks · 4 W');
  await expect(readings).toContainText('Both deciding · longest wait 2 ticks · 6 W');
  await expect(cover).not.toContainText('Given up:');
  const benefit = cover.getByRole('group', { name: 'What does your choice gain for the crew?' });
  await press(page, benefit.getByRole('button', { name: choice === 'active' ? /meet the captain/ : /stay within Mara/ }));
  const cost = cover.getByRole('group', { name: 'What price can the crew accept for that gain?' });
  await press(page, cost.getByRole('button', { name: choice === 'active' ? /slower charging/ : /fans can coast/ }));
  await press(page, button(cover, 'Send recommendation'));
}

/** The recommendation, the crew's answer, and Finish. */
async function recommendAndFinish(page, choice) {
  await sendRecommendation(page, choice);
  await press(page, button(kite(page), 'Go on'));
  await expect(said(page)).toContainText('That’s the job');
  await press(page, button(kite(page), 'Finish'));
  await expect(said(page)).toContainText('A shop’s database');
}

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

/** From the second question or any review picture the record is one action away. */
async function debriefToRecord(page) {
  await press(page, button(kite(page), 'On to the record'));
}

/** The captain reads the criterion and signs it off; then Kite sends the student on to the design. */
async function signOff(page) {
  await press(page, button(kite(page), 'Show the captain'));
  await press(page, button(crew(page), 'Go on'));
  await press(page, button(kite(page), 'On to the design'));
}

module.exports = { button, kite, press, openBoard, crew, strip, said, sortCards, answerHeard, talk, move, dial, readiness, prediction, runCriterion, toWish, measureBothDeciding, sendRecommendation, recommendAndFinish, expectInWindow, debriefToRecord, signOff };
