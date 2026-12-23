const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installStarTracker, quantile } = require('./helpers/steady-stars');

// The stars around the ship while she waits for the jump. There is no air in
// space, so nothing makes them twinkle while the camera drifts.
test.use({ launchOptions: graphicsLaunchOptions() });

test('every star keeps its light while the camera drifts past it', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows no moving stars.');
  await page.evaluate(installStarTracker);
  const stars = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    // As fine as the screen of a laptop. A smaller picture has other pixels.
    const width = 2880, height = 1620;
    const host = document.createElement('div'), paint = createVista(() => {}, width);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    // Below the bow, where no part of the ship crosses the sky.
    return window.followStars(40, [1500, 850, 1200, 620], async picture => {
      const voice = 8+picture/60;
      while (!paint(host, 'jump', sceneTime('crossing', timing('crossing').lead/1000+voice))) {
        if (paint.needsFallback()) throw new Error('Could not render the jump');
        await new Promise(requestAnimationFrame);
      }
      pen.drawImage(host.querySelector('canvas'), 0, 0);
      return canvas;
    });
  });
  expect(stars.length, 'stars to follow').toBeGreaterThan(15);
  expect(quantile(stars, 'light', .5), 'change of the light of a star').toBeLessThan(.03);
  expect(quantile(stars, 'light', .9), 'also of the least steady ones').toBeLessThan(.06);
  expect(quantile(stars, 'uneven', .5), 'even steps, in pixels').toBeLessThan(.2);
});

test('nebula and distant stars keep their places while the ship gathers speed', async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows no moving sky.');
  const size = await page.evaluate(async () => {
    const { jumpShader } = await import('/js/voidbound/vortex.mjs');
    const { jumpTime } = await import('/js/voidbound/flight-time.mjs');
    const { compile } = await import('/js/voidbound/shader-program.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const [width, height] = [836, 470];
    const gl = Object.assign(document.createElement('canvas'), { width, height }).getContext('webgl2');
    const pass = compile(gl, jumpShader);
    gl.useProgram(pass.program);
    gl.uniform2f(pass.uniforms.resolution, width, height);
    const film = voice => jumpTime(sceneTime('crossing', timing('crossing').lead/1000+voice));
    // The sky alone, without the ship and the stars that fly past.
    function sky(voice) {
      gl.uniform1f(pass.uniforms.time, film(voice));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixels = new Uint8Array(4*width*height);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    }
    const [from, to] = [sky(9.4), sky(11.9)];
    // Follow a patch at either end of the picture.
    const places = [[120, 330], [560, 100]].map(([left, top]) => {
      let best = Infinity, place;
      for (let dy = -60; dy <= 40; dy++) for (let dx = -60; dx <= 130; dx++) {
        if (left+dx < 0 || left+dx > width-60 || top+dy < 0 || top+dy > height-60) continue;
        let error = 0;
        for (let y = 0; y < 60; y += 2) for (let x = 0; x < 60; x += 2) {
          error += Math.abs(from[4*((top+y)*width+left+x)+2]-to[4*((top+y+dy)*width+left+x+dx)+2]);
        }
        if (error < best) { best = error; place = [left+dx, top+dy]; }
      }
      return place;
    });
    return Math.hypot(places[0][0]-places[1][0], places[0][1]-places[1][1])/Math.hypot(440, 230);
  });
  // A sky that shrinks looks like a warping camera.
  expect(size, 'size of the sky at the end against the start').toBeGreaterThan(.8);
  expect(size).toBeLessThan(1.02);
});
