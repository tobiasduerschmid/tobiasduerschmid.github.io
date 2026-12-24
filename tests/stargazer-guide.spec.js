// Kite's guide through exercise 1, Dead Air (js/voidbound/guide-view.mjs, exercises/dead-air-guide.mjs), played as
// five places from the bridge by keyboard. The student here follows only what Kite says: each turn reads his panel,
// presses the thing he rings, does there what he says, and makes every decision Kite leaves to them. The guide's
// logic is tested in Node (scripts/tests/stargazer-guide.test.js).
const { test, expect } = require('@playwright/test');
// Parked (design section 25): Dead Air plays on one board now, not as five places. The tests marked test.skip in this
// file play the places, their software bay or their guide (dead-air-places.mjs), which stay in the repository unused;
// tests/stargazer-board.spec.js plays the board.
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const room = page => page.getByRole('dialog', { name: /Dead Air/ });
const kite = page => room(page).getByRole('region', { name: 'Kite · Your guide' });
const pointed = page => room(page).locator('.kite-pointed');
// What the press opened: a panel, or a talk with a crew member docked on the place's picture.
const opened = page => room(page).locator('.place-panel:not([hidden]), .place-talk-dock:not([hidden])').first();
const panelOf = page => room(page).locator('.place-panel');
const crewTalk = page => room(page).locator('.place-talk-dock iframe').contentFrame();
// Kite's instructions that are answered to a crew member, face to face.
const crewLine = /^The alarm needs the crew’s numbers|^Now ask the captain|^Mara has a bet|^Answer Mara|^Answer with your own numbers|^Finish his questions/;
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));

async function press(page, control) {
  await control.focus();
  await page.keyboard.press('Enter');
}

async function choose(page, control) {
  await control.focus();
  await page.keyboard.press('Space');
  await expect(control).toBeChecked();
}

async function openGame(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await press(page, button(page, 'Skip intro'));
}

async function openRoom(page) {
  await openGame(page);
  await press(page, button(page, 'Continue'));
  await expect(room(page)).toBeVisible();
  await expect(kite(page)).toBeVisible();
}

/** What Kite asks for now: a screen's orientation part, or the open stop's instruction. */
async function kiteNow(page) {
  const orient = kite(page).locator('.kite-guide-orient');
  if (await orient.isVisible()) return { orient: true, text: (await orient.innerText()).trim() };
  return { orient: false, text: (await kite(page).locator('.kite-guide-todo').innerText()).trim() };
}

/** "Where are we?", beside the place's objective, opens by keyboard, says three or four sentences, and closes again. */
async function checkWhereAreWe(page) {
  const where = room(page).locator('details.place-where');
  await press(page, where.locator('summary'));
  await expect(where).toHaveAttribute('open', '');
  await expect(where.locator('.place-where-text p').nth(2)).toBeVisible();
  await press(page, where.locator('summary'));
  await expect(where).not.toHaveAttribute('open', '');
}

