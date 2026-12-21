// A host's scheduling policy and a workload's priority: chosen in Properties, reported in Results, and kept when the
// record is saved again through the older Model forms, which show their own copy of every field.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, showAllMeasurements, studioAudit } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });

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

/** The open design as Model DSL source. */
async function designSource(studio) {
  await openMenu(studio, 'Model DSL');
  return field(studio.getByRole('region', { name: 'Model DSL', exact: true }), 'Model DSL source');
}

test('a host schedules by earliest deadline and the results say so', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').click();
  const panel = properties(studio);
  await expect(field(panel, 'Scheduling')).toHaveValue('arrival');
  await field(panel, 'Scheduling').selectOption({ label: 'Earliest deadline first' });
  await a11yCheckpoint(page, 'host scheduling field', studioAudit);
  await button(panel, 'Save properties').click();
  await run(studio);
  await showAllMeasurements(studio);
  const hosts = studio.getByRole('table', { name: 'Simulated host metrics', exact: true });
  await expect(await cell(hosts, 'Compute', 'Scheduling')).toHaveText('Earliest deadline first');
  await expect(await cell(hosts, 'Antenna', 'Scheduling')).toHaveText('First come, first served');

  // The older form shows the policy and keeps it when the host is saved unchanged.
  await openMenu(studio, 'Deployment forms');
  await field(studio, 'Host to edit').selectOption('Compute');
  const forms = studio.getByRole('form', { name: 'Hosts', exact: true });
  await expect(field(forms, 'Scheduling')).toHaveValue('deadline');
  await button(forms, 'Save host').click();
  await expect(await designSource(studio)).toHaveValue(/Host Compute \{[^}]*Scheduling deadline;/);
});

test('a workload’s priority is kept when the workload is saved through Workload forms', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Workloads');
  await button(canvas(studio), 'contact').click();
  const panel = properties(studio);
  await expect(field(panel, 'Priority')).toHaveValue('');
  await field(panel, 'Priority').fill('4');
  await button(panel, 'Save properties').click();

  await openMenu(studio, 'Workload forms');
  await field(studio, 'Workload to edit').selectOption('contact');
  const forms = studio.getByRole('form', { name: 'Workloads', exact: true });
  await expect(field(forms, 'Priority')).toHaveValue('4');
  await button(forms, 'Save workload').click();
  await expect(await designSource(studio)).toHaveValue(/Workload contact \{[^}]*Priority 4;/);
});

test('Show where to change it for Schedule resources focuses Scheduling', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').click();
  await openMenu(studio, 'Styles and tactics');
  await studio.getByText('Tactic catalog', { exact: true }).click();
  // The catalog opens on the category of the selected element's tactics: for a host, Manage resources.
  const tactic = studio.getByRole('listitem', { name: 'Schedule resources', exact: true });
  await button(tactic, 'Show where to change it: Schedule resources').click();
  await expect(field(properties(studio), 'Host ID')).toHaveValue('Compute');
  await expect(field(properties(studio), 'Scheduling')).toBeFocused();
});
