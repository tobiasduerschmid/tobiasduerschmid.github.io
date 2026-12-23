// A component's crash at a set time: added in the component's Failure and startup (Availability view), shown in the
// availability results, and written in the text form.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, studioAudit } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const crashRow = (area, number) => area.getByRole('group', { name: `Crash at a set time ${number}`, exact: true });

test('a crash at a set time is added in Failure and startup and shows in the availability results', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Availability');
  await button(canvas(studio), 'decoder1').click();
  const panel = properties(studio);
  await button(panel, 'Add crash at a set time').click();
  await field(crashRow(panel, 1), 'Crashes at (ms)').fill('2000');
  await field(crashRow(panel, 1), 'Restarted after (ms)').fill('1000');
  await expect(panel.getByText('A crash at a set time is the same in every run; its host stays up.', { exact: true })).toBeVisible();
  // Scoped to the form: selecting decoder1 in Availability overlaps its toolbar's Delete and Actions buttons, a
  // target-size finding that predates this feature (reported separately).
  await a11yCheckpoint(page, 'component with a crash at a set time', { ...studioAudit, include: '[data-studio-float="properties"]' });
  await button(panel, 'Save properties').click();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();

  await expect(studio.getByText('Crash of decoder1 from 2,000 ms to 3,000 ms.', { exact: true })).toBeVisible();
  const intervals = studio.getByRole('table', { name: 'Availability intervals, first run', exact: true });
  await expect(intervals.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'decoder1', exact: true }) })
    .filter({ hasText: /Failed, not yet detected2,0003,000/ })).toHaveCount(1);

  await openMenu(studio, 'Model DSL');
  await expect(field(studio.getByRole('region', { name: 'Model DSL', exact: true }), 'Model DSL source'))
    .toHaveValue(/Component decoder1 : Decoder \{[^}]*Crash At 2000 ms For 1000 ms;/);
});
