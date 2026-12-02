const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { loadExample, openStudio, showAllMeasurements } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const outcomes = studio => studio.getByRole('region', { name: 'Workload outcomes', exact: true });
const findings = studio => studio.getByRole('list', { name: 'Risks and nonrisks', exact: true });
const finding = (studio, text) => findings(studio).getByRole('listitem').filter({ hasText: text });

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

async function tableValue(table, rowName, column) {
  await expect(table).toBeVisible();
  const headings = await table.getByRole('columnheader').allTextContents();
  expect(headings).toContain(column);
  return table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: rowName, exact: true }) })
    .getByRole('cell').nth(headings.indexOf(column) - 1);
}

/** Open a JSON design through the Project menu, replacing the open one. */
async function openJson(studio, model, { replace = false } = {}) {
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'design.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  if (replace) await button(studio.page(), 'Replace design').click();
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
}

test('results open with the outcome, the time table and ranked findings', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);

  // Every frame takes 841 ms; the relay example's randomness is in its outcomes, so 8 runs bound the miss rate at 31%.
  const contact = outcomes(studio).getByRole('article', { name: 'contact', exact: true });
  await expect(contact).toContainText('All 640 requests finished within 1,200 ms in 8 runs.');
  await expect(contact).toContainText('With randomness in the design, 8 runs bound the miss rate below about 31% at 95% confidence.');
  await expect(contact).toContainText('No miss observed');
  await expect(contact.getByRole('img', { name: /^Latency against the 1,200 ms deadline: mean 841 ms/ })).toBeVisible();
  const time = studio.getByRole('table', { name: 'Components and connectors', exact: true });
  await expect(await tableValue(time, 'decoder1', 'Mean processing (ms)')).toHaveText('820');
  await expect(await tableValue(time, 'decoder1', 'Mean blocked in calls (ms)')).toHaveText('0');
  await expect(await tableValue(studio.getByRole('table', { name: 'Host utilization', exact: true }), 'Compute', 'Utilization'))
    .toContainText('71% busy');
  const compute = finding(studio, 'Compute has the least headroom');
  await expect(compute).toHaveCount(1);
  await expect(compute).toContainText(/^Sensitivity point/);
  await expect(findings(studio).getByRole('listitem').first(), 'no risk outranks the sensitivity points').toContainText(/^Sensitivity point/);
  await expect(finding(studio, 'contact: no request missed in 8 runs of 23 s at 4 requests/s')).toContainText(/^Nonrisk/);
  await expect(studio.getByRole('heading', { name: 'Limits of the evidence', exact: true })).toBeVisible();
  await expect(studio.getByText(/from an empty start, so they are not long-run averages\./)).toBeVisible();

  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(latency, 'detailed tables wait behind All measurements').toBeHidden();
  await a11yCheckpoint(page, 'result summary', audit);
  await showAllMeasurements(studio);
  await expect(latency).toBeVisible();
  await a11yCheckpoint(page, 'result summary with all measurements', audit);

  await run(studio);
  await expect(latency, 'the disclosure stays open across a rerun').toBeVisible();
});

test('a finding selects its element on the diagram and opens the matching tactic', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);
  const compute = finding(studio, 'Compute has the least headroom');
  await button(compute, 'Show on diagram').press('Enter');
  await expect(button(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Compute')).toBeFocused();

  await button(studio, 'Back to request').click();
  await expect(button(compute, 'Show on diagram')).toBeFocused();
  await button(finding(studio, 'at alerts before processing starts'), 'Replicate alerts').press('Enter');
  // The remedy opens the tactic form prefilled for the finding's component.
  await expect(studio.getByLabel('Tactic', { exact: true })).toBeFocused();
  await expect(studio.getByLabel('Tactic', { exact: true })).toHaveValue('replicate-and-distribute');
  await expect(studio.getByLabel('Target instance', { exact: true })).toHaveValue('alerts');
});

