// The story clip after exercise 4: it draws its own models live in the shared player and leads into exercise 5.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.describe.configure({ timeout: 120000 });
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }] });

const film = page => page.getByRole('dialog', { name: 'The Other Astronomers', exact: true });
const button = (page, name) => film(page).getByRole('button', { name, exact: true });
const openClip = page => page.goto('/games/stargazer/?clip=last-light');

let problems;
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', answer => { if (answer.status() >= 400) problems.push(`${answer.status()} ${answer.url()}`); });
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(await finishedVoyage('last-light')));
});
test.afterEach(() => expect(problems).toEqual([]));

test('the title page of The Other Astronomers is accessible', async ({ page }) => {
  await openClip(page);
  await expect(button(page, 'Play clip')).toBeVisible();
  await auditInteractiveState(page, 'the title page of The Other Astronomers');
});

async function playWithCaptions(page) {
  await openClip(page);
  await button(page, 'Play clip').click();
  // The player also holds a hidden transcript. Check the picture and caption
  // surfaces of story-film.mjs after the browser has changed the window.
  const caption = film(page).locator('[data-film-caption]');
  await expect(caption).toContainText('Sophia', { timeout: 60000 });
  await expect(caption).toBeVisible();
  await expect(film(page).locator('[data-film-picture]')).toBeVisible();
}

test('The Other Astronomers plays with its captions', async ({ page }) => {
  await playWithCaptions(page);
});

test('the still picture and captions stay visible in full screen without WebGL', async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
  await playWithCaptions(page);
  if (browserName === 'chromium') await expect(button(page, 'Leave full screen')).toBeVisible();
  await expect(film(page).getByAltText('', { exact: true })).toBeVisible();
});

test('The Other Astronomers leads into The Builders’ Machine', async ({ page }) => {
  await openClip(page);
  await button(page, 'Skip clip').click();
  await expect(page.getByRole('dialog', { name: 'The Builders’ Machine' })).toBeVisible();
});
