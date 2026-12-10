// The second guided tour, "Plan for failure" (_data/studio_tours/plan-for-failure.yml), on its own page, and the links
// that lead to it. Its script's rules, numbers and turn checks are proved against the engine by
// scripts/tests/architecture-studio-tours.test.js; these tests prove what only the browser shows: every highlight finds
// its target and every form makes its change, the run shows the figures the narration says, and the turns' checks and
// questions answer the student's work done with the Studio's real controls. The tour keeps time with the page's clock,
// which the tests move (page.clock).
const fs = require('node:fs');
const path = require('node:path');
const { expect, test } = require('@playwright/test');
const yaml = require('js-yaml');
const { auditInteractiveState } = require('./a11y-helpers');
const { chooseView, newVersion, openMenu, openStudio, openTour, showProperties, showVersions } = require('./helpers/architecture-studio');

test.describe.configure({ timeout: 300_000 });

const tourPath = '/SEBook/tools/architecture-studio-tour-plan-for-failure';
const secondTour = yaml.load(fs.readFileSync(path.join(__dirname, '../_data/studio_tours/plan-for-failure.yml'), 'utf8'));
const firstTour = yaml.load(fs.readFileSync(path.join(__dirname, '../_data/studio_tours/first-design.yml'), 'utf8'));
const stepCount = secondTour.steps.length;

const button = (area, name) => area.getByRole('button', { name, exact: true });
const yourTurn = tour => tour.getByRole('group', { name: 'Your turn', exact: true });
const check = (tour, say) => yourTurn(tour).getByRole('list', { name: 'Checks' }).getByRole('listitem').filter({ hasText: say });
const stepLine = tour => tour.getByText(/^Tour step \d+ of \d+ · /).filter({ visible: true }).first();
const subtitle = tour => tour.locator('[data-studio-tour-subtitle]');
const unshown = 'This step of the tour could not be shown.';
const unshownMessage = tour => tour.getByRole('paragraph').filter({ hasText: unshown });
const tourSteps = tour => tour.getByRole('list', { name: 'Tour steps', exact: true });
const stepsToggle = tour => tour.getByText('Steps', { exact: true });
const turnOf = id => secondTour.steps.find(step => step.id === id).turn;

/** Open the second tour at `step` (its start when omitted), with the page's clock installed. */
async function openSecondTour(page, step) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  return openTour(page, { path: tourPath, step });
}

/** Let the tour's time pass, two seconds of the page's clock at a time, until `locator` is visible. */
async function playUntilVisible(page, locator) {
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return locator.isVisible();
  }, { intervals: [50], timeout: 250_000 }).toBe(true);
}

/** Open the tour at step `id`, play it and wait for its turn. */
async function toTurnOf(page, id) {
  const opened = await openSecondTour(page, id);
  await button(opened.tour, 'Play').click();
  await playUntilVisible(page, yourTurn(opened.tour));
  return opened;
}

/** Let the clock run until `locator` reads `text`. */
async function untilText(page, locator, text) {
  await expect.poll(async () => {
    await page.clock.runFor(500);
    return (await locator.textContent())?.replace(/\s+/g, ' ').trim();
  }, { intervals: [50], timeout: 120_000 }).toBe(text);
}

/**
 * Every warning a development or test build of the tour page logs about a highlight or a form (tour-highlight.mjs,
 * editor-tour.mjs), as `<where>: <message> <target>`, with `where()` read when the warning arrives.
 */
function tourWarnings(page, where) {
  const warnings = [];
  page.on('console', message => {
    if (message.type() !== 'warning' || !message.text().startsWith('The guided tour\'s ')) return;
    const at = where();
    const [text, target] = message.args();
    warnings.push(Promise.all([text.jsonValue(), target?.jsonValue()]).then(([said, named]) => `${at}: ${said} ${JSON.stringify(named)}`));
  });
  return warnings;
}

test('every highlight of the second tour finds its target, and every form it fills in makes its change', async ({ page }) => {
  test.setTimeout(900_000);
  let step = '';
  const missing = tourWarnings(page, () => step);
  const { tour } = await openSecondTour(page);
  await button(tour, 'Start tour').click();
  for (let index = 0; index < stepCount; index += 1) {
    await stepsToggle(tour).click();
    const choice = tourSteps(tour).getByRole('button').nth(index);
    step = await choice.textContent();
    await choice.click();
    await expect(stepLine(tour)).toHaveText(`Tour step ${index + 1} of ${stepCount} · ${step}`);
    await playUntilVisible(page, yourTurn(tour).or(unshownMessage(tour)));
    await expect(unshownMessage(tour), `${step} plays`).toBeHidden();
  }
  expect(await Promise.all(missing), 'highlights whose target or ring was not on screen, and forms that fell back').toEqual([]);
});

