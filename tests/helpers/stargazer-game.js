// Playing Stargazer's later exercises from the bridge, by keyboard, for the exercise specs: a voyage finished up to
// one exercise, the crew interview asked through, and the controls pressed and chosen as a keyboard user does.
const { expect } = require('@playwright/test');
const { finishedVoyage } = require('./stargazer-voyages');

const room = page => page.locator('#exercise-room');
const crewFrame = page => page.frameLocator('iframe[title="Crew interviews"]');

/** Focuses `control` and presses Enter. */
async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

/** Focuses a radio button or checkbox and presses Space. */
async function choose(page, control) {
  await control.focus();
  await page.keyboard.press('Space');
  await expect(control).toBeChecked();
}

/**
 * Opens the exercise after `lastId` from the bridge: every exercise up to `lastId` finished, the check-ins due at
 * the next one answered right unless `answerCheckIns` is false.
 */
async function openNextExercise(page, lastId, { answerCheckIns = true, viewport } = {}) {
  let voyage = await finishedVoyage(lastId);
  if (answerCheckIns) {
    const { answerCheckIn, dueCheckIns } = await import('../../js/voidbound/check-ins.mjs');
    for (const { lesson, check } of dueCheckIns(voyage, voyage.current)) {
      voyage = answerCheckIn(voyage, lesson, voyage.current, check.choices.findIndex(choice => choice.correct));
    }
  }
  if (viewport) await page.setViewportSize(viewport);
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await press(page, page.getByRole('button', { name: 'Skip intro', exact: true }));
  await press(page, page.getByRole('button', { name: 'Continue', exact: true }));
  await expect(room(page)).toBeVisible();
  return voyage;
}

/** In the open crew interview, asks every question of every crew member, pins every quote, and leaves for the card. */
async function interviewEveryone(page) {
  const crew = crewFrame(page);
  const open = async () => (await crew.locator('[data-choices] button').allInnerTexts())
    .map(text => text.trim()).filter(text => !/Asked$/.test(text) && !/Could you say that again/.test(text));
  await expect(crew.locator('[data-crew-guidance]')).not.toBeEmpty();
  for (const person of await crew.locator('.interview-people button').all()) {
    await press(page, person);
    for (let question = (await open())[0]; question; question = (await open())[0]) {
      await press(page, crew.getByRole('button', { name: question, exact: true }));
      const pin = crew.getByRole('button', { name: 'Pin quote to notebook', exact: true });
      if (await pin.isVisible() && await pin.isEnabled()) await press(page, pin);
    }
  }
  await press(page, crew.locator('[data-open-studio]'));
}

module.exports = { room, crewFrame, press, choose, openNextExercise, interviewEveryone };
