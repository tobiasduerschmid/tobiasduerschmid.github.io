// The guided tour page: the first tour (_data/studio_tours/first-design.yml) plays in the live Studio, in an unsaved
// session, from its panel *Guided tour*. The tour keeps time with the page's clock, which these tests install and move
// (page.clock), so a step's narration passes without waiting for it in real time.
const fs = require('node:fs');
const path = require('node:path');
const { expect, test } = require('@playwright/test');
const yaml = require('js-yaml');
const { a11yCheckpoint } = require('./a11y-helpers');
const {
  chooseView, closeMenu, contrastRatio, expectDesignName, newDesign, openMenu, openStudio, openTour, routeTourScript, typeCard,
  withTourScript,
} = require('./helpers/architecture-studio');
const { writeDesign } = require('./helpers/architecture-studio-files');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// Recordings really play in some of these tests, so the browser must not depend on the machine's sound device: a busy
// or switching output device makes Chromium pause a playing element by itself, which the tour rightly reports as a
// recording that cannot be heard. Muted, an element plays and keeps its time as it does for a listener.
test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] } });

// The first tour's steps run two minutes and more of its own time, which the page's clock plays two seconds at a time:
// every test here may take three minutes unless it sets its own time.
test.describe.configure({ timeout: 180_000 });

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const requirements = studio => studio.getByRole('region', { name: 'Requirements', exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const yourTurn = tour => tour.getByRole('group', { name: 'Your turn', exact: true });
/** Open a view of the Studio (a change of view pauses a playing tour, as any change does). */
const openViewNamed = (studio, name) => chooseView(studio, name);
// The first tour's script, read where a test needs its text, its steps or their times, so its wording can change.
const firstTour = yaml.load(fs.readFileSync(path.join(__dirname, '../_data/studio_tours/first-design.yml'), 'utf8'));
const firstTourSteps = firstTour.steps.length;
// The panel's step line; the Steps list, when open, repeats it below.
const stepLine = tour => tour.getByText(/^Tour step \d+ of \d+ · /).filter({ visible: true }).first();
// The panel's own status: the turn block has status regions of its own (each check turning Done, each answer's
// feedback), so the panel's is found by its documented hook.
const tourStatus = tour => tour.getByRole('status').and(tour.locator('[data-studio-tour-status]'));
const unshown = 'This step of the tour could not be shown.';
// The panel's visible message; the status says the same for screen readers.
const unshownMessage = tour => tour.getByRole('paragraph').filter({ hasText: unshown });
// The subtitle has no role of its own: it is the panel's polite live region, found by its documented hook.
const subtitle = tour => tour.locator('[data-studio-tour-subtitle]');

// From the script: the first step's first subtitle and its turn's task, a subtitle of its last cue, which only the
// Transcript shows at the step's start, and the second step's first subtitle. Subtitles are cut as the player cuts them
// (tour-spec.mjs subtitleSentences).
let firstSentence;
let laterSentence;
let secondStepSentence;
const firstTask = firstTour.steps[0].turn.task;
test.beforeAll(async () => {
  const { subtitleSentences } = await import('../js/architecture-studio/tour-spec.mjs');
  const firstOf = say => subtitleSentences(say, 1)[0].text;
  firstSentence = firstOf(firstTour.steps[0].cues[0].say);
  laterSentence = firstOf(firstTour.steps[0].cues.at(-1).say);
  secondStepSentence = firstOf(firstTour.steps[1].cues[0].say);
});

/**
 * Where step `index` of the first tour starts on its timeline, in whole seconds rounded up, with the silent timing the
 * tour tests play (openTour serves the script without its recording).
 */
async function firstTourStepStart(index) {
  const { checkTour, narrationSeconds, tourTimeline } = await import('../js/architecture-studio/tour-spec.mjs');
  const speed = firstTour.speech?.speed ?? 1;
  const { media, ...silent } = firstTour;
  const line = tourTimeline(checkTour(silent), cue => ({ narration: narrationSeconds(cue.say) * 1000 / speed, marks: [] }));
  return Math.ceil(line.steps[index].start / 1000);
}

/**
 * Let the tour's time pass, two seconds of the page's clock at a time, until `locator` is visible. Each step of the
 * clock runs every timer due on the way, so the narration, the actions and the pauses play as they would in real time.
 */
async function playUntilVisible(page, locator) {
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return locator.isVisible();
  }, { intervals: [50], timeout: 170_000 }).toBe(true);
}

/**
 * Play to the step's turn and on until its last cue, which reads the turn aloud with the turn on screen, has ended: the
 * subtitle is empty then, and the tour waits for the student.
 */
async function playToTurnEnd(page, tour) {
  await playUntilVisible(page, yourTurn(tour));
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return subtitle(tour).textContent();
  }, { intervals: [50], timeout: 60_000 }).toBe('');
}

/**
 * The site's theme set as its toggle sets it (`dark` or not), once the colour transitions it starts have ended, so an
 * audit reads the theme's own colours. (Document.getAnimations flushes styles, so a transition just started is seen.)
 */
async function setTheme(page, dark) {
  await page.evaluate(on => document.documentElement.classList.toggle('dark-mode', on), dark);
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(animation => animation instanceof CSSTransition).length),
    { message: 'the theme\'s colour transitions end' }).toBe(0);
}
const darkMode = page => setTheme(page, true);

/** Open the tour page with the page's clock installed, so the test moves the tour's time. */
async function openClockedTour(page) {
  await page.clock.install();
  return openTour(page);
}

/** Start the tour and play it to the student's turn of step `last`, pressing Continue at every turn before it. */
async function playToTurn(page, tour, last) {
  await button(tour, 'Start tour').click();
  for (let step = 1; step <= last; step += 1) {
    await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
    await expect(unshownMessage(tour), `step ${step} plays`).toBeHidden();
    await expect(stepLine(tour)).toHaveText(new RegExp(`^Tour step ${step} of ${firstTourSteps} · `));
    if (step < last) await button(tour, 'Continue').click();
  }
}

// The helper that injects a test's own tour script must find the script element however a build writes it: the
// include's bare attribute, Jekyll's `=""`, other attribute orders and white space. Finding none fails loudly.
test('a test\'s tour script replaces the page\'s, however the script element is written', () => {
  const script = { id: 'injected', title: 'A </script> in a title' };
  const injected = '{"id":"injected","title":"A <\\/script> in a title"}';
  for (const open of [
    '<script type="application/json" data-studio-tour-spec>',
    '<script type="application/json" data-studio-tour-spec="">',
    "<script data-studio-tour-spec='' type=\"application/json\">",
    '<script\n  type="application/json"\n  data-studio-tour-spec = "" >',
  ]) {
    const page = `<p>before</p>${open}{"id":"first-design"}</script><p>after</p>`;
    expect(withTourScript(page, script), open).toBe(`<p>before</p>${open}${injected}</script><p>after</p>`);
  }
  expect(() => withTourScript('<script type="application/json" data-studio-tour-specs>{}</script>', script))
    .toThrow(/no tour script element/);
  const own = '<script type="application/json" data-studio-tour-spec>{"id":"first-design","media":{"audio":"a<\\/b"}}</script>';
  expect(withTourScript(own, ({ media, ...rest }) => ({ ...rest, kept: media.audio })), 'a function gets the page\'s own script')
    .toBe('<script type="application/json" data-studio-tour-spec>{"id":"first-design","kept":"a<\\/b"}</script>');
});

test('the tour page opens paused with its title and a Start button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await expect(tour.getByText('Your first design: a bookshop checkout', { exact: true })).toBeVisible();
  await expect(tour.getByText(/^Build a small online shop's checkout in the Studio, run it, find why it is slow, and fix it with one decision\. 9 steps, about \d+ minutes?\.$/))
    .toBeVisible();
  await expect(button(tour, 'Start tour')).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(subtitle(tour), 'nothing is narrated before Start').toHaveText('');
  await expect(button(tour, 'Start tour')).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio tour before Start (light)', audit);
  await darkMode(page);
  await a11yCheckpoint(page, 'Architecture Studio tour before Start (dark)', audit);
});

test('the tour page shows all seven view buttons at 1440 × 900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openClockedTour(page);
  await expect(studio.getByRole('group', { name: 'Studio views', exact: true }).getByRole('button')).toHaveCount(7);
});

test('a visit leaves the student\'s stored work as it was', async ({ page }) => {
  const { blankModel } = await import('../js/architecture-studio/model.mjs');
  const draft = await writeDesign({ ...blankModel(), title: 'My own design' });
  // The read-aloud voice is the site's own preference, stored on every page; nothing else may change.
  const siteKeys = ['tts-voice-name'];
  // Seed the student's work, then note every store before the page's own scripts run.
  await page.addInitScript(({ entries, siteKeys }) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    document.cookie = 'student-marker=kept; path=/';
    sessionStorage.setItem('student-marker', 'kept');
    // Every store is read here, before any page script runs; only the database list arrives later, from a call made now.
    const local = JSON.stringify(Object.entries(localStorage).filter(([key]) => !siteKeys.includes(key)).sort());
    const session = JSON.stringify(Object.entries(sessionStorage).sort());
    const { cookie } = document;
    window.storageBeforeVisit = indexedDB.databases().then(databases => ({
      local, session, cookie, databases: databases.map(database => database.name).sort(),
    }));
  }, {
    entries: {
      'architecture-studio-draft': draft,
      'architecture-studio-overlays': '["allocation"]',
      'architecture-studio-auto-run': '0',
      'architecture-studio-spending': '{"marker":true}',
    },
    siteKeys,
  });
  const storedNow = () => page.evaluate(async siteKeys => ({
    local: JSON.stringify(Object.entries(localStorage).filter(([key]) => !siteKeys.includes(key)).sort()),
    session: JSON.stringify(Object.entries(sessionStorage).sort()),
    cookie: document.cookie,
    databases: (await indexedDB.databases()).map(database => database.name).sort(),
  }), siteKeys);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  const before = await page.evaluate(() => window.storageBeforeVisit);
  expect(before.local, 'the seeded draft is there before the visit').toContain('My own design');
  // The stored choices are not read: Auto-run is on and no overlay is on.
  await expect(button(studio, 'Auto-run simulation')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('checkbox', { name: 'Allocation', includeHidden: true })).not.toBeChecked();

  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour));
  await button(requirements(studio), '+ Functional requirement').click();
  await requirements(studio).getByLabel('Title', { exact: true }).fill('A customer sees why a payment failed');
  await button(requirements(studio), 'Save functional requirement').click();
  await expect(requirements(studio).getByRole('button', { name: /^FR-2\b/ })).toBeVisible();
  await button(tour, 'Continue').click();
  await expect(stepLine(tour)).toHaveText(/^Tour step 2 of 9 · /);

  expect(await storedNow()).toEqual(before);
  await expect(studio.getByRole('group', { name: 'Status', exact: true }))
    .toContainText('The tour\'s design is not saved in this browser.');
});

