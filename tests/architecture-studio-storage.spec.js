const { test, expect } = require('@playwright/test');

const studioUrl = '/SEBook/tools/architecture-studio';

async function openProject(page) {
  if (!await page.getByLabel('Design name', { exact: true }).isVisible()) {
    await page.getByText('Project', { exact: true }).click();
  }
}

async function nameDesign(page, name) {
  await openProject(page);
  await page.getByLabel('Design name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save design name', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('an older browser tab keeps its local edits without replacing a newer saved design', async ({ page, context }) => {
  await page.goto(studioUrl);
  await nameDesign(page, 'Shared starting design');
  const olderTab = await context.newPage();
  await olderTab.goto(studioUrl);
  await openProject(olderTab);
  await expect(olderTab.getByLabel('Design name', { exact: true })).toHaveValue('Shared starting design');

  await nameDesign(page, 'Newer saved revision');
  await nameDesign(olderTab, 'Unsaved local revision');

  await expect(olderTab.getByText(/changed in another tab/i)).toBeVisible();
  await olderTab.reload();
  await openProject(olderTab);
  await expect(olderTab.getByLabel('Design name', { exact: true })).toHaveValue('Newer saved revision');
});
