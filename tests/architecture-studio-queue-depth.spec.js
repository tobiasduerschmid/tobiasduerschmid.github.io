// Results' Queue depth over time: each waiting place's deepest point, its first loss, and its depth over time, as a
// strip with the same numbers in text.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, studioAudit, useDarkMode } = require('./helpers/architecture-studio');

/** A worker with 4 waiting places and 10 ms of work, sent a request every 2 ms from 0 until 100 ms. */
const crowdedWorker = {
  version: 1, title: 'Crowded worker',
  types: [{ id: 'Worker', inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] }],
  instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 4 }],
  hosts: [{ id: 'cpu', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }], connections: [],
  workloads: [{ id: 'jobs', target: 'worker.take', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 2,
    untilMs: 100, deadlineMs: 1000 }],
  experiment: { horizonMs: 200, replications: 1, seed: 1 },
};

test('Results show how deep each queue got, when it first lost an item, and its depth over time', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(crowdedWorker));
  await expect(studio.getByRole('heading', { name: crowdedWorker.title, exact: true })).toBeVisible();
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await chooseView(studio, 'Results');

  const places = studio.getByRole('table', { name: 'Waiting places', exact: true });
  const row = places.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'worker', exact: true }) });
  await expect(row.getByRole('cell')).toHaveText(['4', '4', '8 ms', '12 ms', /deepest 4 of 4|Depth in each 4 ms step/]);
  await expect(row.getByRole('img', { name: 'worker: deepest 4 of 4, in 4 ms steps from 0 ms.' })).toBeVisible();
  await row.getByText('Depth in each 4 ms step', { exact: true }).click();
  await expect(row.getByText(/^0 ms: 1 · 4 ms: 3 · /)).toBeVisible();
  await a11yCheckpoint(page, 'Queue depth over time', studioAudit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'Queue depth over time, dark', studioAudit);
});