test('the assistant is off on the tour page', async ({ page }) => {
  const { studio } = await openClockedTour(page);
  await expect(studio.getByRole('button', { name: 'Open ThinkMate chat', includeHidden: true })).toHaveCount(0);
  await expect(studio.getByRole('checkbox', { name: 'Enable AI assistant for this project', includeHidden: true })).toHaveCount(0);
  await openMenu(studio);
  await expect(studio.getByRole('button', { name: 'ThinkMate options', includeHidden: true })).toHaveCount(0);
});

test('the tour never takes focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').focus();
  await page.keyboard.press('Enter');
  await expect(button(tour, 'Pause')).toBeFocused();
  await page.clock.runFor(16_000);
  await expect(button(tour, 'Pause'), 'focus stays while the cues change the design').toBeFocused();
  await playUntilVisible(page, yourTurn(tour));
  await expect(button(tour, 'Continue')).toBeFocused();
});

test('a step plays its cues and hands over', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  await expect(stepLine(tour)).toHaveText('Tour step 1 of 9 · Say what the system must do');
  await playUntilVisible(page, requirements(studio).getByRole('button', { name: /^FR-1 [^·]/ }));
  await playUntilVisible(page, yourTurn(tour));
  await expect(yourTurn(tour).getByText(firstTask, { exact: true })).toBeVisible();
  await expect(button(tour, 'Continue')).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio tour at Your turn', audit);
});

test('the student\'s own requirement stays for the rest of the tour, and the panel says the changes are kept', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playToTurnEnd(page, tour);
  await expect(tour.getByText('Your changes are kept.')).toBeHidden();
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill('A customer sees why a payment failed');
  await button(sheet, 'Save functional requirement').click();
  const mine = sheet.getByRole('button', { name: /^FR-2 A customer sees why/ });
  await expect(mine).toBeVisible();
  await expect(tour.getByText('Your changes are kept.')).toBeVisible();
  await expect(button(tour, 'Put the tour\'s design back')).toBeVisible();

  await button(tour, 'Continue').click();
  await expect(stepLine(tour)).toHaveText(/^Tour step 2 of 9 · /);
  await openViewNamed(studio, 'Requirements');
  await expect(mine, 'still listed in step 2').toBeVisible();
  await expect(tour.getByText(/numbers can differ/), 'a requirement changes no result').toBeHidden();

  await button(tour, 'Back 5 seconds').click();
  await button(tour, 'Forward 5 seconds').click();
  await openViewNamed(studio, 'Requirements');
  await expect(mine, 'seeking back and forward keeps it').toBeVisible();

  await stepsToggle(tour).click();
  await tourSteps(tour).getByRole('button').last().click();
  await expect(stepLine(tour)).toHaveText(/^Tour step 9 of 9 · /);
  await openViewNamed(studio, 'Requirements');
  await expect(mine, 'and at the last step').toBeVisible();
});
test('the subtitle\'s live region stays rendered while it is empty', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await expect(subtitle(tour), 'before Start').toHaveText('');
  await expect(subtitle(tour), 'before Start').not.toHaveCSS('display', 'none');
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour));
  // The last cue reads the turn aloud; once it has ended the subtitle is empty and its region stays.
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return subtitle(tour).textContent();
  }, { intervals: [50], timeout: 60_000 }).toBe('');
  await expect(subtitle(tour), 'at Your turn').not.toHaveCSS('display', 'none');
});

/** The time a component type's rule for `input` works for, in its Properties card (the type selected on the canvas). */
const worksFor = (studio, input) => studio.getByRole('region', { name: 'Properties', exact: true })
  .getByRole('group', { name: `Rule for ${input}`, exact: true }).getByLabel('it works for', { exact: true });

test('a component time the student changes stays changed, says the numbers can differ, and Put the tour\'s design back restores it', async ({ page }) => {
  // Two steps of the tour played in full, with time to spare: about three minutes since the narration was rewritten.
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await playToTurn(page, tour, 2);
  // Mailer, not Payment: turn 2 is about Payment, whose open checks Continue would finish with the tour's own rule.
  await button(canvas(studio), 'Mailer').click();
  await worksFor(studio, 'mail').fill('900');
  await worksFor(studio, 'mail').press('Enter');
  await button(tour, 'Continue').click();
  await expect(stepLine(tour)).toHaveText(/^Tour step 3 of 9 · /);
  const differs = tour.getByText('Your design differs from the tour\'s, so your numbers can differ from the ones you hear.', { exact: true });
  await expect(differs).toBeVisible();
  await button(tour, 'Pause').click();
  await chooseView(studio, 'Components');
  // A type's card says its rule: mail → 600 ms → sent in the tour's design.
  await expect(canvas(studio).getByText('mail → 900 ms → sent', { exact: true }), 'still changed in the next step').toBeVisible();

  await button(tour, 'Put the tour\'s design back').click();
  const question = tour.getByRole('group', { name: /^Put the tour's design back\?/ });
  await expect(button(question, 'Keep my changes'), 'focus starts on the answer that loses nothing').toBeFocused();
  await button(question, 'Put it back').click();
  await expect(differs).toBeHidden();
  await expect(tour.getByText('Your changes are kept.')).toBeHidden();
  await chooseView(studio, 'Components');
  await expect(canvas(studio).getByText('mail → 600 ms → sent', { exact: true }), 'the tour\'s own value').toBeVisible();
});

test('a requirement the student has not saved is not lost without asking', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playToTurnEnd(page, tour);
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill('Half written');
  await button(tour, 'Continue').click();
  const question = tour.getByRole('group', { name: /^You have a requirement that is not saved/ });
  await expect(question).toBeVisible();
  await button(question, 'Keep editing').click();
  await expect(question).toBeHidden();
  await expect(sheet.getByLabel('Title', { exact: true }), 'the draft is still there').toHaveValue('Half written');
  await expect(yourTurn(tour)).toBeVisible();
  await expect(button(tour, 'Continue'), 'focus goes back to where it was').toBeFocused();
  await button(tour, 'Back 5 seconds').click();
  await expect(button(question, 'Keep editing'), 'focus starts on the answer that loses nothing').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question, 'Escape answers no').toBeHidden();
  await expect(yourTurn(tour)).toBeVisible();
  await expect(button(tour, 'Back 5 seconds')).toBeFocused();
  await button(tour, 'Back 5 seconds').click();
  await button(question, 'Discard it and go on').click();
  // Back 5 seconds lands in the step's last cue, which reads the turn aloud: the tour plays it again.
  await expect(subtitle(tour)).not.toHaveText('');
});

test('the tour\'s own requirement form still saves its scenario with the student\'s requirement there', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playToTurnEnd(page, tour);
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill('A customer sees why a payment failed');
  await button(sheet, 'Save functional requirement').click();
  // Back into the narration, before the scenario's form: the tour fills it in again with FR-2 listed.
  await positionLine(tour).fill('30');
  await expect(sheet.getByRole('button', { name: /^QS-1\b/ }), 'before the scenario is made').toHaveCount(0);
  await playUntilVisible(page, yourTurn(tour));
  await expect(sheet.getByRole('button', { name: /^QS-1\b/ }).first()).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^FR-2 A customer sees why/ })).toBeVisible();
  await expect(unshownMessage(tour)).toBeHidden();
});
test('an edit while the tour plays pauses it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  // Hold the page's clock, so the first cue is still playing when the edit lands.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill('My checkout');
  await button(studio, 'Save design name').click();

  await expect(tourStatus(tour))
    .toHaveText('Paused, because you changed something. Your change is kept; Continue plays on.');
  await expect(button(tour, 'Continue')).toBeVisible();
  await page.clock.runFor(30_000);
  await expect(yourTurn(tour), 'a paused tour does not go on').toBeHidden();

  await closeMenu(studio);
  await button(tour, 'Continue').click();
  await expect(button(tour, 'Pause')).toBeVisible();
  await expect(subtitle(tour), 'the cue plays again from its start').toHaveText(firstSentence);
  await expect(tourStatus(tour), 'the status says what is true now').toHaveText('Tour step 1 of 9: Say what the system must do.');
  await expectDesignName(studio, 'My checkout');
  await expect(tour.getByText('Your changes are kept.'), 'the edit is kept').toBeVisible();
});

test('switching Auto-run off while the tour plays pauses it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await button(studio, 'Auto-run simulation').click();
  await expect(tourStatus(tour))
    .toHaveText('Paused, because you changed something. Your change is kept; Continue plays on.');
});

test('Cancel during the tour\'s run pauses the tour instead of failing the step', async ({ page }) => {
  test.setTimeout(900_000);
  // Every analysis takes a few seconds of real time, so the tour's run is still under way when Cancel is looked for.
  await page.route('**/js/architecture-studio/worker.mjs*', async route => {
    await new Promise(resolve => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await playToTurn(page, tour, 5);
  await button(tour, 'Continue').click();
  const cancel = button(studio, 'Cancel simulation');
  await playUntilVisible(page, cancel);
  await cancel.click();
  await expect(tourStatus(tour)).toHaveText('The run did not finish, so the tour waits in this turn. Continue tries again.');
  await expect(unshownMessage(tour)).toBeHidden();
});

test('the tour\'s own edits and runs leave the Studio\'s status line as it was', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  const statusLine = studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status');
  await expect(statusLine).toHaveText('The tour\'s design is not saved in this browser.');
  // Test plumbing: every text the Studio's status line takes while the tour plays.
  await statusLine.evaluate(line => {
    window.statusLineTexts = [];
    new MutationObserver(() => window.statusLineTexts.push(line.textContent))
      .observe(line, { subtree: true, childList: true, characterData: true });
  });
  // Through step 8, which compares the two versions step 7 kept.
  await playToTurn(page, tour, 8);
  expect(await page.evaluate(() => window.statusLineTexts)).toEqual([]);
});

test('the tour compares its two versions', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await playToTurn(page, tour, 8);
  const comparison = studio.getByRole('region', { name: 'Compare versions', exact: true });
  await expect(comparison.getByText('Compared 2 versions.', { exact: true })).toBeVisible();
});

/**
 * Every warning a development or test build of the tour page logs about a highlight (tour-highlight.mjs): a target that
 * is not on screen, or a ring drawn outside the visible workspace; and about a change shown through a form that fell
 * back to the script's change (editor-tour.mjs). Each entry reads `<where>: <message> <target>`, with `where()` read
 * when the warning arrives. Await the entries with Promise.all.
 */
function tourWarnings(page, where = () => '') {
  const warnings = [];
  page.on('console', message => {
    if (message.type() !== 'warning' || !message.text().startsWith('The guided tour\'s ')) return;
    const at = where();
    const [text, target] = message.args();
    warnings.push(Promise.all([text.jsonValue(), target?.jsonValue()])
      .then(([said, named]) => `${at}: ${said} ${JSON.stringify(named)}`));
  });
  return warnings;
}

test('every highlight of the first tour finds its target, and every form it fills in makes its change', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  let step = '';
  const missing = tourWarnings(page, () => step);
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  for (let index = 0; index < firstTourSteps; index += 1) {
    await stepsToggle(tour).click();
    const choice = tourSteps(tour).getByRole('button').nth(index);
    step = await choice.textContent();
    await choice.click();
    await expect(stepLine(tour)).toHaveText(`Tour step ${index + 1} of ${firstTourSteps} · ${step}`);
    await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
    await expect(unshownMessage(tour), `${step} plays`).toBeHidden();
  }
  expect(await Promise.all(missing), 'highlights whose target or ring was not on screen, and forms that fell back').toEqual([]);
});

