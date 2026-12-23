const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 960, height: 540 }, reducedMotion: 'no-preference',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--mute-audio', '--enable-gpu', '--use-angle=metal'] : ['--mute-audio', '--enable-unsafe-swiftshader'] },
});

const button = (page, name) => page.getByRole('button', { name, exact: true });
const camera = page => page.locator('.opening .orbital-view');

// Opens the film, lets its second scene begin, and gives the test the graphics
// contexts of the page.
async function play(page) {
  await page.addInitScript(() => {
    const start = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('/shipyard.')) window.words = this;
      return start.call(this);
    };
    const contexts = new Set();
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const context = getContext.call(this, type, ...rest);
      if (type === 'webgl2' && context) contexts.add(context);
      return context;
    };
    window.loseGraphics = () => {
      const lost = [...contexts].filter(gl => !gl.isContextLost()).map(gl => gl.getExtension('WEBGL_lose_context'));
      for (const card of lost) card.loseContext();
      window.returnGraphics = () => { for (const card of lost) card.restoreContext(); };
    };
  });
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs WebGL.');
  await button(page, 'Play intro').click();
  await button(page, 'Next scene').press('Enter');
  await expect(camera(page)).toBeVisible({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => window.words?.currentTime ?? 0), { timeout: 15000 }).toBeGreaterThan(0);
}

test('a graphics card that is gone for a moment brings up a still and no second player', async ({ page }) => {
  test.slow();
  const asked = [];
  page.on('request', request => asked.push(request.url()));
  await play(page);
  await page.evaluate(() => window.loseGraphics());
  await expect(page.locator('.opening .last-frame')).toBeVisible();
  await page.evaluate(() => window.returnGraphics());
  await expect(camera(page)).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.opening .last-frame')).toHaveCount(0);
  // It draws every scene in software, which stops the page for seconds.
  expect(asked.filter(url => url.includes('/flight-effects.mjs'))).toEqual([]);
});

test('a graphics card that stays away hands the film to the second player', async ({ page }) => {
  test.slow();
  await play(page);
  const second = page.waitForResponse(response => response.url().includes('/flight-effects.mjs'), { timeout: 20000 });
  await page.evaluate(() => window.loseGraphics());
  await second;
  await expect(camera(page)).toBeHidden();
  await expect(page.locator('.opening .last-frame')).toHaveCount(0, { timeout: 15000 });
});

test('without a graphics card the reader sees the fan as it was drawn, with nothing over it', async ({ page }) => {
  await page.addInitScript(() => {
    for (const surface of [HTMLCanvasElement, OffscreenCanvas]) {
      const { getContext } = surface.prototype;
      surface.prototype.getContext = function (type, ...rest) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...rest);
      };
    }
  });
  await page.goto('/games/stargazer/');
  const before = await page.evaluate(async () =>
    (await import('/js/voidbound/narrative.mjs')).prologue.findIndex(shot => shot.id === 'charter'));
  const second = page.waitForResponse(response => response.url().includes('/flight-effects.mjs'), { timeout: 20000 });
  await button(page, 'Read silently').click();
  await second;
  const covered = () => page.locator('#prologue .opening > canvas:not(.last-frame)').evaluate(async canvas => {
    let most = 0;
    // The second player clears its canvas and paints it again for each picture.
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame);
      const { width, height } = canvas;
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      for (let at = 3; at < pixels.length; at += 4) most = Math.max(most, pixels[at]);
    }
    return most;
  });
  // The bridge before it shows that this player does paint.
  for (let i = 1; i < before; i++) await button(page, 'Next scene').click();
  await expect.poll(covered).toBeGreaterThan(0);
  await button(page, 'Next scene').click();
  await expect(page.locator('#prologue')).toHaveAttribute('data-scene', 'orders');
  await expect.poll(covered).toBe(0);
});
