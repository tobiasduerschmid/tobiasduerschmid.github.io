const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

// The same frame drawn twice as fine and averaged shows what the ground
// should look like. Real movement is in both. What differs from frame to
// frame is flicker.
test('the lunar ground stays calm and sharp while the camera slides past the dock', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  const ground = await page.evaluate(async () => {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    // The lower part of the picture, left of the platform's post.
    const film = 960, width = 720, height = 150, top = 390, frames = 6;
    const cameras = [1, 2].map(density => {
      const stage = document.createElement('div');
      const paint = createVista(() => {}, film*density);
      const sheet = document.createElement('canvas');
      sheet.width = width;
      sheet.height = height;
      const context = sheet.getContext('2d', { willReadFrequently: true });
      context.imageSmoothingQuality = 'high';
      return async voice => {
        const seconds = sceneTime('shipyard', timing('shipyard').lead/1000 + voice);
        while (!paint(stage, 'yard', seconds, 0, undefined, undefined, undefined, voice)) {
          if (paint.needsFallback()) throw new Error('WebGL shipyard unavailable');
          await new Promise(resolve => setTimeout(resolve, 30));
        }
        context.drawImage(stage.querySelector('canvas'), 0, top*density, width*density, height*density, 0, 0, width, height);
        const { data } = context.getImageData(0, 0, width, height);
        return Float32Array.from({ length: width*height },
          (_, i) => .2126*data[4*i] + .7152*data[4*i+1] + .0722*data[4*i+2]);
      };
    });
    // Crater rims and shadow edges: brightness that jumps from one pixel to the next.
    const crisp = picture => picture.filter((v, i) => i > width && i % width > 0
      && Math.hypot(v-picture[i-1], v-picture[i-width]) > 30).length/picture.length;
    const flicker = new Float32Array(width*height);
    let before, edges;
    for (let frame = 0; frame < frames; frame++) {
      const voice = 18 + frame/60;
      const drawn = await cameras[0](voice), fine = await cameras[1](voice);
      edges ??= crisp(drawn);
      const error = drawn.map((v, i) => v - fine[i]);
      if (before) for (let i = 0; i < error.length; i++) flicker[i] += Math.abs(error[i]-before[i])/(frames-1);
      before = error;
    }
    return { restless: flicker.filter(v => v > 6).length/flicker.length, edges };
  });
  test.skip(!ground, 'WebGL2 unavailable');
  expect(ground.restless, 'share of the ground that flickers by more than 6 of 255').toBeLessThan(.02);
  // A calm picture could also be a blurred one. Smeared over four pixels,
  // the same ground falls below this share.
  expect(ground.edges, 'share of the ground on a crisp edge').toBeGreaterThan(.045);
});

test('the ground reaches the corner of the picture where the camera stops', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  const corner = await page.evaluate(async () => {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { dockStop } = await import('/js/voidbound/edit.mjs');
    const stage = document.createElement('div');
    const paint = createVista(() => {}, 960);
    while (!paint(stage, 'yard', dockStop)) {
      if (paint.needsFallback()) throw new Error('WebGL shipyard unavailable');
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 8;
    const context = sheet.getContext('2d');
    context.drawImage(stage.querySelector('canvas'), 952, 532, 8, 8, 0, 0, 8, 8);
    const { data } = context.getImageData(0, 0, 8, 8);
    return data.reduce((sum, v, i) => i % 4 === 0 ? sum+v : sum, 0)/64;
  });
  test.skip(corner === null, 'WebGL2 unavailable');
  // Even shaded ground is brighter than the empty sky, which has almost no red.
  expect(corner, 'red light in the lower right corner').toBeGreaterThan(8);
});

// Between its shots the film gives the largest pictures and maps back to the
// graphics card. A viewer who goes back must not see that.
test('papers and dock look the same after the film was somewhere else', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  const changed = await page.evaluate(async () => {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createVista }, { sceneTime, timing }] = await Promise.all(['vista', 'edit'].map(load));
    const stage = document.createElement('div');
    const paint = createVista(() => {}, 960);
    const sheet = document.createElement('canvas');
    sheet.width = 960;
    sheet.height = 540;
    const context = sheet.getContext('2d', { willReadFrequently: true });
    async function show(id, scene, voice) {
      const seconds = sceneTime(id, timing(id).lead/1000 + voice);
      while (!paint(stage, scene, seconds, 0, undefined, undefined, undefined, voice)) {
        if (paint.needsFallback()) throw new Error('No picture of ' + scene);
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      context.drawImage(stage.querySelector('canvas'), 0, 0);
      return context.getImageData(0, 0, 960, 540).data;
    }
    const farthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v-b[i])), 0);
    const papers = await show('shipyard', 'yard', 4), dock = await show('shipyard', 'yard', 22);
    await show('kite', 'core', 2);
    const dockAgain = await show('shipyard', 'yard', 22), papersAgain = await show('shipyard', 'yard', 4);
    return { papers: farthest(papers, papersAgain), dock: farthest(dock, dockAgain) };
  });
  test.skip(!changed, 'WebGL2 unavailable');
  expect(changed.papers, 'largest change of a colour value on the papers').toBeLessThanOrEqual(2);
  expect(changed.dock, 'largest change of a colour value at the dock').toBeLessThanOrEqual(2);
});
