// Exercise 4 of Stargazer, Last Light: its own views in a browser. The frame instrument, the ranked scenario cards
// and the buffer plan are mounted on a page with the game's own modules, as the shared steps mount them, and the
// exercise is played from the bridge, by keyboard.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { room, press, choose, openNextExercise, interviewEveryone } = require('./helpers/stargazer-game');

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// A page of the site emptied to a main region with the game's own stylesheets, so the game's opening film and
// dialogs neither cover nor make inert what is mounted.
async function hostPage(page) {
  await page.goto('/cookies/');
  await page.evaluate(() => {
    for (const link of document.querySelectorAll('link[rel="stylesheet"], style')) link.remove();
    for (const href of ['/css/voidbound.css', '/css/voidbound-exercise.css']) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
    }
    const main = document.createElement('main');
    main.id = 'host';
    document.body.replaceChildren(main);
  });
  await page.waitForFunction(() => [...document.styleSheets].length >= 2);
}

async function axeViolations(page, selector) {
  const result = await new AxeBuilder({ page }).include(selector).withTags(AXE_TAGS).analyze();
  return result.violations.map(violation => violation.id + ': ' + violation.nodes.map(node => node.target.join(' ')).join(', '));
}

/** Mounts the frame instrument for a frame plan of the design, in a labelled region of its own. */
async function mountFrame(page, frame) {
  await page.evaluate(async plan => {
    const host = document.createElement('section');
    host.id = 'frame-under-test';
    host.className = 'design-instrument';
    host.setAttribute('aria-label', 'Frame instrument');
    document.querySelector('#host').append(host);
    const [{ mountFrameInstrument }, { frameReadout }, { measure }, design] = await Promise.all([
      import('/js/voidbound/frame-instrument.mjs'), import('/js/voidbound/frame-readout.mjs'),
      import('/js/voidbound/measure-frame.mjs'), import('/js/voidbound/exercises/last-light-design.mjs'),
    ]);
    const model = design.withFrame(design.startingDesign(), plan);
    mountFrameInstrument(host).show(frameReadout(measure(model, { stimulusId: 'frame' })));
  }, frame);
  return page.locator('#frame-under-test');
}

/** Mounts one of Last Light's views with a context like the room's: saved products, pins, and change(). */
async function mountView(page, view, { pins = [] } = {}) {
  await page.evaluate(async ({ which, pinned }) => {
    const host = document.createElement('section');
    host.id = 'view-under-test';
    host.setAttribute('aria-label', 'Last Light view');
    // Design shows a committed plan's result under it, after the plan's form (step-design.mjs ctx.planResult).
    const planResult = document.createElement('div');
    document.querySelector('#host').append(host, planResult);
    const [{ lastLight, lastLightScenario }, views, { crewScenario }, { emptyProducts }] = await Promise.all([
      import('/js/voidbound/exercises/last-light.mjs'), import('/js/voidbound/exercises/last-light-views.mjs'),
      import('/js/voidbound/crew-dialogue.mjs'), import('/js/voidbound/voyage-save.mjs'),
    ]);
    const products = emptyProducts();
    const pinSet = new Set(pinned);
    let mounted;
    const ctx = {
      planResult,
      exercise: lastLight, scenario: lastLightScenario(crewScenario(3)), handbook: { introduce() {} },
      getState: () => ({ products, view: { pins: pinSet } }),
      change(mutate) { mutate(products); mounted.update?.(); },
      commitPlan(plan) { products.design.plans.push(plan); mounted.update?.(); },
    };
    window.lastLightProducts = products;
    mounted = which === 'card' ? views.mountRankedCards(host, ctx) : views.mountBufferPlan(host, ctx);
  }, { which: view, pinned: pins });
  return page.locator('#view-under-test');
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await hostPage(page);
});

