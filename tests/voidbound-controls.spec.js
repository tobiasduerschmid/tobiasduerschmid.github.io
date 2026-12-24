const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');
const { a11yCheckpoint } = require('./a11y-helpers');

// The film gives the picture to the viewer, and the controls back on request.
test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] }, viewport: { width: 1280, height: 720 } });
test.describe.configure({ timeout: 60000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.locator('#prologue');
const pointer = page => page.evaluate(() => getComputedStyle(document.elementFromPoint(640, 300)).cursor);
const controlsSeen = page => button(page, 'Skip intro').evaluate(control => control.checkVisibility({ opacityProperty: true }));

test.beforeEach(({ page }) => page.addInitScript(() => {
  window.fullscreen = Element.prototype.requestFullscreen;
  Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
}));

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`pointer and controls leave the picture together and come back together (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/games/stargazer/');
    await button(page, 'Play intro').click();
    await page.mouse.move(640, 300);
    expect(await pointer(page)).not.toBe('none');
    await expect.poll(() => controlsSeen(page), { timeout: 15000 }).toBe(false);
    expect(await pointer(page)).toBe('none');
    await page.mouse.move(660, 310);
    await expect.poll(() => controlsSeen(page)).toBe(true);
    expect(await pointer(page)).not.toBe('none');
    // A film that stands still keeps both.
    await page.mouse.click(640, 300);
    await expect(button(page, 'Resume')).toBeVisible();
    await page.waitForTimeout(3500);
    expect(await controlsSeen(page)).toBe(true);
    expect(await pointer(page)).not.toBe('none');
  });
}

test('controls that a keyboard user stands on stay, and so does the pointer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').press('Enter');
  await expect(button(page, 'Pause')).toBeFocused();
  await page.waitForTimeout(3500);
  expect(await controlsSeen(page)).toBe(true);
  expect(await pointer(page)).not.toBe('none');
});

for (const [name, before] of [['from the keyboard', page => page.keyboard.press('Tab')], ['after a click on the picture', async page => {
  await page.mouse.click(640, 300);
  await page.mouse.click(640, 300);
}]]) {
  test(`Escape pauses the film and never ends it, ${name}`, async ({ page }) => {
    await page.goto('/games/stargazer/');
    await button(page, 'Play intro').click();
    await expect(button(page, 'Pause')).toBeVisible();
    await before(page);
    for (let press = 0; press < 3; press++) {
      await page.keyboard.press('Escape');
      await expect(button(page, 'Resume')).toBeVisible();
      await expect(film(page)).toBeVisible();
    }
    expect(await controlsSeen(page)).toBe(true);
    await button(page, 'Skip intro').press('Enter');
    await expect(film(page)).toBeHidden();
    await expect(page.locator('#mission-title')).toBeFocused();
  });
}

test('Escape out of full screen does not cost the film', async ({ page }) => {
  await page.addInitScript(() => { Element.prototype.requestFullscreen = window.fullscreen; });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  for (let press = 0; press < 3; press++) await page.keyboard.press('Escape');
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await expect(film(page)).toBeVisible();
  await expect(button(page, 'Skip intro')).toBeVisible();
});

test('Escape does not cost a silent reader the place', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await button(page, 'Read silently').click();
  await button(page, 'Next scene').click();
  for (let press = 0; press < 3; press++) await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'So we built a ship', exact: true })).toBeVisible();
});

test('the cover names the game’s subject and not a place it does not show', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await expect(film(page)).toContainText('A software architecture adventure');
  await expect(film(page)).not.toContainText('Earth orbit');
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`the game menu leads to the credits and back at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/games/stargazer/');
    await button(page, 'Skip intro').click();
    await button(page, 'Game menu').click();
    await button(page, 'Credits').press('Enter');
    const credits = page.getByRole('dialog', { name: 'Credits', exact: true });
    await expect(credits.getByRole('heading', { name: 'Credits', exact: true })).toBeFocused();
    await expect(credits).toContainText('We acknowledge the use of imagery from the Worldview Snapshots application, '
      + 'part of NASA’s Earth Science Data and Information System (ESDIS).');
    await a11yCheckpoint(page, 'Credits', { feature: 'voidbound' });
    expect(await credits.evaluate(panel => panel.scrollWidth - panel.clientWidth)).toBeLessThanOrEqual(0);
    await button(credits, 'Back to the menu').click();
    await expect(page.getByRole('dialog', { name: 'Game menu', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
