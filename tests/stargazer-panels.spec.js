// Dead Air's ship panels, each mounted on its own in a small harness page with a stand-in for the room's ctx, so they
// are tested without the place engine. The harness keeps the products in `window.harness.state` and applies a design
// by saving it, as the room's `applyDesign` does once wired (plan W1).
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Mounts `panelId` from Dead Air's entry. `setup` names the products: `heard` (interview turns), `option` (the design
 * the student has, by option id) with `timeout`, and `guard` for the drill (the decision record line already named).
 */
async function mountPanel(page, panelId, setup = {}, { dark = false } = {}) {
  await page.goto('/robots.txt');
  await page.setContent(`<!DOCTYPE html><html lang="en" class="${dark ? 'dark-mode' : ''}"><head><title>Panel harness</title>
    <link rel="stylesheet" href="/css/voidbound.css"><link rel="stylesheet" href="/css/voidbound-exercise.css">
    <link rel="stylesheet" href="/css/voidbound-panels.css"></head>
    <body><main><h1>Panel harness</h1><div id="place"></div></main></body></html>`);
  await page.evaluate(async ({ panelId, setup }) => {
    const { loadEntry } = await import('/js/voidbound/exercise-registry.mjs');
    const { emptyVoyage } = await import('/js/voidbound/voyage-save.mjs');
    const entry = await loadEntry('dead-air');
    const products = emptyVoyage().products['dead-air'];
    if (setup.option) {
      let model = entry.design.options.find(option => option.id === setup.option).build(entry.design.startingDesign());
      if (setup.timeout) model = entry.design.applyControl(model, 'timeout', setup.timeout);
      if (setup.primaryOn === 'RailB') model = entry.design.applySimple(entry.design.applySimple(model, 'primary', 'RailB'), 'spare', 'RailA');
      Object.assign(products.design, { model, optionId: setup.option, controls: entry.design.controlValues(model) });
      // How ready the spare is kept is the student's choice, which the rack shows only once made.
      if (setup.chosen) products.design.controlsChosen = ['readiness'];
    }
    if (setup.guard) products.guard.brokenLine = { choice: 'decision', correct: true, tries: 1 };
    if (setup.record) {
      const { draftRecord } = await import('/js/voidbound/decision-record.mjs');
      const { qualityTable } = await import('/js/voidbound/quality-table.mjs');
      products.decide.record = { ...draftRecord(entry.content, qualityTable(entry, setup.option, products), setup.option), cost: 'A wait of 8 ticks.', revisitIf: ['both-rails'] };
    }
    if (setup.bet) products.diagnose.prediction = { choice: setup.bet, correct: setup.bet === 'coast-then-stop', tries: 1 };
    const state = { products, view: { heard: new Set(setup.heard ?? []) } };
    const applied = [];
    let mounted;
    const ctx = {
      entry, exercise: entry.content,
      getState: () => state,
      change(mutate) { mutate(state.products); mounted?.update?.(); },
      applyDesign(model) {
        applied.push(model);
        state.products.design.model = model;
        state.products.design.controls = entry.design.controlValues(model);
      },
    };
    mounted = entry.panels[panelId](document.querySelector('#place'), ctx);
    window.harness = { state, applied, mounted, hear(id) { state.view.heard.add(id); mounted.update(); } };
  }, { panelId, setup });
  return page.locator('#place > section');
}

const products = page => page.evaluate(() => structuredClone(window.harness.state.products));

/**
 * Every piece of text the panel shows outside the instrument it hosts and the student's own record lines, leaf by leaf.
 */
const shownTexts = panel => panel.evaluate(root => [...root.querySelectorAll('*')]
  .filter(node => !node.closest('.breaker-instrument, .rack-instrument, .patch-line-text') && node.checkVisibility() && node.children.length === 0)
  .map(node => node.textContent.trim()).filter(text => /\p{L}/u.test(text)));

