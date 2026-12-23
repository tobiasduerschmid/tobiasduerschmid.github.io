const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// The film for people who hear it but cannot see it, and what a screen reader
// says of it by itself.
test.use({ launchOptions: graphicsLaunchOptions(), viewport: { width: 1280, height: 720 } });
test.describe.configure({ timeout: 120000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });

// Keeps what a screen reader announces: after each change the nearest live
// region speaks, as a whole if it is atomic, without what is hidden from it.
async function listen(page) {
  await page.evaluate(() => {
    window.announced = [];
    const words = node => {
      const copy = node.cloneNode(true);
      for (const hidden of copy.querySelectorAll('[aria-hidden=true], [hidden]')) hidden.remove();
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };
    new MutationObserver(changes => {
      const regions = new Set();
      for (const { target } of changes) {
        const place = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
        const region = place?.closest('[aria-live]');
        if (!region || region.getAttribute('aria-live') === 'off' || place.closest('[aria-hidden=true]')) continue;
        regions.add(place.closest('[aria-atomic=true]') ?? region);
      }
      for (const region of regions) if (words(region)) window.announced.push(words(region));
    }).observe(document.querySelector('#prologue'),
      { childList: true, characterData: true, attributes: true, attributeFilter: ['aria-hidden'], subtree: true });
  });
  return () => page.evaluate(() => window.announced);
}

test('during the film a screen reader hears place, title and what the picture shows, and no subtitles', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const announced = await listen(page);
  await button(page, 'Play intro').click();
  const story = page.locator('#story');
  await expect(story.getByText(/the dimming had patterns/)).toBeVisible({ timeout: 40000 });
  await expect(story.getByText(/The star dims twice/)).toBeVisible({ timeout: 40000 });
  await button(page, 'Next scene').press('Enter');
  await expect(story.getByText(/Nothing in nature/)).toBeVisible({ timeout: 40000 });
  expect(await announced()).toEqual([
    expect.stringMatching(/A hill on Earth.*A star that counts$/),
    expect.stringMatching(/^Night on a hill\./),
    expect.stringMatching(/^Above the night side of Earth/),
    expect.stringMatching(/From Earth to the Moon.*So we built a ship$/),
    expect.stringMatching(/^Newspapers from all over the world\./),
  ]);
  // The descriptions are for the ear only.
  await expect(story).not.toContainText('Newspapers');
  const { width, height } = await page.getByText(/^Newspapers from all over the world\./).boundingBox();
  expect(width * height).toBeLessThanOrEqual(1);
});

test('after “Read silently” a screen reader reads each shot once and in full', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const announced = await listen(page);
  await button(page, 'Read silently').click();
  await button(page, 'Next scene').click();
  await expect(page.locator('#prologue canvas.orbital-view:not(.last-frame)')).toBeVisible({ timeout: 40000 });
  await button(page, 'Next scene').click();
  expect(await announced()).toEqual([
    expect.stringMatching(/A star that counts.*Night on a hill\..*I was a kid.*starts again at two/),
    expect.stringMatching(/So we built a ship.*Newspapers.*Nothing in nature.*The ship lifts off\.$/),
    expect.stringMatching(/One last sunrise.*night side of Earth.*Isn’t it beautiful from space\?$/),
  ]);
});
