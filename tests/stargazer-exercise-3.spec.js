// Exercise 3 of Stargazer, Keep Watching the Star. Its own parts are tested on the Stargazer page (the stream
// instrument, and the card and plan views the shared steps do not build, each mounted in a fixture with the game's
// own modules and stylesheets), and the exercise is played from the bridge, by keyboard.
const { test, expect } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { contrastOnPaper } = require('./print-helpers');
const { room, press, choose, openNextExercise, interviewEveryone } = require('./helpers/stargazer-game');

const PAGE = '/games/stargazer/';

// A modal fixture above the game's opening, in the room's night palette, holding the mounted parts; as the newest
// modal dialog it is the one part of the page that is not inert.
async function openFixture(page) {
  await page.goto(PAGE);
  await page.addStyleTag({ url: '/css/voidbound-stream-instrument.css' });
  await page.addStyleTag({ content: '#kw-fixture { width: min(60em, 95vw); max-height: 95vh; padding: 1em; background: #081524; color: #f5f9ff; }' });
  await page.evaluate(() => {
    const fixture = document.createElement('dialog');
    fixture.id = 'kw-fixture';
    fixture.setAttribute('aria-label', 'Keep Watching the Star fixture');
    document.body.append(fixture);
    fixture.showModal();
  });
  return page.locator('#kw-fixture');
}

/** Mounts the stream instrument and shows `optionId`'s run of `stimulusId`; `window.kwShow` shows another. */
async function mountInstrument(page, optionId = 'as-found', stimulusId = 'stall') {
  await page.evaluate(async ({ optionId, stimulusId }) => {
    const { entry } = await import('/js/voidbound/exercises/keep-watching-entry.mjs');
    const section = document.createElement('section');
    section.setAttribute('aria-label', entry.instrument.label);
    document.querySelector('#kw-fixture').append(section);
    const gauge = entry.instrument.mount(section);
    window.kwShow = (id, stimulus) => {
      const design = entry.design.options.find(option => option.id === id).build(entry.design.startingDesign());
      gauge.show(entry.instrument.readout(entry.measuring.measure(design, { stimulusId: stimulus }), design));
    };
    window.kwShow(optionId, stimulusId);
  }, { optionId, stimulusId });
  return page.getByRole('region', { name: 'Stream instrument' });
}

/** Mounts one of the exercise's views with a context that keeps the products in the page, as the room does. */
async function mountView(page, view, { pins = ['kw-light-need', 'kw-archive-stops'], heard = pins } = {}) {
  await page.evaluate(async ({ view, pins, heard }) => {
    const { entry } = await import('/js/voidbound/exercises/keep-watching-entry.mjs');
    const { keepWatchingScenario } = await import('/js/voidbound/exercises/keep-watching.mjs');
    const products = {
      card: { stimulus: null, measure: null, quality: null, written: null, ranking: null },
      diagnose: { prediction: null, ranBroken: true, questions: {} },
      design: { model: null, controls: {}, controlsChosen: [], optionId: null, meetsCard: false, answers: {}, why: null, plans: [], runs: [] },
      decide: { draft: null, record: null, evidenceRun: null, sheetWritten: false, predictions: {} },
      guard: { brokenLine: null, checks: [], done: false },
    };
    const state = { voyage: {}, products, view: { pins: new Set(pins), heard: new Set(heard) } };
    const container = document.createElement('div');
    // Design shows a committed plan's result under it, after the plan's form (step-design.mjs ctx.planResult).
    const planResult = document.createElement('div');
    document.querySelector('#kw-fixture').append(container, planResult);
    let mounted;
    const ctx = {
      planResult,
      exercise: entry.content, entry, scenario: keepWatchingScenario({ id: 'x', stakeholders: [], goals: [] }),
      getState: () => state,
      change(mutate) { mutate(state.products, state.voyage); mounted?.update?.(); },
      commitPlan(plan) { state.products.design.plans.push(plan); },
      handbook: {
        termButton(id, text) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = text;
          return button;
        },
        introduce() {},
      },
      interview() {},
    };
    mounted = entry.views[view](container, ctx);
    mounted.update?.();
    window.kwState = state;
    window.kwView = mounted;
    window.kwBuild = id => {
      state.products.design.model = entry.design.options.find(option => option.id === id).build(entry.design.startingDesign());
      mounted.update?.();
    };
  }, { view, pins, heard });
}