test('the run with a crashing mailer shows what the narration says', async ({ page }) => {
  const { studio, tour } = await openSecondTour(page, 'cost');
  await button(tour, 'Play').click();
  const results = studio.getByRole('region', { name: 'Results', exact: true });
  await playUntilVisible(page, results.getByText('341 of 483 eligible requests on time', { exact: true }));
  await expect(subtitle(tour)).toContainText('341 of 483 emails went out within 5 seconds, that\'s 71 percent.');
  const qs2 = results.getByRole('button', { name: 'QS-2 · Availability', exact: true });
  await expect(qs2).toBeVisible();
  // The figures the next cue says: the mailer serving 68 percent of the time, 4 failures, all 4 still down at the end.
  const mailer = results.getByRole('table', { name: 'Availability', exact: true }).getByRole('row', { name: /^mailer / });
  await expect(mailer.getByRole('cell', { name: '68%', exact: true })).toBeVisible();
  await expect(mailer.getByRole('cell', { name: '4 (4 still down at the end)', exact: true })).toBeVisible();
});

test('the milestone\'s deadline turns its check Done only at 5,000 milliseconds, saved through Properties', async ({ page }) => {
  const { studio, tour } = await toTurnOf(page, 'measure');
  const [deadline] = turnOf('measure').checks;
  await expect(check(tour, deadline.say)).toHaveText(`Open ${deadline.say}`);
  await expect(yourTurn(tour).getByText('Continue finishes what is still open.', { exact: true })).toBeVisible();
  const properties = await showProperties(studio);
  // The student opens Output milestones where it is folded, as the task's steps say.
  const field = properties.getByRole('spinbutton', { name: 'Milestone deadline (ms)', exact: true });
  if (!await field.isVisible()) await properties.getByText('Output milestones', { exact: true }).click();
  await field.fill('4000');
  await button(properties, 'Save properties').click();
  await untilText(page, check(tour, deadline.say), `Open ${deadline.say}`);
  await field.fill('5000');
  await button(properties, 'Save properties').click();
  await untilText(page, check(tour, deadline.say), `Done ${deadline.say}`);
});

test('the prediction before the crashes is judged by the run the student starts', async ({ page }) => {
  const { studio, tour } = await toTurnOf(page, 'failure');
  const [question] = turnOf('failure').ask;
  const group = tour.getByRole('group', { name: question.question.trim() });
  const restarts = question.options.find(option => option.text.startsWith('After'));
  await group.getByRole('radio', { name: restarts.text, exact: true }).check();
  await expect(group.getByRole('status')).toHaveText(restarts.feedback.trim());
  await button(studio, 'Run simulation').click();
  const best = question.options.find(option => option.best);
  await untilText(page, group.getByRole('status'), `The run supports another answer: ${best.text} ${restarts.resolved.trim()}`);
});

test('the choice of a tactic says which answer is best and why', async ({ page }) => {
  const { tour } = await toTurnOf(page, 'cost');
  const [question] = turnOf('cost').ask;
  const group = tour.getByRole('group', { name: question.question.trim() });
  const copy = question.options.find(option => option.text.startsWith('Run a second copy'));
  const watchdog = question.options.find(option => option.best);
  await group.getByRole('radio', { name: copy.text, exact: true }).check();
  await expect(group.getByRole('status')).toHaveText(`Not the best answer. ${copy.feedback.trim()}`);
  await group.getByRole('radio', { name: watchdog.text, exact: true }).check();
  await expect(group.getByRole('status')).toHaveText(`Best answer. ${watchdog.feedback.trim()}`);
});