test('a step of the design path is ringed on the path itself while its list is folded', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 753 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, page.getByText('Step 1, Requirements', { exact: true }));
  const summary = studio.locator('[data-studio-guide-overview] > summary');
  await expect(summary).toContainText('Requirements');
  const ringBox = await page.getByTestId('studio-tour-ring').boundingBox();
  const summaryBox = await summary.boundingBox();
  // The ring surrounds the summary line: it starts at or before it and ends at or after it, on both axes.
  expect(ringBox.y).toBeLessThanOrEqual(summaryBox.y);
  expect(ringBox.y + ringBox.height).toBeGreaterThanOrEqual(summaryBox.y + summaryBox.height);
  expect(ringBox.x).toBeLessThanOrEqual(summaryBox.x);
  expect(ringBox.y).toBeGreaterThan(summaryBox.y - 20);
});

test('the first tour reaches its last step and offers the Studio', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { tour } = await openTour(page, { step: 'next' });
  await button(tour, 'Play').click();
  await expect(stepLine(tour)).toHaveText('Tour step 9 of 9 · Where to go next');
  await playUntilVisible(page, tour.getByRole('link', { name: 'Open the Studio', exact: true }));
  await expect(button(tour, 'Start again')).toBeVisible();
});

test('the first run shows what the narration says', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { studio, tour } = await openTour(page, { step: 'run' });
  await button(tour, 'Play').click();
  const results = studio.getByRole('region', { name: 'Results', exact: true });
  // The scenario's line in Results: QS-1 is the design's only scenario, so its verdict is the only one.
  await playUntilVisible(page, results.getByText('63 of 483 eligible requests on time', { exact: true }));
  await expect(subtitle(tour)).toContainText('QS-1 is missed: 63 of 483 orders were on time.');
  await expect(results.getByRole('button', { name: 'QS-1 · Performance', exact: true })).toBeVisible();
  await expect(results.getByText('Missed', { exact: true })).toBeVisible();
});

test('a comparison right after a change waits for the Auto-run already under way', async ({ page }) => {
  test.setTimeout(240_000);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  // A one-step tour of the relay: run, keep a second version, run it, change it, and compare once Auto-run is running.
  const script = {
    version: 1, id: 'compare-at-once', title: 'Compare at once', summary: 'Compare two versions of the relay.',
    start: { design: await writeDesign(studioExamples[0].model), view: 'architecture' },
    steps: [{ id: 'compare', title: 'Compare at once', try: 'Read the table.', cues: [{
      id: 'compare', say: 'We run the relay, keep a second version, change it and compare the two versions.',
      do: [
        { run: 'simulation' }, { version: { new: 'second' } }, { run: 'simulation' },
        { change: { replace: 'Interval 250 ms;', with: 'Interval 300 ms;' } }, { wait: 1 }, { compare: 'versions' },
      ],
    }] }],
  };
  await routeTourScript(page, script);
  // Every analysis takes a few seconds of real time, so the Auto-run the change brings is still running when the
  // comparison starts.
  await page.route('**/js/architecture-studio/worker.mjs*', async route => {
    await new Promise(resolve => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await expect(studio.getByRole('region', { name: 'Compare versions', exact: true })
    .getByText('Compared 2 versions.', { exact: true })).toBeVisible();
});

test('Pause stops the tour and Play resumes it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  await button(tour, 'Pause').click();
  await expect(button(tour, 'Play')).toBeVisible();
  await page.clock.runFor(120_000);
  await expect(subtitle(tour), 'paused, the narration stays where it was').toHaveText(firstSentence);
  await expect(yourTurn(tour)).toBeHidden();

  await button(tour, 'Play').click();
  await expect(button(tour, 'Pause')).toBeVisible();
  await playUntilVisible(page, yourTurn(tour));
});

test('a faulty script says so and offers nothing to play or skip to', async ({ page }) => {
  // Fault injection: a script whose start names an unknown view, put in the page as any test's script is.
  await routeTourScript(page, {
    version: 1, id: 'faulty', title: 'Faulty', summary: 'A script with a fault.', start: { view: 'nowhere' },
    steps: [{ id: 'look', title: 'Look', try: 'Look around.', cues: [{ id: 'look', say: 'We look around.' }] }],
  });
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const { studio, tour } = await openTour(page);
  await expect(unshownMessage(tour)).toBeVisible();
  await expect(button(tour, 'Start tour')).toBeHidden();
  await expect(studio.getByRole('link', { name: 'Skip to tour', includeHidden: true })).toBeHidden();
  expect(errors.join('\n')).toMatch(/start\.view: Unknown view "nowhere"/);
});

test('only the tour page loads the tour\'s stylesheets', async ({ page }) => {
  const sheets = '[rel="stylesheet"][href*="/css/architecture-studio-tour.css"], [rel="stylesheet"][href*="/css/narration-control-bar.css"]';
  await openStudio(page);
  await expect(page.locator(sheets), 'the Studio page').toHaveCount(0);
  await openTour(page);
  await expect(page.locator(sheets), 'the tour page').toHaveCount(2);
});

test('the Studio page has no tour', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Guided tour', includeHidden: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Skip to tour', includeHidden: true })).toHaveCount(0);
  await expect(studio.getByRole('checkbox', { name: 'Enable AI assistant for this project', includeHidden: true }),
    'the assistant is there on the Studio page').toHaveCount(1);
});

// ---------------------------------------------------------------------------------------------------------------------
// The whole panel, the highlight and the keys.

/** The highlight's ring: decorative (aria-hidden) and without a role, so found by its documented test id. */
const ring = page => page.getByTestId('studio-tour-ring');
const tourSteps = tour => tour.getByRole('list', { name: 'Tour steps', exact: true });
const stepsToggle = tour => tour.getByText('Steps', { exact: true });

/** A box `outer` encloses `inner` with at most `slack` px to spare on each side. */
function encloses(outer, inner, slack = 8) {
  return ['left', 'top', 'right', 'bottom'].every(side => {
    const gap = side === 'left' ? inner.x - outer.x : side === 'top' ? inner.y - outer.y
      : side === 'right' ? outer.x + outer.width - (inner.x + inner.width) : outer.y + outer.height - (inner.y + inner.height);
    return gap >= 0 && gap <= slack;
  });
}
const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * A small tour of the relay, one step per kind of target, each highlighting at its first moment with a label: so a
 * test opens a step in the address, holds the page's clock, presses Play and finds the highlight drawn and staying.
 */
async function targetsTour() {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const step = (id, title, say, actions) => ({ id, title, try: 'Look around, then press Continue.', cues: [{ id, say, do: actions }] });
  return {
    version: 1, id: 'targets', title: 'Targets', summary: 'Every kind of highlight target.',
    start: { design: await writeDesign(studioExamples[0].model), view: 'architecture' },
    steps: [
      step('views', 'The view bar', 'The Components view holds the types of the design, one card for each of them.',
        [{ highlight: { view: 'components' }, label: 'The Components view' }]),
      step('run', 'The Run button', 'Run simulates the design and opens its results in the Results view, where we read them.',
        [{ highlight: { control: 'Run simulation' }, label: 'Runs the design' }]),
      step('card', 'A component', 'The receiver takes every message in and hands it on to the four decoders behind it.',
        [{ highlight: { component: 'receiver' }, label: 'The receiver' }]),
      step('properties', 'Properties', 'Properties shows what the selected receiver does, as a sentence we can read aloud.',
        [{ select: { component: 'receiver' } }, { highlight: { panel: 'properties' }, label: 'What the receiver does' }]),
      step('field', 'A field', 'Properties shows how long the receiver works on each message before it hands it on.',
        [{ select: { component: 'receiver' } }, { highlight: { field: 'it works for' }, label: 'How long it works' }]),
      step('missing', 'A missing control', 'This cue names a control that the Studio does not have, and the tour goes on.',
        [{ highlight: { control: 'No such control' }, label: 'Nowhere to be seen' }]),
      step('sheet', 'A sheet', 'First we look at the diagram for a while, with all of its parts in their places. Then the requirements.',
        [{ view: 'requirements', at: 'Then the requirements' }]),
    ],
  };
}

/**
 * Open the targets tour at step `step`, hold the page's clock, press Play and let the cue's first moment pass: the
 * step's first actions have run and nothing moves on from there. Play enters the Studio's Full screen; with `inPage`
 * the learner leaves it at once with the Studio's own button, before the cue's actions, so the tour plays in the page,
 * where the window can change size.
 */
async function openTargetAt(page, step, { inPage = false } = {}) {
  await routeTourScript(page, await targetsTour());
  await page.clock.install();
  const opened = await openTour(page, { step });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await button(opened.tour, 'Play').click();
  await expect(button(opened.tour, 'Pause')).toBeVisible();
  if (inPage) {
    await opened.studio.locator('[data-studio-full-screen]').click();
    await expect(page.locator('.architecture-studio.studio-full-screen')).toHaveCount(0);
  }
  // The cue's first moments: its actions run (a select presses the element's own button: a look and a press, 1.4 s), its
  // narration has hardly begun.
  await page.clock.runFor(1500);
  return opened;
}

test('a highlight rings its target and shows its label', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openTargetAt(page, 'properties');
  await expect(studio.getByText('What the receiver does', { exact: true })).toBeVisible();
  const properties = await studio.getByRole('region', { name: 'Properties', exact: true }).boundingBox();
  expect(encloses(await ring(page).boundingBox(), properties)).toBe(true);
});

test('a highlight follows its target when the learner leaves Full screen and the window changes size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openTargetAt(page, 'run', { inPage: true });
  const run = button(studio, 'Run simulation');
  expect(encloses(await ring(page).boundingBox(), await run.boundingBox())).toBe(true);
  const before = await run.boundingBox();
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect.poll(async () => (await run.boundingBox()).x, 'the Run button moves with the window').not.toBe(before.x);
  await expect.poll(async () => encloses(await ring(page).boundingBox(), await run.boundingBox())).toBe(true);
});

test('a highlighted field scrolled out of its panel is scrolled into view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openTargetAt(page, 'field');
  // The receiver's Properties are taller than their panel, and the field lies below the panel's first screen. A second
  // into the cue the panels have settled around the tour panel, and the field is still in view.
  // (The page's clock is held between its steps, so the check is by boxes, not by toBeInViewport, which waits for a frame.)
  await page.clock.runFor(1000);
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  const field = properties.getByLabel('it works for', { exact: true }).first();
  await expect(ring(page)).toBeVisible();
  const [panel, box] = [await properties.boundingBox(), await field.boundingBox()];
  expect(box.y >= panel.y && box.y + box.height <= panel.y + panel.height, 'the field shows inside its panel').toBe(true);
  expect(encloses(await ring(page).boundingBox(), box)).toBe(true);
});

