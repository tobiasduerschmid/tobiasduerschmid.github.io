// Playing Stargazer's exercise 1, Dead Air, from the bridge, for specs that need it done. Dead Air is played as five
// places on the ship (js/voidbound/place-view.mjs); every press here is made by keyboard: a control is focused and
// Enter or Space pressed, as a keyboard user does.
const { expect } = require('@playwright/test');
const { finishedDeadAirVoyage, finishedDeadAirVoyageV1 } = require('./stargazer-voyages');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const exerciseRoom = page => page.getByRole('dialog', { name: /Dead Air/ });
const thingsHere = page => exerciseRoom(page).getByRole('navigation', { name: 'Things here' });
/** The panel of the thing open in the place: a ship's panel, the console, a talk with Kite. */
const openedPanel = page => exerciseRoom(page).locator('.place-panel');
/** The talk with a crew member open in the place: the crew interview's frame, docked on the backdrop. */
const crewTalk = page => exerciseRoom(page).locator('.place-talk-dock iframe').contentFrame();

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

/** Opens the thing `name` of the place on screen. */
async function openThing(page, name) {
  await press(page, button(thingsHere(page), name));
}

/** The bridge: both crew members asked, the alarm set to either rail, 10 ticks after the fans' last command. */
async function playBridge(page) {
  await openThing(page, 'Captain Minho Ko');
  await press(page, button(crewTalk(page), 'If one rail fails again, what must still work?'));
  await openThing(page, 'Intercom: Mara Chawla');
  await press(page, button(crewTalk(page), 'What went dark during the jump?'));
  await press(page, button(crewTalk(page), 'How long do the fans keep the air moving without a command?'));
  await openThing(page, 'Life-support panel');
  await setAlarm(page, { test: 'Either rail fails', count: 'Since the fans’ last command', ticks: 10 });
  await choose(page, openedPanel(page).getByRole('radio', { name: 'Availability', exact: true }));
  await press(page, button(exerciseRoom(page), 'Go to engineering'));
}

/** On the open life-support panel: the test, the count and the ticks, then Arm. */
async function setAlarm(page, { test, count, ticks }) {
  const panel = openedPanel(page);
  if (test) await choose(page, panel.getByRole('radio', { name: test, exact: true }));
  if (count) await choose(page, panel.getByRole('radio', { name: count, exact: true }));
  if (ticks) {
    const slider = panel.getByRole('slider', { name: 'Ring after' });
    await slider.focus();
    await page.keyboard.press('Home');
    for (let n = 1; n < ticks; n += 1) await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue(String(ticks));
  }
  await press(page, button(panel, 'Arm the alarm'));
}

/** Engineering: Mara's bet taken on `bet`, rail A pulled, the controller marked, the shared rail named. */
async function playEngineering(page, { bet = 'It happens again: the fans coast, then the air stops' } = {}) {
  await openThing(page, 'Mara Chawla');
  await choose(page, crewTalk(page).getByRole('radio', { name: bet, exact: true }));
  await openThing(page, 'Breaker panel');
  await press(page, button(openedPanel(page), 'Pull rail A'));
  await openThing(page, 'Loop schematic');
  await press(page, button(openedPanel(page), 'Controller: the oxygen controllers'));
  await openThing(page, 'Mara Chawla');
  await choose(page, crewTalk(page).getByRole('radio', { name: 'The two controllers share rail A, so one fault stops both.' }));
  await press(page, button(exerciseRoom(page), 'Go to the software bay'));
}

/** In the software bay, tells Kite the plan `rail` and `reason` (labels as shown). */
async function tellPlan(page, { rail = 'rail B', reason = 'the two controllers would no longer share a power rail' } = {}) {
  await openThing(page, 'Kite');
  const panel = openedPanel(page);
  await choose(page, panel.getByRole('group', { name: 'The spare controller runs on' }).getByRole('radio', { name: rail, exact: true }));
  await choose(page, panel.getByRole('group', { name: 'because' }).getByRole('radio', { name: reason, exact: true }));
  await press(page, button(panel, 'Tell Kite'));
}

