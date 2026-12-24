const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// How the film ends and the game begins.
test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] }, viewport: { width: 960, height: 540 } });
test.describe.configure({ timeout: 90000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.locator('#prologue');
const title = page => page.getByRole('heading', { name: 'Dead Air', exact: true });
const transmission = page => page.getByRole('region', { name: 'Crew transmission' });

// Plays the last scene, and notes for every frame what the page shows.
async function playLastScene(page) {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
    window.recordings = {};
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.recordings[this.src.split('/').pop().split('.')[0]] = this;
      return play.call(this);
    };
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  const last = page.getByRole('dialog', { name: 'Keep the crew breathing', exact: true });
  while (!await last.isVisible()) await button(page, 'Next scene').press('Enter');
  await page.evaluate(() => {
    window.frames_ = [];
    const seen = selector => document.querySelector(selector).checkVisibility({ visibilityProperty: true });
    (function look() {
      const open = document.querySelector('#prologue').open;
      window.frames_.push({
        at: performance.now(), open, ended: !!window.recordings['your-watch']?.ended,
        title: !open && seen('#mission-title'), instruments: !open && (seen('.transmission') || seen('.instruments')),
        focus: document.activeElement.id,
      });
      requestAnimationFrame(look);
    })();
  });
}
const ended = page => expect.poll(() => page.evaluate(() => window.recordings['your-watch']?.ended), { timeout: 40000, intervals: [50] }).toBe(true);

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`the bridge holds after the last word, then the title stands alone, then the panels come (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await playLastScene(page);
    await expect(film(page)).toBeHidden({ timeout: 40000 });
    await expect(transmission(page)).toBeVisible();
    const frames = await page.evaluate(() => window.frames_);
    const first = key => frames.find(frame => frame[key]).at;
    const game = frames.find(frame => !frame.open);
    const hold = (game.at - first('ended')) / 1000;
    expect(hold).toBeGreaterThan(1.3);
    expect(hold).toBeLessThan(2.4);
    expect(first('title') - game.at).toBeLessThan(300);
    expect(first('instruments') - first('title')).toBeGreaterThan(800);
    expect(game.focus).toBe('mission-title');
    await expect(title(page)).toBeFocused();
  });
}

for (const [name, press] of [
  ['a key press', page => page.keyboard.press('Space')],
  ['a click on the picture', page => page.mouse.click(300, 200)],
  ['“Skip intro”', page => button(page, 'Skip intro').click()],
]) {
  test(`${name} during the hold goes on at once, to the whole bridge`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await playLastScene(page);
    await ended(page);
    await press(page);
    await expect(film(page)).toBeHidden({ timeout: 600 });
    await expect(transmission(page)).toBeVisible({ timeout: 300 });
    await expect(title(page)).toBeFocused();
  });
}

test('a key press while the title stands alone brings the panels, and Tab reaches them', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playLastScene(page);
  await expect(title(page)).toBeFocused({ timeout: 40000 });
  await expect(transmission(page)).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(transmission(page)).toBeVisible({ timeout: 300 });
  await expect(button(page, 'How to play')).toBeFocused();
});

test('music carries the hold: the theme has begun to sound before the game appears', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playLastScene(page);
  await ended(page);
  await page.waitForTimeout(700);
  // The quiet beginning of the theme is over at 3.5 seconds.
  const theme = () => page.evaluate(() => {
    const track = window.recordings['hollow-signal'];
    return track && !track.paused ? track.currentTime : 0;
  });
  expect(await theme()).toBeGreaterThan(3.5);
  await expect(film(page)).toBeVisible();
  // Whoever goes back into the film hears its own music again, and only that.
  await button(page, 'Replay dialogue').click();
  await expect.poll(() => page.evaluate(() => ['first-contact', 'hollow-signal'].map(name => window.recordings[name].paused)))
    .toEqual([false, true]);
});
