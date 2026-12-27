// The crew interview on a phone: the way back names the exercise, and its name stays inside its key.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');

test.use({ viewport: { width: 393, height: 659 }, launchOptions: { args: ['--mute-audio'] } });

test('the key back to the exercise holds the exercise’s whole name', async ({ page }) => {
  // Exercises 1 and 2 play on boards; the crew interview frame serves exercise 3 on.
  const voyage = structuredClone(await finishedVoyage('new-instrument'));
  voyage.checkIns = voyage.checkIns.map(checkIn => ({ ...checkIn, answers: [{ at: 'keep-watching', choice: 0, correct: true, tries: 1 }] }));
  await page.addInitScript(saved => localStorage.setItem('stargazer-voyage', saved), JSON.stringify(voyage));
  await page.goto('/games/stargazer/?mission=keep-watching');
  await page.getByRole('button', { name: 'Crew interviews' }).first().click({ timeout: 30000 });
  const back = page.frameLocator('iframe[title="Crew interviews"]').getByRole('link', { name: /Back to Keep Watching/ });
  await expect(back).toBeVisible({ timeout: 30000 });
  await expect.poll(() => back.evaluate(link => {
    const words = document.createRange();
    words.selectNodeContents(link);
    const [text, key] = [words.getBoundingClientRect(), link.getBoundingClientRect()];
    return text.left >= key.left && text.right <= key.right && text.top >= key.top && text.bottom <= key.bottom && key.right <= innerWidth;
  })).toBe(true);
});
