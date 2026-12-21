// Playing Stargazer's exercise 1, Dead Air, from the bridge, for specs that need it done.
const { expect } = require('@playwright/test');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const crewFrame = page => page.frameLocator('iframe[title="Crew interviews"]');
const exerciseRoom = page => page.getByRole('dialog', { name: /Dead Air/ });

async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

async function askAndPin(page, question) {
  const crew = crewFrame(page);
  await press(page, button(crew, question));
  await press(page, button(crew, 'Pin quote to notebook'));
  await expect(button(crew, 'Unpin quote from notebook')).toBeVisible();
}

/** In the open crew interviews, pins the four quotes the scenario card needs, by keyboard, and builds the card. */
async function pinFourQuotes(page) {
  const crew = crewFrame(page);
  await askAndPin(page, 'What went dark during the jump?');
  await press(page, button(crew, /^Follow lead with /));
  await page.keyboard.press('Enter');
  await press(page, button(crew, 'Pin quote to notebook'));
  await press(page, button(crew, 'What did you see on the cabin deck?'));
  await press(page, crew.getByRole('button', { name: /^Mara \w+ Chief Engineer$/ }));
  await askAndPin(page, 'Minho saw two displays go blank. What do the two controllers share?');
  await askAndPin(page, 'How long do the fans keep the air moving without a command?');
  await press(page, button(crew, 'Build the scenario card'));
}

/**
 * Plays Dead Air from the bridge to the story after it, with simple controls, and enters the bridge again.
 * `readiness` picks the design: 'passive' (warm spare) or 'active' (both deciding).
 */
async function completeDeadAir(page, { readiness = 'passive' } = {}) {
  const room = exerciseRoom(page);
  await button(page, 'Continue').click();
  await button(room, 'Crew interviews').click();
  await pinFourQuotes(page);
  await room.getByRole('group', { name: /Stimulus:/ }).getByLabel('Any one power rail fails, A or B.').check();
  await room.getByRole('group', { name: /Quality:/ }).getByLabel('Availability').check();
  await button(room, 'Continue').click();

  await room.getByRole('group', { name: /Rail A trips again/ }).getByLabel(/^The fans coast for ten ticks/).check();
  await button(room, 'Run the rail A failure').click();
  await room.getByRole('group', { name: /which part did rail A take out/ }).getByLabel('Controller: the oxygen controllers').check();
  await room.getByRole('group', { name: 'What blocks the response measure?' })
    .getByLabel('The two controllers share rail A, so one fault stops both.').check();
  await page.keyboard.press('Escape');
  await button(room, 'Continue').click();

  const simpleToggle = button(room, 'Use simple controls');
  if (await simpleToggle.getAttribute('aria-pressed') !== 'true') await simpleToggle.click();
  const coach = room.getByRole('complementary', { name: 'Coach' });
  await coach.getByRole('radio', { name: 'RailA', exact: true }).check();
  const simple = room.getByRole('group', { name: 'Simple controls' });
  await button(simple, readiness === 'active' ? 'Different rails, both deciding' : 'Different rails, warm spare').click();
  await coach.getByRole('radio', { name: /draw power from different rails/ }).check();
  await button(room, 'Continue').click();

  const costs = readiness === 'active' ? /^Twice the power/ : /^A 6-tick gap/;
  await room.getByRole('group', { name: /What does yours give up/ }).getByLabel(costs).check();
  const record = room.getByRole('form', { name: 'Decision record' });
  await record.getByLabel('Both rails fail together').check();
  await record.getByLabel('Your reason, in your own words').fill('One rail failure can no longer stop both controllers.');
  await button(record, 'Save decision record').click();
  await button(room, 'Continue').click();

  await room.getByRole('radio', { name: /^Decision:/ }).check();
  await button(room, 'Cut each rail in turn').click();
  await button(room, 'Ask Kite to repair').click();
  await button(room, 'Continue').click();
  await button(page, 'Enter bridge').click();
}

/**
 * A saved voyage in which Dead Air is finished with `readiness` ('passive' or 'active'), built from the
 * game's own modules, so a spec can start on the bridge at mission 2.
 */
async function finishedDeadAirVoyage(readiness = 'passive') {
  const { emptyVoyage } = await import('../../js/voidbound/voyage-save.mjs');
  const { startingDesign, options } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await import('../../js/voidbound/exercises/dead-air.mjs');
  const { qualityTable, sheetEntriesFor } = await import('../../js/voidbound/quality-table.mjs');
  const { draftRecord } = await import('../../js/voidbound/decision-record.mjs');
  const optionId = readiness === 'active' ? 'active-redundancy' : 'passive-redundancy';
  const right = choice => ({ choice, correct: true, tries: 1 });
  const voyage = emptyVoyage();
  const products = voyage.products['dead-air'];
  const table = qualityTable(deadAir, optionId);
  Object.assign(products, {
    card: { stimulus: right('any-rail'), quality: right('availability') },
    diagnose: { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') },
    design: {
      model: options.find(option => option.id === optionId).build(startingDesign()), readiness, readinessChosen: true,
      optionId, meetsCard: true, spareHostAnswer: right('RailA'), why: right('different-rails'),
    },
    decide: {
      tableAnswer: right('own-costs'), draft: null, sheetWritten: true,
      record: { ...draftRecord(deadAir, table, optionId), revisitIf: ['both-rails'], sentence: 'One rail can no longer stop both.' },
    },
    guard: { brokenLine: right('decision'), checks: [{ checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }], done: true },
  });
  voyage.sheet = sheetEntriesFor(table);
  voyage.checkIns = deadAir.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: 'dead-air' }));
  voyage.interviews['dead-air'] = {
    version: 1, speaker: 'engineer', met: ['engineer', 'captain'],
    history: ['outage', 'air-need', 'deck', 'wiring', 'coast'], pins: ['outage', 'air-need', 'wiring', 'coast'], notes: '',
  };
  return voyage;
}

/** Starts the page with a saved voyage, once: a reload keeps what the game saved since. */
async function seedVoyage(page, voyage) {
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
}

module.exports = { pinFourQuotes, completeDeadAir, exerciseRoom, finishedDeadAirVoyage, seedVoyage };
