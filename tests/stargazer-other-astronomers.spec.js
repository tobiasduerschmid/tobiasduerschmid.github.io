// The story clip after exercise 4: it draws its own models live in the shared player and leads into exercise 5.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.describe.configure({ timeout: 120000 });
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }] });

const film = page => page.getByRole('dialog', { name: 'The Other Astronomers', exact: true });
const button = (page, name) => film(page).getByRole('button', { name, exact: true });

let problems;
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', answer => { if (answer.status() >= 400) problems.push(`${answer.status()} ${answer.url()}`); });
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test')); });
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(await finishedVoyage('last-light')));
  await page.goto('/games/stargazer/?clip=last-light');
});
test.afterEach(() => expect(problems).toEqual([]));

test('the title page of The Other Astronomers is accessible', async ({ page }) => {
  await expect(button(page, 'Play clip')).toBeVisible();
  await auditInteractiveState(page, 'the title page of The Other Astronomers');
});

test('The Other Astronomers plays with its captions', async ({ page }) => {
  await button(page, 'Play clip').click();
  await expect.poll(() => film(page).locator('[data-film-sound]').evaluate(sound => sound.currentTime), { timeout: 60000 }).toBeGreaterThan(2);
  await expect(film(page)).toContainText('Sophia');
});

test('The Other Astronomers leads into The Builders’ Machine', async ({ page }) => {
  await button(page, 'Skip clip').click();
  await expect(page.getByRole('dialog', { name: 'The Builders’ Machine' })).toBeVisible();
});
