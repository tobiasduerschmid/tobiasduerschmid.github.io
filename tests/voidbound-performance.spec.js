const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 375, height: 720 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no animated overlays or model preparation.');
});

test('preparing the next picture during dialogue preserves the same frame as seeking straight to it', async ({ page }) => {
  test.slow();
  const comparisons = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { contact } = await import('/js/voidbound/flight-time.mjs');
    const buffer = document.createElement('canvas');
    buffer.width = 640;
    buffer.height = 360;
    const ctx = buffer.getContext('2d', { willReadFrequently:true });
    const stage = document.createElement('div');
    async function sample(paint, scene, time) {
      stage.replaceChildren();
      while (!paint(stage,scene,time)) {
        if (paint.needsFallback()) throw new Error('Could not render '+scene);
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0,640,360);
      return ctx.getImageData(0,0,640,360).data;
    }
    const warm = createVista(() => {},640);
    await sample(warm,'lost',1);
    const results = {};
    for (const [scene, time] of [['signal',3], ['jump',contact], ['blackout',2]]) {
      await warm.prepare(scene);
      const frame = await sample(warm,scene,time);
      const seek = createVista(() => {},640);
      const direct = await sample(seek,scene,time);
      seek(stage,null);
      let bright = 0, change = 0;
      for (let i=0; i<frame.length; i++) {
        if (i%4 === 3) continue;
        if (frame[i] > 90) bright++;
        change += Math.abs(direct[i]-frame[i]);
      }
      results[scene] = { bright, difference:change/(640*360*3) };
    }
    warm(stage,null);
    return results;
  });
  for (const [scene, frame] of Object.entries(comparisons)) {
    expect(frame.bright, scene+' has visible detail').toBeGreaterThan(1000);
    expect(frame.difference, scene+' matches the direct seek').toBeLessThan(1);
  }
});

test('on a phone the portrait and jump timer leave no trace over the next speaker', async ({ page }) => {
  const [speaker, clock, cleanClock, engineering, replay] = await page.evaluate(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { jumpStart } = await import('/js/voidbound/flight-clock.mjs');
    const paint = await createCloseups();
    const canvas = document.createElement('canvas');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const ctx = canvas.getContext('2d',{ willReadFrequently:true });
    function visiblePixels(scene,time,overlay = true) {
      const shot = prologue.find(s => s.scene === scene);
      if (!overlay) ctx.clearRect(0,0,canvas.width,canvas.height);
      paint(ctx,shot,time,.72,overlay);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let n = 0;
      for (let i=3; i<pixels.length; i+=4) if (pixels[i]) n++;
      return n;
    }
    // Mara is in the main picture. She needs no overlay.
    return [visiblePixels('lost',2), visiblePixels('jump',jumpStart+3), visiblePixels('jump',jumpStart+3,false),
      visiblePixels('blackout',2), visiblePixels('lost',2)];
  });
  expect(speaker).toBeGreaterThan(1000);
  expect(clock).toBeGreaterThan(100);
  expect(clock).toEqual(cleanClock);
  expect(engineering).toBe(0);
  expect(replay).toEqual(speaker);
});