test('the watchdog\'s host check accepts ShopServer and no other host', async ({ page }) => {
  const { studio, tour } = await toTurnOf(page, 'watchdog');
  const [host] = turnOf('watchdog').checks;
  await expect(check(tour, host.say)).toHaveText(`Open ${host.say}`);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'watchdog').click();
  const properties = await showProperties(studio);
  await properties.getByRole('combobox', { name: 'Assigned host', exact: true }).selectOption('PaymentServer');
  await untilText(page, check(tour, host.say), `Open ${host.say}`);
  await properties.getByRole('combobox', { name: 'Assigned host', exact: true }).selectOption('ShopServer');
  await untilText(page, check(tour, host.say), `Done ${host.say}`);
});

test('the last turn is done with the Studio\'s controls: a version, a Message queue, and the comparison', async ({ page }) => {
  test.setTimeout(900_000);
  const { studio, tour } = await toTurnOf(page, 'place-to-wait');
  const [exists, messageQueue, compared] = turnOf('place-to-wait').checks;
  for (const { say } of [exists, messageQueue, compared]) await expect(check(tour, say)).toHaveText(`Open ${say}`);
  // The tour ends with this turn: no Continue follows, so the panel does not promise that Continue finishes the task.
  await expect(yourTurn(tour).getByText('Continue finishes what is still open.')).toHaveCount(0);
  const [still] = turnOf('place-to-wait').ask;

  await newVersion(studio, 'message-queue');
  await untilText(page, check(tour, exists.say), `Done ${exists.say}`);
  await chooseView(studio, 'Architecture');
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await canvas.getByRole('button', { name: 'Queued: checkout.mail to mailer.mail', exact: true }).click();
  const properties = await showProperties(studio);
  await properties.getByRole('combobox', { name: 'Connector type', exact: true }).selectOption({ label: 'Message queue' });
  await untilText(page, check(tour, messageQueue.say), `Done ${messageQueue.say}`);
  await showVersions(studio);
  await button(studio, 'Compare versions').click();
  await button(studio, 'Run and compare').click();
  await untilText(page, check(tour, compared.say), `Done ${compared.say}`);

  const comparison = studio.getByRole('region', { name: 'Compare versions', exact: true });
  await expect(comparison.getByText('Compared 3 versions.', { exact: true })).toBeVisible();
  const lost = tour.getByRole('group', { name: still.question.trim() });
  const holding = still.options.find(option => option.best);
  await lost.getByRole('radio', { name: holding.text, exact: true }).check();
  await expect(lost.getByRole('status')).toHaveText(`Best answer. ${holding.feedback.trim()}`);
});

test('the second tour reaches its end and offers the Studio and the first tour', async ({ page }) => {
  const { tour } = await openSecondTour(page, 'place-to-wait');
  await button(tour, 'Play').click();
  await expect(stepLine(tour)).toHaveText(`Tour step ${stepCount} of ${stepCount} · ${secondTour.steps.at(-1).title}`);
  // The last step's turn is the tour's end: the panel offers the Studio, Start again and the other tours.
  await playUntilVisible(page, tour.getByRole('link', { name: 'Open the Studio', exact: true }));
  await expect(button(tour, 'Start again')).toBeVisible();
  await expect(yourTurn(tour)).toBeVisible();
  const others = tour.getByRole('navigation', { name: 'More guided tours', exact: true });
  await expect(others.getByRole('link', { name: firstTour.title, exact: true }))
    .toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-tour$/);
});

test('the second tour\'s page before Start, with its link to the first tour, passes the accessibility audit in light and dark mode', async ({ page }) => {
  const { tour } = await openSecondTour(page);
  await expect(tour.getByRole('navigation', { name: 'More guided tours', exact: true })).toBeVisible();
  await auditInteractiveState(page, 'Plan for failure tour before Start', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
});

test('the first tour points to the second before it starts, and the link makes way while it plays', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { tour } = await openTour(page);
  const others = tour.getByRole('navigation', { name: 'More guided tours', exact: true });
  const next = others.getByRole('link', { name: secondTour.title, exact: true });
  await expect(next).toHaveAttribute('href', new RegExp(`${tourPath}$`));
  await button(tour, 'Start tour').click();
  await expect(others, 'the links make way for the narration while the tour plays').toBeHidden();
});

test('the Studio\'s Help menu offers both tours', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await expect(studio.getByRole('link', { name: 'Take the guided tour', exact: true }))
    .toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-tour$/);
  await expect(studio.getByRole('link', { name: 'Second tour: plan for failure', exact: true }))
    .toHaveAttribute('href', new RegExp(`${tourPath}$`));
});
