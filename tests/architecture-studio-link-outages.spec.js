// A network link's outage at a set time: added in the link's Properties, reported in Results, written in the text form.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, studioAudit } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, label) => area.getByLabel(label, { exact: true });
const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const passOn = id => ({ id, inputs: [{ id: 'take', event: 'Reading' }], outputs: [{ id: 'send', event: 'Reading' }],
  handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: ['send'] }] }] });

/** A sensor on host a sends a reading every 10 ms over link wire to a display on host b. */
const wired = {
  version: 1, title: 'Wired readings',
  types: [passOn('Sensor'), passOn('Display')],
  instances: [{ id: 'sensor', type: 'Sensor', host: 'a', queue: 8 }, { id: 'display', type: 'Display', host: 'b', queue: 8 }],
  hosts: [host('a'), host('b')],
  connections: [{ id: 'readings', from: 'sensor.send', to: 'display.take', mode: 'queue', delayMs: 0 }],
  networkLinks: [{ id: 'wire', from: 'a', to: 'b', latencyMs: 1, bandwidthMbps: 1000, bidirectional: true }],
  workloads: [{ id: 'readings', target: 'sensor.take', completion: 'display.send', schedule: 'periodic', startMs: 0, intervalMs: 10,
    untilMs: 100, deadlineMs: 5 }],
  experiment: { horizonMs: 200, replications: 1, seed: 5 },
};

test('an outage at a set time on a link is added in its Properties and reported in Results', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(wired));
  await expect(studio.getByRole('heading', { name: wired.title, exact: true })).toBeVisible();
  await chooseView(studio, 'Deployment');
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, /^1 ms · 1000 Mbps/).click();
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await properties.getByText('Outages', { exact: true }).click();
  await button(properties, 'Add outage at a set time').click();
  const row = properties.getByRole('group', { name: 'Outage at a set time 1', exact: true });
  await field(row, 'Starts at (ms)').fill('20');
  await field(row, 'Lasts (ms)').fill('30');
  await a11yCheckpoint(page, 'link with an outage at a set time', studioAudit);
  await button(properties, 'Save properties').click();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await chooseView(studio, 'Results');
  await expect(studio.getByText('Outage of link wire from 20 ms to 50 ms: messages that reached it waited and crossed once it was back.',
    { exact: true })).toBeVisible();

  await openMenu(studio, 'Model DSL');
  await expect(field(studio.getByRole('region', { name: 'Model DSL', exact: true }), 'Model DSL source'))
    .toHaveValue(/Link wire \{[^}]*Outage At 20 ms For 30 ms;/);
});