test('once the student scrolls a panel, a ringed field is not scrolled back when the panel changes size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openTargetAt(page, 'field', { inPage: true });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  const field = properties.getByLabel('it works for', { exact: true }).first();
  const fieldShown = async () => {
    const [panel, box] = [await properties.boundingBox(), await field.boundingBox()];
    return box.y >= panel.y && box.y + box.height <= panel.y + panel.height;
  };
  await expect.poll(fieldShown, 'the tour shows the field').toBe(true);
  // The student scrolls Properties back to its top, away from the field.
  const panel = await properties.boundingBox();
  await page.mouse.move(panel.x + panel.width / 2, panel.y + 80);
  await page.mouse.wheel(0, -3000);
  await expect.poll(fieldShown, 'the student scrolled the field away').toBe(false);
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.clock.runFor(500);
  expect(await fieldShown(), 'the resized panel is not scrolled back to the field').toBe(false);
});

test('in a short window a ringed field and then a ringed card both lie in the window', async ({ page }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  // The panels sit in the flow of the workspace, which scrolls. A field low in Properties is ringed first, then, in
  // another view, a component card on the canvas.
  await routeTourScript(page, {
    version: 1, id: 'short', title: 'Short window', summary: 'A field, then a card.',
    start: { design: await writeDesign(studioExamples[0].model), view: 'architecture' },
    steps: [{ id: 'short', title: 'Short window', try: 'Press Continue.', cues: [
      { id: 'field', say: 'Properties shows how long the receiver works on each message before it hands it on.',
        do: [{ select: { component: 'receiver' } }, { highlight: { field: 'it works for' }, label: 'How long it works' }] },
      { id: 'card', say: 'In Availability the receiver is the same card, now with its failures beside it.',
        do: [{ view: 'availability' }, { highlight: { component: 'receiver' }, label: 'The receiver' }] },
    ] }],
  });
  await page.setViewportSize({ width: 1000, height: 500 });
  const warnings = tourWarnings(page);
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  await button(tour, 'Start tour').click();
  const inWindow = async () => {
    const box = await ring(page).boundingBox();
    return box !== null && box.y >= 0 && box.y + box.height <= 500 && box.x >= 0 && box.x + box.width <= 1000;
  };
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await playUntilVisible(page, properties.getByLabel('it works for', { exact: true }).first());
  await page.clock.runFor(500);
  expect(await inWindow(), 'the ring around the field').toBe(true);
  await playUntilVisible(page, studio.getByText('The receiver', { exact: true }));
  await page.clock.runFor(500);
  expect(await inWindow(), 'the ring around the card').toBe(true);
  expect(await Promise.all(warnings)).toEqual([]);
});

/** The `change` and `by` that add requirement `id` through the Studio's own form, opened by `open`. */
function requirementByForm(id = 'FR-1', title = 'A customer can place an order', {
  open = { control: '+ Functional requirement' }, fill = [{ field: 'Title', text: title }],
} = {}) {
  return {
    change: { add: `Requirement ${id} { Title "${title}"; }`, to: 'Review' },
    by: { open, fill, submit: { control: 'Save functional requirement' } },
  };
}

/** A one-step tour of `cues` in the Requirements view; by default one cue that adds FR-1 through its form. */
function formTour(cues = [{
  id: 'add', say: 'We press + Functional requirement and write its title, and then we save the requirement.',
  do: [requirementByForm()],
}]) {
  return {
    version: 1, id: 'form', title: 'A form', summary: 'Add a requirement through its form.',
    start: { view: 'requirements' },
    steps: [{ id: 'add', title: 'Add a requirement', try: 'Add one of your own.', cues }],
  };
}

const listedRequirement = (studio, id) => requirements(studio).getByRole('button', { name: new RegExp(`^${id} A `) });

/**
 * Start the tour with its time held, then move it on in small steps until the tour's Title field holds part of
 * `text`: the form is open and being typed into, and nothing moves while the test looks.
 */
async function playUntilTyping(page, studio, tour, text) {
  await button(tour, 'Start tour').click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const title = requirements(studio).getByLabel('Title', { exact: true });
  await expect.poll(async () => {
    await page.clock.runFor(70);
    return (await title.count()) ? title.inputValue() : '';
  }, { intervals: [50], timeout: 30_000 }).toMatch(new RegExp(`^${text.slice(0, 4)}`));
  await expect(title, 'mid-way').not.toHaveValue(text);
  return title;
}

const noDialog = page => expect(page.getByRole('dialog'), 'no dialog is left open').toHaveCount(0);

test('a change with by opens the Studio\'s form, types into it visibly and saves it once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour());
  const warnings = tourWarnings(page);
  const { studio, tour } = await openClockedTour(page);
  await playUntilTyping(page, studio, tour, 'A customer can place an order');
  await expect(button(tour, 'Pause'), 'the opening form gave focus back to the tour\'s button').toBeFocused();
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour));
  await expect(listedRequirement(studio, 'FR-1')).toHaveCount(1);
  await expect(button(studio, 'Save functional requirement'), 'the form is closed').toHaveCount(0);
  await expect(button(tour, 'Start again'), 'the save gave focus back too: it stays on the main button').toBeFocused();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('focus goes back the moment the form opens: K right after the press pauses the tour', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour());
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  // Held just after the press: the opener is ringed and held 0.8 s before it is pressed, and the look at what the press
  // opened (0.6 s) has not passed.
  await page.clock.runFor(850);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50));
  const title = requirements(studio).getByLabel('Title', { exact: true });
  await expect(title, 'the form has opened').toBeVisible();
  await expect(title, 'nothing typed yet').toHaveValue('');
  await expect(button(tour, 'Pause'), 'focus is back on the tour\'s button').toBeFocused();
  await page.keyboard.press('k');
  await expect(button(tour, 'Play')).toBeVisible();
  await expect(title, 'K is not typed into the form').toHaveValue('');
});

test('K pauses the tour while a field is being typed, and types nothing into it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour());
  const { studio, tour } = await openClockedTour(page);
  const title = await playUntilTyping(page, studio, tour, 'A customer can place an order');
  const typed = await title.inputValue();
  await page.keyboard.press('k');
  await expect(button(tour, 'Play')).toBeVisible();
  await page.clock.runFor(5000);
  await expect(title, 'a paused tour types no more, and K is not typed').toHaveValue(typed);
});

test('a requirement form the student is editing stays theirs: the tour applies its change without the form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour([
    { id: 'look', say: 'First we look at the requirements for a while, and you may start one of your own meanwhile.' },
    { id: 'add', say: 'We press + Functional requirement and write its title, and then we save the requirement.',
      do: [requirementByForm()] },
  ]));
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill('My own requirement');
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await noDialog(page);
  await expect(listedRequirement(studio, 'FR-1')).toHaveCount(1);
  await expect(sheet.getByLabel('Title', { exact: true }), 'the student\'s text is kept').toHaveValue('My own requirement');
});

test('a form that refuses to save is cancelled, so the next form opens without a Discard dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The first form fills in only its ID, so its required Title refuses the save.
  await routeTourScript(page, formTour([
    { id: 'refused', say: 'We press + Functional requirement and fill in only its ID, which the form refuses to save.',
      do: [requirementByForm('FR-1', 'A customer can place an order', { fill: [{ field: 'ID', text: 'FR-1' }] })] },
    { id: 'second', say: 'We press + Functional requirement again and write the title of a second requirement.',
      do: [requirementByForm('FR-2', 'A customer gets a confirmation mail')] },
  ]));
  const warnings = tourWarnings(page);
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await noDialog(page);
  await expect(listedRequirement(studio, 'FR-1')).toHaveCount(1);
  await expect(listedRequirement(studio, 'FR-2')).toHaveCount(1);
  await expect.poll(() => warnings.length).toBe(1);
  expect(await Promise.all(warnings)).toEqual([
    ': The guided tour\'s form did not make the change, so the script\'s change is applied: "the form refused to save"',
  ]);
});

test('the student cancelling the tour\'s form while the tour is paused is a change of theirs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour());
  const { studio, tour } = await openClockedTour(page);
  await playUntilTyping(page, studio, tour, 'A customer can place an order');
  await button(tour, 'Pause').click();
  await button(requirements(studio), 'Cancel').click();
  await button(tour, 'Play').click();
  await page.clock.runFor(5000);
  await expect(tourStatus(tour))
    .toHaveText('Paused, because you changed something. Your change is kept; Continue plays on.');
  await expect(button(tour, 'Continue')).toBeVisible();
  await expect(listedRequirement(studio, 'FR-1'), 'nothing is applied behind the student\'s back').toHaveCount(0);
});

test('a change with by whose form cannot be opened is applied as written, with a warning', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const missingOpener = requirementByForm('FR-1', 'A customer can place an order', { open: { control: 'No such button' } });
  await routeTourScript(page, formTour([
    { id: 'add', say: 'We press a button that is not there, and the change is made all the same.', do: [missingOpener] },
  ]));
  const warnings = tourWarnings(page);
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await expect(requirements(studio).getByRole('button', { name: /^FR-1 [^·]/ })).toHaveCount(1);
  await expect.poll(() => warnings.length).toBe(1);
  expect(await Promise.all(warnings)).toEqual([
    ': The guided tour\'s form did not make the change, so the script\'s change is applied: '
      + '"the control that opens the form, {\\"control\\":\\"No such button\\"}"',
  ]);
});

/**
 * Note from now on every parts box of the build bar that opens (Elements and the like), by its category; read with
 * `openedPartsBoxes`. The tour opens Elements to make a type through the Studio's controls.
 */
async function watchPartsBoxes(page) {
  await page.evaluate(() => {
    window.openedPartsBoxes = new Set();
    new MutationObserver(records => records.forEach(({ target }) => {
      if (target.getAttribute('aria-expanded') === 'true') window.openedPartsBoxes.add(target.dataset.studioPartsCategory);
    })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
  });
}
const openedPartsBoxes = page => page.evaluate(() => [...window.openedPartsBoxes].filter(Boolean));

test('the types step presses Define a component type and types the new type\'s name before Checkout exists', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const warnings = tourWarnings(page);
  await page.clock.install();
  const { studio, tour } = await openTour(page, { step: 'types' });
  await button(tour, 'Play').click();
  // The Studio's own control made the starter type, Component1, which Properties shows for its name to be typed.
  await playUntilVisible(page, typeCard(studio, 'Component1'));
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const name = studio.getByRole('form', { name: 'Component1 properties', exact: true }).getByLabel('Component type ID', { exact: true });
  await expect.poll(async () => {
    await page.clock.runFor(35);
    return name.inputValue();
  }, { intervals: [50], timeout: 60_000 }).not.toBe('Component1');
  await expect(name, 'the name is being typed, one character at a time').toHaveValue('C');
  await expect(typeCard(studio, 'Checkout'), 'the design has no type Checkout yet').toHaveCount(0);
  await expect(typeCard(studio, 'Component1')).toBeVisible();
  await expect(button(tour, 'Pause'), 'the press and the opening Properties gave focus back').toBeFocused();
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  for (const type of ['Checkout', 'Payment', 'Mailer']) await expect(typeCard(studio, type)).toBeVisible();
  await expect(typeCard(studio, 'Checkout'), 'the rule typed into Properties').toContainText('place → 50 ms → charge, mail, confirmed');
  await expect(typeCard(studio, 'Checkout')).toContainText('when an order is confirmed');
  await expect(typeCard(studio, 'Component1')).toHaveCount(0);
  expect(await Promise.all(warnings), 'every press and field found, and every change made through them').toEqual([]);
});

