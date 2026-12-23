// Exercise 5 of Stargazer, The Builders' Machine: the probe instrument, the scenario card the student writes and the
// free plan, mounted on the game's own page, and the whole exercise from the bridge, by keyboard.
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { contrastOnPaper } = require('./print-helpers');
const { room, press, choose, openNextExercise, interviewEveryone } = require('./helpers/stargazer-game');

const HARNESS = 'probe-harness';

/** The game page, its intro skipped, with an empty region to mount one of the exercise's views into. */
async function openHarness(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await page.getByRole('button', { name: 'Skip intro', exact: true }).click();
  // TODO(W3): remove once games/stargazer/index.html links the stylesheet.
  await page.addStyleTag({ url: '/css/voidbound-probe-instrument.css' });
  await page.evaluate(id => {
    const region = document.createElement('section');
    region.id = id;
    region.setAttribute('aria-label', 'The Builders’ Machine');
    document.body.append(region);
  }, HARNESS);
  return page.locator('#' + HARNESS);
}

/** Mounts the probe instrument and shows `optionId` against `stimulusId`; `window.probe` keeps it for the test. */
async function showProbes(page, optionId, stimulusId) {
  await page.evaluate(async ([id, option, stimulus]) => {
    const { entry } = await import('/js/voidbound/exercises/builders-machine-entry.mjs');
    window.probe ??= { entry, view: entry.instrument.mount(document.getElementById(id)) };
    const design = entry.design.options.find(item => item.id === option).build();
    window.probe.view.show(entry.instrument.readout(entry.measuring.measure(design, { stimulusId: stimulus })));
  }, [HARNESS, optionId, stimulusId]);
}

/** Mounts one of the exercise's own views with a stand-in for the room's ctx, keeping the products on `window`. */
async function mountView(page, name) {
  await page.evaluate(async ([id, view]) => {
    const { entry } = await import('/js/voidbound/exercises/builders-machine-entry.mjs');
    const { emptyProducts } = await import('/js/voidbound/voyage-save.mjs');
    window.products = emptyProducts();
    window.plans = [];
    let mounted;
    const ctx = {
      exercise: entry.content, entry,
      getState: () => ({ products: window.products, view: { pins: new Set(), heard: new Set() } }),
      change(mutate) { mutate(window.products); mounted.update?.(); },
      commitPlan(plan) { window.plans.push(plan); },
    };
    mounted = entry.views[view](document.getElementById(id), ctx);
    window.mounted = mounted;
  }, [HARNESS, name]);
}

test('the probe instrument says the trace is not a simulation, in its sentence, numbers and table', async ({ page }) => {
  const harness = await openHarness(page);
  await showProbes(page, 'delegated', 'link-fails');
  await expect(harness.getByRole('status')).toHaveText(/^Calculated on a fixed trace, not simulated: the link goes down 250 ms before the dim\. .*12 of 12 open within 10 ms of the dim\. No report reaches the ship while the link is down\.$/);
  await expect(harness.getByText('Shutters open on time (fixed trace)')).toBeVisible();
  await harness.getByText('Every row in words').click();
  const table = harness.getByRole('table', { name: /on the fixed trace/ });
  await expect(table.getByRole('row')).toHaveCount(13);
  await expect(table.getByRole('row', { name: /Probe 12 Open on time −10 ms No, the link is down/ })).toBeVisible();
  // The cells say their outcome in a letter and a word, not by colour alone.
  await expect(harness.locator('.probe-cell').first()).toContainText('O');
  await harness.getByText('What this assumes').click();
  await expect(harness.getByText(/calculated on one fixed trace, not simulated/)).toBeVisible();

  // A changed design changes the sentence, and the opened table stays open.
  await showProbes(page, 'central', 'link-fails');
  await expect(harness.getByRole('status')).toHaveText(/all twelve shutters stay closed and the dim is missed/);
  await expect(table.getByRole('row', { name: /Probe 1 Closed: no command arrived Stays closed/ })).toBeVisible();
});

test('the probe instrument meets WCAG 2.2 AA in both site themes, and prints dark on light', async ({ page }) => {
  const harness = await openHarness(page);
  await showProbes(page, 'delegated-no-expiry', 'cut-off-probe');
  await harness.getByText('Every row in words').click();
  await harness.getByText('What this assumes').click();
  await auditInteractiveState(page, 'probe instrument', { include: '#' + HARNESS });
  await page.emulateMedia({ media: 'print' });
  for (const part of [harness.getByRole('status'), harness.locator('.probe-cell--wrong-moment'), harness.locator('.probe-cell--on-time').first()]) {
    expect(await contrastOnPaper(part)).toBeGreaterThanOrEqual(4.5);
  }
});

test('the shell’s run shows each ring in words', async ({ page }) => {
  const harness = await openHarness(page);
  await showProbes(page, 'central', 'ring-b-power');
  await expect(harness.getByRole('heading', { name: 'Shell instrument' })).toBeVisible();
  await expect(harness.getByRole('status')).toHaveText(/^Simulated in Architecture Studio: .*ring A turns its mirrors 40 times of 40; every plate of ring B turns 20 of 40/);
  await harness.getByText('Every row in words').click();
  await expect(harness.getByRole('row', { name: 'Plate B3 Ring B Yes 20 of 40' })).toBeVisible();
});

