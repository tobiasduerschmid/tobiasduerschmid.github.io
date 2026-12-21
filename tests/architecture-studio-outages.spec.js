// A host's outage at a set time: added in the host's Failure and repair, shown in the availability results, and kept
// when the host is saved again through Deployment forms.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, studioAudit } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const outageRow = (area, number) => area.getByRole('group', { name: `Outage at a set time ${number}`, exact: true });

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

/** The relay example's host Compute selected in Deployment, with its Failure and repair open. */
async function computeFailures(page) {
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').click();
  await properties(studio).getByText('Failure and repair', { exact: true }).click();
  return studio;
}

/** The row of `table` headed by `rowName` whose cells start with `cells`. */
const tableRow = (table, cells) => table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: cells[0], exact: true }) })
  .filter({ hasText: cells.slice(1).join('') });

test('an outage at a set time shows in the availability results', async ({ page }) => {
  const studio = await computeFailures(page);
  const panel = properties(studio);
  await button(panel, 'Add outage at a set time').click();
  await field(outageRow(panel, 1), 'Starts at (ms)').fill('2000');
  await field(outageRow(panel, 1), 'Lasts (ms)').fill('1000');
  await expect(panel.getByText('An outage at a set time is the same in every run.', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'host with an outage at a set time', studioAudit);
  await button(panel, 'Save properties').click();
  await run(studio);

  await expect(studio.getByText('Outage of Compute from 2,000 ms to 3,000 ms.', { exact: true })).toBeVisible();
  const intervals = studio.getByRole('table', { name: 'Availability intervals, first run', exact: true });
  await expect(tableRow(intervals, ['decoder1', 'Host down', '2,000', '3,000'])).toHaveCount(1);
  const availability = studio.getByRole('table', { name: 'Availability', exact: true });
  const decoder = availability.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'decoder1', exact: true }) });
  const headings = await availability.getByRole('columnheader').allTextContents();
  // Failures count over all runs: the relay runs 8 times, and the outage takes the host down once in each.
  await expect(decoder.getByRole('cell').nth(headings.indexOf('Failures') - 1)).toHaveText('8');

  // The older form keeps the outage when the host is saved unchanged.
  await openMenu(studio, 'Deployment forms');
  await field(studio, 'Host to edit').selectOption('Compute');
  await button(studio.getByRole('form', { name: 'Hosts', exact: true }), 'Save host').click();
  await openMenu(studio, 'Model DSL');
  await expect(field(studio.getByRole('region', { name: 'Model DSL', exact: true }), 'Model DSL source'))
    .toHaveValue(/Host Compute \{[^}]*Outage At 2000 ms For 1000 ms;/);
});

test('an outage row is added, filled and removed with the keyboard alone', async ({ page }) => {
  const studio = await computeFailures(page);
  const panel = properties(studio);
  const add = button(panel, 'Add outage at a set time');
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(field(outageRow(panel, 1), 'Starts at (ms)')).toBeFocused();
  await page.keyboard.type('500');
  await page.keyboard.press('Tab');
  await expect(field(outageRow(panel, 1), 'Lasts (ms)')).toBeFocused();
  await page.keyboard.type('250');
  await page.keyboard.press('Tab');
  await expect(button(panel, 'Remove outage at a set time 1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(outageRow(panel, 1)).toHaveCount(0);
  await expect(add).toBeFocused();
});