test.describe('Keep Watching the Star: its own parts', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('the stream instrument shows the stall, pauses its sweep and lists every window', async ({ page }) => {
    await openFixture(page);
    const instrument = await mountInstrument(page);
    await expect(instrument.getByRole('status')).toHaveText('During the stall guidance’s readings were up to 2,010 ms old; the archive was complete, its worst reading 2,000 ms late.');
    // The sweep names the window it is on, and Pause stops it with every bar shown.
    await expect(instrument.locator('.stream-now')).toHaveText(/^Window \d\.\d to \d\.\d s: guidance /);
    const pause = instrument.getByRole('button', { name: 'Pause the sweep' });
    await pause.focus();
    await page.keyboard.press('Enter');
    await expect(instrument.getByRole('button', { name: 'Play the sweep' })).toHaveAttribute('aria-pressed', 'true');
    await expect(instrument.locator('.stream-bar.is-now')).toHaveCount(0);
    await expect(instrument.locator('.stream-now')).toHaveText('');
    // The same run as a table: one row per window of 200 ms.
    await instrument.getByText('The run window by window').click();
    const rows = instrument.getByRole('table').locator('tbody tr');
    await expect(rows).toHaveCount(30);
    await expect(rows.nth(5)).toHaveText(/1\.0 to 1\.2 s\s*2,010 ms old\s*2,000 ms late/);
    // As found, the dispatcher's backlog keeps guidance over its limit from second 1 to the end of the run (Studio run).
    await expect(instrument.locator('.stream-row--guidance .stream-bar.is-over')).toHaveCount(25);
    await instrument.getByText('What this assumes').click();
    await expect(instrument.getByText(/recalibration job that holds it for two seconds/)).toBeVisible();
  });

  test('the timeline’s sentence changes when the dispatcher’s calls are reordered', async ({ page }) => {
    await openFixture(page);
    const instrument = await mountInstrument(page, 'as-found');
    const status = instrument.getByRole('status');
    await expect(status).toContainText('up to 2,010 ms old');
    await page.evaluate(() => window.kwShow('reordered', 'stall'));
    await expect(status).toHaveText('During the stall guidance’s readings were up to 1,985 ms old; the archive was complete, its worst reading 2,025 ms late.');
    await page.evaluate(() => window.kwShow('publish-subscribe', 'stall'));
    await expect(status).toHaveText('Guidance stayed fresh, every reading at most 10 ms old; the archive was complete and caught up by second 5.');
    await expect(instrument.locator('.stream-row--guidance .stream-bar.is-over')).toHaveCount(0);
  });

  test('with reduced motion the instrument shows every bar at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openFixture(page);
    const instrument = await mountInstrument(page);
    await expect(instrument.getByRole('status')).toContainText('2,010 ms old');
    await expect(instrument.locator('.stream-bar')).toHaveCount(60);
    await expect(instrument.locator('.stream-bar.is-now')).toHaveCount(0);
  });

  test('the card view: a keyboard path from the stimulus to the model answer and the quality', async ({ page }) => {
    await openFixture(page);
    await mountView(page, 'card');
    const fixture = page.locator('#kw-fixture');
    await expect(fixture.getByRole('heading', { name: 'Malik’s card' })).toBeVisible();
    await fixture.getByRole('radio', { name: /The archive stalls/ }).check();
    await expect(fixture.getByText(/Right\. The stall is the event/)).toBeVisible();
    const measure = fixture.getByRole('textbox', { name: 'Response measure' });
    await expect(measure).toHaveAttribute('placeholder', 'What a test of guidance would count, with its limit and unit');
    // Comparing with nothing written says so, and keeps focus in the field.
    await fixture.getByRole('button', { name: 'Compare with the model answer' }).click();
    await expect(fixture.getByText('Write a response measure first, then compare it with the model answer.')).toBeVisible();
    await expect(measure).toBeFocused();
    await page.keyboard.type('Every reading guidance uses is under 200 ms old.');
    await fixture.getByRole('button', { name: 'Compare with the model answer' }).press('Enter');
    await expect(fixture.getByText('Every guidance update is at most 200 ms old, and no gap between updates exceeds 200 ms.')).toBeVisible();
    await fixture.getByRole('checkbox', { name: /Names what a test counts/ }).check();
    await fixture.getByRole('checkbox', { name: 'Gives a limit with a unit' }).check();
    await fixture.getByRole('checkbox', { name: /Covers both/ }).check();
    await fixture.getByRole('button', { name: 'Put the model answer on the card' }).press('Enter');
    // Feedback starts from the student's own mark: they marked "covers both", and their words name no gap.
    await expect(fixture.getByText(/You marked “Covers both/)).toBeVisible();
    expect(await page.evaluate(() => window.kwState.products.card.written.measure)).toBe('Every reading guidance uses is under 200 ms old.');
    await fixture.getByRole('radio', { name: 'Timeliness' }).check();
    await expect(fixture.getByRole('heading', { name: 'Timeliness, from Malik' })).toBeVisible();
    await expect(fixture.getByRole('heading', { name: 'Completeness, from Sophia' })).toBeVisible();
    expect(await page.evaluate(() => window.kwView.missing())).toMatchObject({ text: 'Name the quality of Malik’s card.' });
  });

  test('the plan view commits both connections by keyboard and compares them with the design', async ({ page }) => {
    await openFixture(page);
    await mountView(page, 'plan');
    const fixture = page.locator('#kw-fixture');
    await fixture.getByRole('button', { name: 'Commit my plan' }).click();
    await expect(fixture.getByText('Mark all three for both connections, then commit.')).toBeVisible();
    for (const connection of ['archive', 'guidance']) {
      const group = fixture.getByRole('group', { name: `The connection that brings ${connection === 'archive' ? 'the archive' : 'guidance'} its readings` });
      await group.getByRole('radio', { name: 'No' }).check();
      await group.getByRole('spinbutton', { name: 'How many readings can it hold?' }).fill(connection === 'archive' ? '64' : '16');
      await group.getByRole('radio', { name: 'the new reading is dropped' }).check();
    }
    await fixture.getByRole('button', { name: 'Commit my plan' }).press('Enter');
    expect(await page.evaluate(() => window.kwState.products.design.plans.length)).toBe(1);
    await page.evaluate(() => window.kwBuild('publish-subscribe'));
    await expect(fixture.getByText('To the archive: built as you planned.')).toBeVisible();
    await expect(fixture.getByText(/To guidance: you planned that the sender does not wait, it holds 16 readings/)).toBeVisible();
    // Design's own Revise button asks the view to fill its form with the latest plan.
    await page.evaluate(() => window.kwView.revise(window.kwState.products.design.plans.at(-1)));
    await expect(fixture.getByRole('spinbutton', { name: 'How many readings can it hold?' }).nth(1)).toHaveValue('16');
  });

  test('the instrument and the exercise’s own views pass the WCAG 2.2 AA audit', async ({ page }) => {
    await openFixture(page);
    await mountInstrument(page);
    await mountView(page, 'card');
    await mountView(page, 'plan');
    await page.locator('#kw-fixture').getByText('The run window by window').click();
    await auditInteractiveState(page, 'Keep Watching the Star parts', { include: '#kw-fixture' });
  });

  test('printed, the instrument comes out in the light palette with AA contrast', async ({ page }) => {
    await openFixture(page);
    await mountInstrument(page);
    await page.emulateMedia({ media: 'print' });
    const instrument = page.locator('#kw-fixture .stream-instrument');
    for (const part of ['.stream-sentence', '.stream-numbers dd', '.stream-numbers dt', '.stream-row-label', '.stream-limit']) {
      expect(await contrastOnPaper(instrument.locator(part).first()), part).toBeGreaterThanOrEqual(4.5);
    }
    await expect(instrument.locator('.stream-pause')).toBeHidden();
  });
});