test('the student writes the scenario card by keyboard, checks each part, then compares it with the crew’s', async ({ page }) => {
  const harness = await openHarness(page);
  await mountView(page, 'card');
  const compare = harness.getByRole('button', { name: 'Compare with the crew’s card' });
  await expect(compare).toBeHidden();
  const parts = {
    Stimulus: 'The link to the probes drops just before a dim.',
    Artifact: 'The probes’ shutters',
    Response: 'All twelve shutters open at the dim.',
    'Response measure': 'Every shutter opens within twenty of the dim, never at another moment.',
    Quality: 'Availability',
  };
  for (const [label, text] of Object.entries(parts)) {
    await harness.getByLabel(label, { exact: true }).focus();
    await page.keyboard.type(text);
    for (const box of await harness.getByRole('group', { name: 'Check your ' + label.toLowerCase(), exact: true }).getByRole('checkbox').all()) {
      await box.focus();
      await page.keyboard.press('Space');
    }
  }
  // The measure names no unit, so its limit item asks the student to read again; the mark is theirs to keep.
  await expect(harness.getByText('Your text may not say this yet. Read it again, then keep or change your mark.')).toHaveCount(1);
  await expect(compare).toBeVisible();
  await compare.focus();
  await page.keyboard.press('Enter');
  await expect(harness.getByRole('heading', { name: 'The crew’s card' })).toBeVisible();
  const written = await page.evaluate(() => window.products.card.written);
  expect(written.compared).toBe(true);
  expect(written.parts.measure).toBe(parts['Response measure']);
  // The text the student types is the paragraph's size, not the browser's form default.
  const sizes = await harness.evaluate(root => [root.querySelector('textarea'), root.querySelector('p')].map(node => getComputedStyle(node).fontSize));
  expect(sizes[0]).toBe(sizes[1]);
  await auditInteractiveState(page, 'written scenario card', { include: '#' + HARNESS });
});

test('Continue on an unwritten card names the first empty part and focuses it', async ({ page }) => {
  await openHarness(page);
  await mountView(page, 'card');
  const missing = await page.evaluate(() => {
    const { text, focus } = window.mounted.missing();
    focus.focus();
    return { text, focused: document.activeElement.id };
  });
  expect(missing.text).toBe('Write the stimulus of your card.');
  expect(missing.focused).toMatch(/-stimulus$/);
});

test('the plan is committed only with which design and why, in the student’s own words', async ({ page }) => {
  const harness = await openHarness(page);
  await mountView(page, 'plan');
  const area = harness.getByLabel('Your plan, in one line: which design, and why');
  await expect(area).toHaveAttribute('placeholder', 'The design you will build first, and the reason for it');
  await area.fill('Delegated.');
  await harness.getByRole('button', { name: 'Commit my plan' }).click();
  await expect(harness.getByRole('status')).toHaveText('Write which design you will build, and why, in at least five words.');
  await expect(area).toBeFocused();
  expect(await page.evaluate(() => window.plans)).toEqual([]);
  await area.fill('Delegated, because the probes would already hold the plan.');
  await harness.getByRole('button', { name: 'Commit my plan' }).click();
  expect(await page.evaluate(() => window.plans)).toEqual([{ text: 'Delegated, because the probes would already hold the plan.' }]);
  await auditInteractiveState(page, 'free plan', { include: '#' + HARNESS });
});

// ---------------------------------------------------------------- From the bridge, once registered