/** A one-step tour that opens Components and makes the type Orders through Elements, Component type and its name. */
function newTypeTour() {
  const starter = 'ComponentType Orders { Port receive Input Event; Port send Output Event; '
    + 'On receive { Outcome { Probability 1; Duration 10 ms; Emit send; } } }';
  return formTour([
    { id: 'look', say: 'First we look at the requirements for a while, and you may start one of your own meanwhile.' },
    { id: 'add', say: 'In Components we press Elements, then Component type, and we name the new type Orders.', do: [
      { view: 'components' },
      { change: { add: starter, to: 'Library' }, at: 'we press', by: {
        open: { control: 'Elements' },
        fill: [{ press: 'Add Component type' }, { field: 'Component type ID', text: 'Orders' }, { press: 'Close Elements' }],
      } },
    ] },
  ]);
}

test('a type is made through Elements and Properties as the student would, the name typed before the type has it', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, newTypeTour());
  const warnings = tourWarnings(page);
  const { studio, tour } = await openClockedTour(page);
  await watchPartsBoxes(page);
  await button(tour, 'Start tour').click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  // The Studio's own control makes the starter type, Component1, which Properties shows for its name to be typed.
  const name = studio.getByRole('form', { name: 'Component1 properties', exact: true }).getByLabel('Component type ID', { exact: true });
  await expect.poll(async () => {
    await page.clock.runFor(35);
    return (await name.count()) ? name.inputValue() : '';
  }, { intervals: [10], timeout: 60_000 }).toMatch(/^Ord/);
  await expect(name).toHaveValue('Ord');
  await expect(typeCard(studio, 'Orders'), 'the design has no type Orders yet').toHaveCount(0);
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await expect(typeCard(studio, 'Orders')).toBeVisible();
  expect(await openedPartsBoxes(page)).toEqual(['elements']);
  await expect(studio.getByRole('button', { name: 'Elements', exact: true }), 'the tour closed the box it opened')
    .toHaveAttribute('aria-expanded', 'false');
  await expect(button(tour, 'Start again'), 'every press gave focus back').toBeFocused();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('a requirement the student is writing stays theirs: the type is made without the Studio\'s controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, newTypeTour());
  const { studio, tour } = await openClockedTour(page);
  await watchPartsBoxes(page);
  await button(tour, 'Start tour').click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill('My own requirement');
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await expect(typeCard(studio, 'Orders'), 'the change is applied as written').toBeVisible();
  expect(await openedPartsBoxes(page), 'the tour opened no parts box').toEqual([]);
  await chooseView(studio, 'Requirements');
  await expect(sheet.getByLabel('Title', { exact: true }), 'the student\'s text is kept').toHaveValue('My own requirement');
});

test('a target that is not on screen gets no highlight and the tour goes on', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const warnings = tourWarnings(page);
  const { studio, tour } = await openTargetAt(page, 'missing');
  await expect(studio.getByText('Nowhere to be seen', { exact: true })).toBeHidden();
  await expect(ring(page)).toBeHidden();
  await expect.poll(() => warnings.length, 'the test build warns of the missing target').toBe(1);
  expect(await Promise.all(warnings)).toEqual([
    ': The guided tour\'s highlight target is not on screen: {"control":"No such control"}',
  ]);
  await page.clock.resume();
  await playUntilVisible(page, yourTurn(tour));
  await expect(unshownMessage(tour)).toBeHidden();
});

