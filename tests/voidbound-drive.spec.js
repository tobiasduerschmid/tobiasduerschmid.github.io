const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// What a viewer sees of the jump drive: two rings around the ship turn golden.
test.use({ launchOptions: graphicsLaunchOptions() });

const width = 1280, height = 720;

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows no moving drive.');
  await page.evaluate(async ({ width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const marks = await import('/js/voidbound/flight-clock.mjs');
    const host = document.createElement('div'), paint = createVista(() => {}, width);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    async function draw(voice) {
      while (!paint(host, 'jump', sceneTime('crossing', timing('crossing').lead/1000+voice))) {
        if (paint.needsFallback()) throw new Error('Could not render the jump');
        await new Promise(requestAnimationFrame);
      }
      pen.drawImage(host.querySelector('canvas'), 0, 0);
      return canvas;
    }
    // How many pixels of a part of the picture shine golden: clearly lit, red
    // above green above blue.
    async function golden(voice, [left, top, right, bottom]) {
      await draw(voice);
      const x = Math.round(left*width), y = Math.round(top*height);
      const { data } = pen.getImageData(x, y, Math.round(right*width)-x, Math.round(bottom*height)-y);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i+1], data[i+2]];
        if (r > 70 && r > g && g > b && r-b > 45) count++;
      }
      return count;
    }
    window.film = { draw, golden, marks };
  }, { width, height });
});

test('both rings glow golden before the jump, all the way around', async ({ page }) => {
  const seen = await page.evaluate(async () => {
    const { golden, marks } = window.film;
    // The arches above the deck, and the arms below the keel.
    const arches = [.44, .20, .63, .33], arms = [.40, .38, .60, .56];
    const at = async voice => ({ arches: await golden(voice, arches), arms: await golden(voice, arms) });
    return { before: await at(marks.onWord(1, 'take')), ready: await at(marks.jumpCommand) };
  });
  expect(seen.ready.arches).toBeGreaterThan(1.25*seen.before.arches);
  expect(seen.ready.arms).toBeGreaterThan(1.25*seen.before.arms);
});
