// A browser that blocks cookies and site data (a setting in Safari, Chrome and Firefox) throws as soon as a page touches
// localStorage. The voyage then lives in memory for the visit.
const { test, expect } = require('@playwright/test');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });

test.use({ launchOptions: { args: ['--mute-audio'] } });

test('the game can be played from the bridge to its first board without storage', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
  }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="instance:sensor"]')).toBeVisible({ timeout: 30000 });
  await button(page.locator('#exercise-room'), 'Back to bridge').first().click();
  await expect(button(page, 'Continue')).toBeVisible();
});
