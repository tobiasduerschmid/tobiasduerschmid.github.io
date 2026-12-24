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
      const camera = { look, canvas: () => stage.querySelector('canvas') };
      // Held by the page: nobody else holds a canvas outside the document while
      // its graphics card is away, and the browser may clear it away.
      (window.cameras ??= []).push(camera);
      return camera;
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

test('the mountains hide the sky behind them while the camera moves', async ({ page }) => {
  const views = await page.evaluate(async () => {
    const { look } = window.cameraFor(1728);
    const seen = [];
    for (const time of [.5, 3, 5.5, 8]) {
      const { light, data, width } = await look(time);
      const mean = (left, top, right, bottom) => {
        let sum = 0;
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) sum += light(x, y);
        return sum / ((bottom-top) * (right-left));
      };
      // The high mountain on the right, where the stars above are still bright.
      // Its rock and its trees differ a little from what is around them.
      let dots = 0;
      for (let y = 478; y < 520; y++) for (let x = 1440; x < 1600; x++) {
        if (light(x, y) > Math.max(light(x-5, y), light(x+5, y), light(x, y-5), light(x, y+5)) + 35) dots++;
      }
      // The far mountain in the west, left of the tripod. The evening glow
      // behind it is red, the mountain itself is blue.
      let red = 0, blue = 0;
      for (let y = 548; y < 558; y++) for (let x = 480; x < 505; x++) {
        red += data[4*(y*width+x)];
        blue += data[4*(y*width+x)+2];
      }
      seen.push({ time, dots, glow: red / blue, mountain: mean(1440, 478, 1600, 520) / mean(1440, 380, 1600, 420) });
    }
    return seen;
  });
  for (const { time, dots, glow, mountain } of views) {
    expect(glow, `evening glow through the western mountain at ${time} s`).toBeLessThan(.25);
    expect(dots, `stars on the mountain at ${time} s`).toBe(0);
    expect(mountain, `mountain against the sky above it at ${time} s`).toBeLessThan(.8);
  }
});

test('the valley has mist, woods and lit towns, and the mist drifts', async ({ page }) => {
  const { valley, lamps, drift } = await page.evaluate(async () => {
    const width = 960;
    const { look } = window.cameraFor(width);
    const before = await look(1);
    const view = (light, left, top, right, bottom) => {
      const values = [];
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) values.push(light(x, y));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return { mean, spread: Math.sqrt(values.reduce((a, b) => a + (b-mean)**2, 0) / values.length) };
    };
    // Between the telescope's legs and Sophia there are no lights.
    const valley = view(before.light, 480, 310, 540, 370);
    let lamps = 0;
    for (let y = 338; y < 374; y++) for (let x = 296; x < 374; x++) {
      const here = before.light(x, y);
      if (here > 90 && here > before.light(x-3, y) + 25 && here > before.light(x+3, y) + 25) lamps++;
    }
    // The camera moves too. Lay the later view over the earlier one where they
    // fit best, and see what is left. Averages over a few pixels skip the trees.
    const soft = ({ light }) => (x, y) => {
      let sum = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) sum += light(x+i, y+j);
      return sum / 49;
    };
    const first = soft(before), later = soft(await look(8));
    let drift = Infinity;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -24; dx <= 24; dx++) {
      let sum = 0, offset = 0, count = 0;
      const changes = [];
      for (let y = 330; y < 366; y += 4) for (let x = 90; x < 190; x += 4) changes.push(later(x+dx, y+dy) - first(x, y));
      offset = changes.reduce((a, b) => a + b, 0) / changes.length;
      for (const change of changes) { sum += Math.abs(change - offset); count++; }
      drift = Math.min(drift, sum / count);
    }
    return { valley, lamps, drift };
  });
  expect(valley.mean).toBeGreaterThan(15);
  expect(valley.spread).toBeGreaterThan(3);
  expect(lamps).toBeGreaterThan(10);
  expect(drift).toBeGreaterThan(1.4);
});

// Both are in the painting: a pale bank between two dark ridges, and thin
// wisps with dark gaps between them over the near valley.
test('mist lies between the far ridges and in wisps over the valley', async ({ page }) => {
  const { bank, wisps } = await page.evaluate(async () => {
    const { light } = await window.cameraFor(960).look(1);
    const patch = (left, top, width, height) => {
      let sum = 0;
      for (let y = top; y < top+height; y++) for (let x = left; x < left+width; x++) sum += light(x, y);
      return sum / width / height;
    };
    return {
      bank: patch(660, 310, 20, 10) - patch(700, 300, 20, 10),
      wisps: [[[344, 329], [368, 335]], [[388, 341], [388, 350]]].map(([pale, dark]) => patch(...pale, 12, 6) - patch(...dark, 12, 6)),
    };
  });
  expect(bank).toBeGreaterThan(18);
  for (const contrast of wisps) expect(contrast).toBeGreaterThan(11);
});

