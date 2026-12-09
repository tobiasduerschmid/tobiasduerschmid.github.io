const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, menuToggle, openMenu, openStudio, viewButton } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
// The Properties card, or on a phone the Properties sheet (a modal dialog).
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true })
  .or(studio.getByRole('dialog', { name: 'Properties', exact: true }));
const views = studio => studio.getByRole('group', { name: 'Studio views', exact: true });
/** The site's top bar, which the book page shows above the workspace and full screen hides. */
const siteBar = page => page.getByRole('navigation', { name: 'Main navigation', exact: true });
/** The accessible name of the element the browser shows in its own full screen, or null. */
const browserFullScreen = page => page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label') ?? null);

/** The Studio covers the whole viewport, and its diagram reaches down to the canvas panel at the bottom. */
async function expectFillsScreen(page, studio) {
  const viewport = page.viewportSize();
  await expect.poll(() => studio.boundingBox()).toEqual({ x: 0, y: 0, width: viewport.width, height: viewport.height });
  // The workspace inside the Studio scrolls; at its end the bottom panels sit on the screen's bottom edge.
  await studio.locator('[data-studio-workspace]').evaluate(workspace => { workspace.scrollTop = workspace.scrollHeight; });
  const diagram = await canvas(studio).boundingBox();
  const bottomPanel = await studio.getByRole('group', { name: 'Canvas', exact: true }).boundingBox();
  expect(bottomPanel.y + bottomPanel.height, 'the canvas panel sits at the bottom').toBeGreaterThan(viewport.height - 24);
  // Between the canvas and the canvas panel sit at most the Diagram notation disclosure and the panels' padding.
  expect(bottomPanel.y - (diagram.y + diagram.height), 'the diagram fills the rest of the screen').toBeLessThan(100);
  expect(diagram.height, 'the diagram keeps at least half the screen').toBeGreaterThanOrEqual(viewport.height / 2);
}

test('full screen gives the whole screen to the workspace in every view and returns to the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const pageHeight = (await canvas(studio).boundingBox()).height;

  await button(studio, 'Full screen').click();
  await expect.poll(() => browserFullScreen(page), 'the browser shows the workspace in its own full screen').toBe('Architecture Studio workspace');
  await expectFillsScreen(page, studio);
  await expect(siteBar(page)).toBeHidden();
  await a11yCheckpoint(page, 'Architecture Studio full screen', audit);

  await chooseView(studio, 'Results');
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect.poll(() => studio.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  await chooseView(studio, 'Architecture');
  await expectFillsScreen(page, studio);

  await button(studio, 'Exit full screen').click();
  await expect.poll(() => browserFullScreen(page)).toBeNull();
  await expect(siteBar(page)).toBeVisible();
  await expect(button(studio, 'Full screen')).toBeFocused();
  await expect.poll(async () => (await canvas(studio).boundingBox()).height).toBe(pageHeight);
});

test('without the browser Fullscreen API the workspace fills the window and Escape leaves it after closing Find', async ({ page }) => {
  // Safari on iPhone has no element full screen; the Studio covers the window instead.
  await page.addInitScript(() => {
    delete Element.prototype.requestFullscreen;
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
  });
  await page.setViewportSize({ width: 390, height: 760 });
  const studio = await openStudio(page);

  await button(studio, 'Full screen').click();
  await expectFillsScreen(page, studio);
  await expect(siteBar(page)).toBeHidden();

  // On a phone Find heads the Menu: Escape closes Find, then the Menu, then the full screen.
  await openMenu(studio, 'Find');
  const find = page.getByRole('dialog', { name: 'Find in design' });
  await expect(find).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(find).toBeHidden();
  await expect(button(studio, 'Exit full screen'), 'Escape closed Find first').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
  await expect(button(studio, 'Exit full screen'), 'then the Menu').toBeVisible();

  await page.keyboard.press('Escape');
  await expect(button(studio, 'Full screen')).toBeVisible();
  await expect(siteBar(page)).toBeVisible();
});

test('narrow full screen keeps editing controls visible and opens Properties on demand', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await openStudio(page);
  await expect(siteBar(page)).toBeVisible();
  await button(studio, 'Full screen').click();
  await expect(siteBar(page)).toBeHidden();
  await expect(menuToggle(studio)).toBeInViewport();
  for (const name of ['View: Architecture', 'Run simulation', 'Undo', 'Redo', 'Fit diagram', 'Add']) {
    await expect(button(studio, name), `${name} is on the screen`).toBeInViewport();
  }

  await openMenu(studio, 'Find');
  const query = studio.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill('decoder1');
  await query.press('Enter');
  const drawer = button(studio.getByRole('group', { name: 'decoder1 actions', exact: true }), 'Properties');
  await expect(drawer).toHaveAttribute('aria-expanded', 'false');
  await expect(properties(studio)).toBeHidden();
  await drawer.click();
  const instanceId = properties(studio).getByLabel('Instance ID');
  await expect(instanceId).toHaveValue('decoder1');
  await expect(instanceId).toBeInViewport({ ratio: 1 });
  await a11yCheckpoint(page, 'Architecture Studio full screen properties', audit);
  await button(properties(studio), 'Close properties').click();
  await expect(drawer).toBeFocused();
  await expect(properties(studio)).toBeHidden();

  // Out of full screen the phone keeps Properties on demand.
  await button(studio, 'Exit full screen').click();
  await expect(siteBar(page)).toBeVisible();
  await expect(properties(studio)).toBeHidden();
  await drawer.click();
  await expect(properties(studio).getByLabel('Instance ID')).toBeInViewport({ ratio: 1 });
});

test('on a phone the views wait in the View menu, which opens inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await openStudio(page);
  await expect(views(studio)).toBeHidden();
  const fold = button(studio, 'View: Architecture');
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await fold.click();
  const tabs = views(studio).getByRole('button');
  await expect(tabs).toHaveCount(7);
  await expect(button(views(studio), 'Requirements')).toBeVisible();
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });

  await button(views(studio), 'Results').click();
  await expect(viewButton(studio, 'Results')).toHaveAttribute('aria-pressed', 'true');
  await expect(views(studio)).toBeHidden();
  await expect(button(studio, 'View: Results')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('on a tablet the design path is a closed chip so the diagram begins on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const studio = await openStudio(page);
  const path = studio.getByRole('navigation', { name: 'Design path', exact: true });
  await expect(path.getByText(/^Step \d of 8: /)).toBeVisible();
  await expect(button(path, /^Components /)).toBeHidden();
  // As in the 1280 px layout check: at least 280 px of canvas on the first screen (315 px here; 197 px with the step overview open).
  expect(1024 - (await canvas(studio).boundingBox()).y).toBeGreaterThanOrEqual(280);
});
