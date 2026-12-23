const {test, expect} = require('@playwright/test');
const {PNG} = require('playwright-core/lib/utilsBundle');
const {chromiumLaunchOptions} = require('../scripts/chromium-launch-options');
const {muteTestSpeakers, withoutLivingPaintings} = require('./helpers/stakeholder-interview');

const mars = '/SEBook/interviews/mars-friends/';

// Headless Chromium draws WebGL only when told how: on a Mac's graphics processor, in software elsewhere.
const graphics = process.platform === 'darwin'
  ? ['--use-angle=metal', '--enable-gpu']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
test.use({
  viewport: {width:960, height:640},
  launchOptions: {...chromiumLaunchOptions(), args:['--mute-audio', ...graphics]},
});

// The page asks for a real graphics processor. A software one is good enough to check what is drawn.
test.beforeEach(async ({page}) => {
  await muteTestSpeakers(page);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return getContext.call(this, type, options && {...options, failIfMajorPerformanceCaveat:false});
    };
  });
});

const briefing = page => page.getByRole('region', {name:'Opening briefing'});
const living = page => briefing(page).getByTestId('living-painting');
const lightMotion = page => briefing(page).getByTitle('Background scenery');
const stage = page => briefing(page).locator('[data-opening-scene]');

async function picture(page) {
  return PNG.sync.read(await stage(page).screenshot());
}

/** The largest colour difference between two pictures, averaged over the cells of a coarse grid. */
function largestCellDifference(a, b, columns = 16, rows = 9) {
  const sums = new Float64Array(columns * rows * 6);
  const counts = new Uint32Array(columns * rows);
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const cell = Math.floor(y / a.height * rows) * columns + Math.floor(x / a.width * columns);
      const at = (y * a.width + x) * 4;
      counts[cell]++;
      for (let c = 0; c < 3; c++) {
        sums[cell * 6 + c] += a.data[at + c];
        sums[cell * 6 + 3 + c] += b.data[at + c];
      }
    }
  }
  let largest = 0;
  counts.forEach((count, cell) => {
    for (let c = 0; c < 3; c++) largest = Math.max(largest, Math.abs(sums[cell * 6 + c] - sums[cell * 6 + 3 + c]) / count);
  });
  return largest;
}

test('each living painting begins as the still it covers: same place, same light', async ({page}) => {
  // Hold the animation clock, so every scene stays at its first frame.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => request.call(window, () => callback(0));
  });
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  await page.goto(mars);
  for (const [index, beat] of scenario.opening.beats.entries()) {
    await expect(briefing(page).getByRole('heading', {name:beat.title})).toBeVisible();
    // Both shots share the stage while one dissolves into the next.
    await expect(living(page)).toHaveCount(1);
    // Once it covers the still, the picture draws the camera's move itself. Stop the camera well into its move first.
    const camera = briefing(page).locator('.interview-opening__camera')
      .filter({has:page.locator(`template[data-living-painting$="${beat.artwork.split('/').at(-1)}"]`)});
    await camera.evaluate(box => {
      for (const move of box.getAnimations()) {
        move.pause();
        move.currentTime = 15000;
      }
    });
    await expect(camera).toHaveClass(/is-living/);
    // With the clock held, only starting to play draws the picture anew.
    await page.getByRole('button', {name:'Pause scenery'}).click();
    await page.getByRole('button', {name:'Play scenery'}).click();
    await expect(page.getByRole('button', {name:'Pause scenery'})).toBeVisible();
    await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
    await page.getByRole('button', {name:'Pause scenery'}).click();
    const alive = await picture(page);
    await camera.evaluate(box => {
      box.classList.remove('is-living');
      box.querySelector('canvas').style.visibility = 'hidden';
    });
    const still = await picture(page);
    // Corrected details differ a little from the still; a shifted, blank or differently graded picture differs a lot.
    expect(largestCellDifference(alive, still), `${beat.id}: levels of 255`).toBeLessThan(14);
    await page.getByRole('button', {name:'Play scenery'}).click();
    if (index < scenario.opening.beats.length - 1) await briefing(page).getByRole('button', {name:'Next scene'}).click();
  }
});

test('the people in the first shot hold their pose until the learner starts the briefing', async ({page}) => {
  await page.goto(mars);
  await expect(living(page).locator('..')).toHaveClass(/is-living/);
  // Hold the camera, so that only the people can move where the nearer one stands.
  await living(page).evaluate(canvas => { for (const move of canvas.parentElement.getAnimations()) move.pause(); });
  const {width, height} = await stage(page).boundingBox();
  const figure = {x:width * .2, y:height * .45, width:width * .3, height:height * .5};
  const look = async () => {
    const {x, y} = await stage(page).boundingBox();
    return PNG.sync.read(await page.screenshot({clip:{...figure, x:x + figure.x, y:y + figure.y}}));
  };
  const seconds = count => page.evaluate(wait => new Promise(resolve => {
    const from = performance.now();
    requestAnimationFrame(function tick(now) { if (now - from > wait) resolve(); else requestAnimationFrame(tick); });
  }), count * 1000);

  const before = await look();
  await seconds(3);
  const waiting = await look();
  await briefing(page).getByRole('button', {name:'Start briefing'}).click();
  await seconds(3);
  const walking = await look();

  const atRest = largestCellDifference(before, waiting), underWay = largestCellDifference(waiting, walking);
  expect(underWay).toBeGreaterThan(3 * atRest);
  expect(underWay).toBeGreaterThan(20);
});