async function showsOf(page, fn, ...args) {
  return page.evaluate(async ({ fn, args }) => {
    const tables = await import('/js/voidbound/exercises/dead-air-panels.mjs');
    const { deadAir } = await import('/js/voidbound/exercises/dead-air.mjs');
    const context = { guard: deadAir.guard, loop: deadAir.diagnose.questions.find(q => q.id === 'loop-part') };
    return tables[fn](...args.map(arg => (typeof arg === 'string' && arg.startsWith('ctx:') ? context[arg.slice(4)] : arg)));
  }, { fn, args });
}

// ---------------------------------------------------------------- Life-support alarm

test('the alarm panel shows who knows until the crew is heard', async ({ page }) => {
  const panel = await mountPanel(page, 'life-support');
  await expect(panel.getByText('The captain knows what the crew must live through.')).toBeVisible();
  await expect(panel.getByText('Mara knows how long the fans coast.')).toBeVisible();
  await expect(panel.getByRole('radio')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Arm the alarm' })).toBeHidden();
  await page.evaluate(() => window.harness.hear('air-need'));
  await expect(panel.getByRole('radio', { name: 'Either rail fails' })).toBeVisible();
  await expect(panel.getByText('Mara knows how long the fans coast.')).toBeVisible();
});

test('the alarm panel is operable by keyboard and says what changed', async ({ page }) => {
  const panel = await mountPanel(page, 'life-support', { heard: ['air-need', 'coast'] });
  await page.evaluate(() => window.harness.mounted.focus());
  // Test against: the first option takes focus; one arrow down picks "Either rail fails".
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('radio', { name: 'Either rail fails' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(panel.getByRole('radio', { name: 'Since the fans’ last command' })).toBeChecked();
  const ticks = panel.getByRole('slider', { name: 'Ring after' });
  await ticks.focus();
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowRight');
  await expect(ticks).toHaveAttribute('aria-valuetext', '11 ticks');
  await expect(panel.locator('.ship-panel-value')).toHaveText('11 ticks');
  await panel.getByRole('button', { name: 'Arm the alarm' }).press('Enter');
  const status = panel.getByRole('status');
  await expect(status).toHaveText(/^Refused\. The fans coast 10 ticks\. At 11, the air would stand still for 1 tick/);
  await panel.getByRole('button', { name: 'One tick less' }).press('Enter');
  await panel.getByRole('button', { name: 'Arm the alarm' }).press('Enter');
  await expect(status).toHaveText('Armed: either rail, 10 ticks after the fans’ last command.');
  const { card } = await products(page);
  expect(card.stimulus).toEqual({ choice: 'any-rail', correct: true, tries: 1 });
  expect(card.measure).toEqual({ choice: 'from-last-command', correct: true, tries: 2 });
});

test('the alarm panel shows only texts its beat lists', async ({ page }) => {
  const panel = await mountPanel(page, 'life-support', { heard: ['air-need', 'coast'] });
  await panel.getByRole('radio', { name: 'Either rail fails' }).check();
  await panel.getByRole('radio', { name: 'Since the fans’ last command' }).check();
  await panel.getByRole('slider', { name: 'Ring after' }).fill('10');
  await panel.getByRole('button', { name: 'Arm the alarm' }).click();
  // Armed, the panel asks the next beat's question.
  const listed = [...await showsOf(page, 'alarmShows'), ...await showsOf(page, 'alarmQualityShows')];
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

// ---------------------------------------------------------------- Breakers

test('the breaker panel shows loads, not wiring', async ({ page }) => {
  const panel = await mountPanel(page, 'breakers');
  const lamps = panel.getByRole('listitem').filter({ hasText: /controller|sensor|Fans/ });
  await expect(lamps).toHaveCount(4);
  for (const text of await lamps.allTextContents()) {
    expect(text, 'no rail is named beside a load').not.toMatch(/rail/i);
    expect(text, 'before the pull every load is on').toMatch(/on$/);
  }
  await expect(panel.getByText('Locked out')).toBeVisible();
  await expect(panel.getByRole('status')).toHaveText('');
});

test('pulling rail A darkens the controllers, runs the design as found and settles the bet', async ({ page }) => {
  const panel = await mountPanel(page, 'breakers', { bet: 'coast-then-stop' });
  await panel.getByRole('button', { name: 'Pull rail A' }).press('Enter');
  await expect(panel.getByRole('status').last()).toHaveText('Rail A pulled. Off: Primary controller, Spare controller.');
  const lamp = name => panel.getByRole('listitem').filter({ hasText: name });
  await expect(lamp('Primary controller')).toHaveText(/off$/);
  await expect(lamp('Air sensor')).toHaveText(/on$/);
  await expect(panel.getByRole('region', { name: 'Air instrument' })).toContainText('No controller has power.');
  expect((await products(page)).diagnose.ranBroken).toBe(true);
  await expect(panel.getByText(/^Both controllers lose power together\./)).toBeVisible();
  const listed = await showsOf(page, 'breakerDiagnoseShows', ['Primary controller', 'Spare controller'],
    'Both controllers lose power together. No command reaches the fans, so they coast for ten ticks and stop.');
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

test('the drill: Mara’s drill passes, the other rail passes, each rail in turn catches the patch, Kite repairs', async ({ page }) => {
  const panel = await mountPanel(page, 'drill-breakers', { option: 'passive-redundancy', guard: true });
  // The panel's own status line comes after the instrument it hosts, which has a status of its own.
  const status = panel.getByRole('status').last();
  await panel.getByRole('button', { name: 'Watch Mara’s drill' }).click();
  await expect(status).toHaveText('Passed. The spare took over.');
  await panel.getByRole('button', { name: 'Pull rail B' }).click();
  await expect(status).toHaveText(/^Passed\. This check never cuts rail A/);
  await expect(panel.getByRole('button', { name: 'Ask Kite to repair' })).toBeHidden();
  await panel.getByRole('button', { name: 'Pull each rail in turn' }).click();
  await expect(status).toHaveText('Failed on rail A: no controller has power until the rail returns.');
  await panel.getByRole('button', { name: 'Ask Kite to repair' }).click();
  await expect(status).toHaveText(/^Kite’s repair passed/);
  await expect(panel.getByText(/^You caught a shared power rail\./)).toBeVisible();
  const { guard } = await products(page);
  expect(guard.checks.map(run => [run.checkId, run.passed])).toEqual([
    ['drill', true], ['other-rail', true], ['each-rail', false], ['each-rail', true]]);
  expect(guard.done).toBe(true);
});

for (const [primaryOn, shared, other] of [['RailA', 'A', 'B'], ['RailB', 'B', 'A']]) {
  test(`the drill with the primary on rail ${shared}: pulling rail ${shared} alone catches the patch, narrower than the alarm`, async ({ page }) => {
    const panel = await mountPanel(page, 'drill-breakers', { option: 'passive-redundancy', guard: true, primaryOn });
    const status = panel.getByRole('status').last();
    await expect(panel.getByRole('button', { name: /^Pull / })).toHaveText(['Pull rail A', 'Pull rail B', 'Pull each rail in turn']);
    await panel.getByRole('button', { name: `Pull rail ${other}` }).click();
    await expect(status).toHaveText(new RegExp(`^Passed\\. This check never cuts rail ${shared}`));
    await panel.getByRole('button', { name: `Pull rail ${shared}` }).click();
    await expect(status).toHaveText(`Failed on rail ${shared}: no controller has power until the rail returns. This pull found Kite’s patch. The alarm says either rail, so the repair is checked on each.`);
    await panel.getByRole('button', { name: 'Ask Kite to repair' }).click();
    await expect(status).toHaveText(/^Kite’s repair passed/);
    const { guard } = await products(page);
    expect(guard.checks).toEqual([
      { checkId: 'other-rail', passed: true }, { checkId: 'shared-rail', passed: false, narrow: true }, { checkId: 'each-rail', passed: true }]);
    expect(guard.done).toBe(true);
  });
}

test('Kite’s patch beside the record: marking the decision line', async ({ page }) => {
  const panel = await mountPanel(page, 'patch-review', { option: 'passive-redundancy', record: true });
  await expect(panel.getByText(/^I started the spare on rail A/)).toBeVisible();
  await panel.getByRole('button', { name: 'Driver' }).click();
  await expect(panel.getByRole('status')).toHaveText(/^The driver still says what the crew needs/);
  await panel.getByRole('button', { name: 'Decision' }).press('Enter');
  await expect(panel.getByRole('status')).toHaveText(/^Your decision put the copies on different rails/);
  expect((await products(page)).guard.brokenLine).toEqual({ choice: 'decision', correct: true, tries: 2 });
  const lines = await page.evaluate(async () => {
    const { recordLines } = await import('/js/voidbound/decision-record.mjs');
    const { deadAir } = await import('/js/voidbound/exercises/dead-air.mjs');
    return recordLines(window.harness.state.products.decide.record, deadAir);
  });
  const words = await page.evaluate(() => {
    const { products } = window.harness.state;
    return import('/js/voidbound/exercise-registry.mjs').then(r => r.loadEntry('dead-air')).then(e => e.guardWords(products.design.model, products.design.controls));
  });
  const listed = (await showsOf(page, 'patchShows', 'ctx:guard', words, lines)).map(line => (typeof line === 'string' ? line : line.text));
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

test('the armed alarm asks which quality it protects', async ({ page }) => {
  const panel = await mountPanel(page, 'life-support', { heard: ['air-need', 'coast'] });
  await expect(panel.getByRole('group', { name: 'This alarm protects' })).toBeHidden();
  await panel.getByRole('radio', { name: 'Either rail fails' }).check();
  await panel.getByRole('radio', { name: 'Since the fans’ last command' }).check();
  await panel.getByRole('slider', { name: 'Ring after' }).fill('10');
  await panel.getByRole('button', { name: 'Arm the alarm' }).click();
  await panel.getByRole('radio', { name: 'Energy' }).check();
  await expect(panel.getByRole('status')).toHaveText(/^Power matters to Mara/);
  await panel.getByRole('radio', { name: 'Availability' }).check();
  await expect(panel.getByRole('status')).toHaveText(/^Right: the air must keep being commanded/);
  expect((await products(page)).card.quality).toEqual({ choice: 'availability', correct: true, tries: 2 });
  const listed = [...await showsOf(page, 'alarmShows'), ...await showsOf(page, 'alarmQualityShows')];
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

// ---------------------------------------------------------------- Controller rack

test('the dial shows only the measured wait and power; nothing for a short timeout’s cost', async ({ page }) => {
  const panel = await mountPanel(page, 'controller-rack', { option: 'passive-redundancy', chosen: true });
  const dial = panel.getByRole('slider', { name: 'Heartbeat timeout' });
  await dial.focus();
  await page.keyboard.press('Home');
  const status = panel.getByRole('status');
  await expect(status).toHaveText('Heartbeat timeout 2 ticks: longest wait over both cuts 6 ticks, power 4 W.');
  // The panel's own words, the instrument it holds aside.
  const numbers = (await panel.evaluate(root => [...root.children].filter(node => !node.matches('.rack-instrument')).map(node => node.innerText).join(' '))).match(/\d+/g);
  expect([...new Set(numbers)].sort()).toEqual(['2', '4', '6']);
  expect((await products(page)).design.controls.timeout).toBe(2);
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
  await expect(status).toHaveText('Heartbeat timeout 7 ticks: longest wait over both cuts 12 ticks, power 4 W. The fans would wait 12 ticks, past their 10.');
});

test('the dial has a keyboard equivalent and a visible unit, and is absent when both decide', async ({ page }) => {
  const panel = await mountPanel(page, 'controller-rack', { option: 'passive-redundancy', timeout: 5, chosen: true });
  await expect(panel.locator('.ship-panel-value')).toHaveText('5 ticks');
  await panel.getByRole('button', { name: 'One tick shorter' }).press('Enter');
  await expect(panel.locator('.ship-panel-value')).toHaveText('4 ticks');
  await expect(panel.getByRole('slider', { name: 'Heartbeat timeout' })).toHaveAttribute('aria-valuetext', '4 ticks');
  await panel.getByRole('radio', { name: 'Both decide' }).check();
  await expect(panel.getByRole('status')).toHaveText('Both decide: longest wait over both cuts 2 ticks, power 6 W.');
  await expect(panel.getByRole('slider', { name: 'Heartbeat timeout' })).toBeHidden();
  const { design } = await products(page);
  expect(design.controlsChosen).toContain('readiness');
  expect(design.controls).toEqual({ readiness: 'active', timeout: 4 });
});

test('the rack moves a controller by keyboard and works at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const panel = await mountPanel(page, 'controller-rack', { option: 'as-found' });
  const spare = panel.getByRole('group', { name: 'Spare controller plugged into' });
  await spare.getByRole('radio', { name: 'Rail B' }).check();
  await expect(panel.getByRole('status')).toHaveText('Spare controller moved to rail B.');
  const recognised = await page.evaluate(() => window.harness.state.products.design.model.tacticApplications[0].request.replicas[0].host);
  expect(recognised).toBe('RailB');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
  const listed = await showsOf(page, 'rackShows', { moved: { unit: 'spare', socket: 'RailB' }, timeout: { ticks: 4, wait: 8, watts: 4 } });
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

// ---------------------------------------------------------------- Loop schematic

test('the schematic answers which part rail A took out', async ({ page }) => {
  const panel = await mountPanel(page, 'loop-schematic');
  await panel.getByRole('button', { name: 'Actuator: the fans' }).click();
  await expect(panel.getByRole('status')).toHaveText(/^The fans run on reserve power/);
  await panel.getByRole('button', { name: 'Controller: the oxygen controllers' }).press('Enter');
  await expect(panel.getByRole('status')).toHaveText(/^Right\. Rail A took out the part that decides/);
  expect((await products(page)).diagnose.questions['loop-part']).toEqual({ choice: 'controller', correct: true, tries: 2 });
  const listed = await showsOf(page, 'loopShows', 'ctx:loop');
  for (const text of await shownTexts(panel)) expect(listed, text).toContain(text);
});

// ---------------------------------------------------------------- Every panel: accessibility, themes, print

const everyPanel = [
  ['life-support', { heard: ['air-need', 'coast'] }],
  ['breakers', {}],
  ['drill-breakers', { option: 'passive-redundancy', guard: true }],
  ['controller-rack', { option: 'passive-redundancy' }],
  ['loop-schematic', {}],
  ['patch-review', { option: 'passive-redundancy', record: true }],
];

for (const dark of [false, true]) {
  for (const width of [1366, 375]) {
    test(`every panel passes axe ${dark ? 'in dark mode' : 'in light mode'} at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const [panelId, setup] of everyPanel) {
        await mountPanel(page, panelId, setup, { dark });
        const results = await new AxeBuilder({ page }).include('#place').withTags(AXE_TAGS).analyze();
        expect(results.violations.map(v => `${panelId}: ${v.id} ${v.nodes.map(n => n.target).join(' ')}`)).toEqual([]);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, panelId).toBe(0);
      }
    });
  }
}

test('panels are hidden in print', async ({ page }) => {
  for (const [panelId, setup] of everyPanel) {
    const panel = await mountPanel(page, panelId, setup, { dark: true });
    await page.emulateMedia({ media: 'print' });
    await expect(panel, panelId).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
  }
});
