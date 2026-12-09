// A design without explicit links uses sites: every host belongs to a site, sites have a profile, and site links join
// sites. A new design runs across devices with no network input.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, newDesign, openMenu, openStudio, showAllMeasurements, viewControl } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, name) => area.getByLabel(name, { exact: true });
const canvasOf = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const propertiesOf = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

/** Sender on Edge forwards each Frame to a receiver on Core; 2 ms and 3 ms of processing. No network fields. */
function design(extra = {}) {
  const event = 'Frame';
  return {
    version: 1, title: 'Two devices, no wiring',
    types: [['Sender', 2], ['Receiver', 3]].map(([id, durationMs]) => ({
      id, inputs: [{ id: 'in', event }], outputs: [{ id: 'out', event }],
      handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs, emit: ['out'] }] }],
    })),
    instances: [{ id: 'sender', type: 'Sender', host: 'Edge', queue: 0 }, { id: 'receiver', type: 'Receiver', host: 'Core', queue: 0 }],
    hosts: ['Edge', 'Core'].map(id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 })),
    connections: [{ id: 'path', from: 'sender.out', to: 'receiver.in', mode: 'queue', delayMs: 0 }],
    eventSizes: { Frame: 1000 },
    workloads: [{ id: 'pulse', target: 'sender.in', completion: 'receiver.out', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 500 }],
    experiment: { horizonMs: 200, replications: 1, seed: 1 },
    ...extra,
  };
}

async function openDesign(page, model, { studio, replace = false } = {}) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  studio ??= await openStudio(page);
  await openMenu(studio);
  await field(studio, 'Open DSL design').setInputFiles(await studioFiles.file(model, 'sites.arch'));
  if (replace) await button(page, 'Replace design').click();
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  await chooseView(studio, 'Deployment');
  return { studio, canvas: canvasOf(studio), properties: propertiesOf(studio) };
}

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
}

async function cell(studio, tableName, rowHeader, column) {
  const table = studio.getByRole('table', { name: tableName, exact: true });
  await expect(table).toBeVisible();
  const index = (await table.getByRole('columnheader').allTextContents()).indexOf(column);
  expect(index).toBeGreaterThan(0);
  return table.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name: rowHeader }) })
    .getByRole('cell').nth(index - 1);
}

const meanLatency = studio => cell(studio, 'Observed workload latency', 'pulse', 'Mean (ms)');

test('a blank design with two hosts runs without touching the network', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await chooseView(studio, 'Deployment');
  await button(studio, 'Add Host').press('Enter');
  const canvas = canvasOf(studio);
  await expect(button(canvas, 'Local')).toBeVisible();
  await expect(button(canvas, 'Network output on Host1')).toHaveCount(0);

  const opened = await openDesign(page, design(), { studio, replace: true });
  await run(opened.studio);
  await expect(opened.studio.getByRole('alert').filter({ hasText: /network|route|site/i })).toHaveCount(0);
  // 2 ms sender, 1,000 B over the LAN profile (0.008 ms) and its 0.2 ms delay, 3 ms receiver.
  await expect(await meanLatency(opened.studio)).toHaveText('5.208');
});

test('the Mobile profile raises the latency by its delay and serialization, and edited numbers read Custom', async ({ page }) => {
  const { studio, canvas, properties } = await openDesign(page, design());
  await run(studio);
  await expect(await meanLatency(studio)).toHaveText('5.208');

  await chooseView(studio, 'Deployment');
  await button(canvas, 'Local').click();
  const profile = field(properties, 'Profile');
  await expect(profile).toHaveValue('lan');
  await profile.selectOption({ label: 'Mobile' });
  await expect(field(properties, 'Delay (ms)')).toHaveValue('80');
  await expect(field(properties, 'Bandwidth (Mbps)')).toHaveValue('10');
  await a11yCheckpoint(page, 'site properties with the profile select', audit);
  await button(properties, 'Save properties').click();
  await expect(canvas.getByText('Mobile · 80 ms · 10 Mbps', { exact: true })).toBeVisible();
  await run(studio);
  // Mobile: 1,000 B at 10 Mbps is 0.8 ms, plus 80 ms; 80.592 ms more than the LAN's 0.208 ms.
  await expect(await meanLatency(studio)).toHaveText('85.8');

  await chooseView(studio, 'Deployment');
  await button(canvas, 'Local').click();
  await field(properties, 'Delay (ms)').fill('81');
  await expect(profile).toHaveValue('custom');
});

