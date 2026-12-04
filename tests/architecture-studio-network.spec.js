const { test, expect } = require('@playwright/test');
const { newVersion, openVersion, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, name) => area.getByLabel(name, { exact: true });
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

async function openComparison(studio) {
  await studio.getByText('Analysis', { exact: true }).click();
  await button(studio, 'Compare versions').click();
  return studio.getByRole('region', { name: 'Compare versions', exact: true });
}

function design() {
  const event = 'Pulse';
  return {
    version: 1, title: 'Two-device path',
    types: [['Sender', 2], ['Receiver', 3]].map(([id, durationMs]) => ({
      id, inputs: [{ id: 'in', event }], outputs: [{ id: 'out', event }],
      handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs, emit: ['out'] }] }],
    })),
    instances: [{ id: 'sender', type: 'Sender', host: 'Edge', queue: 0 }, { id: 'receiver', type: 'Receiver', host: 'Core', queue: 0 }],
    hosts: ['Edge', 'Core', 'Spare'].map(id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 })),
    connections: [{ id: 'path', from: 'sender.out', to: 'receiver.in', mode: 'queue', delayMs: 4 }],
    workloads: [{ id: 'pulse', target: 'sender.in', completion: 'receiver.out', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 17 }],
    experiment: { horizonMs: 20, replications: 1, seed: 1 },
    // An empty link list selects explicit device links; without the key the design would use sites.
    networkLinks: [],
  };
}

async function openDeployment(page, model) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(studio, 'receiver')).toBeVisible();
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Open JSON design').setInputFiles({
    name: 'two-devices.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  await button(studio, 'Deployment').click();
  return {
    studio,
    canvas: studio.getByRole('region', { name: 'Diagram canvas', exact: true }),
    properties: studio.getByRole('region', { name: 'Properties', exact: true }),
  };
}

test('deployment port wiring exposes link settings that determine application latency', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { studio, canvas, properties } = await openDeployment(page, design());
  // An imported design may declare no explicit links yet. Opening it preserves the draft so its missing route can be repaired.
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('alert').filter({ hasText: /Edge.*Core/ })).toBeVisible();
  await expect(studio.getByRole('table', { name: 'Observed workload latency' })).toHaveCount(0);

  const start = button(canvas, 'Network output on Edge');
  await expect(start).toBeVisible();
  await start.press('Enter');
  await button(canvas, 'Network input on Core').press('Enter');
  await field(properties, 'Propagation delay (ms)').fill('7');
  await field(properties, 'Bandwidth (Mbps)').fill('2');
  await expect(field(properties, 'Bidirectional (independent lanes)')).not.toBeChecked();
  await button(properties, 'Save properties').click();
  await expect(button(canvas, /7 ms · 2 Mbps.*Edge.*to Core/)).toBeVisible();
  await a11yCheckpoint(page, 'physical network link properties', audit);

  await button(studio, 'Network settings').click();
  await field(properties, 'Pulse size (bytes)').fill('250');
  await button(properties, 'Save properties').click();
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const timing = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(timing).toBeVisible();
  const headings = await timing.getByRole('columnheader').allTextContents();
  const row = timing.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'pulse', exact: true }) });
  // 2 ms sender + 4 ms logical delay + 7 ms propagation + 1 ms transferring 250 B at 2 Mbps + 3 ms receiver.
  await expect(row.getByRole('cell').nth(headings.indexOf('Mean (ms)') - 1)).toHaveText('17');
  await showAllMeasurements(studio);
  const links = studio.getByRole('table', { name: 'Physical network links', exact: true });
  const linkColumns = await links.getByRole('columnheader').allTextContents();
  const direction = links.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Edge → Core/ }) });
  // One 250 B frame over 20 ms delivers 0.1 Mbps while occupying the lane for one millisecond.
  await expect(direction.getByRole('cell').nth(linkColumns.indexOf('Delivered throughput (Mbps)') - 1)).toHaveText('0.1');
  await expect(direction.getByRole('cell').nth(linkColumns.indexOf('Busy time') - 1)).toHaveText('5%');
});