test.describe('played from the bridge', () => {
  const button = (page, name, scope = room(page)) => scope.getByRole('button', { name, exact: true });
  const coach = page => room(page).getByRole('complementary', { name: 'Coach' });
  const instrumentLine = page => room(page).locator('#exercise-instrument [role=status]').first();

  async function throughDiagnose(page) {
    await openNextExercise(page, 'last-light');
    await press(page, button(page, 'Crew interviews'));
    await interviewEveryone(page);
    const parts = {
      Stimulus: 'The link to the probes drops shortly before a dim.',
      Artifact: 'The probes’ shutters and whatever tells them when to open.',
      Response: 'All twelve shutters open together at the dim, and none opens at another moment.',
      'Response measure': 'Every shutter opens within 20 ms of the dim, and no shutter ever opens at any other moment.',
      Quality: 'Availability and safety',
    };
    for (const [label, text] of Object.entries(parts)) await room(page).getByRole('textbox', { name: label, exact: true }).fill(text);
    for (const box of await room(page).locator('[data-step-body] input[type=checkbox]').all()) await choose(page, box);
    await press(page, button(page, 'Compare with the crew’s card'));
    await press(page, button(page, 'Continue'));
    await choose(page, room(page).getByRole('radio', { name: 'Ring A keeps turning its mirrors, as before.' }));
    await press(page, room(page).getByRole('button', { name: /^(Run|Cut)/ }).first());
    for (const name of [/^Peer-to-peer: equal parts/, /^Process control: a sensor/, /^Redundancy: many parts/, /^A flaw in the rule/]) {
      await choose(page, room(page).getByRole('radio', { name }));
    }
    await press(page, button(page, 'Continue'));
  }

  async function build(page, authority, { expiry = 'Yes' } = {}) {
    const toggle = button(page, 'Use simple controls');
    if (await toggle.getAttribute('aria-pressed') !== 'true') await press(page, toggle);
    const simple = room(page).getByRole('group', { name: 'Simple controls' });
    await choose(page, simple.getByRole('radio', { name: authority }));
    if (/Delegated/.test(String(authority))) await choose(page, simple.getByRole('group', { name: /expiry/ }).getByRole('radio', { name: expiry }));
  }

  test('the whole of The Builders’ Machine by keyboard, without a coach', async ({ page }) => {
    await throughDiagnose(page);
    await coach(page).getByRole('textbox').fill('Delegated, because a plan the probes already hold does not need the link.');
    await press(page, button(page, 'Commit my plan', coach(page)));
    await build(page, /^Delegated/);
    for (const test of [/Cut the link/, /Deliver last/, /Cut probe 7/]) await press(page, room(page).getByRole('button', { name: test }));
    await choose(page, coach(page).getByRole('radio', { name: /^Each probe already holds the plan/ }));
    await press(page, button(page, 'Continue'));
    const record = room(page).getByRole('form', { name: 'Decision record' });
    await expect(record).toContainText('Central: live commands: does not meet the card');
    await record.getByRole('textbox').first().fill('The cause: a live command cannot cross a link that is down. Delegated with an expiry opened 12 of 12 on time, measured on the fixed trace. The cost is that Sophia cannot move the time once a probe is cut off, and I would reverse it if the link never dropped near a dim.');
    await press(page, button(page, 'Save decision record', record));
    await press(page, button(page, 'Continue'));
    await choose(page, room(page).getByRole('radio', { name: /^Decision:/ }));
    await press(page, button(page, 'Cut one probe off before the new plan reaches it, and run to the dim'));
    await press(page, button(page, 'Ask Kite to repair'));
    await press(page, button(page, 'Continue'));
    await expect(page.locator('#mission-number')).toHaveText('Voyage complete');
  });

  test('Diagnose brings the whole console back at once, in one line from Kite', async ({ page }) => {
    await throughDiagnose(page);
    await press(page, page.locator('#exercise-room [data-handbook]'));
    const handbook = page.getByRole('dialog', { name: 'Handbook' });
    await press(page, handbook.getByRole('button', { name: 'The console' }).or(handbook.getByRole('link', { name: 'The console' })).first());
    await expect(handbook).toContainText('The whole console is back online.');
  });

  test('Design shows no coach help after a failing run, and the probe tests say they run on a fixed trace', async ({ page }) => {
    await throughDiagnose(page);
    await coach(page).getByRole('textbox').fill('Central, because the ship can still change the plan at the last moment.');
    await press(page, button(page, 'Commit my plan', coach(page)));
    await build(page, /^Central/);
    await expect(instrumentLine(page)).toHaveText(/^Calculated on a fixed trace, not simulated/);
    await expect(coach(page).locator('.coach-ladder')).toHaveCount(0);
    await expect(button(page, 'More help')).toHaveCount(0);
  });

  test('Guard: the link and late-command checks pass Kite’s patch, and cutting one probe off fails it', async ({ page }) => {
    await throughDiagnose(page);
    await coach(page).getByRole('textbox').fill('Delegated, because a plan the probes already hold does not need the link.');
    await press(page, button(page, 'Commit my plan', coach(page)));
    await build(page, /^Delegated/);
    for (const test of [/Cut the link/, /Deliver last/, /Cut probe 7/]) await press(page, room(page).getByRole('button', { name: test }));
    await choose(page, coach(page).getByRole('radio', { name: /^Each probe already holds the plan/ }));
    await press(page, button(page, 'Continue'));
    const record = room(page).getByRole('form', { name: 'Decision record' });
    await record.getByRole('textbox').first().fill('The cause: a live command cannot cross a link that is down. Delegated with an expiry opened 12 of 12 on time, measured on the fixed trace. The cost is that Sophia cannot move the time once a probe is cut off, and I would reverse it if the link never dropped near a dim.');
    await press(page, button(page, 'Save decision record', record));
    await press(page, button(page, 'Continue'));
    await choose(page, room(page).getByRole('radio', { name: /^Decision:/ }));
    await press(page, button(page, 'Cut the link 250 ms before the dim'));
    await expect(room(page).getByText(/^Passed on the fixed trace\./)).toBeVisible();
    await press(page, button(page, 'Deliver last count’s command 500 ms before the dim'));
    await press(page, button(page, 'Cut one probe off before the new plan reaches it, and run to the dim'));
    await expect(room(page).getByText(/^Failed on the fixed trace: probe 7 opened 299 ms after the dim/)).toBeVisible();
  });
});