test('a second site and a site link can be made from the keyboard', async ({ page }) => {
  const { studio, canvas, properties } = await openDesign(page, design());
  await button(studio, 'Add Site').press('Enter');
  await field(properties, 'Site ID').fill('Cloud');
  await button(properties, 'Save properties').press('Enter');
  await expect(button(canvas, 'Cloud')).toBeVisible();

  await button(canvas, 'Core').press('Enter');
  await field(properties, 'Site').selectOption('Cloud');
  await button(properties, 'Save properties').press('Enter');
  await button(studio, 'Run simulation').press('Enter');
  const problem = button(studio.getByRole('alert'), /No connection joins site Local to site Cloud/);
  await expect(problem).toBeVisible();
  await problem.press('Enter');
  const start = button(canvas, 'Site link output on Local');
  await expect(start).toBeFocused();
  await start.press('Enter');
  await button(canvas, 'Site link input on Cloud').press('Enter');
  await expect(field(properties, 'Profile')).toHaveValue('internet');
  await expect(button(canvas, /^40 ms · 50 Mbps/)).toBeVisible();
  await a11yCheckpoint(page, 'two sites joined by a site link', audit);

  await run(studio);
  // 2 + 0.208 (LAN lane) + 0.16 + 40 (Internet link: 1,000 B at 50 Mbps) + 3 ms.
  await expect(await meanLatency(studio)).toHaveText('45.368');
});

test('the Document size class on a port changes the outgoing lane\'s busy share', async ({ page }) => {
  const model = design({ sites: [{ id: 'Local', latencyMs: 1, bandwidthMbps: 100 }], experiment: { horizonMs: 20, replications: 1, seed: 1 } });
  delete model.eventSizes;
  const { studio, canvas, properties } = await openDesign(page, model);
  await run(studio);
  const busy = () => cell(studio, 'Physical network links', /egress:Edge/, 'Busy time');
  // Record, 1,024 B at 100 Mbps: 0.08192 ms of the 20 ms window.
  await expect(await busy()).toHaveText('0.41%');

  await chooseView(studio, 'Components');
  await button(canvas, 'Open Sender behavior').click();
  await button(canvas, 'out').click();
  await expect(field(properties, 'Payload size')).toHaveValue('record');
  await field(properties, 'Payload size').selectOption({ label: 'Document (102,400 B)' });
  await expect(field(properties, 'Bytes')).toHaveValue('102400');
  await a11yCheckpoint(page, 'port payload size', audit);
  await button(properties, 'Save properties').click();
  await run(studio);
  // 102,400 B at 100 Mbps: 8.192 ms of 20 ms.
  await expect(await busy()).toHaveText('40.96%');
});

test('Explicit links restores the device-to-device drawing', async ({ page }) => {
  const { studio, canvas, properties } = await openDesign(page, design());
  await expect(button(canvas, 'Local')).toBeVisible();
  await (await viewControl(studio, 'Network settings')).click();
  await expect(properties.getByText('Whole messages are forwarded: no packets, protocol overhead, loss, or congestion control.')).toBeVisible();
  await field(properties, 'Network model').selectOption({ label: 'Explicit links' });
  await button(properties, 'Save properties').click();
  await expect(button(canvas, 'Network output on Edge')).toBeVisible();
  await expect(button(canvas, 'Local')).toHaveCount(0);
  await expect(button(studio, 'Add Site')).toHaveCount(0);
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('alert').filter({ hasText: /Edge.*Core/ })).toBeVisible();
});