test.describe('Keep Watching the Star in the game', () => {
  const button = (name, scope) => scope.getByRole('button', { name, exact: true });
  const coach = page => room(page).getByRole('complementary', { name: 'Coach' });
  const sentence = page => room(page).locator('.stream-sentence');

  /** Listen and Diagnose by keyboard, from the bridge after A New Instrument. */
  async function throughDiagnose(page, options) {
    await openNextExercise(page, 'new-instrument', options);
    await press(page, button('Crew interviews', room(page)));
    await interviewEveryone(page);
    await choose(page, room(page).getByRole('radio', { name: /^The archive stalls/ }));
    await room(page).getByRole('textbox', { name: 'Response measure' }).fill('Every reading guidance steers by is at most 200 ms old, with no gap over 200 ms.');
    await press(page, button('Compare with the model answer', room(page)));
    for (const box of await room(page).locator('.kw-compare input[type=checkbox]').all()) await choose(page, box);
    await press(page, button('Put the model answer on the card', room(page)));
    await choose(page, room(page).getByRole('group', { name: /Quality: which quality is Malik’s card about/ }).getByLabel('Timeliness'));
    await press(page, button('Continue', room(page)));
    await choose(page, room(page).getByRole('radio', { name: /^It gets nothing new for about two seconds/ }));
    await press(page, button('Run the archive’s stall', room(page)));
    await choose(page, room(page).getByRole('radio', { name: /^The dispatcher waits for the archive’s reply/ }));
    await press(page, button('Continue', room(page)));
  }

  /** Design's plan, by keyboard: neither connection waits, each holds 64, a full one drops the new reading. */
  async function commitPlan(page) {
    for (const connection of ['the archive', 'guidance']) {
      const group = coach(page).getByRole('group', { name: `The connection that brings ${connection} its readings` });
      await choose(page, group.getByRole('radio', { name: 'No' }));
      await group.getByRole('spinbutton').fill('64');
      await choose(page, group.getByRole('radio', { name: 'the new reading is dropped' }));
    }
    await press(page, button('Commit my plan', coach(page)));
  }

  async function simple(page) {
    const toggle = button('Use simple controls', room(page));
    if (await toggle.getAttribute('aria-pressed') !== 'true') await press(page, toggle);
    return room(page).getByRole('group', { name: 'Simple controls' });
  }

  test('one keyboard path from Listen to Guard', async ({ page }) => {
    await throughDiagnose(page);
    await commitPlan(page);
    await choose(page, (await simple(page)).getByRole('radio', { name: /^Publish readings to subscribers/ }));
    await expect(sentence(page)).toHaveText(/^Guidance stayed fresh/);
    await choose(page, coach(page).getByRole('group', { name: 'The style you claim for your design' }).getByLabel('Publish–subscribe'));
    await choose(page, coach(page).getByRole('radio', { name: /^Nothing between the collector and guidance waits/ }));
    await expect(coach(page).getByText('Fresh readings the whole way through.', { exact: false })).toBeVisible();
    await press(page, button('Continue', room(page)));
    const note = room(page).getByText(/The dispatcher has to name the new display/);
    await expect(note).toBeHidden();
    await expect(room(page).getByRole('cell', { name: /oldest reading 10 ms, gap at most 50 ms/ })).toHaveCount(2);
    await choose(page, room(page).getByRole('radio', { name: 'No existing component' }));
    await expect(note).toBeVisible();
    const record = room(page).getByRole('form', { name: 'Decision record' });
    await record.getByRole('textbox', { name: /What could still go wrong/ })
      .fill('Archive queue overflow.');
    await choose(page, record.getByRole('radio', { name: /your design$/ }).first());
    await choose(page, record.getByRole('checkbox', { name: 'The archive stalls for 4 seconds' }));
    await press(page, button('Save decision record', record));
    await press(page, button('Continue', room(page)));
    await press(page, room(page).getByRole('button', { name: /^Run normal collection with no stall/ }));
    await expect(room(page).getByText(/Passed. The small queue kept up/)).toBeVisible();
    await expect(room(page).getByRole('region', { name: /instrument for the check/ })).toBeHidden();
    await expect(room(page).getByText(/From your decision record/)).toBeHidden();
    await press(page, room(page).getByRole('button', { name: /I expect readings older than 200 ms/ }));
    await expect(room(page).getByText(/From your decision record/)).toBeVisible();
    await expect(room(page).getByText(/^Failed: after the archive’s queue filled/)).toBeVisible();
    await press(page, button('Ask Kite to repair', room(page)));
    await expect(room(page).getByText(/^You caught a broker that waits/)).toBeVisible();
    await press(page, button('Continue', room(page)));
    await expect(page.locator('#mission-title')).toHaveText('Last Light');
  });

  test('the timeline’s sentence changes when the dispatcher’s calls are reordered in the room', async ({ page }) => {
    await throughDiagnose(page);
    await commitPlan(page);
    await expect(sentence(page)).toHaveText(/up to 2,010 ms old/);
    await choose(page, (await simple(page)).getByRole('radio', { name: /^Swap the order of the dispatcher’s calls/ }));
    await expect(sentence(page)).toHaveText(/up to 1,985 ms old/);
  });

  test('a narrow screen builds the design with simple controls', async ({ page }) => {
    await throughDiagnose(page, { viewport: { width: 390, height: 844 } });
    await commitPlan(page);
    const controls = room(page).getByRole('group', { name: 'Simple controls' });
    await expect(controls).toBeVisible();
    await choose(page, controls.getByRole('radio', { name: /^Give each consumer its own queue behind the dispatcher/ }));
    await expect(sentence(page)).toHaveText(/^Guidance stayed fresh/);
  });

  test('the room passes the audit in light, dark and print', async ({ page }) => {
    await throughDiagnose(page);
    await commitPlan(page);
    await auditInteractiveState(page, 'Keep Watching the Star, Design', { include: '#exercise-room' });
  });

  // Blocked on mission mode in the Studio: the reveals are data until then.
  test('the connection properties and the style check are revealed by keyboard, each once', async () => {
    test.fixme(true, 'Architecture Studio’s mission mode is not on master: until then the Studio shows every part and Kite’s line stands in the coach panel.');
  });
  // Blocked on queue depth over time in the Studio (W4).
  test('the queue-depth reveal shows the archive’s fullest moment', async () => {
    test.fixme(true, 'Queue depth over time is a Studio feature not on master yet (plan W4).');
  });
});
