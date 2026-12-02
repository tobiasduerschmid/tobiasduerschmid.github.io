const { expect, test } = require('@playwright/test');
const { showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, name) => area.getByLabel(name, { exact: true });
const feature = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

function design(observations) {
  return {
    version: 1, title: 'Measured console',
    types: [{ id: 'Relay', inputs: [{ id: 'take', event: 'Cue' }], outputs: [{ id: 'sent', event: 'Cue' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 2, emit: ['sent'] }] }] }],
    instances: ['sender', 'console'].map(id => ({ id, type: 'Relay', host: 'Shared', queue: 0 })),
    hosts: [{ id: 'Shared', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [{ id: 'delivery', from: 'sender.sent', to: 'console.take', mode: 'queue', delayMs: 4 }],
    workloads: [{ id: 'cues', target: 'sender.take', completion: 'sender.sent', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 5, requestClass: 'stage', ...(observations && { observations }) }],
    experiment: { horizonMs: 12, replications: 1, seed: 7 },
  };
}

async function openModel(page, model) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Open JSON design').setInputFiles({
    name: 'console.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  await expect(button(canvas, 'sender')).toBeVisible();
  return { studio, canvas, properties };
}

async function tableValue(table, rowName, column) {
  await expect(table).toBeVisible();
  const headings = await table.getByRole('columnheader').allTextContents();
  expect(headings).toContain(column);
  return table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: rowName, exact: true }) })
    .getByRole('cell').nth(headings.indexOf(column) - 1);
}

test('an authored milestone measures its own deadline and respects its request class', async ({ page }) => {
  const { studio, canvas, properties } = await openModel(page, design());
  await button(studio, 'Workloads').click();
  await button(canvas, 'cues').click();
  await properties.getByText('Output milestones', { exact: true }).click();
  await button(properties, 'Add milestone').click();
  const milestone = properties.getByRole('group', { name: 'Milestone 1', exact: true });
  await field(milestone, 'Milestone ID').fill('display');
  await field(milestone, 'Observed output').selectOption('console.sent');
  await field(milestone, 'Milestone deadline (ms)').fill('5');
  await field(milestone, 'Request scope').selectOption('listed');
  await field(milestone, 'Request classes').fill('stage');
  await button(properties, 'Save properties').click();
  await a11yCheckpoint(page, 'Architecture Studio milestone authoring', feature);

  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const outcomes = studio.getByRole('table', { name: 'Observed output milestones', exact: true });
  const latency = studio.getByRole('table', { name: 'Output milestone latency', exact: true });
  await expect(await tableValue(outcomes, 'cues · display', 'Applicable')).toHaveText('1');
  await expect(await tableValue(outcomes, 'cues · display', 'On time')).toHaveText('0');
  await expect(await tableValue(outcomes, 'cues · display', 'Late')).toHaveText('1');
  await expect(await tableValue(latency, 'cues · display', 'Mean (ms)')).toHaveText('8');
  await a11yCheckpoint(page, 'Architecture Studio milestone results', feature);

  await page.reload();
  await button(studio, 'Workloads').click();
  await button(canvas, 'cues').click();
  await properties.getByText('Output milestones', { exact: true }).click();
  await expect(field(properties, 'Milestone ID')).toHaveValue('display');
  await field(properties, 'Request classes').fill('operator');
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  await expect(await tableValue(outcomes, 'cues · display', 'Offered')).toHaveText('1');
  await expect(await tableValue(outcomes, 'cues · display', 'Applicable')).toHaveText('0');

  await button(studio, 'Architecture').click();
  await button(canvas, 'console').click();
  await field(properties, 'Instance ID').fill('monitor');
  await button(studio, 'Workloads').click();
  await button(canvas, 'cues').click();
  await properties.getByText('Output milestones', { exact: true }).click();
  await expect(field(properties, 'Observed output')).toHaveValue('monitor.sent');
});

async function openComparison(studio) {
  await studio.getByText('Analysis', { exact: true }).click();
  await button(studio, 'Compare designs').click();
  return studio.getByRole('region', { name: 'Compare designs', exact: true });
}

test('two versions of a design are simulated and aligned by milestone', async ({ page }) => {
  const { studio, canvas, properties } = await openModel(page, design([{ id: 'display', output: 'console.sent' }]));
  const comparison = await openComparison(studio);
  await button(comparison, 'Capture open design').click();
  await expect(field(comparison, 'Baseline design')).toHaveValue('captured');

  await button(studio, 'Architecture').click();
  await button(canvas, /sender\.sent to console\.take/).press('Enter');
  await field(properties, 'Transfer delay (ms)').fill('0');
  await openComparison(studio);
  await button(comparison, 'Simulate both designs').click();

  const evidence = comparison.getByRole('table', { name: 'cues · display', exact: true });
  await expect(evidence.getByRole('row', { name: 'On time 0 1', exact: true })).toBeVisible();
  await expect(evidence.getByRole('row', { name: 'Late 1 0', exact: true })).toBeVisible();
  await expect(evidence.getByRole('row', { name: 'Mean observed latency (ms) 8 4', exact: true })).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Measured console', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio side-by-side outcome evidence', feature);

  await button(studio, 'Architecture').click();
  await button(canvas, /sender\.sent to console\.take/).press('Enter');
  await field(properties, 'Transfer delay (ms)').fill('2');
  await openComparison(studio);
  await expect(evidence).toHaveCount(0);
  await expect(comparison.getByRole('status')).toContainText('The open design changed.');
});

test('the two concert examples compare their common display and archive outcomes while keeping distinct desk contracts', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const comparison = await openComparison(studio);
  await field(comparison, 'Baseline design').selectOption('show-cue-call');
  await field(comparison, 'Candidate design').selectOption('show-cue-events');
  await button(comparison, 'Simulate both designs').click();

  const display = comparison.getByRole('table', { name: 'stage-cues · display', exact: true });
  await expect(display.getByRole('row', { name: 'Applicable 3 3', exact: true })).toBeVisible();
  await expect(display.getByRole('row', { name: 'On time 1 3', exact: true })).toBeVisible();
  // One 64-byte message on either 1 Gbps link takes .001512 ms. With calls, the stage cues are displayed after
  // 20, 220 and 420 ms of service and waiting (a matched reply resumes the desk ahead of queued cues) and 1 + 7 + 13 = 21
  // such delays, so the mean is 220 + 21 × .001512 / 3 = 220.010584; publication adds one delay to 20 ms each.
  await expect(display.getByRole('row', { name: 'Mean observed latency (ms) 220.0106 20.0015', exact: true })).toBeVisible();
  for (const workload of ['stage-cues', 'operator-notes']) {
    const archive = comparison.getByRole('table', { name: `${workload} · archive`, exact: true });
    await expect(archive.getByRole('row', { name: 'On time 3 3', exact: true })).toBeVisible();
  }
  const confirmed = comparison.getByRole('table', { name: 'stage-cues · confirmed', exact: true });
  const accepted = comparison.getByRole('table', { name: 'stage-cues · accepted', exact: true });
  await expect(confirmed.getByRole('columnheader', { name: /^Candidate/ })).toHaveCount(0);
  await expect(accepted.getByRole('columnheader', { name: /^Baseline/ })).toHaveCount(0);
  await expect(studio.getByRole('heading', { name: 'Interplanetary Relay', exact: true })).toBeVisible();
});