// The student's own decisions and actions, keyed by Kite's instruction, done in the panel he rings. Kite never says
// which choice; the student makes it.
async function act(page, text) {
  const crew = crewLine.test(text);
  const panel = crew ? crewTalk(page) : panelOf(page);
  // A talk or a panel loads its module when first opened.
  await expect(panel.locator(crew ? '.interview-stage__speech' : '.place-talk, .ship-panel, .place-console').first()).toBeVisible();
  const radio = async name => choose(page, panel.getByRole('radio', { name, exact: typeof name === 'string' }).first());
  if (/^The alarm needs the crew’s numbers|^Now ask the captain/.test(text)) {
    const ask = panel.locator('[data-choices] button').first();
    await expect(ask).toBeVisible();
    while (await ask.isVisible()) await press(page, ask);
    return;
  }
  if (/^Set the alarm and arm it/.test(text)) {
    await radio('Either rail fails');
    await radio('Since the fans’ last command');
    const slider = panel.getByRole('slider', { name: 'Ring after' });
    await slider.focus();
    for (let n = 1; n < 10; n += 1) await page.keyboard.press('ArrowRight');
    return press(page, button(panel, 'Arm the alarm'));
  }
  if (/^Which quality does this alarm protect/.test(text)) return radio('Availability');
  if (/^Mara has a bet/.test(text)) return radio('It happens again: the fans coast, then the air stops');
  if (/^Pull rail A\.$/.test(text)) return press(page, button(panel, 'Pull rail A'));
  if (/^Cabin air runs in a loop/.test(text)) return press(page, button(panel, 'Controller: the oxygen controllers'));
  if (/^Answer Mara/.test(text)) return radio('The two controllers share rail A, so one fault stops both.');
  if (/^Tell me your plan/.test(text)) {
    await choose(page, panel.getByRole('group', { name: 'The spare controller runs on' }).getByRole('radio', { name: 'rail B', exact: true }));
    await choose(page, panel.getByRole('group', { name: 'because' }).getByRole('radio', { name: /no longer share a power rail/ }));
    return press(page, button(panel, 'Tell Kite'));
  }
  if (/^Plug in as your plan says/.test(text)) {
    await choose(page, panel.getByRole('group', { name: 'Spare controller plugged into' }).getByRole('radio', { name: 'Rail B', exact: true }));
    await press(page, panel.getByRole('button', { name: /Cut rail A$/ }));
    return press(page, panel.getByRole('button', { name: /Cut rail B$/ }));
  }
  if (/^Now choose how the spare controller is kept/.test(text)) return radio('Warm spare');
  if (/^The heartbeat timeout is how long/.test(text)) return press(page, button(panel, 'One tick shorter'));
  if (/^Answer with your own numbers/.test(text)) {
    await press(page, button(panel, 'Tell him'));
    await press(page, button(panel, 'Show him the table'));
    await expect(page.getByRole('dialog', { name: 'Notebook' })).toBeVisible();
    await page.keyboard.press('Escape');
    // Closing the notebook gives focus back to the talk, at the answer to the captain's next question.
    const field = panel.getByLabel('Your answer, with a number from your row');
    await expect(field).toBeFocused();
    await field.fill('The fans wait 8 ticks for a command after a rail fails, against 2 with both deciding.');
    await expect(field).toHaveValue(/8 ticks/);
    return press(page, button(panel, 'Answer').first());
  }
  if (/^Finish his questions/.test(text)) {
    // A right run answers the question: the captain's next one follows at once.
    await panel.getByRole('radio', { name: /your design$/ }).first().focus();
    await page.keyboard.press('Space');
    await choose(page, panel.getByRole('checkbox', { name: 'Both rails fail together' }));
    return press(page, button(panel, 'Answer'));
  }
  if (/^Mark the line my patch breaks/.test(text)) return press(page, button(panel, 'Decision'));
  if (/^Watch Mara’s drill/.test(text)) return press(page, button(panel, 'Watch Mara’s drill'));
  if (/^Which check should I run/.test(text)) return press(page, button(panel, 'Pull each rail in turn'));
  if (/^Ask me to repair it/.test(text)) return press(page, button(panel, 'Ask Kite to repair'));
  return false;
}

/**
 * Plays Dead Air from the bridge to the end of the drill following Kite. `showMe` uses Show me wherever Kite offers it;
 * `skip` says "I know this" to every explanation that offers it. Returns what Kite said, in order.
 */
