const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'] },
});

test('space stretches on “now”, the corridor closes, then the rock hits', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const frames = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const { openingPerformances } = await import('/js/voidbound/speech-cues.mjs');
    const word = (index, name) => timing('crossing').lead / 1000 + openingAudio.crossing.starts[index]
      + openingPerformances['crossing-' + index][1][name] / 100;
    const zero = word(3, 'ten') - 10;
    const { hullStrike } = await import('/js/voidbound/flight-clock.mjs');
    const impact = timing('crossing').lead / 1000 + hullStrike;
    const host = document.createElement('div');
    const sample = document.createElement('canvas');
    sample.width = 960;
    sample.height = 540;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    const paint = createVista(() => {}, sample.width);
    while (!paint(host, 'jump', 0)) {
      if (paint.needsFallback()) throw Error('Jump scene failed to render in WebGL');
      await new Promise(requestAnimationFrame);
    }
    function flyingStar(data, x, y) {
      const away = Math.hypot(800 - x, 162 - y);
      const [ux, uy] = [(800 - x) / away, (162 - y) / away];
      const light = (along, beside) => {
        const i = 4 * (Math.round(y + uy * along + ux * beside) * sample.width + Math.round(x + ux * along - uy * beside));
        return Math.max(data[i], data[i + 1], data[i + 2]);
      };
      return [-9, 0, 9].every(along => Math.max(light(along, -1), light(along, 0), light(along, 1))
        >= Math.max(light(along, -4), light(along, 4)) + 45);
    }
    function snapshot(elapsed) {
      if (!paint(host, 'jump', sceneTime('crossing', elapsed))) throw Error('Lost the jump picture');
      ctx.drawImage(host.firstChild, 0, 0, sample.width, sample.height);
      const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
      // The leading edge of the cyan exhaust tracks the nozzles even
      // when the trails lengthen. Ignore isolated stars at either edge.
      const xs = [], ys = [];
      let shift = 0, starTint = 0, throat = 0, farEdge = 0, trails = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const x = (i / 4) % sample.width, y = Math.floor(i / 4 / sample.width);
        if (x >= 740 && x < 860 && y >= 60 && y < 120) shift += b-r;
        if (x >= 752 && x < 848 && y >= 126 && y < 198) throat += (r + g) / 2;
        // The glare of the foreign star is small, so look close to it.
        if (x >= 776 && x < 824 && y >= 140 && y < 184) starTint += b-r;
        // The lower edge lies farthest from the opening. A strip across the
        // whole picture averages over the dark gaps between the clouds, which
        // a small patch of sky does not.
        if (y >= 500) farEdge += (r + g + b) / 3;
        // In the sky below the bow, which the opening has not reached when the
        // ship enters, a star that flies past draws a thin line along the ray
        // toward the rift: bright on the ray, dark beside it. A star at rest is
        // a point, and the clouds of the corridor are wide.
        if (x >= 440 && x < 700 && y >= 325 && y < 480 && flyingStar(data, x, y)) trails++;
        if (g > 150 && b > 145 && g > r + 70 && g > b - 10) {
          xs.push(x);
          ys.push(y);
        }
      }
      xs.sort((a, b) => a - b);
      const edge = Math.floor(xs.length * .05);
      // Trace the empty span ahead of the projected bow. A moving
      // beam lights contiguous columns, unlike isolated stars.
      function litColumns(start, end) {
        let count = 0;
        for (let x = start; x < end; x++) {
          for (let y = 127; y <= 168; y++) {
            const i = (y * sample.width + x) * 4;
            if (data[i+1] > 150 && data[i+2] > 150) {
              count++;
              break;
            }
          }
        }
        return count;
      }
      // Golden pixels in the open sky around the ship and ahead of her bow.
      function goldenAround() {
        let count = 0;
        for (const [left, top, right, bottom] of [[80, 5, 440, 45], [470, 5, 750, 60], [692, 100, 772, 200], [440, 300, 700, 380]]) {
          for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
            const i = (y * sample.width + x) * 4;
            if (data[i] > 90 && data[i] > data[i+1] && data[i+1] > data[i+2] + 25) count++;
          }
        }
        return count;
      }
      return {
        shift: shift / (120 * 60), starTint: starTint / (48 * 44), exhaust: xs.length,
        nearBow: litColumns(692, 725), nearGate: litColumns(764, 797), around: goldenAround(),
        x: xs.at(-1 - edge) / sample.width, height: (ys.at(-1 - edge) - ys[edge]) / sample.height,
        throat: throat / (96 * 72), farEdge: farEdge / (960 * 40), trails,
      };
    }
    const now = word(2, 'now');
    return [now - 1, now - .38, now, now + .45, zero + 1, zero + 3, zero + 10, impact - .08, impact + .67, impact + 2.82].map(snapshot);
  });
  const [before, launch, now, entry, one, three, ten, emerged, strike, drift] = frames;
  expect(before.nearBow, 'beam rests before the pilot gives the signal').toBeLessThan(7);
  expect(launch.nearBow, 'light travels out from the nose').toBeGreaterThan(26);
  expect(launch.nearGate, 'the beam has yet to reach the gate').toBeLessThan(7);
  expect(now.nearGate, 'light reaches the gate on “now”').toBeGreaterThan(26);
  for (const { around } of [before, launch, now]) expect(around, 'nothing golden hangs in the sky around the ship').toBeLessThan(60);
  expect(now.throat, 'the corridor waits for the beam to arrive').toBeLessThan(65);
  expect(before.throat, 'ordinary stars before ignition').toBeLessThan(65);
  expect(entry.throat, 'rift opens on the command').toBeGreaterThan(before.throat + 95);
  for (const { trails } of [before, launch, now, entry]) expect(trails, 'the stars rest outside the opening').toBeLessThan(10);
  expect(one.trails, 'stars fly past inside the corridor').toBeGreaterThan(600);
  expect(entry.farEdge, 'outer sky stays in normal space at first').toBeLessThan(before.farEdge + 30);
  expect(three.farEdge, 'the camera passes through the expanding opening').toBeGreaterThan(before.farEdge + 30);
  expect(one.x, 'ship breaks away from the camera on entry').toBeGreaterThan(now.x + .14);
  expect(three.x, 'visible flight by +03').toBeGreaterThan(now.x + .055);
  expect(ten.x, 'cross mid-frame during the count').toBeGreaterThan(.5);
  expect(ten.height, 'receding engine cluster').toBeLessThan(one.height * .8);
  expect(strike.height, 'hull still readable at impact').toBeGreaterThan(.065);
  expect(emerged.x, 'she is ahead when the corridor falls').toBeGreaterThan(.95*ten.x);
  expect(strike.height, 'then the camera draws near').toBeGreaterThan(1.2*emerged.height);
  expect(drift.exhaust, 'engine trails die down after the strike').toBeLessThan(strike.exhaust * .3);
  expect(ten.shift, 'forward light shifts blue during cruise').toBeGreaterThan(10);
  expect(emerged.throat, 'the bright passage closes before contact').toBeLessThan(.65 * ten.throat);
  expect(emerged.exhaust, 'the ship still has power on emergence').toBeGreaterThan(drift.exhaust);
  expect(drift.starTint, 'warm starlight after the field collapses').toBeLessThan(-10);
});

test('the Ship library explains the emergency exit on request and returns to the lesson', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Skip intro').click();
  await button('Ship library').click();
  await button('Ask the ship’s library').click();
  const library = page.getByRole('dialog', { name: 'Ship library' });
  const lesson = library.getByRole('heading', { name: 'Design tradeoffs', exact: true });
  await expect(lesson).toBeVisible();
  await button('How did we survive the jump?').click();
  await expect(library.getByRole('heading', { name: 'Flight recorder' })).toBeVisible();
  await expect(library).toContainText(/drive shut down.*fragment hit/i);
  await button('How did we get into orbit?').click();
  await expect(library).toContainText(/thruster burn.*400 kilometres/i);
  await button('What did the rock damage?').click();
  await expect(library).toContainText(/main antenna.*power line.*short-range antenna/i);
  await button('Back to lesson').click();
  await expect(lesson).toBeVisible();
  await expect(library.getByText(/whose goal matters, what alternative you tested and what each choice costs/)).toBeVisible();
});
