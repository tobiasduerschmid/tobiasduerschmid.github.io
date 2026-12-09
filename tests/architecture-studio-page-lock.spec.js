const { expect, test } = require('@playwright/test');
const { menuToggle, openMenu, openStudio } = require('./helpers/architecture-studio');

/*
 * The Studio pages are a workspace, not a document: the page itself never scrolls, so a stray wheel or trackpad
 * movement over a panel cannot carry the workspace away and leave the site footer in its place. What the footer
 * offered (the site's links, its notices) is in the Menu instead.
 */

const pageScroll = page => page.evaluate(() => ({
  y: window.scrollY,
  room: document.scrollingElement.scrollHeight - window.innerHeight,
}));

/** Turn the wheel well past any panel's end over `locator`, as a stray trackpad flick would. */
async function flick(page, locator) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let turn = 0; turn < 6; turn += 1) await page.mouse.wheel(0, 900);
}

for (const size of [{ width: 1280, height: 800 }, { width: 320, height: 720 }]) {
  test(`at ${size.width} × ${size.height} the Studio page has nothing to scroll, however the wheel turns over a panel`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    expect(await pageScroll(page), 'the workspace fills the page exactly').toEqual({ y: 0, room: 0 });
    await flick(page, menuToggle(studio));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(menuToggle(studio)).toBeInViewport();
  });
}

test('the tour page stays put when the wheel runs past the end of the tour panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/SEBook/tools/architecture-studio-tour');
  const tour = page.getByRole('region', { name: /tour/i }).first();
  await expect(tour).toBeVisible();
  expect((await pageScroll(page)).room, 'the workspace fills the page exactly').toBe(0);
  await flick(page, tour);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("the footer's links and notices are in the Menu, under About this site", async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  const summary = studio.getByText('About this site', { exact: true });
  await summary.click();
  const about = studio.locator('details', { hasText: 'About this site' });
  for (const name of ['Glossary', 'Keyboard shortcuts', 'My Settings', 'Browser storage']) {
    await expect(about.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(about).toContainText('reserves the use of this site\'s content for text and data mining');
  await expect(about.getByRole('link', { name: /View, manage, and learn how data is handled/ })).toBeVisible();
  await expect(page.locator('footer:visible')).toHaveCount(1);
});

test('a passing notice on the tour page moves no panel when it comes or goes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/SEBook/tools/architecture-studio-tour');
  const status = page.getByRole('group', { name: 'Status', exact: true });
  const tour = page.getByRole('region', { name: /tour/i }).first();
  await expect(status.getByText("The tour's design is not saved in this browser.")).toBeVisible();
  const shown = await tour.boundingBox();
  await expect(status.getByRole('status')).toHaveClass(/is-faded/, { timeout: 15000 });
  expect(await tour.boundingBox(), 'the tour panel stays where it was').toEqual(shown);
});
