// A warm spare (passive redundancy): added from the tactic catalog's Passive redundancy card, standing by in the
// availability bands, and taking over when the watchdog suspects the worker whose host went down.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, contrastRatio, openMenu, openStudio, studioAudit, useDarkMode } = require('./helpers/architecture-studio');
const { gatedDesign } = require('../scripts/tests/helpers/architecture-studio-watch-models.js');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const tacticForm = studio => studio.locator('[data-studio-tactic-form]');

/**
 * A heartbeat-watched worker behind a gate on host `Machine`, the watchdog on `Monitor`, and an idle host `Spare`
 * linked to both: room for a warm spare on another host.
 */
function spareReadyDesign() {
  const design = gatedDesign({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, mttfMs: null, startupMs: 300, horizonMs: 20000,
    monitorHost: { mttfMs: null, mttrMs: null } });
  design.title = 'Gated worker with a spare host';
  design.hosts.push({ id: 'Spare', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  const link = (id, from, to) => ({ id, from, to, latencyMs: 0, bandwidthMbps: 1000, bidirectional: true });
  design.networkLinks.push(link('spare-machine', 'Spare', 'Machine'), link('spare-monitor', 'Spare', 'Monitor'));
  return design;
}

async function openDesign(page, model) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

/** The cell of `column` in the row headed `rowName` of `table`. */
async function cell(table, rowName, column) {
  await expect(table).toBeVisible();
  const headings = await table.getByRole('columnheader').allTextContents();
  expect(headings, `${column} is a column`).toContain(column);
  return table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: rowName, exact: true }) })
    .getByRole('cell').nth(headings.indexOf(column) - 1);
}

test('a warm spare is added, stands by and takes over', async ({ page }) => {
  const studio = await openDesign(page, spareReadyDesign());

  // The worker's host goes down at 5 s and stays down.
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Machine').click();
  await properties(studio).getByText('Failure and repair', { exact: true }).click();
  await button(properties(studio), 'Add outage at a set time').click();
  await field(properties(studio), 'Starts at (ms)').fill('5000');
  await field(properties(studio), 'Lasts (ms)').fill('100000');
  await button(properties(studio), 'Save properties').click();

  await openMenu(studio, 'Styles and tactics');
  await studio.getByText('Tactic catalog', { exact: true }).click();
  await studio.getByText(/^Recover from faults · \d+ tactics$/).click();
  const card = studio.getByRole('listitem', { name: 'Passive redundancy', exact: true });
  await button(card, 'Use this tactic: Passive redundancy').click();

  const form = tacticForm(studio);
  await field(form, 'Target instance').selectOption('worker');
  await field(form, 'Ingress connection').selectOption('handoff');
  // The form starts with one replica row; it becomes the warm spare.
  const replica = form.getByRole('group', { name: 'Replica 1', exact: true });
  await field(replica, 'Replica ID').fill('spare');
  await field(replica, 'Replica host').selectOption('Spare');
  await field(replica, 'Warm spare').check();
  await expect(form.getByRole('group', { name: /^Replica \d+$/ })).toHaveCount(1);
  await a11yCheckpoint(page, 'tactic form with a warm spare', studioAudit);
  await button(form, 'Preview tactic').click();
  await expect(form.getByRole('status')).toHaveText('Tactic preview ready.');
  await button(form, 'Apply tactic').click();
  await expect(button(studio, 'Applied replicate and distribute · tactic-1')).toBeVisible();
  await run(studio);
  await chooseView(studio, 'Results');

  const legend = studio.getByRole('list', { name: 'Legend', exact: true });
  await expect(legend.getByRole('listitem').filter({ hasText: 'Standing by' })).toHaveCount(1);
  await expect(legend.getByRole('listitem').filter({ hasText: 'Takeover' })).toHaveCount(1);
  const spares = studio.getByRole('table', { name: 'Warm spares', exact: true });
  await expect(await cell(spares, 'worker', 'Takeovers')).toHaveText('1');
  const takeover = studio.getByRole('img', { name: /^Takeover of spare by monitor at [\d,.]+ ms$/ });
  await expect(takeover).toHaveCount(1);
  await a11yCheckpoint(page, 'availability results with a warm spare', studioAudit);

  // The standing-by pattern is a dotted outline that stands out from its fill in both themes (WCAG 1.4.11). The band
  // is hidden from assistive technology, which reads the interval table, so the segment is found by its state class.
  const standby = studio.locator('.studio-availability-segments > .is-standby').first();
  const outlineContrast = () => standby.evaluate(element => {
    const style = getComputedStyle(element);
    return [style.borderTopColor, style.backgroundColor];
  });
  expect(contrastRatio(...await outlineContrast())).toBeGreaterThanOrEqual(3);
  await useDarkMode(page);
  await expect(takeover).toBeVisible();
  expect(contrastRatio(...await outlineContrast())).toBeGreaterThanOrEqual(3);
});

/** The design with the warm spare already applied as a saved tactic. */
function withWarmSpare() {
  return { ...spareReadyDesign(), title: 'Gated worker with a warm spare', tacticApplications: [{ id: 'warmSpare', request: {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', replicas: [{ id: 'spare', host: 'Spare', standby: true }],
  } }] };
}

test('Deployment draws the warm spare on its host as standing by, and a replicated component can still be selected', async ({ page }) => {
  const studio = await openDesign(page, withWarmSpare());
  await chooseView(studio, 'Deployment');
  const spare = canvas(studio).locator('[data-diagram-node="replica:spare"]');
  await expect(spare).toContainText('«warm spare»');
  await expect(spare).toContainText('Stands by for worker');
  // The tactic places the copy, not the student: its card is text, with nothing to edit.
  await expect(spare.getByRole('button')).toHaveCount(0);
  await a11yCheckpoint(page, 'Deployment with a warm spare', studioAudit);

  for (const name of ['worker', 'gate']) {
    await button(canvas(studio), name).click();
    await expect(field(properties(studio), 'Instance ID'), `${name} is selected`).toHaveValue(name);
    await button(canvas(studio), name).press('Enter');
    await expect(field(properties(studio), 'Instance ID')).toHaveValue(name);
  }
});