for (const [step, what, target] of [
  ['views', 'a view rings its view button', studio => studio.getByRole('group', { name: 'Studio views', exact: true })
    .getByRole('button', { name: 'Components', exact: true })],
  ['run', 'a control rings the control of that name', studio => button(studio, 'Run simulation')],
]) {
  test(`targets are found by role and name: ${what}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { studio } = await openTargetAt(page, step);
    await expect(ring(page)).toBeVisible();
    expect(encloses(await ring(page).boundingBox(), await target(studio).boundingBox())).toBe(true);
  });
}

test('targets are found by role and name: a component rings its card on the canvas and no other', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio } = await openTargetAt(page, 'card');
  await expect(ring(page)).toBeVisible();
  const box = await ring(page).boundingBox();
  // The card has no role of its own: the ring holds its name button, and no other card's.
  expect(encloses(box, await button(canvas(studio), 'receiver').boundingBox(), Infinity)).toBe(true);
  for (const other of ['decoder1', 'forwarder']) {
    expect(intersects(box, await button(canvas(studio), other).boundingBox()), other).toBe(false);
  }
});

test('when the tour closes the sheet that had focus, focus goes to the tour\'s main button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { studio, tour } = await openTour(page, { step: 'types' });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await button(tour, 'Play').click();
  // The step opens on the Requirements sheet; the student reads FR-1 while the tour goes on to the Components view.
  await requirements(studio).getByRole('button', { name: /^FR-1 [^·]/ }).focus();
  await expect.poll(async () => {
    await page.clock.runFor(1000);
    return requirements(studio).isHidden();
  }, { intervals: [0], timeout: 60_000, message: 'the tour goes on to the Components view' }).toBe(true);
  await expect(tour.getByRole('button', { name: /^(Pause|Continue)$/ })).toBeFocused();
});

test('when the tour opens a sheet over the canvas that had focus, focus goes to the tour\'s main button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openTargetAt(page, 'sheet');
  await button(canvas(studio), 'receiver').focus();
  await page.clock.runFor(10_000);
  await expect(requirements(studio)).toBeVisible();
  // The main button, whatever it reads now: Pause while the cue plays, Start again once this last step has ended.
  await expect(tour.getByRole('button', { name: /^(Pause|Continue|Start again)$/ })).toBeFocused();
});

test('the Steps list shows every step and jumps to one', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await stepsToggle(tour).click();
  const list = tourSteps(tour);
  await expect(list.getByRole('button')).toHaveCount(9);
  await expect(list.getByRole('button', { name: 'Say what the system must do', exact: true })).toHaveAttribute('aria-current', 'step');
  await expect(tour.getByText('Tour step 1 of 9 · Say what the system must do', { exact: true }).last()).toBeVisible();
  await list.getByRole('button', { name: 'Define the component types', exact: true }).click();
  await expect(stepLine(tour)).toHaveText('Tour step 2 of 9 · Define the component types');
  await expect(subtitle(tour), 'step 2 plays from its first scene').toHaveText(secondStepSentence);
  await expect(list, 'choosing a step closes the list').toBeHidden();
  await expect(stepsToggle(tour)).toBeFocused();
});

test('Previous step and Replay step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await stepsToggle(tour).click();
  await tourSteps(tour).getByRole('button', { name: 'Define the component types', exact: true }).click();
  await expect(subtitle(tour)).toHaveText(secondStepSentence);
  await page.clock.runFor(20_000);
  await expect(subtitle(tour), 'the step has moved on').not.toHaveText(secondStepSentence);
  await button(tour, 'Replay step').click();
  await expect(stepLine(tour)).toHaveText('Tour step 2 of 9 · Define the component types');
  await expect(subtitle(tour), 'Replay step plays the step from its start').toHaveText(secondStepSentence);
  await button(tour, 'Previous step').click();
  await expect(stepLine(tour)).toHaveText('Tour step 1 of 9 · Say what the system must do');
  await expect(subtitle(tour)).toHaveText(firstSentence);
});

// Back and forward 5 seconds and the position line, as the narration players have them.
const elapsedText = tour => tour.getByText(/^\d+:\d{2} \/ \d+:\d{2}$/);
const positionLine = tour => tour.getByRole('slider', { name: 'Tour position', exact: true });
/** The tour's elapsed time in whole seconds, read from the time beside the controls (m:ss / m:ss). */
async function elapsed(tour) {
  const [minutes, seconds] = (await elapsedText(tour).textContent()).split(' / ')[0].split(':').map(Number);
  return minutes * 60 + seconds;
}
// FR-1's entry in the Requirements list (a scenario's details, open beside it, name it too: "FR-1 · …").
const fr1 = studio => requirements(studio).getByRole('button', { name: /^FR-1 [^·]/ });

test('Back and Forward 5 seconds move the time, and the Studio shows what the script has then', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, fr1(studio));
  await button(tour, 'Pause').click();
  const saved = await elapsed(tour);

  // Back before the tour's form for FR-1 started: the form takes some seconds, and a seek into it shows its result.
  for (let press = 1; press <= 3; press += 1) await button(tour, 'Back 5 seconds').click();
  await expect.poll(() => elapsed(tour)).toBe(saved - 15);
  await expect(fr1(studio), 'before the form makes it, FR-1 is not in the design').toBeHidden();
  await expect(button(tour, 'Play'), 'a paused tour stays paused').toBeVisible();
  await page.clock.runFor(10_000);
  await expect.poll(() => elapsed(tour), 'and its time stands still').toBe(saved - 15);

  for (let press = 1; press <= 3; press += 1) await button(tour, 'Forward 5 seconds').click();
  await expect.poll(() => elapsed(tour)).toBe(saved);
  await expect(fr1(studio), 'forward again, FR-1 is back, without the form').toBeVisible();
  await expect(requirements(studio).getByRole('textbox', { name: 'Title', exact: true })).toHaveCount(0);
  await expect(button(tour, 'Play')).toBeVisible();
});

test('ArrowLeft and ArrowRight in the tour panel skip 5 seconds while it plays; a list box keeps its arrows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(12_000);
  await expect(button(tour, 'Pause')).toBeFocused();
  // While the tour plays, the time shown lags its clock by up to a quarter second.
  const playing = await elapsed(tour);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => elapsed(tour)).toBeLessThanOrEqual(playing - 4);
  await expect(button(tour, 'Pause'), 'it plays on').toBeVisible();

  await page.keyboard.press('k');
  const now = await elapsed(tour);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => elapsed(tour)).toBe(now + 5);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => elapsed(tour)).toBe(now);
  await expect(button(tour, 'Play'), 'paused, it stays paused').toBeFocused();
  await tour.getByLabel('Speed', { exact: true }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => elapsed(tour), 'in Speed, ArrowLeft chooses a rate').toBe(now);
  await positionLine(tour).focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => elapsed(tour), 'on the position line, ArrowLeft skips back 5 seconds').toBe(now - 5);
});

test('in the student\'s turn the arrow keys do nothing: no key press leaves the turn', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour));
  await button(tour, 'Continue').focus();
  for (const key of ['ArrowRight', 'ArrowLeft']) {
    await page.keyboard.press(key);
    await expect(yourTurn(tour), key).toBeVisible();
    await expect(stepLine(tour)).toHaveText(/^Tour step 1 of 9 · /);
  }
});

test('the position line\'s keys each make one seek: arrows 5 s, Page keys 30 s, Home and End the tour\'s ends', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(40_000);
  await button(tour, 'Pause').click();
  const line = positionLine(tour);
  await line.focus();
  const now = await elapsed(tour);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => elapsed(tour)).toBe(now - 5);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => elapsed(tour)).toBe(now);
  await page.keyboard.press('PageDown');
  await expect.poll(() => elapsed(tour)).toBe(now - 30);
  await page.keyboard.press('Home');
  await expect.poll(() => elapsed(tour)).toBe(0);
  await expect(button(tour, 'Play'), 'a paused tour stays paused').toBeVisible();
  await page.keyboard.press('End');
  await expect(stepLine(tour)).toHaveText(/^Tour step 9 of 9 · /);
  await expect(yourTurn(tour)).toBeVisible();
});

test('a drag on the position line that ends without a change leaves the time following the tour', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(20_000);
  // A drag moves the line (input events) and is let go without a change, as a browser does when it ends where it began.
  await positionLine(tour).evaluate(line => {
    line.value = '200';
    line.dispatchEvent(new Event('input', { bubbles: true }));
    line.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await expect(elapsedText(tour), 'let go, the time is the tour\'s again').toHaveText(/^0:2\d \//);
  await page.clock.runFor(5000);
  await expect(elapsedText(tour)).toHaveText(/^0:2\d \/|^0:3\d \//);
});

test('while the tour plays, a focused position line keeps its spoken value until the tour is paused', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(3000);
  const line = positionLine(tour);
  await line.focus();
  const spoken = await line.getAttribute('aria-valuetext');
  await page.clock.runFor(4000);
  await expect(line).toHaveAttribute('aria-valuetext', spoken);
  await expect(elapsedText(tour), 'the time beside it goes on').not.toHaveText(new RegExp(`^${spoken.split(' ')[0]} `));
  await page.keyboard.press('ArrowLeft');
  await expect(line, 'a seek updates it').not.toHaveAttribute('aria-valuetext', spoken);
  const sought = await line.getAttribute('aria-valuetext');
  await page.clock.runFor(4000);
  await expect(line).toHaveAttribute('aria-valuetext', sought);
  await button(tour, 'Pause').click();
  await line.focus();
  await expect(line, 'paused, it says where the tour is').not.toHaveAttribute('aria-valuetext', sought);
});

test('Forward never passes a step\'s end: it stops at Your turn, and Back there replays the step\'s last seconds', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  const forward = button(tour, 'Forward 5 seconds');
  await expect.poll(async () => {
    await forward.click();
    return yourTurn(tour).isVisible();
  }, { intervals: [0], timeout: 30_000 }).toBe(true);
  await expect(stepLine(tour)).toHaveText(/^Tour step 1 of 9 · /);
  await expect(fr1(studio), 'the turn shows the step\'s end').toBeVisible();
  // The step's last cue reads the turn aloud; the step's end is where that cue has ended.
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return subtitle(tour).textContent();
  }, { intervals: [50], timeout: 60_000 }).toBe('');
  const end = await elapsed(tour);
  await page.clock.runFor(10_000);
  await expect(yourTurn(tour), 'the turn waits for the student').toBeVisible();

  await button(tour, 'Back 5 seconds').click();
  // The step's last cue reads the turn aloud with the turn on screen, so Back lands in it.
  await expect(subtitle(tour), 'the step plays its last seconds').not.toHaveText('');
  await expect.poll(() => elapsed(tour)).toBe(end - 5);
  await expect(stepLine(tour)).toHaveText(/^Tour step 1 of 9 · /);
  await playUntilVisible(page, yourTurn(tour));
});

test('the position line seeks: dragged to a time, the tour plays from there', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await expect(positionLine(tour), 'before Start there is nothing to seek').toBeDisabled();
  await button(tour, 'Start tour').click();
  // Ten seconds into the second step.
  const target = await firstTourStepStart(1) + 10;
  await positionLine(tour).fill(String(target));
  await expect.poll(() => elapsed(tour)).toBe(target);
  await expect(stepLine(tour)).toHaveText(`Tour step 2 of ${firstTourSteps} · ${firstTour.steps[1].title}`);
  const clock = `${Math.floor(target / 60)}:${String(target % 60).padStart(2, '0')}`;
  await expect(positionLine(tour)).toHaveAttribute('aria-valuetext', new RegExp(`^${clock} of \\d+:\\d{2}$`));
  await expect(button(tour, 'Pause')).toBeVisible();
});

test('the position line\'s tooltip names the step and the time under the pointer, follows it, stays while hovered and Escape hides it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await button(tour, 'Pause').click();
  const tooltip = tour.getByRole('tooltip');
  const line = positionLine(tour);
  const box = await line.boundingBox();
  const fractionOf = async index => (await firstTourStepStart(index) + 5) / Number(await line.getAttribute('max'));
  // Over the third step, then the fifth: the tooltip follows the pointer.
  for (const index of [2, 4]) {
    const fraction = await fractionOf(index);
    await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
    await expect(tooltip).toContainText(`Step ${index + 1} of ${firstTourSteps} · ${firstTour.steps[index].title}`);
    await expect(tooltip).toContainText(/\d+:\d{2}/);
    const tip = await tooltip.boundingBox();
    expect(tip.y + tip.height, 'above the line, clear of its thumb').toBeLessThanOrEqual(box.y + 1);
    expect(Math.abs(tip.x + tip.width / 2 - (box.x + box.width * fraction)), 'centred on the pointer').toBeLessThan(4);
  }
  await tooltip.hover();
  await expect(tooltip, 'it stays while the pointer is on it').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(line, 'the slider says its own value; nothing points it at the tooltip').not.toHaveAttribute('aria-describedby', /./);
  // On the line's keys: focus shows it at the value, and a key's move takes it along.
  await line.focus();
  await expect(tooltip).toContainText(`Step 1 of ${firstTourSteps}`);
  await page.keyboard.press('End');
  await expect(tooltip).toContainText(`Step ${firstTourSteps} of ${firstTourSteps}`);
});

test('the position line\'s tooltip stays inside the panel at both ends of the line, in light and dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await button(tour, 'Pause').click();
  const tooltip = tour.getByRole('tooltip');
  const line = positionLine(tour);
  const panel = await tour.boundingBox();
  for (const dark of [false, true]) {
    if (dark) await darkMode(page);
    const box = await line.boundingBox();
    for (const x of [box.x + 1, box.x + box.width - 1]) {
      await page.mouse.move(x, box.y + box.height / 2);
      await expect(tooltip).toBeVisible();
      const tip = await tooltip.boundingBox();
      expect(tip.x, 'not past the panel\'s start').toBeGreaterThanOrEqual(panel.x);
      expect(tip.x + tip.width, 'not past the panel\'s end').toBeLessThanOrEqual(panel.x + panel.width);
      const colors = await tooltip.evaluate(element => {
        const style = getComputedStyle(element);
        return { color: style.color, background: style.backgroundColor, size: Number.parseFloat(style.fontSize),
          around: Number.parseFloat(getComputedStyle(element.parentElement).fontSize) };
      });
      expect(contrastRatio(colors.color, colors.background), `${dark ? 'dark' : 'light'} mode`).toBeGreaterThanOrEqual(4.5);
      expect(colors.size, 'the text is as large as the panel\'s').toBeGreaterThanOrEqual(colors.around * 0.9);
    }
  }
});

test('Speed offers four rates and Transcript shows the step\'s whole text', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  const speed = tour.getByLabel('Speed', { exact: true });
  await expect(speed.getByRole('option')).toHaveText(['0.75×', '1×', '1.25×', '1.5×', '2×', '2.5×']);
  await expect(speed).toHaveValue('1');
  await speed.selectOption({ label: '1.5×' });
  await expect(speed).toHaveValue('1.5');
  await tour.getByText('Transcript', { exact: true }).click();
  const transcript = tour.getByRole('region', { name: 'Transcript', exact: true });
  await expect(transcript.getByText(firstSentence, { exact: false })).toBeVisible();
  await expect(transcript.getByText(laterSentence, { exact: false }), 'a sentence of the step\'s last cue').toBeVisible();
});

test('the address names the step and a reload opens it paused', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(page).toHaveURL(/#step=requirements$/);
  await stepsToggle(tour).click();
  await tourSteps(tour).getByRole('button', { name: 'Define the component types', exact: true }).click();
  await expect(page).toHaveURL(/#step=types$/);

  await page.reload();
  await expect(stepLine(tour)).toHaveText('Tour step 2 of 9 · Define the component types');
  await expect(button(tour, 'Play')).toBeVisible();
  await expect(requirements(studio).getByRole('button', { name: /^FR-1 [^·]/ }), 'the step\'s first scene is shown').toBeVisible();
  await page.clock.runFor(10_000);
  await expect(subtitle(tour), 'nothing plays before Play').toHaveText('');
  await expect(button(tour, 'Play')).toBeVisible();
});

test('an unknown step in the address opens the tour at its start', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { tour } = await openTour(page, { step: 'nope' });
  await expect(button(tour, 'Start tour')).toBeVisible();
  await button(tour, 'Start tour').click();
  await expect(stepLine(tour)).toHaveText('Tour step 1 of 9 · Say what the system must do');
});

test('Hide tour panel leaves a chip with Play / Pause, and Hide panels leaves the chip', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await button(tour, 'Hide tour panel').click();
  await expect(subtitle(tour)).toBeHidden();
  await expect(stepLine(tour)).toHaveText('Tour step 1 of 9 · Say what the system must do');
  await expect(button(tour, 'Pause')).toBeVisible();
  await expect(button(tour, 'Show tour panel')).toBeFocused();
  await button(tour, 'Pause').click();
  await expect(button(tour, 'Play')).toBeVisible();

  // Hide panels, by its shortcut: the Requirements sheet, open in this step, covers the canvas panel and its button.
  await page.keyboard.press('Control+\\');
  await expect(studio.getByRole('group', { name: 'Studio views', exact: true })).toBeHidden();
  await expect(button(tour, 'Play')).toBeVisible();
  await page.keyboard.press('Control+\\');
  await button(tour, 'Show tour panel').click();
  await expect(subtitle(tour)).toBeVisible();
});

test('Space and K toggle Play / Pause only while focus is in the tour panel', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(button(tour, 'Pause')).toBeFocused();
  await page.keyboard.press('k');
  await expect(button(tour, 'Play')).toBeFocused();
  await page.keyboard.press('k');
  await expect(button(tour, 'Pause')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(button(tour, 'Play'), 'Space on the main button toggles once').toBeVisible();
  await page.keyboard.press('Space');
  await expect(button(tour, 'Pause')).toBeVisible();

  await button(studio, 'Run simulation').focus();
  await page.keyboard.press('k');
  await expect(button(tour, 'Pause'), 'K outside the panel does nothing to the tour').toBeVisible();
});

test('in the Transcript, Space scrolls and K still toggles Play / Pause', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await tour.getByText('Transcript', { exact: true }).click();
  await tour.getByRole('region', { name: 'Transcript', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(button(tour, 'Pause'), 'Space in the Transcript does not pause').toBeVisible();
  await page.keyboard.press('k');
  await expect(button(tour, 'Play')).toBeVisible();
});

test('Escape never ends the tour, and closes the Steps list first', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await page.keyboard.press('Escape');
  await expect(button(tour, 'Pause')).toBeVisible();
  await expect(stepLine(tour)).toHaveText('Tour step 1 of 9 · Say what the system must do');

  await stepsToggle(tour).click();
  await expect(tourSteps(tour)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tourSteps(tour)).toBeHidden();
  await expect(stepsToggle(tour)).toBeFocused();
  await expect(button(tour, 'Pause')).toBeVisible();
});

test('the subtitle is announced while no audio plays, and a step change in the status', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // openTour serves the first tour without its recording, so no voice is heard.
  const { tour } = await openClockedTour(page);
  await expect(subtitle(tour)).toHaveAttribute('aria-live', 'polite');
  await expect(button(tour, 'Mute narration'), 'a tour without recorded narration has no mute button').toHaveCount(0);
  await button(tour, 'Start tour').click();
  await expect(tourStatus(tour)).toHaveText('Tour step 1 of 9: Say what the system must do.');
});

test('a selected element stays clear of the tour panel', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openTargetAt(page, 'card');
  const cards = canvas(studio).getByRole('button', { name: /^(receiver|decoder\d|forwarder|archive|alerts)$/ });
  await expect(cards).toHaveCount(8);
  const hidden = [];
  for (const card of await cards.all()) {
    await card.focus();
    await page.keyboard.press('Enter');
    const [box, panel] = [await card.boundingBox(), await tour.boundingBox()];
    if (intersects(box, panel)) hidden.push(await card.textContent());
  }
  expect(hidden, 'cards under the tour panel').toEqual([]);
});

test('in a short window the tour panel stays in view and hides no focused control', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1000, height: 500 });
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await button(tour, 'Pause').click();
  // Test plumbing: the workspace is the scrolling box of the Studio's in-flow layout.
  const workspace = studio.locator('[data-studio-workspace]');
  const inViewport = async () => {
    const box = await tour.boundingBox();
    return box.y >= 0 && box.y + box.height <= 500 && box.x >= 0 && box.x + box.width <= 1000;
  };
  await workspace.evaluate(element => element.scrollTo(0, 0));
  expect(await inViewport(), 'the panel is in view at the top of the workspace').toBe(true);
  await workspace.evaluate(element => element.scrollTo(0, element.scrollHeight));
  expect(await inViewport(), 'the panel is in view at the bottom of the workspace').toBe(true);

  await workspace.evaluate(element => element.scrollTo(0, 0));
  await studio.getByRole('link', { name: 'Skip to canvas', includeHidden: true }).focus();
  const covered = [];
  for (let press = 0; press < 60; press += 1) {
    await page.keyboard.press('Tab');
    const found = await page.evaluate(() => {
      const active = document.activeElement;
      const panel = document.querySelector('[data-studio-tour-panel]');
      if (!active || panel.contains(active) || !active.closest('[data-architecture-studio]')) return null;
      const [a, b] = [active.getBoundingClientRect(), panel.getBoundingClientRect()];
      const hit = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom && a.width * a.height > 0;
      return hit ? (active.getAttribute('aria-label') || active.textContent.trim().slice(0, 40)) : null;
    });
    if (found) covered.push(found);
  }
  expect(covered, 'focused controls behind the tour panel').toEqual([]);
});

test('Skip to tour moves focus to the tour\'s main button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  await studio.getByRole('link', { name: 'Skip to tour', includeHidden: true }).focus();
  await page.keyboard.press('Enter');
  await expect(button(tour, 'Start tour')).toBeFocused();
});

test('the tour page reflows at 320 CSS pixels, before Start and while playing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { tour } = await openClockedTour(page);
  await expect(button(tour, 'Start tour')).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow(), 'before Start').toBeLessThanOrEqual(0);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  expect(await overflow(), 'while playing').toBeLessThanOrEqual(0);
  await button(tour, 'More').click();
  expect(await overflow(), 'with More open').toBeLessThanOrEqual(0);
});

test('on a phone the playing tour leaves half the window to the Studio, and More holds the other controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(firstSentence);
  await expect(button(tour, 'Pause')).toBeVisible();
  const others = [button(tour, 'Previous step'), button(tour, 'Replay step'), tour.getByText('Steps', { exact: true }),
    tour.getByText('Transcript', { exact: true }), tour.getByLabel('Speed'), tour.getByRole('link', { name: 'Exit tour' }),
    button(tour, 'Hide tour panel'), positionLine(tour)];
  for (const control of others) await expect(control).toBeHidden();
  for (const control of [button(tour, 'Back 5 seconds'), button(tour, 'Forward 5 seconds')]) {
    await expect(control, 'back and forward stay without More').toBeVisible();
    expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(24);
  }
  expect((await tour.boundingBox()).height, 'the panel\'s height while playing').toBeLessThanOrEqual(320);

  const more = button(tour, 'More');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  for (const control of others) await expect(control).toBeVisible();
  for (const control of [more, ...others]) expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(24);
  await more.click();
  await expect(button(tour, 'Previous step')).toBeHidden();
});

/** The colour painted behind `locator`: its own background, else its nearest ancestor's that is not transparent. */
const paintedBackground = locator => locator.evaluate(element => {
  for (let node = element; node; node = node.parentElement) {
    const colour = getComputedStyle(node).backgroundColor;
    if (!/rgba\(.*, 0\)$/.test(colour) && colour !== 'transparent') return colour;
  }
  return 'rgb(255, 255, 255)';
});

test('dark mode keeps the subtitle and the ring readable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const { studio, tour } = await openTargetAt(page, 'card');
  // Paused, and the page's time let go, so the highlight stays and the audit's own timers run.
  await button(tour, 'Pause').click();
  await page.clock.resume();
  await darkMode(page);
  const text = await subtitle(tour).evaluate(element => getComputedStyle(element).color);
  expect(contrastRatio(text, await paintedBackground(subtitle(tour)))).toBeGreaterThanOrEqual(4.5);
  const edge = await ring(page).evaluate(element => getComputedStyle(element).borderTopColor);
  expect(contrastRatio(edge, await paintedBackground(canvas(studio)))).toBeGreaterThanOrEqual(3);
});

test('print hides the tour and its highlight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openTargetAt(page, 'card');
  await expect(ring(page)).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(tour).toBeHidden();
  await expect(ring(page)).toBeHidden();
});

test('the Studio\'s Help menu leads to the guided tour above the Studio tutorial', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  const tourLink = studio.getByRole('link', { name: 'Take the guided tour', exact: true });
  const tutorial = studio.getByRole('link', { name: 'Watch the Studio tutorial', exact: true });
  await expect(tourLink).toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-tour$/);
  expect((await tourLink.boundingBox()).y).toBeLessThan((await tutorial.boundingBox()).y);
});

test('the Steps list and a highlight pass the accessibility checkpoint', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await openTargetAt(page, 'run');
  // Paused, and the page's time let go, so the highlight stays and the audit's own timers run.
  await button(tour, 'Pause').click();
  await page.clock.resume();
  await expect(ring(page)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio tour with a highlight (light)', audit);
  await darkMode(page);
  await a11yCheckpoint(page, 'Architecture Studio tour with a highlight (dark)', audit);
  await stepsToggle(tour).click();
  await expect(tourSteps(tour)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio tour Steps list (dark)', audit);
  await setTheme(page, false);
  await a11yCheckpoint(page, 'Architecture Studio tour Steps list (light)', audit);
});

// ---------------------------------------------------------------------------------------------------------------------
// Recorded narration: a tiny silent recording and its timing, served by the test.

/** `seconds` of silence as an 8 kHz, 8-bit mono WAV file. */
function silentWav(seconds, rate = 8000) {
  const samples = seconds * rate;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

const soundFallback = 'The narration\'s sound could not be played. The tour continues with subtitles.';

/** A one-step tour with recorded narration; the recording answers `audioStatus`. */
async function narratedTour(page, { audioStatus = 200, clocked = true } = {}) {
  await routeTourScript(page, {
    version: 1, id: 'narrated', title: 'Narrated', summary: 'A tour with its narration recorded.',
    media: { audio: '/tour-test/narration.wav', timing: '/tour-test/narration-timing.json' },
    start: { view: 'requirements' },
    steps: [{ id: 'listen', title: 'Listen', try: 'Press Continue.', cues: [
      { id: 'first', say: 'This first sentence is recorded, and the subtitle shows it while it plays.' },
      { id: 'second', say: 'This second sentence is recorded too, and then the step hands over to you.' },
    ] }],
  });
  await page.route('**/tour-test/narration-timing.json', route => route.fulfill({ json: { scenes: [{ id: 'listen', cues: [
    { id: 'first', start: 0, speech_end: 3, end: 3.5 },
    { id: 'second', start: 3.5, speech_end: 6.5, end: 7 },
  ] }] } }));
  await page.route('**/tour-test/narration.wav', route => (audioStatus === 200
    ? route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(8) })
    : route.fulfill({ status: audioStatus, body: 'Not found' })));
  return clocked ? openClockedTour(page) : openTour(page);
}

test('with recorded narration a mute button is offered, and the subtitle is not announced over the voice', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await narratedTour(page);
  await expect(button(tour, 'Mute narration')).toBeVisible();
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(/^This first sentence is recorded/);
  await expect(subtitle(tour)).toHaveAttribute('aria-live', 'off');
  await button(tour, 'Mute narration').click();
  await expect(button(tour, 'Unmute narration'), 'the button names what it does next, as the narration players\' does').toBeVisible();
  await expect(subtitle(tour), 'without sound the subtitle is announced').toHaveAttribute('aria-live', 'polite');
  await playUntilVisible(page, yourTurn(tour));
  await expect(tour.getByText(soundFallback, { exact: true })).toHaveCount(0);
});

test('when the narration\'s sound cannot load, the tour says so and goes on with subtitles', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await narratedTour(page, { audioStatus: 404 });
  await button(tour, 'Start tour').click();
  await expect(tour.getByText(soundFallback, { exact: true })).toBeVisible();
  await expect(subtitle(tour)).toHaveAttribute('aria-live', 'polite');
  await playUntilVisible(page, yourTurn(tour));
  await expect(unshownMessage(tour)).toBeHidden();
});

// ---------------------------------------------------------------------------------------------------------------------
// The Studio's own runs around the tour.

/** A one-step tour of the relay: it runs the relay, then changes it. */
async function runThenChangeTour() {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  return {
    version: 1, id: 'run-then-change', title: 'Run, then change', summary: 'Run the relay and change it.',
    start: { design: await writeDesign(studioExamples[0].model), view: 'architecture' },
    steps: [{ id: 'change', title: 'Run, then change', try: 'Switch Auto-run back on.', cues: [{
      id: 'change', say: 'We run the relay, and then we send its messages a little less often.',
      do: [{ run: 'simulation' }, { change: { replace: 'Interval 250 ms;', with: 'Interval 300 ms;' } }],
    }] }],
  };
}

test('Auto-run switched back on by the student reports its run', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, await runThenChangeTour());
  const { studio, tour } = await openClockedTour(page);
  const statusLine = studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status');
  await button(tour, 'Start tour').click();
  // Auto-run off pauses the tour; Continue plays the cue again, so its change leaves the results stale.
  await button(studio, 'Auto-run simulation').click();
  await button(tour, 'Continue').click();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await button(studio, 'Auto-run simulation').click();
  await expect(statusLine).toContainText(/Updating results…|Results updated\./);
});

test('waiting for results with Auto-run switched off runs the design, and Auto-run stays off', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const script = await runThenChangeTour();
  script.steps[0].cues[0].do.push({ wait: 'results' });
  await routeTourScript(page, script);
  const { studio, tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  // Auto-run off pauses the tour; Continue plays the cue again, whose change leaves the results stale.
  await button(studio, 'Auto-run simulation').click();
  await button(tour, 'Continue').click();
  await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
  await expect(unshownMessage(tour)).toBeHidden();
  await expect(button(studio, 'Auto-run simulation'), 'the student\'s choice is kept').toHaveAttribute('aria-pressed', 'false');
});

test('a comparison the student interrupts while it waits for an Auto-run does not run later', async ({ page }) => {
  test.setTimeout(240_000);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  await routeTourScript(page, {
    version: 1, id: 'compare-at-once', title: 'Compare at once', summary: 'Compare two versions of the relay.',
    start: { design: await writeDesign(studioExamples[0].model), view: 'architecture' },
    steps: [{ id: 'compare', title: 'Compare at once', try: 'Read the table.', cues: [{
      id: 'compare', say: 'We run the relay, keep a second version, change it and compare the two versions.',
      do: [
        { run: 'simulation' }, { version: { new: 'second' } }, { run: 'simulation' },
        { change: { replace: 'Interval 250 ms;', with: 'Interval 300 ms;' } }, { wait: 1 }, { compare: 'versions' },
      ],
    }] }],
  });
  // Every analysis takes a few seconds of real time, so the comparison is still waiting when the student steps in.
  await page.route('**/js/architecture-studio/worker.mjs*', async route => {
    await new Promise(resolve => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await openClockedTour(page);
  const comparison = studio.getByRole('region', { name: 'Compare versions', exact: true });
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, comparison);
  // Undo takes the tour's change back: a change of the student's, which stops the Auto-run the comparison waits for.
  await button(tour, 'Pause').press('Control+z');
  await expect(tourStatus(tour))
    .toHaveText('Paused, because you changed something. Your change is kept; Continue plays on.');
  const statusLine = studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status');
  await expect(statusLine).toContainText('Results updated.', { timeout: 30_000 });
  await expect(comparison.getByText(/^(Running|Compared) /)).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Recorded narration, with a stand-in for the browser's audio element whose position follows the page's clock: the
// cue's time is the recording's, so a recording that starts late, waits for data or is paused keeps the tour on its
// words.

/**
 * Install, before the page's scripts, an Audio whose position moves with performance.now() (page.clock) while it plays,
 * from `lateMs` after each play() or seek. `window.audioStub` steers it: stall() / unstall(), and `plays`, the position
 * at every play().
 */
async function installAudioStub(page, { lateMs = 0 } = {}) {
  await page.addInitScript(late => {
    const stub = { lateMs: late, stalledAt: null, plays: [], element: null };
    window.audioStub = stub;
    window.Audio = class {
      constructor() {
        Object.assign(this, { listeners: {}, paused: true, ended: false, error: null, muted: false, rate: 1, at: 0, since: 0 });
        stub.element = this;
      }

      get playbackRate() { return this.rate; }

      // A new rate counts from now on: what has played so far stays played.
      set playbackRate(value) {
        if (!this.paused && stub.stalledAt === null && performance.now() > this.since) {
          this.at = this.currentTime;
          this.since = performance.now();
        }
        this.rate = value;
      }

      // The whole recording is in memory at once: it can play through as soon as it is asked to load.
      load() { setTimeout(() => this.emit('canplaythrough'), 0); }

      get currentTime() {
        if (this.paused) return this.at;
        if (stub.stalledAt !== null) return stub.stalledAt;
        return this.at + Math.max(0, performance.now() - this.since) / 1000 * this.rate;
      }

      set currentTime(value) {
        this.at = value;
        this.since = performance.now() + stub.lateMs;
      }

      set src(_value) {}

      play() {
        if (this.paused) this.since = performance.now() + stub.lateMs;
        this.paused = false;
        stub.plays.push(this.at);
        return Promise.resolve();
      }

      pause() {
        this.at = this.currentTime;
        this.paused = true;
      }

      addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); }

      removeEventListener(type, listener) { this.listeners[type] = (this.listeners[type] ?? []).filter(other => other !== listener); }

      emit(type) { for (const listener of this.listeners[type] ?? []) listener(); }
    };
    stub.stall = () => {
      stub.stalledAt = stub.element.currentTime;
      stub.element.emit('waiting');
    };
    stub.unstall = () => {
      stub.element.at = stub.stalledAt;
      stub.element.since = performance.now();
      stub.stalledAt = null;
      stub.element.emit('playing');
    };
  }, lateMs);
}

const secondSentence = /^This second sentence is recorded too/;

test('a recording that starts late holds the tour on its words: the time and the subtitles wait for it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installAudioStub(page, { lateMs: 1500 });
  const { tour } = await narratedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(1400);
  await expect(elapsedText(tour), 'nothing is said yet, so no time passes').toHaveText(/^0:00 \//);
  // Silent, the first cue (3 s) and its pause would be over; the recording started 1.5 s late, so it is still speaking.
  await page.clock.runFor(2300);
  await expect(subtitle(tour)).toHaveText(/^This first sentence is recorded/);
  await page.clock.runFor(1500);
  await expect(subtitle(tour)).toHaveText(secondSentence);
  await expect(tour.getByText(soundFallback, { exact: true })).toHaveCount(0);
});

test('a recording that waits for data holds the tour; one that does not move for two seconds is given up', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installAudioStub(page);
  const { tour } = await narratedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(1000);
  await page.evaluate(() => window.audioStub.stall());
  await page.clock.runFor(1500);
  await page.evaluate(() => window.audioStub.unstall());
  await page.clock.runFor(2000);
  await expect(subtitle(tour), 'held 1.5 s: 3 s of the cue have not yet been said').toHaveText(/^This first sentence is recorded/);
  await expect(tour.getByText(soundFallback, { exact: true })).toHaveCount(0);
  await page.clock.runFor(1200);
  await expect(subtitle(tour)).toHaveText(secondSentence);

  await page.evaluate(() => window.audioStub.stall());
  await page.clock.runFor(2500);
  await expect(tour.getByText(soundFallback, { exact: true }), 'given up: the tour goes on with subtitles').toBeVisible();
  await playUntilVisible(page, yourTurn(tour));
});

test('paused near the end of a cue, Play says the rest of it from where it stopped', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Half a second late: when Pause is pressed 3.2 s in, the recording is 0.3 s before the end of the cue's words.
  await installAudioStub(page, { lateMs: 500 });
  const { tour } = await narratedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(3200);
  await button(tour, 'Pause').click();
  const pausedAt = await page.evaluate(() => window.audioStub.element.currentTime);
  await page.clock.runFor(10_000);
  await expect(subtitle(tour)).toHaveText(/^This first sentence is recorded/);
  await button(tour, 'Play').click();
  expect((await page.evaluate(() => window.audioStub.plays)).at(-1)).toBeCloseTo(pausedAt, 2);
  await page.clock.runFor(200);
  await expect(subtitle(tour), 'the rest of the first cue is still said').toHaveText(/^This first sentence is recorded/);
  await page.clock.runFor(1500);
  await expect(subtitle(tour)).toHaveText(secondSentence);
});

test('at 1.5x the recording plays at 1.5 and the tour keeps to it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installAudioStub(page);
  const { tour } = await narratedTour(page);
  await tour.getByLabel('Speed', { exact: true }).selectOption({ label: '1.5×' });
  await button(tour, 'Start tour').click();
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.audioStub.element.playbackRate)).toBe(1.5);
  // The first cue says 3 s of recording and pauses 0.55 s: 2.37 s at 1.5x.
  await page.clock.runFor(1200);
  await expect(subtitle(tour)).toHaveText(/^This first sentence is recorded/);
  await page.clock.runFor(400);
  await expect(subtitle(tour)).toHaveText(secondSentence);
});

test('a change of Speed in the middle of a cue plays the rest of that cue faster at once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installAudioStub(page);
  const { tour } = await narratedTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.audioStub.element.playbackRate)).toBe(1);
  await tour.getByLabel('Speed', { exact: true }).selectOption({ label: '2.5×' });
  expect(await page.evaluate(() => window.audioStub.element.playbackRate), 'the narration speeds up at once').toBe(2.5);
  // About 2 s of the first cue's 3 s of recording are left, and its 0.55 s pause: about 1 s at 2.5x, against 2.55 s
  // at 1x.
  await page.clock.runFor(1400);
  await expect(subtitle(tour), 'the cue ended sooner').toHaveText(secondSentence);
});

test('a real recording plays a two-cue tour through to its turn', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await narratedTour(page, { clocked: false });
  await button(tour, 'Start tour').click();
  await expect(subtitle(tour)).toHaveText(/^This first sentence is recorded/);
  await expect(subtitle(tour)).toHaveText(secondSentence, { timeout: 15_000 });
  await expect(yourTurn(tour)).toBeVisible({ timeout: 20_000 });
  await expect(tour.getByText(soundFallback, { exact: true })).toHaveCount(0);
});

// The review of 2026-12-08: the tour's own unfinished form is not the student's draft, and no key on the position line
// leaves a turn.

test('the tour\'s own half-typed requirement is not the student\'s: Back 5 seconds asks nothing and keeps nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour());
  const { studio, tour } = await openClockedTour(page);
  await playUntilTyping(page, studio, tour, 'A customer can place an order');
  await button(tour, 'Back 5 seconds').click();
  await expect(tour.getByRole('group', { name: /^You have a requirement that is not saved/ })).toHaveCount(0);
  await expect(tour.getByText('Your changes are kept.'), 'the tour\'s typing is not the student\'s work').toBeHidden();
});

test('in the student\'s turn the position line\'s keys do nothing: Home, End, PageUp and the arrows stay in the turn', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeTourScript(page, formTour([{ id: 'look', say: 'We look at the requirements for a moment.' }]));
  const { tour } = await openClockedTour(page);
  await button(tour, 'Start tour').click();
  await playUntilVisible(page, yourTurn(tour));
  const line = tour.getByRole('slider', { name: 'Tour position' });
  const before = await line.inputValue();
  for (const key of ['Home', 'End', 'PageUp', 'PageDown', 'ArrowLeft', 'ArrowRight']) {
    await line.press(key);
    await page.clock.runFor(1000);
    await expect(yourTurn(tour), `${key} leaves the turn alone`).toBeVisible();
    await expect(line, `${key} does not move the line`).toHaveValue(before);
  }
});