async function playFollowingKite(page, { showMe = false, skip = false } = {}) {
  const said = [];
  for (let turn = 0; turn < 160; turn += 1) {
    const now = await kiteNow(page);
    expect(now.text, 'Kite always says what to do next').not.toBe('');
    if (now.orient) {
      said.push('Orientation: ' + now.text);
      const skipPart = button(kite(page).locator('.kite-guide-orient'), 'I know this');
      await press(page, skip && await skipPart.isVisible() ? skipPart : button(kite(page), 'Next'));
    } else {
      if (said.at(-1) !== now.text) said.push(now.text);
      await checkWhereAreWe(page);
      if (skip && await button(kite(page).locator('.kite-guide-layer').first(), 'I know this').isVisible()) {
        await press(page, button(kite(page).locator('.kite-guide-layer').first(), 'I know this'));
      }
      const keep = button(kite(page), 'Keep explaining');
      if (await keep.isVisible()) await press(page, keep);
      const yours = kite(page).locator('.kite-guide-yours');
      if (await yours.isVisible()) await expect(button(kite(page), 'Show me'), 'no Show me on a decision').toBeHidden();
      await expect(pointed(page)).toHaveCount(1);
      const ring = pointed(page);
      if (await ring.evaluate(node => node.matches('.place-leave'))) {
        const done = /Dead Air is done/.test(now.text);
        await press(page, ring);
        if (done) return said;
      } else if (await ring.evaluate(node => node.matches('[data-thing]'))) {
        const offered = button(kite(page), 'Show me');
        if (showMe && await offered.isVisible()) {
          await press(page, offered);
          await expect(kite(page).locator('.kite-guide-done')).not.toBeEmpty();
        } else {
          await press(page, ring);
        }
        await expect(opened(page)).toBeVisible();
        if ((await act(page, now.text)) === false) throw new Error('Nothing to do for: ' + now.text);
      } else if ((await act(page, now.text)) === false) {
        throw new Error('Nothing to do for: ' + now.text);
      }
    }
    await expect.poll(async () => JSON.stringify(await kiteNow(page)) + await pointed(page).count(), { message: 'Kite moves on after: ' + now.text })
      .not.toBe(JSON.stringify(now) + '1');
  }
  throw new Error('Kite never reached the end of the drill');
}

test.skip('following only what Kite says, by keyboard, reaches the end of the drill', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openRoom(page);
  await expect(room(page).getByRole('heading', { name: 'Bridge', exact: true }), 'Kite does not take focus').toBeFocused();
  await a11yCheckpoint(page, 'Kite’s guide, the overview', { feature: 'voidbound' });
  const said = await playFollowingKite(page);
  const orientation = said.filter(text => text.startsWith('Orientation: '));
  expect(orientation[0]).toMatch(/I’m Kite, the ship’s coding agent/);
  const instructions = said.filter(text => !text.startsWith('Orientation: '));
  expect(instructions[0]).toBe('The alarm needs the crew’s numbers. Ask Mara first.');
  expect(instructions).toContain('Choose “Go to engineering”.');
  expect(instructions.at(-1)).toBe('Dead Air is done. Continue to the bridge.');
  const voyage = await saved(page);
  expect(voyage.finished).toContain('dead-air');
  expect(voyage.products['dead-air'].guard.checks.some(run => run.checkId === 'each-rail' && run.passed)).toBe(true);
});

test.skip('Show me does its instruction once and gives the control back; decisions stay the student’s', async ({ page }) => {
  test.setTimeout(240000);
  await openRoom(page);
  await playFollowingKite(page, { showMe: true });
  const { counts } = (await saved(page)).guide;
  expect(counts.showMe).toEqual({ 'pull-a': 1 });
});

test.skip('saying “I know this” to every explanation still reaches the end with every decision made by the student', async ({ page }) => {
  test.setTimeout(240000);
  await openRoom(page);
  await playFollowingKite(page, { skip: true });
  const { guide, products } = await saved(page);
  expect(guide.offered, 'Kite offered once to keep to instructions').toBe(true);
  expect(Object.values(guide.counts.skip).reduce((sum, n) => sum + n, 0)).toBeGreaterThan(3);
  expect(products['dead-air'].card.measure.correct).toBe(true);
});

