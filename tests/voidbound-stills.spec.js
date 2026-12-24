const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// The film for people who asked for less motion is a row of stills.
test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] }, viewport: { width: 1280, height: 720 } });
test.describe.configure({ timeout: 90000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const backdrop = page => page.locator('#prologue .opening')
  .evaluate(opening => getComputedStyle(opening).backgroundImage.match(/[^/]+\.webp/)?.[0]);

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('the first scene opens on the hill of the cover, without another picture between', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await page.evaluate(() => {
    const stage = document.querySelector('#prologue .opening');
    window.seen = [];
    (function look() {
      const memory = stage.querySelector('.memory-frame');
      const picture = memory ? memory.naturalWidth ? memory.src : 'an empty frame' : getComputedStyle(stage).backgroundImage;
      window.seen.push(picture.match(/[^/]+\.webp/)?.[0] ?? picture);
      requestAnimationFrame(look);
    })();
  });
  await button(page, 'Play intro').click();
  await expect(page.locator('.memory-frame')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(500);
  expect([...new Set(await page.evaluate(() => window.seen))]).toEqual(['hill.webp']);
});

for (const [picture, scene, before, leg] of [
  ['core-standby.webp', 'Meet Kite', 'blackout.webp', 'standby'],
  ['core.webp', 'Meet Kite', 'core-standby.webp', 'awake'],
  ['question.webp', 'So we built a ship', 'press.webp'],
]) {
  test(`the picture before stays until ${picture} has arrived`, async ({ page }) => {
    let arrive;
    const held = new Promise(resolve => { arrive = resolve; });
    await page.route(new RegExp('/(retina|flight)/' + picture), async route => { await held; await route.continue().catch(() => {}); });
    await page.goto('/games/stargazer/');
    await button(page, 'Play intro').click();
    const wanted = page.getByRole('dialog', { name: scene, exact: true });
    // Nobody can see a picture that has not been there, so look at every still.
    while (!await wanted.isVisible()) {
      await button(page, 'Next scene').press('Enter');
      if (!await wanted.isVisible()) await page.waitForTimeout(600);
    }
    if (leg) await expect(page.locator(`#prologue[data-leg=${leg}]`)).toBeVisible({ timeout: 15000 });
    // "Who was counting?" lies on the pages from 4.5 seconds on.
    else await page.waitForTimeout(6000);
    await page.waitForTimeout(300);
    expect(await backdrop(page)).toBe(before);
    arrive();
    await expect.poll(() => backdrop(page), { timeout: 10000 }).not.toBe(before);
  });
}
