const { expect } = require('@playwright/test');

const studioPath = '/SEBook/tools/architecture-studio';
const button = (area, name) => area.getByRole('button', { name, exact: true });

/** Open the Studio and wait until its default example, the relay, is drawn. */
async function openStudio(page) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  return studio;
}

async function chooseFromProject(studio, choose, title, replace) {
  await studio.getByText('Project', { exact: true }).click();
  await choose();
  // An edited design asks before it is replaced; a fresh page replaces it at once.
  if (replace) await button(studio.page(), 'Replace design').click();
  await expect(studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

/** Replace the open design with a blank one. Pass replace after an edit, to confirm the replacement. */
async function newDesign(studio, { replace = false } = {}) {
  await chooseFromProject(studio, () => button(studio, 'New design').click(), 'Untitled architecture', replace);
}

/** Open an example design by its id and wait for its title. Pass replace after an edit, to confirm the replacement. */
async function loadExample(studio, id, title, { replace = false } = {}) {
  await chooseFromProject(studio, async () => {
    await studio.getByLabel('Example design', { exact: true }).selectOption(id);
    await button(studio, 'Load example').click();
  }, title, replace);
}

/** Open the Results disclosure that holds every measurement table, once the results are shown. */
async function showAllMeasurements(studio) {
  const measurements = studio.locator('[data-studio-all-measurements]');
  await expect(measurements).toBeVisible();
  if (!await measurements.evaluate(disclosure => disclosure.open)) {
    await measurements.getByText('All measurements', { exact: true }).click();
  }
  await expect(measurements).toHaveAttribute('open', '');
}

module.exports = { loadExample, newDesign, openStudio, showAllMeasurements };