test.skip('a background opens after its moment, ends with a question, and once skipped is not offered again', async ({ page }) => {
  await openRoom(page);
  const things = room(page).getByRole('navigation', { name: 'Things here' });
  await expect(button(kite(page), 'Background: Stakeholders and concerns'), 'no background before its moment').toBeHidden();
  await press(page, button(things, 'Intercom: Mara Chawla'));
  await press(page, button(crewTalk(page), 'What went dark during the jump?'));
  await press(page, button(crewTalk(page), 'How long do the fans keep the air moving without a command?'));
  await press(page, button(things, 'Captain Minho Ko'));
  await press(page, button(crewTalk(page), 'If one rail fails again, what must still work?'));
  const offer = button(kite(page), 'Background: Stakeholders and concerns');
  await expect(offer).toBeVisible();
  await press(page, offer);
  const background = kite(page).getByRole('region', { name: 'Background: Stakeholders and concerns' });
  await expect(background.getByRole('heading')).toBeFocused();
  await expect(background.getByRole('link', { name: /SE Book: Requirements elicitation/ })).toBeVisible();
  const check = background.getByRole('group', { name: 'Whose concern is the crew’s safety?' });
  await choose(page, check.getByRole('radio', { name: 'The captain’s' }));
  await expect(check.getByRole('status')).toContainText('Right.');
  await expect(background.locator('figure')).toBeHidden();
  await a11yCheckpoint(page, 'Kite’s guide, a background', { feature: 'voidbound' });
  await press(page, button(background, 'I know this'));
  await expect(background).toBeHidden();
  await expect(offer).toBeHidden();
  await page.goto('/games/stargazer/');
  await press(page, button(page, 'Skip intro'));
  await press(page, button(page, 'Continue'));
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText('Set the alarm and arm it.');
  await expect(button(kite(page), 'Background: Stakeholders and concerns')).toBeHidden();
  // Still there on request, under the backgrounds so far.
  await expect(button(kite(page).locator('.kite-guide-concepts'), 'Stakeholders and concerns')).toBeVisible();
  expect((await saved(page)).guide.counts.background['stakeholder']).toBe(1);
});

test.skip('each stop offers follow-ups that return the student where they were, and a typed question with no answer says so', async ({ page }) => {
  await openRoom(page);
  const toggle = button(kite(page), 'Ask a follow-up');
  await press(page, toggle);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const list = kite(page).locator('.kite-guide-follow-list button');
  await expect(list).toHaveText(['Why ask the crew instead of guessing?', 'What is a requirement?', 'What is a component?']);
  const question = button(kite(page), 'What is a requirement?');
  await press(page, question);
  const answer = kite(page).locator('.kite-guide-answer');
  await expect(answer).toBeFocused();
  await expect(answer).toContainText('A requirement says what the system must do');
  await press(page, button(answer, 'Back to where we were'));
  await expect(question).toBeFocused();
  const ask = kite(page).getByRole('textbox', { name: 'Your own question' });
  await expect(ask).toHaveAttribute('placeholder', 'A question about what is on screen now');
  await ask.fill('Why is the sky purple?');
  await page.keyboard.press('Enter');
  await expect(answer).toContainText('I have no answer of my own to that one here.');
  await ask.fill('what is a requirement exactly');
  await page.keyboard.press('Enter');
  await expect(answer).toContainText('A requirement says what the system must do');
  await a11yCheckpoint(page, 'Kite’s guide, a follow-up', { feature: 'voidbound' });
});

test.skip('Guide me: off hides Kite, instructions only keeps what to do next, and the choice is saved with the voyage', async ({ page }) => {
  await openGame(page);
  await press(page, page.getByRole('button', { name: 'Game menu' }));
  const menu = page.getByRole('group', { name: 'Guide me' });
  await expect(menu.getByRole('radio', { name: 'Explain and guide' })).toBeChecked();
  await choose(page, menu.getByRole('radio', { name: 'Off' }));
  await press(page, button(page, 'Back to bridge'));
  await press(page, button(page, 'Continue'));
  await expect(room(page)).toBeVisible();
  await expect(kite(page)).toHaveCount(0);
  // The place keeps its objective and one "Where are we?".
  await expect(room(page).locator('.place-objective')).toContainText('Set the life-support alarm');
  await expect(room(page).getByText('Where are we?', { exact: true })).toHaveCount(1);
  expect((await saved(page)).guide.setting['dead-air']).toBe('off');

  await page.goto('/games/stargazer/');
  await press(page, button(page, 'Skip intro'));
  await press(page, page.getByRole('button', { name: 'Game menu' }));
  await expect(menu.getByRole('radio', { name: 'Off' })).toBeChecked();
  await choose(page, menu.getByRole('radio', { name: 'Just tell me what to do next' }));
  await press(page, button(page, 'Back to bridge'));
  await press(page, button(page, 'Continue'));
  await expect(kite(page)).toBeVisible();
  await expect(kite(page).locator('.kite-guide-orient')).toBeHidden();
  await expect(kite(page).getByRole('heading', { name: 'What you are seeing' })).toBeHidden();
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText('The alarm needs the crew’s numbers. Ask Mara first.');
});

