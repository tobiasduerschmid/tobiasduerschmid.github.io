// The Studio embedded in a page's frame with a mission: the page says what is shown at first, reveals more by named
// steps with a highlighted part and its own words beside it, runs the design, and hears what the student does.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const fixturePath = '/studio-embed-fixture.html';
// The audit covers the fixture page and the Studio in its frame.
const studioAudit = { feature: 'architecture-studio' };

const host = (id, rest = {}) => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });

/** Two rails, a controller on rail A, and two workloads; rail A also has fields a first screen does not show. */
function railDesign() {
  return {
    version: 1, title: 'Rails',
    types: [{ id: 'Controller', inputs: [{ id: 'take', event: 'Reading' }], outputs: [{ id: 'done', event: 'Reading' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] }],
    instances: [{ id: 'controller', type: 'Controller', host: 'railA', queue: 8 }],
    hosts: [host('railA', { scheduling: 'deadline', mttfMs: 5000, mttrMs: 50 }), host('railB')], connections: [],
    workloads: [
      { id: 'readings', target: 'controller.take', completion: 'controller.done', schedule: 'periodic', startMs: 0, intervalMs: 20,
        untilMs: null, deadlineMs: 100 },
      { id: 'alerts', target: 'controller.take', completion: 'controller.done', schedule: 'once', startMs: 5, intervalMs: null,
        untilMs: null, deadlineMs: 100 },
    ],
    experiment: { horizonMs: 200, replications: 1, seed: 1 },
  };
}

/** A first screen of the Deployment view alone, and steps that reveal Properties with one field, and Run. */
const firstExercise = {
  given: [{ path: 'hosts.railB', name: 'Rail B' }],
  show: {
    views: ['deployment-diagram'], menu: false, run: false, palette: false, properties: false, guide: false, notation: false,
    canvas: false, assistant: false, fields: { host: ['slots'] }, results: ['outcome:readings'],
  },
  steps: {
    lanes: { show: { properties: true }, highlight: { field: 'Processing lanes' }, text: 'A host runs one job per processing lane at a time.' },
    run: { show: { run: true, views: ['results'] }, highlight: { control: 'Run simulation' }, text: 'Run the design to see how it does.' },
  },
};

/**
 * Open the fixture page: it embeds the Studio in a frame whose host object has `mission` (unless undefined), opened on
 * `design`, at `src` (the Studio by default), and records every call the Studio makes on `window.calls`.
 */
async function embed(page, { mission, design = railDesign(), src = '/SEBook/tools/architecture-studio' } = {}) {
  await page.setViewportSize({ width: 1400, height: 900 });
  const config = JSON.stringify({ mission, design, src });
  await page.route(`**${fixturePath}`, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
<html lang="en"><head><title>Embedding fixture</title></head><body>
<script type="module">
import { projectOf } from '/js/architecture-studio/project-versions.mjs';
const { mission, design, src } = ${config};
window.calls = { connects: 0, faults: [], events: [], updates: [] };
const frame = document.createElement('iframe');
frame.title = 'Architecture Studio';
frame.width = '1300';
frame.height = '820';
frame.studioExercise = {
  project: projectOf(design),
  ...(mission !== undefined && { mission }),
  update: state => window.calls.updates.push({ result: state.result ? 'result' : null }),
  report() {},
  connect(handle) { window.calls.connects += 1; window.handle = handle; },
  fault: sentence => window.calls.faults.push(sentence),
  event: event => window.calls.events.push(event),
};
frame.src = src;
document.body.append(frame);
</script></body></html>` }));
  await page.goto(fixturePath);
  const frame = page.frameLocator('iframe[title="Architecture Studio"]');
  return frame.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
}

const connected = page => expect.poll(() => page.evaluate(() => window.calls.connects), { message: 'the Studio connects' }).toBe(1);
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const views = studio => studio.getByRole('group', { name: 'Studio views', exact: true });
const callout = studio => studio.getByRole('complementary', { name: 'Note', exact: true });

test('a first screen shows the Deployment view alone, and a hidden view cannot be opened', async ({ page }) => {
  const studio = await embed(page, { mission: firstExercise });
  await connected(page);
  await expect(views(studio).getByRole('button')).toHaveText(['Deployment']);
  await expect(studio.getByRole('button', { name: /^Menu/ })).toHaveCount(0);
  await expect(button(studio, 'Run simulation')).toHaveCount(0);
  await expect(studio.getByRole('navigation', { name: 'Design path', exact: true })).toBeHidden();
  await expect(studio.locator('[data-studio-float="build"]')).toBeHidden();
  await button(canvas(studio), 'railA').click();
  await expect(properties(studio)).toBeHidden();
  await a11yCheckpoint(page, 'embedded Studio, first screen', studioAudit);

  expect(await page.evaluate(() => window.handle.openView('topology'))).toBe(false);
  await expect(views(studio).getByRole('button', { name: 'Deployment', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Find (Control+K) lists only what the shown views draw.
  await views(studio).getByRole('button', { name: 'Deployment', exact: true }).focus();
  await page.keyboard.press('Control+k');
  const find = studio.getByRole('dialog', { name: 'Find in design', exact: true });
  await find.getByRole('searchbox', { name: 'Search design' }).fill('controller');
  await expect(find.getByRole('listitem')).not.toHaveCount(0);
  await expect(find.getByRole('listitem').filter({ hasText: /Architecture|Components|Behavior|Workloads|Availability/ })).toHaveCount(0);
});

test('a step reveals Properties with one field, keeps the design and the selection, and says why', async ({ page }) => {
  const studio = await embed(page, { mission: firstExercise });
  await connected(page);
  await button(canvas(studio), 'railA').click();
  const before = await page.evaluate(() => JSON.stringify(window.handle.snapshot().model));

  expect(await page.evaluate(() => window.handle.reveal('lanes'))).toBe(true);
  await expect(field(properties(studio), 'Processing lanes')).toBeVisible();
  await expect(field(properties(studio), 'Host ID')).toBeHidden();
  await expect(properties(studio).getByRole('heading', { name: 'railA' })).toBeVisible();
  await expect(callout(studio)).toContainText('A host runs one job per processing lane at a time.');
  await expect(studio.getByRole('status').filter({ hasText: 'A host runs one job per processing lane at a time.' })).toHaveCount(1);
  expect(await page.evaluate(() => JSON.stringify(window.handle.snapshot().model))).toBe(before);
  await a11yCheckpoint(page, 'embedded Studio, a revealed field and its note', studioAudit);

  // Reachable and dismissible by keyboard: focus is on the note; Escape closes it and gives focus back.
  await expect(button(callout(studio), 'Got it')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(callout(studio)).toBeHidden();
  expect(await page.evaluate(() => window.handle.shown().properties)).toBe(true);
});

test('a field the mission does not show keeps its value through a save, and a given part is refused', async ({ page }) => {
  const studio = await embed(page, { mission: { ...firstExercise, revealed: ['lanes'] } });
  await connected(page);
  await expect(callout(studio)).toBeHidden();
  await button(canvas(studio), 'railA').click();
  await field(properties(studio), 'Processing lanes').fill('2');
  await button(properties(studio), 'Save properties').click();
  const railA = await page.evaluate(() => window.handle.snapshot().model.hosts.find(host => host.id === 'railA'));
  expect(railA).toMatchObject({ slots: 2, scheduling: 'deadline', mttfMs: 5000, mttrMs: 50 });

  await button(canvas(studio), 'railB').click();
  await expect(field(properties(studio), 'Processing lanes')).toBeDisabled();
  await expect(properties(studio).getByText(/^Given by the exercise: Rail B/)).toBeVisible();
  const changed = await page.evaluate(() => {
    const model = structuredClone(window.handle.snapshot().model);
    model.hosts.find(host => host.id === 'railB').slots = 3;
    return window.handle.apply(model);
  });
  expect(changed, 'a design that changes a given part is refused').toBe(false);
  await expect(studio.getByText('Given by the exercise: Rail B cannot be changed here.').first()).toBeVisible();
});

test('acting on the highlighted part closes its note', async ({ page }) => {
  const studio = await embed(page, { mission: firstExercise });
  await connected(page);
  await button(canvas(studio), 'railA').click();
  await page.evaluate(() => window.handle.reveal('lanes'));
  await expect(callout(studio)).toBeVisible();
  await field(properties(studio), 'Processing lanes').click();
  await expect(callout(studio)).toBeHidden();
});

test('run() resolves with the results, and Results show only the outcome the mission lists', async ({ page }) => {
  const studio = await embed(page, { mission: { ...firstExercise, revealed: ['lanes', 'run'] } });
  await connected(page);
  const state = await page.evaluate(async () => {
    const { result, busy } = await window.handle.run();
    return { hasResult: Boolean(result?.simulated), busy };
  });
  expect(state).toEqual({ hasResult: true, busy: false });
  await expect.poll(() => page.evaluate(() => window.calls.updates.at(-1).result)).toBe('result');
  expect(await page.evaluate(() => window.handle.openView('results'))).toBe(true);
  const results = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(results.getByRole('article', { name: 'readings', exact: true })).toBeVisible();
  await expect(results.getByRole('article', { name: 'alerts', exact: true })).toBeHidden();
  await expect(results.getByRole('heading', { name: 'Where the time goes' })).toBeHidden();
  await a11yCheckpoint(page, 'embedded Studio, one outcome card', studioAudit);
});

test('the page hears which view opens, what is selected, and a style claim saved', async ({ page }) => {
  const studio = await embed(page, { mission: { show: { views: ['deployment-diagram', 'topology'] } } });
  await connected(page);
  await button(views(studio), 'Architecture').click();
  await button(canvas(studio), 'controller').click();
  await page.evaluate(() => {
    const { model } = window.handle.snapshot();
    window.handle.apply({ ...model, styleClaims: [{ id: 'layers', profile: 'layered', roles: {} }] });
  });
  const events = await page.evaluate(() => window.calls.events);
  expect(events).toContainEqual({ kind: 'view', view: 'topology' });
  expect(events).toContainEqual({ kind: 'select', target: { kind: 'instance', id: 'controller' } });
  expect(events).toContainEqual({ kind: 'style-claim', id: 'layers' });
});

test('a faulty mission is reported to the page and the Studio does not connect', async ({ page }) => {
  await embed(page, { mission: { show: { tactics: ['nope'] } } });
  await expect.poll(() => page.evaluate(() => window.calls.faults)).toEqual([expect.stringMatching(/^Unknown "nope"/)]);
  expect(await page.evaluate(() => window.calls.connects)).toBe(0);
});

test('without a mission the embedded Studio keeps its menus', async ({ page }) => {
  const studio = await embed(page);
  await connected(page);
  await studio.getByRole('button', { name: /^Menu/ }).click();
  await expect(button(studio, 'New design')).toBeVisible();
  await expect(button(studio, 'Run simulation')).toBeVisible();
});

test('an exercise page in a frame ignores the host object', async ({ page }) => {
  const studio = await embed(page, { mission: firstExercise, src: '/SEBook/architecture/autograder-exercise' });
  await expect(studio).toBeVisible();
  await expect(page.frameLocator('iframe[title="Architecture Studio"]').getByRole('heading', { name: /Deadline Night/ }).first()).toBeVisible();
  expect(await page.evaluate(() => window.calls.connects)).toBe(0);
});
