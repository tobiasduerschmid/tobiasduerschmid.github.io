// Back in the views panel returns to the place the student looked at before (a view, a sheet, a nested scope). It is
// navigation history, not Undo: it never changes the design.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, closeMenu, openMenu, openStudio, paletteTool, viewButton } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
// The history Back sits at the left end of the views panel; the breadcrumb's Back to <parent> is a different control.
const viewsPanel = studio => studio.locator('[data-studio-float="views"]');
const historyBack = (studio, name) => button(viewsPanel(studio), name);
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });

async function readDesign(studio) {
  const downloader = studio.page().waitForEvent('download');
  await openMenu(studio, 'Download DSL');
  const stream = await (await downloader).createReadStream();
  const buffers = [];
  for await (const chunk of stream) buffers.push(chunk);
  await closeMenu(studio);
  return studioFiles.readDesign(Buffer.concat(buffers).toString());
}

test('Back returns to the previous view without changing the design', async ({ page }) => {
  const studio = await openStudio(page);
  const undo = button(studio, 'Undo');
  const design = await readDesign(studio);
  await expect(historyBack(studio, 'Back')).toHaveAttribute('aria-disabled', 'true');

  // Navigation never records a design edit, so Undo stays disabled at every step.
  const undoStaysDisabled = () => expect(undo).toHaveAttribute('aria-disabled', 'true');

  await chooseView(studio, 'Deployment');
  await expect(historyBack(studio, 'Back to Architecture')).toBeVisible();
  await undoStaysDisabled();
  await openMenu(studio, 'Styles and tactics');
  await expect(studio.getByRole('heading', { name: 'Styles and tactics', exact: true })).toBeVisible();
  await undoStaysDisabled();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await undoStaysDisabled();

  const back = historyBack(studio, 'Back to Styles and tactics');
  await back.click();
  await expect(studio.getByRole('heading', { name: 'Styles and tactics', exact: true })).toBeVisible();
  await expect(historyBack(studio, 'Back to Deployment')).toBeFocused();
  await undoStaysDisabled();
  await historyBack(studio, 'Back to Deployment').click();
  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await undoStaysDisabled();
  await historyBack(studio, 'Back to Architecture').click();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'receiver')).toBeVisible();

  const spent = historyBack(studio, 'Back');
  await expect(spent).toHaveAttribute('aria-disabled', 'true');
  await expect(spent).toBeVisible();
  await undoStaysDisabled();
  expect(await readDesign(studio)).toEqual(design);
});

test('Back from a component behavior returns to the Architecture with the component selected', async ({ page }) => {
  const studio = await openStudio(page);
  const decoder = button(canvas(studio), 'decoder1');
  await decoder.click();
  await button(studio.getByRole('region', { name: 'Properties', exact: true }), 'Open behavior').click();
  await expect(button(canvas(studio), 'decode')).toBeVisible();

  await historyBack(studio, 'Back to Architecture').click();
  await expect(decoder).toBeVisible();
  await expect(decoder).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('navigation', { name: 'Scope', exact: true })).toHaveCount(0);
  await expect(historyBack(studio, 'Back')).toHaveAttribute('aria-disabled', 'true');
  await expect(studio.getByRole('heading', { name: 'Architecture', exact: true })).toBeFocused();
});

test('Back skips a scope an Undo removed, so every press changes the place and names a reachable one', async ({ page }) => {
  const studio = await openStudio(page);
  const diagramTitle = studio.locator('[data-studio-diagram-title]');
  await chooseView(studio, 'Components');
  await (await paletteTool(studio, 'Assembly')).press('Enter');
  await expect(diagramTitle).toHaveText('Assembly1');
  await button(studio, 'Undo').click();
  await expect(diagramTitle).toHaveText('Components');
  await chooseView(studio, 'Deployment');

  // Assembly1 no longer exists: Back names Components, the last place that still does.
  await historyBack(studio, 'Back to Components').click();
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
  await expect(diagramTitle).toHaveText('Components');
  await historyBack(studio, 'Back to Architecture').click();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(historyBack(studio, 'Back')).toHaveAttribute('aria-disabled', 'true');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });

  test('Back is at least 44 by 44 px, and on a phone shows once there is somewhere to go back to', async ({ page }) => {
    const studio = await openStudio(page);
    // The phone's one top bar keeps its room for the View menu while Back leads nowhere.
    await expect(historyBack(studio, 'Back')).toBeHidden();
    await chooseView(studio, 'Deployment');
    const box = await historyBack(studio, 'Back to Architecture').boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