// ---------------------------------------------------------------- Kite's voice

const repo = require('node:path').join(__dirname, '..');
const kiteContent = async () => {
  const { kiteClip } = await import(repo + '/js/voidbound/kite-clips.mjs');
  const { deadAir } = await import(repo + '/js/voidbound/exercises/dead-air.mjs');
  return { clip: kiteClip, guide: deadAir.guide };
};

/** Records each of Kite's clips as it starts, the most of his that play at once, and keeps the page silent. */
async function listenToKite(page) {
  await page.addInitScript(() => {
    window.kiteHeard = [];
    window.kiteAtOnce = 0;
    const clips = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      const clip = (this.src.match(/speech\/(kite-[0-9a-f]+)\.mp3/) ?? [])[1];
      if (clip) {
        window.kiteHeard.push(clip);
        // The others still sounding as this one starts (a paused or finished clip is silent).
        const sounding = [...clips].filter(other => other !== this && !other.paused && !other.ended).length;
        window.kiteAtOnce = Math.max(window.kiteAtOnce, sounding + 1);
        clips.add(this);
      }
      return play.call(this);
    };
  });
  return () => page.evaluate(() => ({ heard: [...window.kiteHeard], atOnce: window.kiteAtOnce }));
}

test.skip('Kite says each new line once, one at a time, and replays one on request', async ({ page }) => {
  test.setTimeout(180000);
  const heard = await listenToKite(page);
  const { clip, guide } = await kiteContent();
  const overview = [guide.overview.lead, ...Object.values(guide.overview.steps)].map(clip);
  // Skip intro and Continue are the student's first presses, so the overview may speak.
  await openRoom(page);
  // The six lines play one after another, at their own length.
  await expect.poll(async () => (await heard()).heard, { timeout: 90000 }).toEqual(overview);
  const lead = kite(page).locator('.kite-guide-orient p').first();
  await expect(lead).toHaveText(guide.overview.lead);
  await press(page, kite(page).locator('.kite-guide-orient .kite-guide-replay').first());
  await expect.poll(async () => (await heard()).heard.filter(name => name === overview[0]).length).toBe(2);
  // Moving on stops the old line: never two of his at once.
  await press(page, button(kite(page), 'Next'));
  const first = guide.stops[0];
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText(first.todo);
  await expect.poll(async () => (await heard()).heard.slice(-2), { timeout: 60000 }).toEqual([clip(first.see), clip(first.todo)]);
  expect((await heard()).atOnce).toBe(1);
  // What this place is for has no recording: it stays text, with no button to play it.
  await expect(kite(page).locator('.kite-guide-for + .kite-guide-replay')).toHaveCount(0);
  await expect(kite(page).locator('.kite-guide-todo + .kite-guide-replay')).toHaveText('Hear again');
});

test.skip('the speaker switch silences Kite, is saved with the voyage, and leaves his words on screen', async ({ page }) => {
  const heard = await listenToKite(page);
  const { clip, guide } = await kiteContent();
  await openRoom(page);
  const voice = button(kite(page), 'Kite’s voice');
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  await press(page, voice);
  await expect(voice).toHaveAttribute('aria-pressed', 'false');
  await expect(voice).toBeFocused();
  expect((await saved(page)).guide.voice).toBe(false);
  const before = (await heard()).heard.length;
  await press(page, button(kite(page), 'Next'));
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText(guide.stops[0].todo);
  expect((await heard()).heard.length, 'a new line stays silent with his voice off').toBe(before);
  // The student can still ask for one line.
  await press(page, kite(page).locator('.kite-guide-todo + .kite-guide-replay'));
  await expect.poll(async () => (await heard()).heard.at(-1)).toBe(clip(guide.stops[0].todo));

  await page.goto('/games/stargazer/');
  await press(page, button(page, 'Skip intro'));
  await press(page, button(page, 'Continue'));
  await expect(button(kite(page), 'Kite’s voice')).toHaveAttribute('aria-pressed', 'false');
});