test('the frame instrument says what happened in one sentence and holds every number in a table', async ({ page }) => {
  const frame = await mountFrame(page, { connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled' });
  await expect(frame.getByRole('status')).toHaveText('Crew air finished at tick 2 and pod air at tick 4, exactly on its deadline. ' +
    'The voice channel ran sampled and finished at tick 5, the charts in full at tick 9.');
  await frame.getByText('The frame job by job').click();
  const rows = frame.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(2)).toContainText(['Pod air', 'in full', 'tick 2', 'tick 4', 'tick 4', 'Yes'].join(''));
  await expect(frame.getByText('Frame shown in full.')).toBeVisible();
  expect(await axeViolations(page, '#frame-under-test')).toEqual([]);
});

test('a late job is named late in words and hatched, never by colour alone', async ({ page }) => {
  const frame = await mountFrame(page, { connection: 'call-for-pod-air', scheduling: 'deadline' });
  await expect(frame.locator('.frame-row.is-late .frame-label')).toHaveText('The charts, in full: ticks 7 to 11, due 10, late');
  await expect(frame.getByRole('definition').first()).toHaveText('The charts');
  const hatch = await frame.locator('.frame-row.is-late .frame-bar').evaluate(node => getComputedStyle(node).backgroundImage);
  expect(hatch).toContain('repeating-linear-gradient');
});

test('the frame sweeps tick by tick, and Pause shows the whole frame at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const frame = await mountFrame(page, { connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled', charts: 'sampled' });
  await expect(frame.getByText(/^Playing the frame: tick \d+\.$/)).toBeVisible();
  const pause = frame.getByRole('button', { name: 'Pause', exact: true });
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByText('Frame shown in full.')).toBeVisible();
});