test('halfway across the edge of a cut-out its colour is as pure as inside it', async ({page}) => {
  // Two pixels: opaque orange, and nothing at all. Some browsers turn the colour under full transparency black.
  const orange = [200, 100, 40];
  const cutOut = new PNG({width:2, height:1});
  cutOut.data.set([...orange, 255, 0, 0, 0, 0]);
  await page.route('**/cut-out.png', route => route.fulfill({contentType:'image/png', body:PNG.sync.write(cutOut)}));
  await page.goto(mars, {waitUntil:'domcontentloaded'});

  const [red, green, blue, cover] = await page.evaluate(async () => {
    const engine = '/js/stakeholder-interview/living-painting';
    const [{loadBitmap}, {createProgram, createTexture}, {FRAGMENT_HEADER, FULL_FRAME_VERTEX}] =
      await Promise.all(['bitmap', 'webgl', 'shaders'].map(name => import(`${engine}/${name}.mjs`)));
    const gl = Object.assign(document.createElement('canvas'), {width:1, height:1}).getContext('webgl2');
    const texture = createTexture(gl, await loadBitmap('/cut-out.png'));
    const {program, uniforms} = createProgram(gl, FULL_FRAME_VERTEX, `${FRAGMENT_HEADER}
      uniform sampler2D uCutOut;
      out vec4 color;
      void main() { color = sharpWithAlpha(uCutOut, vec2(.5), vec2(2., 1.)); }`);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniforms.uCutOut, 0);
    gl.uniform1f(uniforms.uPixel, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return Array.from(pixel);
  });

  expect(Math.abs(cover - 128)).toBeLessThanOrEqual(3);
  [red, green, blue].forEach((level, channel) => expect(Math.abs(level - orange[channel])).toBeLessThanOrEqual(4));
});

test('pausing the scenery freezes the living painting and playing moves it on', async ({page}) => {
  await page.goto(mars);
  await expect(living(page)).toHaveCSS('opacity', '1');
  await page.getByRole('button', {name:'Pause scenery'}).click();
  const held = await stage(page).screenshot();
  // Long enough for a dozen frames, had it still been moving.
  await page.evaluate(() => new Promise(resolve => {
    let frames = 12;
    requestAnimationFrame(function next() { if (--frames) requestAnimationFrame(next); else resolve(); });
  }));
  expect(held.equals(await stage(page).screenshot())).toBe(true);
  await page.getByRole('button', {name:'Play scenery'}).click();
  await expect.poll(async () => held.equals(await stage(page).screenshot())).toBe(false);
});

test('on a slow line a painting arrives before anything of its living scene is asked for', async ({page}) => {
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const {artwork} = scenario.opening.beats[1];
  const name = artwork.split('/').at(-1);
  const asked = [];
  page.on('request', request => {
    const {pathname} = new URL(request.url());
    if (pathname.includes(`/living/${name}/`) || pathname.includes(`/scenes/${name}/`)) asked.push(pathname);
  });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route(`**${artwork}/3840.webp`, async route => { await held; await route.continue(); });
  const requested = page.waitForRequest(`**${artwork}/3840.webp`);
  await page.goto(mars);
  try {
    await requested;
    // By the time the first shot is alive, an early request for the second scene would have been made.
    await expect(living(page)).toHaveCSS('opacity', '1');
    expect(asked).toEqual([]);
  } finally { release(); }
  // It still loads ahead of its shot.
  await expect.poll(() => asked.length).toBeGreaterThan(0);
});

test('a browser without WebGL shows the painting with its light motion', async ({page}) => {
  await withoutLivingPaintings(page);
  await page.goto(mars);
  await expect(lightMotion(page)).toBeVisible();
  await expect(living(page)).toHaveCount(0);
});

test('losing the graphics processor mid-scene hands over to the light motion', async ({page}) => {
  await page.goto(mars);
  await expect(living(page)).toHaveCSS('opacity', '1');
  await living(page).evaluate(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await expect(living(page)).toHaveCount(0);
  await expect(lightMotion(page)).toBeVisible();
  await expect(briefing(page).locator('img.interview-opening__set')).toBeVisible();
});

for (const {wish, ask} of [
  {wish:'reduced motion', ask:page => page.emulateMedia({reducedMotion:'reduce'})},
  {wish:'saved data', ask:page => page.addInitScript(() => Object.defineProperty(navigator, 'connection', {value:{saveData:true}}))},
]) {
  test(`a visitor who asked for ${wish} downloads nothing for the living paintings`, async ({page}) => {
    await ask(page);
    const downloads = [];
    page.on('request', request => { if (/\/(living|living-painting\/scenes)\//.test(request.url())) downloads.push(request.url()); });
    const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
    await page.goto(mars);
    await briefing(page).getByRole('button', {name:'Next scene'}).click();
    await expect(briefing(page).locator(`img[src="${scenario.opening.beats[1].artwork}/3840.webp"]`)).toBeVisible();
    await expect(living(page)).toHaveCount(0);
    expect(downloads).toEqual([]);
  });
}
