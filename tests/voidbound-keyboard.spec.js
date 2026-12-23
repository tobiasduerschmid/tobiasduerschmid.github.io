const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] }, viewport: { width: 1280, height: 720 } });

const button = (page, name) => page.getByRole('button', { name, exact: true });

// The change to full screen takes the dialog out of the page for a moment. A
// key that goes down before and up after it is lost, which is not the point here.
test.beforeEach(({ page }) => page.addInitScript(() => {
  Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
}));

test('Space pauses the film that has just begun, and lets it go on', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  const film = page.getByRole('dialog', { name: 'A star that counts', exact: true });
  await expect(button(film, 'Pause dialogue')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(button(film, 'Resume dialogue')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(button(film, 'Pause dialogue')).toBeFocused();
  await expect(film).toBeVisible();
});

test('whoever goes back a scene can pause it with Space', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await button(page, 'Next scene').click();
  await button(page, 'Previous scene').press('Space');
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'A star that counts', exact: true })).toBeVisible();
  await expect(button(page, 'Resume dialogue')).toBeFocused();
});

test('a click on to the next scene leaves Space to pause it, a key press leaves the way on', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await button(page, 'Next scene').click();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'So we built a ship', exact: true })).toBeVisible();
  await expect(button(page, 'Resume dialogue')).toBeFocused();
  await button(page, 'Next scene').press('Enter');
  await expect(button(page, 'Next scene')).toBeFocused();
});

test('the silent reader goes on with Space', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Read silently').click();
  await expect(button(page, 'Next scene')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'So we built a ship', exact: true })).toBeVisible();
});