test('a kept baseline shows before and after for the same workload and clears with a new design', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);
  await button(studio, 'Keep as baseline').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Baseline kept' })).toBeVisible();
  await expect(button(studio, 'Clear baseline')).toBeVisible();

  await studio.getByText('Model forms', { exact: true }).click();
  await button(studio, 'Components').click();
  await studio.getByLabel('Component type to edit', { exact: true }).selectOption('Decoder');
  await studio.getByText('Behavior for decode', { exact: true }).click();
  await studio.getByLabel('Service time (ms)', { exact: true }).fill('400');
  await button(studio, 'Save component type').click();
  await run(studio);
  const compared = outcomes(studio).getByRole('list', { name: 'Compared with baseline', exact: true });
  await expect(compared).toContainText('Mean latency: 841 ms before, 421 ms now');
  await a11yCheckpoint(page, 'result summary compared with a baseline', audit);

  await loadExample(studio, 'pipeline', 'Inspection pipeline', { replace: true });
  await run(studio);
  await expect(outcomes(studio).getByRole('list', { name: 'Compared with baseline', exact: true })).toHaveCount(0);
  await expect(button(studio, 'Clear baseline')).toBeHidden();
});

test('a run with no arrivals explains itself', async ({ page }) => {
  const studio = await openStudio(page);
  await openJson(studio, {
    version: 1, title: 'Late arrivals',
    types: [{ id: 'Work', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'done', event: 'Item' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] }],
    instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 4 }],
    hosts: [{ id: 'device', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [],
    workloads: [{ id: 'late', target: 'worker.take', completion: 'worker.done', schedule: 'once', startMs: 500,
      intervalMs: null, untilMs: null, deadlineMs: 100 }],
    experiment: { horizonMs: 100, replications: 1, seed: 1 },
  });
  await run(studio);
  await expect(outcomes(studio)).toContainText('No request arrived during the run.');
  await expect(outcomes(studio)).toContainText('No verdict');
  await showAllMeasurements(studio);
  await expect(studio.getByRole('region', { name: 'Results', exact: true })).not.toContainText('NaN');
});

test('the summary reflows at 320 px without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const studio = await openStudio(page);
  await run(studio);
  await expect(findings(studio)).toBeVisible();
  await showAllMeasurements(studio);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    { message: 'the page must not scroll sideways' }).toBeLessThanOrEqual(0);
});

test('print shows the summary and every measurement table', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);
  await page.emulateMedia({ media: 'print' });
  await expect(studio.getByRole('table', { name: 'Components and connectors', exact: true })).toBeVisible();
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true }), 'closed measurements still print').toBeVisible();
  // On paper the time table keeps whole words. 720 CSS pixels is the printable width of a Letter page.
  await page.setViewportSize({ width: 720, height: 1000 });
  const timeTable = studio.getByRole('table', { name: 'Components and connectors', exact: true });
  const lines = await timeTable.evaluate(table => {
    // The lines a cell's own text occupies, whatever the height of its row.
    const lineCount = cell => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return new Set([...range.getClientRects()].map(box => Math.round(box.top))).size;
    };
    const cellNamed = (selector, text) => [...table.querySelectorAll(selector)].find(cell => cell.textContent.trim() === text);
    return { element: lineCount(cellNamed('thead th', 'Element')), receiver: lineCount(cellNamed('tbody th', 'receiver')) };
  });
  expect(lines, 'one-word cells print on one line').toEqual({ element: 1, receiver: 1 });
  await expect(button(studio, 'Keep as baseline')).toBeHidden();
});

test('Test sensitivity compares each outcome with 20% more arrivals and leaves the design unchanged', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);
  await button(studio, 'Test sensitivity').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Sensitivity test complete.' })).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'With 20% more arrivals', exact: true })).toBeVisible();
  // Four decoders of 820 ms each take one frame every 833 ms at 4.8 frames/s: still no waiting, so latency holds.
  const contact = studio.getByRole('list', { name: 'contact', exact: true });
  await expect(contact).toContainText('Mean latency: 841 ms as tested, 841 ms with 20% more arrivals');
  await a11yCheckpoint(page, 'result summary with a sensitivity test', audit);

  await button(studio, 'Workloads').click();
  await button(canvas(studio), 'contact').press('Enter');
  await expect(studio.getByRole('region', { name: 'Properties', exact: true }).getByLabel('Interval (ms)', { exact: true }))
    .toHaveValue('250');
});

test('the time table shows a caller blocked in its calls', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'checkout', 'Checkout microservices');
  await run(studio);
  const time = studio.getByRole('table', { name: 'Components and connectors', exact: true });
  // checkout calls the two inventory components; each call holds it 15.5 ms on average.
  await expect(await tableValue(time, 'checkout', 'Mean blocked in calls (ms)')).toHaveText('31');
  await expect(await tableValue(time, 'database', 'Mean blocked in calls (ms)')).toHaveText('0');
});