test.skip('with “Just tell me what to do next” only Kite’s instructions speak', async ({ page }) => {
  const heard = await listenToKite(page);
  const { clip, guide } = await kiteContent();
  await openGame(page);
  await press(page, page.getByRole('button', { name: 'Game menu' }));
  await choose(page, page.getByRole('group', { name: 'Guide me' }).getByRole('radio', { name: 'Just tell me what to do next' }));
  await press(page, button(page, 'Back to bridge'));
  await press(page, button(page, 'Continue'));
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText(guide.stops[0].todo);
  await expect.poll(async () => (await heard()).heard).toEqual([clip(guide.stops[0].todo)]);
});

test.skip('at 375 px Kite stays on screen without covering what he points at, and prints nothing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await openRoom(page);
  await press(page, button(kite(page), 'Next'));
  const target = pointed(page).first();
  await expect(target).toHaveText('Intercom: Mara Chawla');
  await target.scrollIntoViewIfNeeded();
  const [panel, ringed] = await Promise.all([kite(page).boundingBox(), target.boundingBox()]);
  expect(panel.y + panel.height).toBeLessThanOrEqual(740 + 1);
  expect(ringed.y + ringed.height, 'the ringed control is above the panel').toBeLessThanOrEqual(panel.y);
  await a11yCheckpoint(page, 'Kite’s guide at 375 px', { feature: 'voidbound' });
  await page.emulateMedia({ media: 'print' });
  await expect(kite(page)).toBeHidden();
});

test.skip('in the design console, Kite rings the Studio and moves on when the student selects in it', async ({ page }) => {
  const { finishedDeadAirVoyage } = require('./helpers/stargazer-voyages');
  const { emptyProducts } = await import('../js/voidbound/voyage-save.mjs');
  const voyage = await finishedDeadAirVoyage();
  const empty = emptyProducts();
  Object.assign(voyage.products['dead-air'], { design: empty.design, decide: empty.decide, guard: empty.guard });
  Object.assign(voyage, { sheet: [], checkIns: [], finished: [] });
  voyage.guide.seen = ['overview', 'instrument-reading'];
  await page.addInitScript(saved => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved);
  }, JSON.stringify(voyage));
  await page.setViewportSize({ width: 1400, height: 900 });
  await openGame(page);
  await press(page, button(page, 'Continue'));
  await expect(room(page).getByRole('heading', { name: 'Software bay', exact: true })).toBeFocused();
  const things = room(page).getByRole('navigation', { name: 'Things here' });
  await press(page, button(things, 'Design console'));
  const orient = kite(page).locator('.kite-guide-orient');
  await expect(orient).toContainText('This is Architecture Studio');
  await expect(panelOf(page).locator('.exercise-frame')).toHaveClass(/kite-pointed/);
  await press(page, button(orient, 'Next'));
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText('Tell me your plan before anything changes.');
  await press(page, button(things, 'Kite'));
  await choose(page, panelOf(page).getByRole('group', { name: 'The spare controller runs on' }).getByRole('radio', { name: 'rail B', exact: true }));
  await choose(page, panelOf(page).getByRole('group', { name: 'because' }).getByRole('radio', { name: /no longer share a power rail/ }));
  await press(page, button(panelOf(page), 'Tell Kite'));
  // The console is open again: Kite's line for what came back waits there, and the frame takes input now.
  await press(page, button(things, 'Design console'));
  await expect(panelOf(page).locator('.kite-line')).toHaveText('Run cuts each rail in turn. The result card says whether the air holds.');
  await expect(orient).toContainText('Find where each oxygen controller runs');
  const studio = page.frameLocator('iframe[title="Architecture Studio"]');
  await expect(studio.locator('[data-studio-tour-ring]')).toBeVisible();
  // Selecting in the diagram is the Studio's event; Kite moves on to the plug.
  await studio.getByRole('region', { name: 'Diagram canvas' }).getByRole('button', { name: 'RailA', exact: true }).click();
  await expect(kite(page).locator('.kite-guide-todo')).toHaveText('Plug in as your plan says, then cut each rail.');
  await a11yCheckpoint(page, 'Kite’s guide beside the design console', { feature: 'voidbound' });
});
