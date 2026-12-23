const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 960, height: 540 }, reducedMotion: 'no-preference', launchOptions: { args: ['--mute-audio'] } });

// Visitors can start the intro before the film has drawn its first picture.
// The stored picture of the hill then stands in for it, on the start page and
// afterwards, because the film begins on the same hill.
for (const name of ['Play intro', 'Read silently']) {
  test(`"${name}" keeps the hill in view while the film still loads`, async ({ page }) => {
    let load;
    const held = new Promise(resolve => { load = resolve; });
    await page.route('**/js/voidbound/vista.mjs*', async route => { await held; await route.continue(); });
    await page.goto('/games/stargazer/');

    const picture = () => page.locator('#prologue .opening')
      .evaluate(opening => getComputedStyle(opening).backgroundImage.match(/[^/]+\.webp/)?.[0]);
    const start = page.getByRole('button', { name, exact: true });
    await expect(start).toBeVisible();
    expect(await picture()).toBe('hill.webp');

    await start.click();
    await expect(start).toBeHidden();
    expect(await picture()).toBe('hill.webp');
    load();
  });
}