test('Relay traffic stops when its antenna link is removed and resumes when the link is restored', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await button(studio, 'Deployment').click();
  const uplink = button(canvas, /Mbps.*Antenna.*to Compute/);
  await expect(uplink).toBeVisible();
  await expect(button(canvas, /Mbps.*Compute.*to Operations/)).toBeVisible();

  async function expectTraffic() {
    await button(studio, 'Run simulation').click();
    await showAllMeasurements(studio);
    const links = studio.getByRole('table', { name: 'Physical network links', exact: true });
    await expect(links).toBeVisible();
    const headings = await links.getByRole('columnheader').allTextContents();
    for (const pair of [/Antenna → Compute/, /Compute → Operations/]) {
      const row = links.getByRole('row').filter({ has: page.getByRole('rowheader', { name: pair }) });
      // 80 periodic frames × 8 replications. Every archived batch crosses each hop once.
      await expect(row.getByRole('cell').nth(headings.indexOf('Frames delivered') - 1)).toHaveText('640');
    }
  }
  await expectTraffic();
  await newVersion(studio, 'no-uplink');
  const comparison = await openComparison(studio);
  const table = comparison.getByRole('table', { name: 'Quality attributes by version', exact: true });
  await button(comparison, 'Run and compare').click();
  await expect(table).toBeVisible();

  await button(studio, 'Deployment').click();
  await uplink.press('Enter');
  await button(properties, 'Remove device link').click();
  await expect(uplink).toHaveCount(0);
  await button(studio, 'Results').click();
  await expect(studio.getByRole('table', { name: 'Physical network links', exact: true })).toHaveCount(0);
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('alert').filter({ hasText: /Antenna.*Compute/ })).toBeVisible();
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toHaveCount(0);

  // The open version that cannot run shows its problems; another one is named with its first problem.
  await openComparison(studio);
  await expect(table).toHaveCount(0);
  await button(comparison, 'Run and compare').click();
  await expect(studio.getByRole('alert').filter({ hasText: 'Version “no-uplink” needs a correction before it can run.' })).toBeVisible();
  await expect(studio.getByRole('alert').filter({ hasText: /Antenna.*Compute/ })).toBeVisible();
  await expect(table).toHaveCount(0);
  await openVersion(studio, 'main');
  await openComparison(studio);
  await button(comparison, 'Run and compare').click();
  await expect(studio.getByRole('alert').filter({ hasText: 'Version “no-uplink” needs a correction before it can run: ' })).toBeVisible();
  await expect(table).toHaveCount(0);

  await openVersion(studio, 'no-uplink');
  await button(studio, 'Undo').click();
  await button(studio, 'Deployment').click();
  await expect(uplink).toBeVisible();
  await expectTraffic();
});

test('reconnecting a device link preserves its bandwidth and can be undone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = design();
  model.networkLinks = [{ id: 'uplink', from: 'Edge', to: 'Core', latencyMs: 3, bandwidthMbps: 8, bidirectional: true }];
  const { studio, canvas, properties } = await openDeployment(page, model);
  const link = button(canvas, /3 ms · 8 Mbps.*Edge.*to Core/);
  await expect(link).toBeVisible();
  await link.press('Enter');
  await button(properties, 'Move destination').press('Enter');
  await button(canvas, 'Network input on Spare').press('Enter');
  await expect(button(canvas, /3 ms · 8 Mbps.*Edge.*to Spare/)).toBeVisible();
  await expect(field(properties, 'Bidirectional (independent lanes)')).toBeChecked();
  await button(studio, 'Undo').click();
  await expect(link).toBeVisible();
});

test('a saved Relay without links reloads intact and runs on the site network', async ({ page }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const archived = structuredClone(studioExamples.find(example => example.id === 'relay').model);
  // Earlier saved projects predate explicit physical links and payload sizes; they now use the implicit Local site.
  delete archived.networkLinks;
  delete archived.eventSizes;
  archived.title = 'Relay with my tuned receiver';
  archived.instances.find(instance => instance.id === 'receiver').queue = 3;
  const { studio } = await openDeployment(page, archived);
  await page.reload();
  await expect(studio.getByRole('heading', { name: archived.title, exact: true })).toBeVisible();
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Physical network links', exact: true })
    .getByRole('rowheader', { name: /egress:Antenna · Antenna → Local/ })).toBeVisible();
  await expect(studio.getByRole('alert').filter({ hasText: /Antenna.*Compute/ })).toHaveCount(0);
  await studio.getByText('Model forms', { exact: true }).click();
  await button(studio, 'Model JSON').click();
  expect(JSON.parse(await field(studio, 'Model JSON source').inputValue())).toEqual(archived);
});
