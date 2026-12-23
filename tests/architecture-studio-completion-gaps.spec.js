// A workload's outcome card gives the longest gap between completions beside its latency, and each milestone its own.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, studioAudit } = require('./helpers/architecture-studio');

/** A request every 10 ms to a worker that takes 1 ms, on a host that is down from 50 to 80 ms. */
const interrupted = {
  version: 1, title: 'Interrupted updates',
  types: [{ id: 'Worker', inputs: [{ id: 'take', event: 'Update' }], outputs: [{ id: 'done', event: 'Update' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['done'] }] }] }],
  instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 4 }],
  hosts: [{ id: 'cpu', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, outages: [{ atMs: 50, forMs: 30 }] }],
  connections: [],
  workloads: [{ id: 'updates', target: 'worker.take', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 10,
    untilMs: null, deadlineMs: 50, observations: [{ id: 'shown', output: 'worker.done', deadlineMs: 50 }] }],
  experiment: { horizonMs: 200, replications: 1, seed: 3 },
};

test('the outcome card names the longest gap between completions and where it began', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(interrupted));
  await expect(studio.getByRole('heading', { name: interrupted.title, exact: true })).toBeVisible();
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await chooseView(studio, 'Results');
  const card = studio.getByRole('article', { name: 'updates', exact: true });
  const metric = card.getByRole('term').filter({ hasText: 'Longest gap between completions' });
  await expect(metric).toBeVisible();
  await expect(card.getByRole('definition').filter({ hasText: '40 ms, from 41 ms' })).toBeVisible();
  await expect(card.getByRole('list', { name: 'Output milestones' })).toContainText('shown · ');
  await expect(card.getByRole('list', { name: 'Output milestones' })).toContainText('longest gap 40 ms, from 41 ms');
  await a11yCheckpoint(page, 'Longest gap between completions', studioAudit);
});
