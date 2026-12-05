const { test, expect } = require('@playwright/test');
const { openMenu, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

test('the trace can isolate one original request without changing result measurements', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await showAllMeasurements(studio);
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

test('a recorded execution opens and focuses its exact editable wire', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  const sequences = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  await sequences.getByRole('button', { name: 'Next execution', exact: true }).click();
  const source = sequences.getByRole('button', { name: 'Show on diagram for receiver.dispatch to decoder2.decode', exact: true });
  await source.click();

  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const wire = canvas.getByRole('button', { name: 'Dispatch: receiver.dispatch to decoder2.decode', exact: true });
  await expect(wire).toBeFocused();
  await expect(wire).toHaveAttribute('aria-pressed', 'true');
  await expect(wire).toBeInViewport();
  await expect(studio.getByRole('region', { name: 'Properties', exact: true })
    .getByRole('button', { name: 'Move destination', exact: true })).toBeVisible();
  const back = studio.getByRole('button', { name: 'Back to request', exact: true });
  await expect(back, 'the return link shows on the canvas, not only in the Menu').toBeVisible();
  await back.click();
  await expect(source).toBeFocused();
  await expect(source).toBeInViewport();
  await expect(sequences.getByRole('status')).toContainText('Request contact:2');
});

test('a concert trace shows one cue and its matched milestones in chronological order', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption('show-cue-call');
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: 'Concert cues · call–return', exact: true })).toBeVisible();
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await studio.getByText('View first replication trace', { exact: true }).click();
  await studio.getByLabel('Original request', { exact: true }).selectOption('stage-cues:2');
  await studio.getByRole('checkbox', { name: 'Offers and milestones only', exact: true }).check();

  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  // Seven, nine and ten 0.001512 ms network crossings on the respective causal paths add to the service-only event
  // times 280, 400 and 400 ms: the matched display reply resumes the desk ahead of queued cues.
  await expect(trace.getByRole('rowheader')).toHaveText(['60', '280.0106', '400.0136', '400.0151']);
  await expect(trace.getByRole('cell', { name: /Milestone (display|archive|confirmed)/ })).toHaveText([
    /Milestone display/, /Milestone archive/, /Milestone confirmed/,
  ]);
  await a11yCheckpoint(page, 'Architecture Studio filtered original request trace', {
    feature: 'architecture-studio', include: '[data-architecture-studio]',
  });
});
