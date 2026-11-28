const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

test('the trace can isolate one original request without changing result measurements', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  const results = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(results).toBeVisible();
  const before = await results.innerText();
  await studio.getByText('View first replication trace', { exact: true }).click();
  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  await expect(trace.getByRole('cell', { name: 'contact:1', exact: true }).first()).toBeVisible();
  await studio.getByLabel('Original request', { exact: true }).selectOption('contact:2');
  await expect(trace.getByRole('cell', { name: 'contact:1', exact: true })).toHaveCount(0);
  await expect(trace.getByRole('cell', { name: 'contact:2', exact: true }).first()).toBeVisible();
  expect(await results.innerText()).toBe(before);
});

test('a concert trace shows one cue and its matched milestones in chronological order', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Example design', { exact: true }).selectOption('show-cue-call');
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: 'Concert cues · call–return', exact: true })).toBeVisible();
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await studio.getByText('View first replication trace', { exact: true }).click();
  await studio.getByLabel('Original request', { exact: true }).selectOption('stage-cues:2');
  await studio.getByRole('checkbox', { name: 'Offers and milestones only', exact: true }).check();

  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  // Seven, fifteen and eighteen 0.001512 ms network crossings on the respective
  // causal paths add to the service-only event times, including the earlier cues.
  await expect(trace.getByRole('rowheader')).toHaveText(['60', '280.0106', '660.0227', '780.0272']);
  await expect(trace.getByRole('cell', { name: /Milestone (display|archive|confirmed)/ })).toHaveText([
    /Milestone display/, /Milestone archive/, /Milestone confirmed/,
  ]);
  await a11yCheckpoint(page, 'Architecture Studio filtered original request trace', {
    feature: 'architecture-studio', include: '[data-architecture-studio]',
  });
});
