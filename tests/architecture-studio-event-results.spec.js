// Event types in workloads and results (spec: Editing → Workloads; Results; Finding): a workload's arrivals are a
// mix of types whose shares stay at 100 %, a completion and a milestone can count one type only, and a run reports
// each arriving type, the risk of a type that misses while the workload meets its target, the sent type on each
// sequence arrow, and the requests that ended with only excluded types.
const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, openMenu, openStudio, showAllMeasurements, studioAudit } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');
const { uploadTypesDesign } = require('../scripts/tests/helpers/architecture-studio-upload-types.js');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const group = (area, name) => area.getByRole('group', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const outcome = (studio, workload) => studio.getByRole('region', { name: 'Workload outcomes', exact: true })
  .getByRole('article', { name: workload, exact: true });
const findings = studio => studio.getByRole('list', { name: 'Risks and nonrisks', exact: true });
const arrivals = panel => group(panel, 'Event types of arrivals');
const arrival = (panel, index) => group(arrivals(panel), `Arrival type ${index}`);
const share = (panel, index) => field(arrival(panel, index), 'Share (%)');
const type = (panel, index) => field(arrival(panel, index), 'Event type');

async function openDesign(page, model) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'upload-types.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

async function selectWorkload(studio, id) {
  await chooseView(studio, 'Workloads');
  await button(canvas(studio), id).click();
  const panel = properties(studio);
  await expect(field(panel, 'Workload ID')).toHaveValue(id);
  return panel;
}

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

/** The shares the rows show, as numbers. */
async function shownShares(panel) {
  const rows = arrivals(panel).getByRole('group', { name: /^Arrival type \d+$/ });
  const values = [];
  for (let index = 1; index <= await rows.count(); index += 1) values.push(Number(await share(panel, index).inputValue()));
  return values;
}

test('set an 80/20 mix and see shares stay at 100 %', async ({ page }) => {
  const studio = await openDesign(page, uploadTypesDesign({ mix: false }));
  const panel = await selectWorkload(studio, 'uploads');
  await expect(type(panel, 1), 'without a mix every arrival is the target’s type').toHaveValue('Upload');
  await expect(share(panel, 1)).toHaveValue('100');
  await expect(share(panel, 1), 'one type takes every arrival').toBeDisabled();
  await expect(button(arrival(panel, 1), 'Remove type')).toHaveCount(0);

  await button(arrivals(panel), 'Add type').click();
  await expect(type(panel, 2), 'the first subtype without a row').toHaveValue('SmallUpload');
  await expect(type(panel, 2)).toBeFocused();
  await expect.poll(() => shownShares(panel)).toEqual([50, 50]);

  await type(panel, 1).selectOption('LargeUpload');
  await share(panel, 2).fill('80');
  await expect(share(panel, 1), 'the other row takes what is left').toHaveValue('20');
  await expect(panel.getByText('One Upload arrives at store.save every 1,000 ms (1 per second), 20% LargeUpload and 80% SmallUpload. '
    + 'At least 80% must reach gateway.done within 500 ms. Arrivals stop before 60,000 ms.', { exact: true })).toBeVisible();

  await button(arrivals(panel), 'Add type').click();
  await expect(type(panel, 3)).toHaveValue('Upload');
  await expect.poll(async () => (await shownShares(panel)).reduce((sum, value) => sum + value, 0), { message: 'shares add to 100 %' }).toBe(100);
  await a11yCheckpoint(page, 'a workload with an arrival mix in Properties', studioAudit);

  await button(arrival(panel, 3), 'Remove type').click();
  await expect(arrival(panel, 3)).toHaveCount(0);
  await expect.poll(() => shownShares(panel), { message: 'a removed share goes back in proportion' }).toEqual([20, 80]);

  await button(studio, 'Undo').click();
  await expect(type(properties(studio), 3), 'one Undo brings the removed type back').toHaveValue('Upload');
});

test('run and read the By event type table and the risk', async ({ page }) => {
  const studio = await openDesign(page, uploadTypesDesign());
  await run(studio);
  const card = outcome(studio, 'uploads');
  const table = card.getByRole('table', { name: 'By event type', exact: true });
  await expect(table.getByRole('rowheader')).toHaveText(['SmallUpload', 'LargeUpload']);
  await expect(table.getByRole('columnheader')).toHaveText(['Event type', 'Arrivals', 'On time', 'Mean latency', '95% within', 'Worst']);
  const large = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'LargeUpload', exact: true }) });
  await expect(large.getByRole('cell').nth(1), 'about half of the large uploads are on time').toHaveText(/^\d+ of \d+ \(\d+%\)$/);

  const risk = findings(studio).getByRole('listitem').filter({ hasText: 'LargeUpload requests miss' });
  await expect(risk).toContainText(
    /^Risk LargeUpload requests miss the 500 ms deadline: \d+% on time, while the workload meets its target overall\./);
  await expect(findings(studio).getByRole('listitem').filter({ hasText: 'SmallUpload requests miss' })).toHaveCount(0);
  await a11yCheckpoint(page, 'a workload outcome with event types and its risk', studioAudit);

  await showAllMeasurements(studio);
  const full = studio.getByRole('table', { name: 'Workload results by event type', exact: true });
  await expect(full.getByRole('rowheader')).toHaveText(['uploads · SmallUpload', 'uploads · LargeUpload']);
  await a11yCheckpoint(page, 'all measurements with event types', studioAudit);
});

