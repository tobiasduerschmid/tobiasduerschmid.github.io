const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 960, height: 540 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio', ...(process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])] },
});

test.beforeEach(async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    // One camera for each width. LOOK returns the hill at a second of the
    // narration, and brightness by pixel.
    window.cameraFor = (width, scene = 'lost') => {
      const height = width * 9 / 16;
      // The view through the bridge window alone, without rocks in front.
      const paint = createVista(() => {}, width, { windowOnly: scene === 'bridge' });
      const stage = document.createElement('div');
      const copy = document.createElement('canvas');
      copy.width = width;
      copy.height = height;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      const look = async time => {
        const start = performance.now();
        while (!paint(stage, scene, time, undefined, undefined, undefined, undefined, time)) {
          if (paint.needsFallback() || performance.now() - start > 40000) throw new Error('Nothing to look at');
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        ctx.drawImage(stage.querySelector('canvas'), 0, 0, width, height);
        const { data } = ctx.getImageData(0, 0, width, height);
        const light = (x, y) => {
          const i = 4 * (Math.round(y) * width + Math.round(x));
          return .2126 * data[i] + .7152 * data[i+1] + .0722 * data[i+2];
        };
        return { width, height, data, light };
      };
      return { look, canvas: () => stage.querySelector('canvas') };
    };
  });
});

for (const { sky, scene, region } of [
  // Left of the telescope, away from the star that Sophia finds.
  { sky: 'above the ridge', scene: 'lost', region: [.02, .05, .16, .42] },
  // Along the top of the window, above the ringed planet.
  { sky: 'outside the bridge', scene: 'bridge', region: [.2, .02, .6, .12] },
]) test(`a star ${sky} covers no more pixels on a large screen than on a small one`, async ({ page }) => {
  const [small, large] = await page.evaluate(async ({ scene, region: [left, top, right, bottom] }) => {
    const medianStar = async width => {
      const { height, light } = await window.cameraFor(width, scene).look(4);
      const reach = 7, areas = [];
      for (let y = Math.round(top * height); y < bottom * height; y++) for (let x = Math.round(left * width); x < right * width; x++) {
        const peak = light(x, y);
        const sky = Math.max(light(x-reach, y), light(x+reach, y), light(x, y-reach), light(x, y+reach));
        if (peak < sky + 18) continue;
        let highest = true, area = 0;
        for (let j = -reach; j <= reach && highest; j++) for (let i = -reach; i <= reach; i++) {
          if (i*i + j*j > reach*reach) continue;
          const here = light(x+i, y+j);
          if (here > peak && Math.max(Math.abs(i), Math.abs(j)) < 3) { highest = false; break; }
          if (here > (peak + sky) / 2) area++;
        }
        if (highest) areas.push(area);
      }
      areas.sort((a, b) => a - b);
      return { stars: areas.length, pixels: areas[areas.length >> 1] };
    };
    return [await medianStar(1728), await medianStar(3456)];
  }, { scene, region });
  expect(small.stars).toBeGreaterThan(10);
  expect(large.stars).toBeGreaterThan(10);
  expect(large.pixels / small.pixels).toBeLessThan(1.4);
});

test('no star shines in front of the mountains while the camera moves', async ({ page }) => {
  // The dark slopes on the right have no houses, so nothing there may shine.
  const dots = await page.evaluate(async () => {
    const { look } = window.cameraFor(1728);
    const found = [];
    for (const time of [.5, 3, 5.5, 8]) {
      const { light } = await look(time);
      // Trees and rock differ a little from their surroundings, a star much more.
      for (let y = 505; y < 530; y++) for (let x = 1230; x < 1500; x++) {
        const around = Math.max(light(x-5, y), light(x+5, y), light(x, y-5), light(x, y+5));
        if (light(x, y) > around + 18) found.push([time, x, y]);
      }
    }
    return found;
  });
  expect(dots).toEqual([]);
});

test('the hill looks the same after a jump in time as in playback', async ({ page }) => {
  const change = await page.evaluate(async () => {
    const playing = window.cameraFor(960), jumping = window.cameraFor(960);
    for (const time of [3.9, 4, 4.1, 4.2]) await playing.look(time);
    const played = (await playing.look(4.3)).data.slice();
    await jumping.look(8);
    const jumped = (await jumping.look(4.3)).data;
    return played.reduce((most, value, i) => Math.max(most, Math.abs(value - jumped[i])), 0);
  });
  expect(change).toBe(0);
});

test('the night comes back after the graphics card drops it', async ({ page }) => {
  const [before, after] = await page.evaluate(async () => {
    const { look, canvas } = window.cameraFor(960);
    const mean = ({ data }) => data.reduce((sum, value) => sum + value, 0) / data.length;
    const first = mean(await look(4));
    const lost = canvas().getContext('webgl2').getExtension('WEBGL_lose_context');
    const gone = new Promise(resolve => canvas().addEventListener('webglcontextlost', resolve, { once: true }));
    lost.loseContext();
    await gone;
    await new Promise(resolve => setTimeout(resolve, 50));
    lost.restoreContext();
    await new Promise(resolve => setTimeout(resolve, 200));
    return [first, mean(await look(4))];
  });
  expect(after).toBeCloseTo(before, 1);
});
