const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1920, height: 1080 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});

test('the collector keeps its fine edges when the camera misses frames', async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { bridgeExposure, bridgeSun } = await import('/js/voidbound/scene-sun.mjs');
    const stage = document.createElement('div');
    const paint = createVista(() => {});
    const draw = () => paint(stage, 'bridge', bridgeExposure);
    while (!draw()) {
      if (paint.needsFallback()) throw new Error('WebGL bridge unavailable');
      await new Promise(requestAnimationFrame);
    }
    const canvas = stage.querySelector('canvas');
    // A fixed camera and aperture isolate softness from actual shutter motion.
    const sample = document.createElement('canvas');
    sample.width = sample.height = 120;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    window.bridgeDetail = () => {
      document.body.append(stage);
      if (!draw()) throw new Error('Lost the bridge during the test');
      const x = Math.round(canvas.width * bridgeSun[0] / 1600);
      const y = Math.round(canvas.height * (1 - bridgeSun[1] / 900));
      ctx.drawImage(canvas, 60-x, 60-y);
      stage.remove();
      const data = ctx.getImageData(0, 0, 120, 120).data;
      // Mean edge slope weighted by contrast. A fuzzy truss spreads the
      // same contrast over more pixels, reducing this score.
      let change = 0, energy = 0;
      for (let i = 4; i < data.length; i += 4) {
        if (i % (4*120) === 0) continue;
        const d = data[i+1] - data[i-3];
        change += Math.abs(d);
        energy += d*d;
      }
      return energy / change;
    };
    // Between samples use the smallest gate so a software GPU needn't
    // render dozens of full-screen exposures.
    window.drawBridge = draw;
  });
  const start = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  const normal = await page.evaluate(() => window.bridgeDetail());
  for (let i = 0; i < 60; i++) {
    await page.clock.fastForward(65);
    await page.evaluate(() => window.drawBridge());
  }
  const slow = await page.evaluate(() => window.bridgeDetail());
  expect(normal).toBeGreaterThan(20);
  expect(slow).toBeGreaterThan(normal * .85);
});

test('the large edition of the bridge shows the same picture as the small one', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const parts = await page.evaluate(async () => {
    const { finePlate } = await import('/js/voidbound/fine-plate.mjs');
    // Shrink both so far that only tones and places are left to compare.
    const read = async name => {
      const image = new Image();
      image.src = '/assets/voidbound/' + name + '.webp';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 209;
      canvas.height = 118;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 209, 118);
      return ctx;
    };
    const [small, large] = [await read('bridge'), await read(finePlate)];
    // The painted sky in the window is not part of the large edition.
    const parts = { deck: [0, 92, 209, 26], left: [0, 77, 90, 15], right: [119, 77, 90, 15], seat: [98, 67, 14, 25] };
    return Object.fromEntries(Object.entries(parts).map(([part, box]) => {
      const a = small.getImageData(...box).data, b = large.getImageData(...box).data;
      return [part, a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / (a.length * .75)];
    }));
  });
  for (const [part, change] of Object.entries(parts)) expect(change, part).toBeLessThan(6);
});

test('a wide screen keeps its bridge when the large edition is missing', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  let asked = 0;
  await page.route('**/retina/bridge-plate.webp', route => { asked++; return route.abort(); });
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const stage = document.createElement('div');
    stage.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
    document.body.append(stage);
    const paint = createVista(() => {});
    window.drawBridge = () => {
      const shown = paint(stage, 'bridge', 5);
      if (paint.needsFallback()) throw new Error('WebGL bridge unavailable');
      return shown;
    };
  });
  await expect.poll(async () => await page.evaluate(() => window.drawBridge()) && asked > 0, { timeout: 30000 }).toBe(true);
  expect(await page.evaluate(() => window.drawBridge())).toBe(true);
  await page.close();
});