test('the frame prints in the light palette', async ({ page }) => {
  const frame = await mountFrame(page, { connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled' });
  await page.emulateMedia({ media: 'print' });
  const colours = await frame.locator('.frame-sentence').evaluate(node => [getComputedStyle(node).color, getComputedStyle(node).backgroundColor]);
  expect(colours).toEqual(['rgb(17, 17, 17)', 'rgb(255, 255, 255)']);
  await expect(frame.locator('.frame-controls')).toBeHidden();
});

test('the crew’s cards wait for a quote, move by keyboard, and open Sophia’s measure once the air cards lead', async ({ page }) => {
  const empty = await mountView(page, 'card');
  await expect(empty.getByText('The crew’s four cards appear here once you have pinned a quote in the crew interviews.')).toBeVisible();
  await page.evaluate(() => document.querySelector('#view-under-test').remove());

  const view = await mountView(page, 'card', { pins: ['last-light-first'] });
  const cards = view.getByRole('list').first().getByRole('listitem');
  await expect(cards.first()).toContainText('Malik Wright');
  await view.getByRole('button', { name: 'Check my ranking' }).click();
  await expect(view.getByRole('status').first()).toHaveText('Both air cards keep people breathing; the voice channel and the charts can run sampled. Put the two air cards first.');
  await expect(view.getByLabel('Response measure for the charts')).toBeHidden();

  // Crew air up one, then pod air up three: both air cards first.
  await view.getByRole('button', { name: 'Move up: Captain Minho Ko’s card' }).click();
  await expect(view.getByRole('button', { name: 'Move up: Captain Minho Ko’s card' })).toBeDisabled();
  for (let step = 0; step < 2; step += 1) await view.getByRole('button', { name: 'Move up: Mara Chawla’s card' }).press('Enter');
  await expect(view.getByRole('button', { name: 'Move up: Mara Chawla’s card' })).toBeFocused();
  await view.getByRole('button', { name: 'Check my ranking' }).click();
  await expect(view.getByRole('status').first()).toContainText('Both air cards come first');

  const measure = view.getByLabel('Response measure for the charts');
  await measure.fill('The charts finish within 10 ticks, and Sophia hears about every sampled position.');
  await view.getByRole('button', { name: 'Compare with the checklist' }).click();
  await expect(view.getByText('The measure the card keeps: The charts finish within 10 ticks of the report, and Sophia is told about every position that is not charted in full.')).toBeVisible();
  await expect(view.getByRole('checkbox', { name: 'Has a limit in ticks' })).toBeFocused();
  const saved = await page.evaluate(() => window.lastLightProducts.card);
  expect(saved.ranking).toMatchObject({ order: ['crew-air', 'pod-air', 'voice', 'charts'], correct: true, tries: 2 });
  expect(saved.written).toMatchObject({ compared: true });
  expect(await axeViolations(page, '#view-under-test')).toEqual([]);
});

test('the buffer plan distinguishes a missed deadline from the first lost position', async ({ page }) => {
  const view = await mountView(page, 'plan');
  await view.getByRole('radio', { name: 'Frame 8', exact: true }).check();
  const commit = view.getByRole('button', { name: 'Commit my prediction' });
  await commit.click();
  await expect(view.getByRole('status')).toContainText('Predict the first late chart');
  await view.getByRole('radio', { name: 'In frame 8', exact: true }).check();
  await view.getByRole('radio', { name: /both move to frame 17/ }).check();
  await commit.click();
  const result = page.getByRole('region', { name: /What the buffer buys/ });
  await expect(result).toBeFocused();
  await expect(result).toContainText('Where did the fourth chart tick go in frame 1?');
  await expect(result).toContainText('The eighth tick fits exactly.');
  await expect(result).toContainText(/lost in frame 9.*loses a position in frame 17/);
  await expect(result).toContainText('The first deadline still fails.');
  expect(await axeViolations(page, '#view-under-test')).toEqual([]);
  expect(await axeViolations(page, '.buffer-result')).toEqual([]);
});

test.describe('in the game', () => {
  test('a keyboard path through Last Light in the game, from the bridge to the docking', async ({ page }) => {
    const button = (name, scope = room(page)) => scope.getByRole('button', { name, exact: true });
    const coach = room(page).getByRole('complementary', { name: 'Coach' });
    await openNextExercise(page, 'keep-watching');
    // The three decisions called in, read in exercise order.
    for (let item = 0; item < 3; item++) await press(page, room(page).getByRole('button', { name: 'Mark as read' }).first());
    await press(page, button('Crew interviews'));
    await interviewEveryone(page);
    const card = name => room(page).locator('li').filter({ hasText: name }).first();
    await press(page, card('Captain Minho Ko').getByRole('button', { name: /Move up/ }));
    for (let step = 0; step < 2; step++) await press(page, card('Mara Chawla').getByRole('button', { name: /Move up/ }));
    await press(page, button('Check my ranking'));
    await room(page).getByRole('textbox', { name: /Response measure for the charts/ })
      .fill('The charts finish within 10 ticks of the report, and Sophia is told about every position not charted in full.');
    await press(page, button('Compare with the checklist'));
    for (const box of await room(page).locator('[data-step-body] input[type=checkbox]').all()) await choose(page, box);
    await press(page, button('Continue'));
    await choose(page, room(page).getByRole('radio', { name: 'No: the order still puts pod air last.' }));
    await press(page, room(page).getByRole('button', { name: /^Run/ }).first());
    await choose(page, room(page).getByRole('radio', { name: /^The tracker calls each job in turn/ }));
    await press(page, button('Continue'));
    await choose(page, coach.getByRole('radio', { name: 'Frame 1', exact: true }));
    await choose(page, coach.getByRole('radio', { name: 'In frame 9', exact: true }));
    await choose(page, coach.getByRole('radio', { name: /Only the first loss moves to frame 17/ }));
    await press(page, button('Commit my prediction', coach));
    await expect(room(page).getByRole('region', { name: /What the buffer buys/ })).toContainText('first chart is late in frame 1');
    await choose(page, coach.getByRole('radio', { name: 'Earliest deadline first' }));
    await choose(page, coach.getByRole('radio', { name: /docking calls pod air$/ }).last());
    await choose(page, coach.getByRole('group', { name: 'The charts run' }).getByRole('radio', { name: /Sampled/ }));
    await choose(page, coach.getByRole('radio', { name: /^Every report now waits at the processor together/ }));
    await press(page, button('Continue'));
    const record = room(page).getByRole('form', { name: 'Decision record' });
    await record.getByRole('textbox', { name: /who gets less/ })
      .fill('Pod air finishes at tick 4. Sophia agreed to sampled charts if she is told which positions lost detail.');
    await choose(page, record.getByRole('checkbox', { name: 'Sophia needs every position charted in full' }));
    await press(page, button('Save decision record', record));
    await press(page, button('Continue'));
    await press(page, room(page).getByRole('button', { name: /^Replay the docking frame and read/ }));
    await expect(room(page).getByText(/Can docking tell that the work finished/)).toBeVisible();
    await expect(room(page).getByText(/From your decision record/)).toBeHidden();
    await press(page, room(page).getByRole('button', { name: /I expect no reply before the hatch opens/ }));
    await expect(room(page).getByText(/^Failed: docking no longer calls pod air/)).toBeVisible();
    await press(page, button('Ask Kite to repair'));
    await press(page, button('Continue'));
    // The voice channel ran in full, so the docking passage is the open channel.
    const film = page.locator('#story-film');
    await press(page, button('Play scene', film));
    await expect(film).toContainText('You kept the channel open.');
    await press(page, button('Skip scene', film));
    // Then comes the film of the archive, which leads into the last exercise.
    const archive = page.getByRole('dialog', { name: 'The Other Astronomers', exact: true });
    await expect(archive).toBeVisible();
    await press(page, button('Skip clip', archive));
    await expect(page.getByRole('dialog', { name: 'The Builders’ Machine' })).toBeVisible();
  });
});
