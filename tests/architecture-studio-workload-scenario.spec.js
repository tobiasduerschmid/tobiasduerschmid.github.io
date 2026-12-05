const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openStudio } = require('./helpers/architecture-studio');
const outcomes = studio => studio.getByRole('region', { name: 'Workload outcomes', exact: true });

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, name) => area.getByLabel(name, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const scenario = (studio, name) => properties(studio).getByRole('group', { name, exact: true });

async function openWorkloads(studio) {
  await chooseView(studio, 'Workloads');
  await expect(button(canvas(studio), 'contact')).toBeVisible();
}

test('a workload is defined as a scenario by rate, artifact, response and response measure', async ({ page }) => {
  let studio = await openStudio(page);
  await openWorkloads(studio);
  await button(studio, 'Add Workload').press('Enter');
  const panel = properties(studio);
  for (const part of ['Stimulus', 'Artifact', 'Response', 'Response measure']) await expect(scenario(studio, part)).toBeVisible();
  await expect(field(scenario(studio, 'Artifact'), 'Arrives at')).toHaveValue(/\./);
  await expect(field(scenario(studio, 'Response'), 'Completes at')).toHaveValue(/\./);
  await expect(field(scenario(studio, 'Response measure'), 'Completion deadline (ms)')).toHaveValue('1000');

  await field(panel, 'Arrival pattern').selectOption({ label: 'Periodic (steady rate)' });
  await field(panel, 'Rate (requests/s)').fill('4');
  await expect(field(panel, 'Interval (ms)')).toHaveValue('250');
  await expect(panel.getByText(/every 250 ms \(4 per second\)\. Each must reach .+ within 1,000 ms\.$/)).toBeVisible();
  await expect(panel.getByText('Source and environment belong to the scenario record.', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'workload scenario form', audit);
  await button(panel, 'Save properties').press('Enter');
  await expect(canvas(studio).getByText('every 250 ms (4 requests/s) · within 1,000 ms', { exact: true })).toBeVisible();

  await page.reload();
  studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await openWorkloads(studio);
  await expect(canvas(studio).getByText('every 250 ms (4 requests/s) · within 1,000 ms', { exact: true })).toBeVisible();
});

test('a new workload made repeating starts at one request per second, saved with its pattern as one edit', async ({ page }) => {
  const studio = await openStudio(page);
  await openWorkloads(studio);
  await button(studio, 'Add Workload').press('Enter');
  const panel = properties(studio);
  await expect(field(panel, 'Arrival pattern')).toHaveValue('once');
  await field(panel, 'Arrival pattern').selectOption({ label: 'Stochastic (random arrivals)' });
  await expect(field(panel, 'Interval (ms)')).toHaveValue('1000');
  await expect(field(panel, 'Rate (requests/s)')).toHaveValue('1');
  await expect(panel.getByText(/at random, on average every 1,000 ms \(1 per second\)\./)).toBeVisible();
  await expect(panel.getByText(/every 0 ms/)).toHaveCount(0);
  await button(panel, 'Save properties').press('Enter');
  const card = canvas(studio).getByText('at random, about every 1,000 ms (1 request/s) · within 1,000 ms', { exact: true });
  await expect(card).toBeVisible();

  await button(studio, 'Undo').click();
  await expect(card, 'one Undo reverts the pattern and its rate together').toHaveCount(0);
  await expect(canvas(studio).getByText('one request at 0 ms · within 1,000 ms', { exact: true })).toBeVisible();
});

test('typing an interval updates the rate and a single event hides both', async ({ page }) => {
  const studio = await openStudio(page);
  await openWorkloads(studio);
  await button(canvas(studio), 'contact').press('Enter');
  const panel = properties(studio);
  await expect(field(panel, 'Rate (requests/s)')).toHaveValue('4');
  await field(panel, 'Interval (ms)').fill('500');
  await expect(field(panel, 'Rate (requests/s)')).toHaveValue('2');
  await expect(panel.getByText('One Frame arrives at receiver.receive every 500 ms (2 per second). '
    + 'Each must reach archive.written within 1,200 ms. Arrivals stop before 20,000 ms.', { exact: true })).toBeVisible();

  await field(panel, 'Arrival pattern').focus();
  await field(panel, 'Arrival pattern').selectOption({ label: 'Single event' });
  await expect(field(panel, 'Rate (requests/s)')).toBeHidden();
  await expect(field(panel, 'Interval (ms)')).toBeHidden();
  await expect(panel.getByText('One Frame arrives at receiver.receive at 0 ms. It must reach archive.written within 1,200 ms.', { exact: true }))
    .toBeVisible();
  await expect(field(panel, 'Arrival pattern'), 'the pattern keeps focus after the edit is applied').toBeFocused();
  await expect(canvas(studio).getByText('one request at 0 ms · within 1,200 ms', { exact: true })).toBeVisible();

  await button(panel, 'Open Architecture review').press('Enter');
  await expect(studio.getByRole('heading', { name: 'Architecture review', exact: true })).toBeFocused();
});

test('the Workloads view shows the path from the entry port to the completion port', async ({ page }) => {
  const studio = await openStudio(page);
  await openWorkloads(studio);
  const box = async name => (await button(canvas(studio), name).boundingBox()).x;
  const order = ['contact', 'receiver', 'decoder1', 'forwarder', 'archive'];
  const positions = [];
  for (const name of order) positions.push(await box(name));
  expect(positions, 'members follow the Architecture layout after the workload').toEqual([...positions].sort((left, right) => left - right));

  const wiring = canvas(studio).locator('path[data-presentation="context"]');
  await expect(wiring).toHaveCount(10);
  for (const route of await wiring.all()) await expect(route).toHaveAttribute('d', /\S/);
  await expect(canvas(studio).locator('[data-diagram-edge^="context:"]:is(button, [tabindex])'), 'context wiring is not focusable')
    .toHaveCount(0);
  await expect(button(canvas(studio), /^Move (source|destination)$/)).toHaveCount(0);
  await expect(button(canvas(studio), 'Arrives: contact.target to receiver.receive')).toBeVisible();
  await expect(button(canvas(studio), 'Completes: archive.written to contact.completion')).toBeVisible();
  await a11yCheckpoint(page, 'workloads view with architecture context', audit);
});

test('the share that must be on time is part of the response measure', async ({ page }) => {
  const studio = await openStudio(page);
  await openWorkloads(studio);
  await button(canvas(studio), 'contact').press('Enter');
  const panel = properties(studio);
  const share = field(scenario(studio, 'Response measure'), 'On time at least (%)');
  await expect(share, 'every request by default').toHaveValue('100');
  await share.fill('95');
  await expect(panel.getByText('One Frame arrives at receiver.receive every 250 ms (4 per second). '
    + 'At least 95% must reach archive.written within 1,200 ms. Arrivals stop before 20,000 ms.', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'workload scenario with an on-time share', audit);
  await button(panel, 'Save properties').press('Enter');
  await expect(canvas(studio).getByText('every 250 ms (4 requests/s) · 95% within 1,200 ms', { exact: true })).toBeVisible();

  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  const contact = outcomes(studio).getByRole('article', { name: 'contact', exact: true });
  await expect(contact).toContainText('640 of 640 eligible · 1,200 ms deadline · target 95%');
  // Eight runs without a miss bound the share only above 0.05 ** (1 / 8) = 68.8%; 59 runs would reach 95%.
  const undecided = studio.getByRole('list', { name: 'Risks and nonrisks', exact: true }).getByRole('listitem')
    .filter({ hasText: 'The runs do not settle whether contact meets its 95% target. 59 runs without a miss would show the 95% target is met.' });
  await expect(undecided.getByRole('button', { name: 'Set runs to 59', exact: true })).toBeVisible();
});