test('the sequence arrow reads the sent type', async ({ page }) => {
  const studio = await openDesign(page, uploadTypesDesign());
  await run(studio);
  await button(outcome(studio, 'uploads'), 'View execution for uploads').click();
  const timeline = studio.getByRole('list', { name: 'Message timeline', exact: true });
  const summaries = timeline.getByRole('listitem').locator('p:first-child');
  await expect(summaries.first()).toHaveText(/ · Workload arrival · (SmallUpload|LargeUpload)$/);
  await expect(summaries.nth(1)).toHaveText(/ · Asynchronous message · (Stored|TimedOut)$/);
  await expect(timeline.getByText(/ · (Upload|Reply)$/), 'no arrow reads the port’s type').toHaveCount(0);
  const drawing = studio.getByRole('region', { name: 'Recorded sequence diagram', exact: true });
  await expect(drawing.getByText(/^(SmallUpload|LargeUpload) · \+0 ms$/)).toBeVisible();
});

test('completion of type Stored shows excluded completions', async ({ page }) => {
  const studio = await openDesign(page, uploadTypesDesign({ mix: false }));
  const panel = await selectWorkload(studio, 'uploads');
  const completion = field(group(panel, 'Response'), 'Completion type');
  await expect(completion).toHaveValue('');
  await expect(completion.getByRole('option')).toHaveText(['any', 'Stored', 'Failed', 'TimedOut']);
  await completion.selectOption('Stored');
  await expect(panel.getByText(/At least 80% must reach gateway\.done as a Stored within 500 ms\./)).toBeVisible();

  await run(studio);
  await expect(outcome(studio, 'uploads'))
    .toContainText(/Not completed: \d+ requests sent TimedOut but never a Stored at gateway\.done\./);
  await expect(outcome(studio, 'uploads').getByRole('table', { name: 'By event type', exact: true }), 'one arriving type, no table')
    .toHaveCount(0);
});

test('a milestone of type Failed is measured with its type', async ({ page }) => {
  const studio = await openDesign(page, uploadTypesDesign());
  const panel = await selectWorkload(studio, 'uploads');
  await panel.getByText('Output milestones', { exact: true }).click();
  await button(panel, 'Add milestone').click();
  const milestone = group(panel, 'Milestone 1');
  await field(milestone, 'Observed type').selectOption('Failed');
  await button(panel, 'Save properties').click();
  await expect(field(group(properties(studio), 'Milestone 1'), 'Observed type')).toHaveValue('Failed');

  await run(studio);
  await showAllMeasurements(studio);
  const details = studio.getByRole('table', { name: 'Milestone observation details', exact: true });
  await expect(details.getByRole('columnheader', { name: 'Event type', exact: true })).toBeVisible();
  await expect(details.getByRole('cell', { name: 'Failed', exact: true })).toBeVisible();
});

test('a design without event types shows no type fields, tables or risks', async ({ page }) => {
  const studio = await openStudio(page);
  const panel = await selectWorkload(studio, 'contact');
  await expect(arrivals(panel)).toHaveCount(0);
  await expect(field(panel, 'Completion type')).toBeHidden();
  await run(studio);
  await expect(outcome(studio, 'contact').getByRole('table')).toHaveCount(0);
  await expect(outcome(studio, 'contact')).not.toContainText('Not completed');
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Workload results by event type', exact: true })).toHaveCount(0);
});
