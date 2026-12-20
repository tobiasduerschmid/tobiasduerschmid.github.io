// @ts-check
const { test, expect } = require('@playwright/test');

// Architecture Studio is an application that owns its window: it fills the viewport, and takes the site footer into
// its Menu. The combined book pages (every chapter on one page) therefore link to it instead of running it inline.
// Run inline, it once grew to the browser's maximum layout height and left every later chapter unreachable.
const STUDIO_PAGE = '/SEBook/tools/architecture-studio';
// Chromium, Firefox and WebKit all stop laying a page out between 16.7 and 33.6 million px.
const BROWSER_MAX_LAYOUT_HEIGHT = 16_000_000;

test('the combined book links to Architecture Studio and stays scrollable to its end', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/SEBook/all.html', { waitUntil: 'domcontentloaded' });

  const link = page.getByRole('main').getByRole('link', { name: 'Open Architecture Studio', exact: true });
  await expect(link).toBeVisible();
  expect(new URL(await link.evaluate(a => /** @type {HTMLAnchorElement} */ (a).href)).pathname).toBe(STUDIO_PAGE);
  await expect(page.getByRole('region', { name: 'Architecture Studio workspace' })).toHaveCount(0);

  // The whole book has loaded once the site footer, the last thing on the page, can be brought into view.
  const footer = page.getByRole('contentinfo');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeInViewport();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height, 'document height in px').toBeLessThan(BROWSER_MAX_LAYOUT_HEIGHT);
});

test('the linked Architecture Studio page opens the workspace', async ({ page }) => {
  await page.goto(STUDIO_PAGE);
  await expect(page.getByRole('region', { name: 'Architecture Studio workspace' })).toBeVisible();
});
