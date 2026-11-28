const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

async function review(page) {
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace' });
  await studio.getByText('Analysis', { exact: true }).click();
  await studio.getByRole('button', { name: 'Architecture review', exact: true }).click();
  return studio.getByRole('region', { name: 'Architecture review', exact: true });
}

async function openMuseum(page) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace' });
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Example design', { exact: true }).selectOption('museum-workflow');
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: /Museum catalogue/ })).toBeVisible();
  return studio;
}

test('a fork/join claim checks its two assigned branches and exposes the operative style definition', async ({ page }) => {
  const studio = await openMuseum(page);
  await studio.getByText('Analysis', { exact: true }).click();
  await studio.getByRole('button', { name: 'Styles and tactics' }).click();
  const styles = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await styles.getByLabel('Saved style claim').selectOption('fork-join');
  await styles.getByRole('button', { name: 'Check style' }).click();
  await expect(styles.getByText('No style violations.', { exact: true })).toBeVisible();
  await styles.getByLabel('Branch role').selectOption('rights');
  await styles.getByRole('button', { name: 'Check style' }).click();
  await expect(styles).toContainText(/at least 2 .*role branch/i);
  await styles.getByRole('button', { name: 'Inspect style definition' }).click();
  const definitions = studio.getByRole('region', { name: 'Definitions', exact: true });
  await expect(definitions).toContainText(/correlated-join/);
});

test('a style example supplies current measured evidence for a documented quality scenario', async ({ page }) => {
  const studio = await openMuseum(page);
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await expect(studio.getByText('Simulation complete.', { exact: true })).toBeVisible();

  const panel = await review(page);
  await panel.getByLabel('Record kind').selectOption('scenarios');
  for (const [field, value] of [
    ['Record ID', 'Clearance'], ['Source of stimulus', 'Registrar'], ['Stimulus', 'Painting submitted'],
    ['Environment', 'Catalogue open'], ['Affected artifact', 'Exhibit listing'],
    ['Expected response', 'List once both approvals arrive'], ['Response measure', 'Within 10 ms'],
  ]) await panel.getByLabel(field, { exact: true }).fill(value);
  await panel.getByLabel('Workload for evidence').selectOption('painting');
  await panel.getByRole('button', { name: 'Save record' }).click();
  await expect(panel).toContainText(/Clearance.*painting.*1 of 1 eligible originals on time.*mean 8 ms/);
  await panel.getByLabel('Response measure').fill('Original exhibit to listing within 10 ms');
  await panel.getByRole('button', { name: 'Save record' }).click();
  await expect(panel).toContainText(/mean 8 ms/);
});

test('a designer can document a module allocation, find a broken dependency and repair it across reload', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const panel = await review(page);
  await panel.getByLabel('Record kind').selectOption('modules');
  await panel.getByLabel('Record ID').fill('Console');
  await panel.getByLabel('Logical layer (1 is the base)').fill('3');
  await panel.getByLabel('Uses modules').fill('Archive');
  await panel.getByLabel('Responsible team').fill('Ground operations');
  await panel.getByRole('button', { name: 'Save record' }).click();
  await expect(panel).toContainText(/Module Archive is missing/);
  await page.reload();
  const reopened = await review(page);
  await reopened.getByLabel('Record kind').selectOption('modules');
  await reopened.getByLabel('Saved record').selectOption('Console');
  await expect(reopened.getByLabel('Responsible team')).toHaveValue('Ground operations');
  await reopened.getByLabel('Saved record').selectOption('');
  await reopened.getByLabel('Record ID').fill('Archive');
  await reopened.getByLabel('Logical layer (1 is the base)').fill('2');
  await reopened.getByRole('button', { name: 'Save record' }).click();
  await expect(reopened).toContainText(/record references and layer rules pass/i);
  await a11yCheckpoint(page, 'Static module dependencies in Architecture review', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
});
