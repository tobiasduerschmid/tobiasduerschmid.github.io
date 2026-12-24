const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// The film with sound for people who asked for less motion.
test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] }, viewport: { width: 1280, height: 720 } });
test.describe.configure({ timeout: 90000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const backdrop = page => page.locator('#prologue .opening')
  .evaluate(opening => getComputedStyle(opening).backgroundImage.match(/[^/]+\.webp/)?.[0]);

test('without motion the ship waits, jumps and is hit when the crew says so', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  for (let shot = 1; shot < 5; shot++) await button(page, 'Next scene').click();
  const says = words => expect(page.locator('#story').getByText(words)).toBeVisible({ timeout: 40000 });
  await says(/brace for the jump/);
  await expect.poll(() => backdrop(page)).toBe('jump-ready.webp');
  await says(/Jump drive surges/);
  await expect.poll(() => backdrop(page)).toBe('jump.webp');
  await says(/a rock just hit our ship/);
  expect(await backdrop(page)).toBe('jump-hit.webp');
});

test('without motion the core is dark until Mara brings it online', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  for (let shot = 1; shot < 9; shot++) await button(page, 'Next scene').click();
  const says = words => expect(page.locator('#story').getByText(words)).toBeVisible({ timeout: 40000 });
  await says(/reset the breaker/);
  await expect.poll(() => backdrop(page)).toBe('core-standby.webp');
  await says(/bringing our coding agent online/);
  await expect.poll(() => backdrop(page)).toBe('core.webp');
});
