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

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The Version control's summary, which names the open version. */
const versionSummary = (studio, name) => studio.getByText(new RegExp(`^Version: ${escapeRegExp(name)}$`));

/** Open the Version panel, unless it is open, and return its radio group of versions. */
async function showVersions(studio) {
  const versions = studio.getByRole('group', { name: 'Versions', exact: true });
  if (!await versions.isVisible()) await studio.getByText(/^Version: /).click();
  await expect(versions).toBeVisible();
  return versions;
}

/** Close the Version panel, as a student does before working on the design it covers. */
async function closeVersions(studio) {
  const versions = studio.getByRole('group', { name: 'Versions', exact: true });
  if (await versions.isVisible()) await studio.getByText(/^Version: /).click();
  await expect(versions).toBeHidden();
}

/**
 * Make a new version of the open one, with an optional note, and wait until it is open. A design of one version
 * shows no Version control, so its first new version is made under Project; later ones in the Version panel.
 */
async function newVersion(studio, name, { note } = {}) {
  if (await studio.getByText(/^Version: /).isVisible()) await showVersions(studio);
  else await studio.getByText('Project', { exact: true }).click();
  await button(studio, 'New version from this one').click();
  await studio.getByLabel('Version name', { exact: true }).fill(name);
  if (note !== undefined) await studio.getByLabel('Note (optional)', { exact: true }).fill(note);
  await button(studio, 'Create version').click();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Open the version `name` from the Version panel, wait until it is open, and close the panel. */
async function openVersion(studio, name) {
  const versions = await showVersions(studio);
  await versions.getByRole('radio', { name, exact: true }).check();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Rename the open version to `name` in the Version panel and wait until the control names it. */
async function renameOpenVersion(studio, name) {
  await showVersions(studio);
  await button(studio, 'Rename').click();
  await studio.getByLabel('Version name', { exact: true }).fill(name);
  await button(studio, 'Rename version').click();
  await expect(versionSummary(studio, name)).toBeVisible();
  await closeVersions(studio);
}

/** Delete the open version, confirming in the dialog, and wait for the status that names it. */
async function deleteOpenVersion(studio, name) {
  await showVersions(studio);
  await button(studio, 'Delete').click();
  await button(studio.page().getByRole('dialog', { name: `Delete version ${name}?` }), 'Delete version').click();
  await expect(studio.getByRole('status').filter({ hasText: `Deleted version ${name}.` })).toBeVisible();
}

module.exports = {
  closeVersions, deleteOpenVersion, loadExample, newDesign, newVersion, openStudio, openVersion, renameOpenVersion, showAllMeasurements,
  showVersions, versionSummary,
};