/** On the open controller rack: the spare plugged into `rail`, both cuts run, the spare kept as `readiness`. */
async function setRack(page, { rail = 'Rail B', readiness = 'passive' } = {}) {
  const panel = openedPanel(page);
  await choose(page, panel.getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: rail, exact: true }));
  // A pressed cut shows a tick before its name.
  await press(page, panel.getByRole('button', { name: /Cut rail A$/ }));
  await press(page, panel.getByRole('button', { name: /Cut rail B$/ }));
  await choose(page, panel.getByRole('radio', { name: readiness === 'active' ? 'Both decide' : 'Warm spare', exact: true }));
}

/** The software bay: the plan told, the spare on rail B, both cuts, the readiness kept. */
async function playSoftwareBay(page, { readiness = 'passive' } = {}) {
  await tellPlan(page);
  await openThing(page, 'Controller rack');
  await setRack(page, { readiness });
  await press(page, button(exerciseRoom(page), 'Report to the captain'));
}

/** The bridge again: every question of the captain answered with the student's own numbers. */
async function playBridgeAgain(page, { cost }) {
  await openThing(page, 'Captain Minho Ko');
  const talk = crewTalk(page);
  await press(page, button(talk, 'Tell him'));
  await press(page, button(talk, 'Show him the table'));
  const notebook = page.getByRole('dialog', { name: 'Notebook' });
  await expect(notebook.getByRole('heading', { name: 'Designs' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notebook).toBeHidden();
  // Closing the notebook gives focus back to the talk, at the answer to the captain's next question.
  const field = talk.getByLabel('Your answer, with a number from your row');
  await expect(field).toBeFocused();
  await expect(talk.locator('[data-stage-caption]')).toHaveText('What does your way cost us?');
  await page.keyboard.type(cost);
  await expect(field).toHaveValue(cost);
  await press(page, button(talk, 'Answer'));
  // A right run answers the question: the captain's next one follows at once.
  await talk.getByRole('radio', { name: /your design$/ }).first().focus();
  await page.keyboard.press('Space');
  await choose(page, talk.getByRole('checkbox', { name: 'Both rails fail together' }));
  await press(page, button(talk, 'Answer'));
  await expect(talk.locator('[data-stage-caption]')).toHaveText('Then that’s the plan. Kite, build it.');
  await press(page, button(exerciseRoom(page), 'Go to the drill'));
}

/** The drill: the broken line marked, Mara's drill watched, each rail pulled in turn, Kite's repair. */
async function playDrill(page) {
  await openThing(page, 'Kite’s patch');
  await press(page, button(openedPanel(page), 'Decision'));
  await openThing(page, 'Mara Chawla');
  await openThing(page, 'Breaker panel');
  const panel = openedPanel(page);
  await press(page, button(panel, 'Watch Mara’s drill'));
  await press(page, button(panel, 'Pull each rail in turn'));
  await press(page, button(panel, 'Ask Kite to repair'));
  await expect(panel.locator('.ship-panel-status')).toContainText('Kite’s repair passed');
}

/**
 * Plays Dead Air from the bridge to the story after it, by keyboard, and enters the bridge again. `readiness` picks
 * the design: 'passive' (warm spare) or 'active' (both deciding).
 */
async function completeDeadAir(page, { readiness = 'passive' } = {}) {
  const room = exerciseRoom(page);
  await press(page, button(page, 'Continue'));
  await expect(room).toBeVisible();
  await playBridge(page);
  await playEngineering(page);
  await playSoftwareBay(page, { readiness });
  await playBridgeAgain(page, { cost: readiness === 'active' ? 'Half as much power again: 6 W against 4 W.' : 'An 8-tick wait for a fan command after a rail fails.' });
  await playDrill(page);
  await press(page, button(room, 'Dead Air is done. Continue to the bridge.'));
  await press(page, button(page, 'Enter bridge'));
}

/** Starts the page with a saved voyage, once: a reload keeps what the game saved since. */
async function seedVoyage(page, voyage) {
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
}

module.exports = {
  press, choose, openThing, openedPanel, crewTalk, thingsHere, setAlarm, tellPlan, setRack,
  playBridge, playEngineering, playSoftwareBay, playBridgeAgain, playDrill, completeDeadAir,
  exerciseRoom, finishedDeadAirVoyage, finishedDeadAirVoyageV1, seedVoyage,
};
