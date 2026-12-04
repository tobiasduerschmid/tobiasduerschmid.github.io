const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { openStudio } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const views = studio => studio.getByRole('group', { name: 'Studio views', exact: true });
const bookContents = page => page.getByText('Book contents', { exact: true });
/** The accessible name of the element the browser shows in its own full screen, or null. */
const browserFullScreen = page => page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label') ?? null);

/** The Studio covers the whole viewport, and its diagram reaches down to the bottom edge. */
async function expectFillsScreen(page, studio) {
  const viewport = page.viewportSize();
  await expect.poll(() => studio.boundingBox()).toEqual({ x: 0, y: 0, width: viewport.width, height: viewport.height });
  await studio.evaluate(workspace => { workspace.scrollTop = workspace.scrollHeight; });
  const diagram = await canvas(studio).boundingBox();
  // Below the canvas sit only the Diagram notation disclosure and the panel's padding.
  expect(viewport.height - (diagram.y + diagram.height), 'the diagram fills the rest of the screen').toBeLessThan(100);
  expect(diagram.height, 'the diagram keeps at least half the screen').toBeGreaterThanOrEqual(viewport.height / 2);
}

test('full screen gives the whole screen to the workspace in every view and returns to the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const pageHeight = (await canvas(studio).boundingBox()).height;

  await button(studio, 'Full screen').click();
  await expect.poll(() => browserFullScreen(page), 'the browser shows the workspace in its own full screen').toBe('Architecture Studio workspace');
  await expectFillsScreen(page, studio);
  await expect(bookContents(page)).toBeHidden();
  await a11yCheckpoint(page, 'Architecture Studio full screen', audit);

  await button(views(studio), 'Results').click();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect.poll(() => studio.boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  await button(views(studio), 'Architecture').click();
  await expectFillsScreen(page, studio);

  await button(studio, 'Exit full screen').click();
  await expect.poll(() => browserFullScreen(page)).toBeNull();
  await expect(bookContents(page)).toBeVisible();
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
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();

  await button(studio, 'Find').click();
  const find = page.getByRole('dialog', { name: 'Find in design' });
  await expect(find).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(find).toBeHidden();
  await expect(button(studio, 'Exit full screen'), 'Escape closed Find first').toBeVisible();

  await page.keyboard.press('Escape');
  await expect(button(studio, 'Full screen')).toBeVisible();
  await expect(bookContents(page)).toBeVisible();
});

test('narrow full screen keeps editing controls visible and opens Properties on demand', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await openStudio(page);
  await expect(bookContents(page)).toBeVisible();
  await button(studio, 'Full screen').click();
  await expect(bookContents(page)).toBeHidden();
  await expect(button(studio, 'Find')).toBeInViewport();
  await expect(button(studio, 'Fit diagram')).toBeInViewport();
  await expect(button(studio, 'Add New component')).toBeInViewport();

  await button(studio, 'Find').click();
  const query = studio.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill('decoder1');
  await query.press('Enter');
  const drawer = button(studio, 'Properties');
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

  await button(studio, 'Exit full screen').click();
  await expect(bookContents(page)).toBeVisible();
  await expect(properties(studio)).toBeVisible();
});

test('on a phone the six views share one row of full-height tabs without widening the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await openStudio(page);
  const tabs = views(studio).getByRole('button');
  await expect(tabs).toHaveCount(6);
  const boxes = await tabs.evaluateAll(buttons => buttons.map(tab => tab.getBoundingClientRect()).map(({ top, height }) => ({ top, height })));
  expect(new Set(boxes.map(box => Math.round(box.top))).size, 'one row of view tabs').toBe(1);
  for (const { height } of boxes) expect(height, 'each tab is a comfortable touch target').toBeGreaterThanOrEqual(32);

  await button(views(studio), 'Results').click();
  await expect(button(views(studio), 'Results')).toBeInViewport({ ratio: 1 });
  await expect(button(views(studio), 'Results')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('on a tablet the design path starts closed so the diagram begins on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const studio = await openStudio(page);
  const path = studio.getByRole('navigation', { name: 'Design path', exact: true });
  await expect(path.getByText('Design path', { exact: true })).toBeVisible();
  await expect(button(path, /^Components /)).toBeHidden();
  // As in the 1280 px layout check: at least 280 px of canvas on the first screen (315 px here; 197 px with the step overview open).
  expect(1024 - (await canvas(studio).boundingBox()).y).toBeGreaterThanOrEqual(280);
});
