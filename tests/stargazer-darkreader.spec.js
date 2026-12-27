// The browser extension Dark Reader leaves a document with <meta name="darkreader-lock"> alone in its default mode. A
// frame is a document of its own, so the pages the game shows in frames need the lock too, but only there: opened by
// themselves they follow the reader's extension like the rest of the site.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const lock = scope => scope.locator('head > meta[name="darkreader-lock"]');

test.use({ launchOptions: { args: ['--mute-audio'] } });

test('Architecture Studio carries the game’s lock on the board', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/?mission=dead-air&phase=design&view=deployment');
  await expect(lock(page)).toHaveCount(1);
  const studio = page.frameLocator('.board-studio iframe');
  await expect(studio.locator('[data-diagram-node]').first()).toBeVisible({ timeout: 30000 });
  await expect(lock(studio)).toHaveCount(1);
});

test('the crew interview carries the game’s lock', async ({ page }) => {
  // Exercises 1 and 2 play on boards; the crew interview frame serves exercise 3 on.
  const voyage = structuredClone(await finishedVoyage('new-instrument'));
  voyage.checkIns = voyage.checkIns.map(checkIn => ({ ...checkIn, answers: [{ at: 'keep-watching', choice: 0, correct: true, tries: 1 }] }));
  await page.addInitScript(saved => localStorage.setItem('stargazer-voyage', saved), JSON.stringify(voyage));
  await page.goto('/games/stargazer/?mission=keep-watching');
  await button(page, 'Crew interviews').first().click({ timeout: 30000 });
  const interview = page.frameLocator('iframe[title="Crew interviews"]');
  await expect(interview.getByRole('link', { name: /Back to Keep Watching/ })).toBeVisible({ timeout: 30000 });
  await expect(lock(interview)).toHaveCount(1);
});

test('Architecture Studio opened by itself stays open to the reader’s extension', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  await expect(page.locator('.architecture-studio').first()).toBeVisible({ timeout: 30000 });
  await expect(lock(page)).toHaveCount(0);
});
