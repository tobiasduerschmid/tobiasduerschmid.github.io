const { expect, test } = require('@playwright/test');
const { loadExample, newVersion, showAllMeasurements } = require('./helpers/architecture-studio');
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
  await button(studio, 'Compare versions').click();
  return studio.getByRole('region', { name: 'Compare versions', exact: true });
}

async function runComparison(comparison) {
  await button(comparison, 'Run and compare').click();
  await expect(comparison.getByRole('status')).toHaveText('Compared 2 versions.');
  return comparison.getByRole('table', { name: 'Quality attributes by version', exact: true });
}

/** The rows of one quality-attribute group of the comparison table, such as the performance of one workload. */
const comparisonGroup = (table, name) => table.getByRole('rowgroup', { name, exact: true });

test('two versions of a design are simulated and aligned by milestone', async ({ page }) => {
  const { studio, canvas, properties } = await openModel(page, design([{ id: 'display', output: 'console.sent' }]));
  await newVersion(studio, 'direct');
  await button(studio, 'Architecture').click();
  await button(canvas, /sender\.sent to console\.take/).press('Enter');
  await field(properties, 'Transfer delay (ms)').fill('0');

  const comparison = await openComparison(studio);
  const table = await runComparison(comparison);
  await expect(table.getByRole('columnheader')).toHaveText(['Measure', 'main (reference)', 'direct']);
  await expect(comparisonGroup(table, 'Performance · cues')
    .getByRole('row', { name: 'On time at display 0% 100% 100 points more better', exact: true })).toBeVisible();
  await expect(comparison.getByRole('list', { name: 'direct', exact: true }).getByRole('listitem'))
    .toHaveText(['Connection delivery changed: delayMs from 4 to 0.']);
  await expect(studio.getByRole('heading', { name: 'Measured console', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio side-by-side outcome evidence', feature);

  await button(studio, 'Architecture').click();
  await button(canvas, /sender\.sent to console\.take/).press('Enter');
  await field(properties, 'Transfer delay (ms)').fill('2');
  await openComparison(studio);
  await expect(table).toHaveCount(0);
  await expect(comparison.getByRole('status')).toHaveText('A version changed. Choose Run and compare to refresh the comparison.');
});

test('the two concert examples compare their common display and archive outcomes while keeping distinct desk contracts', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await loadExample(studio, 'show-cue-call', 'Concert cues · call–return');
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Example design', { exact: true }).selectOption('show-cue-events');
  await button(studio, 'Add example as version').click();
  await expect(studio.getByRole('heading', { name: 'Concert cues · publish–subscribe', exact: true })).toBeVisible();

  const table = await runComparison(await openComparison(studio));
  await expect(table.getByRole('columnheader')).toHaveText(['Measure', 'main (reference)', 'show-cue-events']);
  const stageCues = comparisonGroup(table, 'Performance · stage-cues');
  await expect(stageCues.getByRole('row', { name: 'On time at display 33% 100% 67 points more better', exact: true })).toBeVisible();
  // Each design keeps its own desk contract: the call design confirms a cue, the publishing one accepts it.
  await expect(stageCues.getByRole('row', { name: 'On time at confirmed 100% Not in this version', exact: true })).toBeVisible();
  await expect(stageCues.getByRole('row', { name: 'On time at accepted Not in this version 100%', exact: true })).toBeVisible();
  for (const workload of ['stage-cues', 'operator-notes']) {
    await expect(comparisonGroup(table, `Performance · ${workload}`)
      .getByRole('row', { name: 'On time at archive 100% 100% the same', exact: true })).toBeVisible();
  }
  await expect(comparisonGroup(table, 'Performance · stage-cues').getByRole('row').first())
    .toHaveAccessibleName('Performance · stage-cues Defined differently: output milestones.');
});