test('spits of land run out flat into the lake', async ({ page }) => {
  const ends = await page.evaluate(async () => {
    const { light } = await window.cameraFor(3456).look(6);
    const row = (left, top) => {
      let sum = 0;
      for (let y = top; y < top+5; y++) for (let x = left; x < left+9; x++) sum += light(x, y);
      return sum / 45;
    };
    // The last few units of land, and the water beside them.
    return [[695, 1417, 1408], [792, 1441, 1451]].map(([left, land, water]) => row(left, water) - row(left, land));
  });
  // A blunt end stands dark against the water.
  for (const step of ends) expect(step).toBeLessThan(8);
});

test('the fir in front of the evening glow has a calm outline', async ({ page }) => {
  const restless = await page.evaluate(async () => {
    const { look } = window.cameraFor(1728);
    const frames = [];
    for (let i = 0; i < 6; i++) frames.push(await look(4 + i/60));
    // What moves evenly changes evenly. A pixel that jumps to and fro does not.
    let count = 0, all = 0;
    for (let y = 389; y < 583; y++) for (let x = 0; x < 104; x++) {
      let jumps = 0;
      for (let i = 1; i < 5; i++) jumps += Math.abs(frames[i-1].light(x, y) - 2*frames[i].light(x, y) + frames[i+1].light(x, y));
      all++;
      if (jumps/4 > 6) count++;
    }
    return 100*count/all;
  });
  expect(restless).toBeLessThan(.5);
});

test('the night stands out of focus behind Sophia’s face', async ({ page }) => {
  const [sky, valley] = await page.evaluate(async () => {
    const { width, height, light } = await window.cameraFor(960).look(10);
    const mean = (left, top, right, bottom) => {
      let sum = 0, count = 0;
      for (let y = Math.ceil(top*height); y < bottom*height; y++) for (let x = Math.ceil(left*width); x < right*width; x++) {
        sum += light(x, y);
        count++;
      }
      return sum / count;
    };
    return [mean(.03, .05, .3, .3), mean(.08, .5, .3, .7)];
  });
  expect(sky).toBeGreaterThan(20);
  expect(valley).toBeGreaterThan(20);
});

test('the film is drawn once per refresh after the window changes its size', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    // The film asks for the whole screen, whose size a test cannot change.
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('no full screen'));
    const request = window.requestAnimationFrame.bind(window);
    let asked = 0;
    window.requestAnimationFrame = callback => {
      asked++;
      return request(callback);
    };
    // How many frames the page asks for in each refresh of the screen.
    window.requestsPerRefresh = async refreshes => {
      const start = asked;
      for (let i = 0; i < refreshes; i++) await new Promise(request);
      return (asked - start) / refreshes;
    };
  });
  await page.goto('/games/stargazer/');
  await page.getByRole('button', { name: 'Play intro' }).click();
  await expect.poll(() => page.evaluate(() => window.requestsPerRefresh(20))).toBeGreaterThan(.9);
  await page.waitForFunction(() => document.querySelector('#prologue canvas')?.width > 640);
  await page.setViewportSize({ width: 1100, height: 620 });
  // While the plates get their new size the page may ask more often.
  await page.evaluate(() => window.requestsPerRefresh(60));
  await expect.poll(() => page.evaluate(() => window.requestsPerRefresh(40))).toBeLessThan(1.5);
});

test('a sky that is ready for the next shot outlives the end of a dissolve', async ({ page }) => {
  const painted = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    // The start page has a camera of its own, which gets ready meanwhile.
    const stage = document.createElement('div');
    let plates = 0;
    const store = WebGL2RenderingContext.prototype.texStorage2D;
    WebGL2RenderingContext.prototype.texStorage2D = function(...args) {
      if (stage.contains(this.canvas)) plates++;
      return store.apply(this, args);
    };
    const paint = createVista(() => {}, 960);
    const context = Object.assign(document.createElement('canvas'), { width: 960, height: 540 }).getContext('2d');
    const show = async (scene, outgoing) => {
      while (!paint(stage, scene, 4, undefined, outgoing)) {
        if (paint.needsFallback()) throw new Error('WebGL unavailable');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    };
    await show('blackout');
    await paint.prepare('core');
    await show('core', { scene: 'blackout', seconds: 5, context });
    await paint.prepare('bridge');
    const ready = plates;
    // The dissolve is over.
    await show('core');
    await show('bridge');
    return { ready, again: plates - ready };
  });
  expect(painted.ready).toBeGreaterThan(0);
  expect(painted.again).toBe(0);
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
