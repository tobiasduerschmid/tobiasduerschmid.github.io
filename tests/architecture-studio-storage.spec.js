const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { openMenu } = require('./helpers/architecture-studio');

const studioUrl = '/SEBook/tools/architecture-studio';

async function openProject(page) {
  if (!await page.getByLabel('Design name', { exact: true }).isVisible()) {
    await openMenu(page);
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

test('an older tab does not overwrite a newer project', async ({ page, context }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const design = title => ({ ...structuredClone(studioExamples[0].model), title });
  const project = {
    project: 1, open: 'second',
    versions: [{ name: 'main', design: design('First version') }, { name: 'second', from: 'main', design: design('Second version') }],
  };
  await page.goto(studioUrl);
  await openProject(page);
  await page.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(project, 'project.arch'));
  await expect(page.getByRole('heading', { name: 'Second version', exact: true })).toBeVisible();
  const olderTab = await context.newPage();
  await olderTab.goto(studioUrl);
  await expect(olderTab.getByRole('heading', { name: 'Second version', exact: true })).toBeVisible();

  await nameDesign(page, 'Newer project revision');
  await nameDesign(olderTab, 'Unsaved local revision');

  await expect(olderTab.getByText(/changed in another tab/i)).toBeVisible();
  await olderTab.reload();
  await expect(olderTab.getByRole('heading', { name: 'Newer project revision', exact: true })).toBeVisible();
  const stored = await studioFiles.readProject(await olderTab.evaluate(() => localStorage.getItem('architecture-studio-draft')));
  expect(stored.versions.map(version => version.design.title)).toEqual(['First version', 'Newer project revision']);
});
