const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// The twelve seconds before the jump, while the captain gives the order.
test.use({ launchOptions: graphicsLaunchOptions() });

const width = 960, height = 540;

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows one painted picture here.');
  await page.evaluate(async ({ width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const paint = createVista(() => {}, width);
    const host = document.createElement('div');
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // The finished picture at a moment on the clock of the voices.
    window.pictureAt = async (voice, x = 0, y = 0, w = width, h = height) => {
      const seconds = sceneTime('crossing', timing('crossing').lead / 1000 + voice);
      while (!paint(host, 'jump', seconds)) {
        if (paint.needsFallback()) throw new Error('Could not render the jump');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(host.querySelector('canvas'), 0, 0, width, height);
      return ctx.getImageData(x, y, w, h).data;
    };
  }, { width, height });
});

test('cold starlight lies on the hull until the ignition', async ({ page }) => {
  const hull = await page.evaluate(async () => {
    const result = [];
    for (const voice of [.5, 3, 6, 9, 11]) {
      // The middle of the ship, and a piece of empty sky below it.
      const plating = await pictureAt(voice, 360, 180, 180, 60);
      let red = 0, blue = 0, light = 0, sky = 0;
      for (let i = 0; i < plating.length; i += 4) {
        red += plating[i]; blue += plating[i+2];
        light += plating[i] + plating[i+1] + plating[i+2];
      }
      const empty = await pictureAt(voice, 560, 400, 180, 60);
      for (let i = 0; i < empty.length; i += 4) sky += empty[i] + empty[i+1] + empty[i+2];
      result.push({ voice, red, blue, contrast: light/sky });
    }
    return result;
  });
  for (const { voice, red, blue, contrast } of hull) {
    expect(blue, `cold light at ${voice} s`).toBeGreaterThan(1.05*red);
    expect(contrast, `the ship stands out at ${voice} s`).toBeGreaterThan(4);
  }
});

test('the stars around the ship have natural colours, most of them pale', async ({ page }) => {
  const { lit, warm, cold } = await page.evaluate(async width => {
    let lit = 0, warm = 0, cold = 0;
    for (const voice of [1, 3, 5, 7, 9]) {
      // Open sky below and to the right of the ship.
      const sky = await pictureAt(voice, 480, 300, width-480, 200);
      for (let i = 0; i < sky.length; i += 4) {
        const [r, , b] = [sky[i], sky[i+1], sky[i+2]];
        if (Math.max(r, b) < 60) continue;
        lit++;
        if (r > 1.25*b) warm++;
        if (b > 1.25*r) cold++;
      }
    }
    return { lit, warm, cold };
  }, width);
  expect(lit, 'stars to look at').toBeGreaterThan(300);
  expect(warm/lit, 'a few warm ones').toBeGreaterThan(.02);
  expect(warm/lit, 'no swarm of sparks').toBeLessThan(.35);
  expect(cold, 'more blue than orange').toBeGreaterThan(warm);
});

test('the camera moves without a stop until the drive starts, and keeps the portrait corner free', async ({ page }) => {
  const { drift, corner, ship } = await page.evaluate(async () => {
    // How far the distant stars at the upper edge move in one second.
    const [w, h, reach] = [560, 60, 60];
    async function shift(voice) {
      const from = await pictureAt(voice, 380, 0, w, h);
      const to = await pictureAt(voice+1, 380, 0, w, h);
      let best = Infinity, result = 0;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -reach; dx <= reach; dx++) {
        let error = 0;
        for (let y = 12; y < h-12; y += 2) for (let x = reach; x < w-reach; x += 2) {
          error += Math.abs(from[4*(y*w+x)+2] - to[4*((y+dy)*w+x+dx)+2]);
        }
        if (error < best) { best = error; result = Math.hypot(dx, dy); }
      }
      return result;
    }
    const drift = [];
    for (const voice of [1, 4, 6, 8]) drift.push(await shift(voice));
    // Bright pixels with a bright surrounding. A star is smaller than that.
    async function brightAreas(voice, x, y, w, h) {
      const data = await pictureAt(voice, x, y, w, h);
      const bright = i => data[4*i]+data[4*i+1]+data[4*i+2] > 240 ? 1 : 0;
      let count = 0;
      for (let py = 2; py < h-2; py++) for (let px = 2; px < w-2; px++) {
        if (!bright(py*w+px)) continue;
        let around = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) around += bright((py+dy)*w+px+dx);
        if (around >= 21) count++;
      }
      return count;
    }
    let corner = 0;
    for (const voice of [0, 2, 4, 6, 8]) corner += await brightAreas(voice, 30, 375, 170, 165);
    return { drift, corner, ship: await brightAreas(4, 100, 150, 400, 200) };
  });
  for (const step of drift) {
    expect(step, 'the sky slides by').toBeGreaterThan(3);
    expect(step, 'but slowly').toBeLessThan(25);
  }
  expect(drift.at(-1), 'no stop before the stars set off').toBeGreaterThan(.5*drift[0]);
  expect(ship, 'the ship itself has such areas').toBeGreaterThan(300);
  expect(corner, 'bright pixels of the ship behind the captain').toBeLessThan(60);
});
