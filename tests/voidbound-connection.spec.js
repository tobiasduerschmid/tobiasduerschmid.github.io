const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 960, height: 540 }, reducedMotion: 'no-preference' });

const button = (page, name) => page.getByRole('button', { name, exact: true });

// Keeps every recording of the film, by its name.
async function keepRecordings(page) {
  await page.addInitScript(() => {
    window.recordings = {};
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.recordings[this.src.split('/').pop().split('.')[0]] = this;
      return play.call(this);
    };
  });
}
const heard = (page, name) => page.evaluate(name => window.recordings[name]?.currentTime ?? 0, name);

function gate() {
  let open;
  const opened = new Promise(resolve => { open = resolve; });
  return { open, hold: async route => { await opened; await route.continue().catch(() => {}); } };
}

// How much of the picture behind the texts is not black, from 0 to 1.
async function lit(page) {
  const picture = await page.screenshot({ clip: { x: 0, y: 60, width: 960, height: 260 } });
  return page.evaluate(async bytes => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const view = new OffscreenCanvas(96, 26).getContext('2d');
    view.drawImage(image, 0, 0, 96, 26);
    const { data } = view.getImageData(0, 0, 96, 26);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i+1] + data[i+2] > 90) bright++;
    return bright / (96*26);
  }, [...picture]);
}

test('nobody speaks over an empty screen while the camera and the still of a scene are on their way', async ({ page }) => {
  test.slow();
  await keepRecordings(page);
  const camera = gate(), still = gate();
  await page.route('**/js/voidbound/vista.mjs*', camera.hold);
  await page.route('**/assets/voidbound/flight/press.webp', still.hold);
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect.poll(() => heard(page, 'lost'), { timeout: 15000 }).toBeGreaterThan(0);
  expect(await lit(page)).toBeGreaterThan(.2);

  await button(page, 'Next scene').press('Enter');
  // Long enough for the film to go on, if it did not look at the picture.
  await page.waitForTimeout(11000);
  expect(await heard(page, 'shipyard')).toBe(0);
  expect(await lit(page)).toBeGreaterThan(.2);

  still.open();
  await expect.poll(() => heard(page, 'shipyard'), { timeout: 15000 }).toBeGreaterThan(0);
  expect(await lit(page)).toBeGreaterThan(.5);
  camera.open();
});

test('a camera that comes late fades in over the still', async ({ page }) => {
  test.slow();
  await keepRecordings(page);
  const camera = gate();
  await page.route('**/js/voidbound/vista.mjs*', camera.hold);
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs WebGL.');
  await button(page, 'Play intro').click();
  await expect.poll(() => heard(page, 'lost'), { timeout: 15000 }).toBeGreaterThan(0);
  camera.open();
  await expect(page.locator('.opening .orbital-view')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.opening .last-frame')).toHaveCount(0);
  expect(await lit(page)).toBeGreaterThan(.2);
});

for (const [part, file] of [['the camera', 'voidbound/newsprint'], ['the faces', 'face-engine/held-feeling']]) {
  test(`one failed request for a part of ${part} does not cost the film its pictures`, async ({ page }) => {
    let requests = 0;
    // The site lets browsers keep its modules. Servers for development often do not.
    await page.route('**/js/**/*.mjs*', async route => {
      if (route.request().url().includes(`/${file}.mjs`) && !requests++) return route.fulfill({ status: 503, body: '' });
      try {
        const response = await route.fetch();
        await route.fulfill({ response, headers: { ...response.headers(), 'cache-control': 'max-age=600' } });
      } catch { /* The page is closed. */ }
    });
    test.slow();
    await page.goto('/games/stargazer/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs WebGL.');
    // The module itself can only be loaded once in a page.
    await expect.poll(() => requests, { timeout: 40000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(file => import(`/js/${file}.mjs`).then(() => 'loaded', () => 'lost'), file),
      { timeout: 20000 }).toBe('loaded');
  });
}

test('a recording that fails twice is still heard, without a word to the viewer', async ({ page }) => {
  await keepRecordings(page);
  let requests = 0;
  await page.route('**/speech/shipyard.mp3*', route => ++requests < 4 ? route.fulfill({ status: 503, body: '' }) : route.continue());
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect.poll(() => heard(page, 'lost'), { timeout: 15000 }).toBeGreaterThan(0);
  await button(page, 'Next scene').press('Enter');
  await expect.poll(async () => {
    await expect(button(page, 'Retry dialogue')).toHaveCount(0);
    return heard(page, 'shipyard');
  }, { timeout: 15000 }).toBeGreaterThan(.3);
});

test('faces that load for long do not hold up a scene that is ready', async ({ page }) => {
  await keepRecordings(page);
  const faces = gate();
  await page.route(/voidbound\/(crew|hana)\.webp/, faces.hold);
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await button(page, 'Next scene').press('Enter');
  await expect.poll(() => heard(page, 'shipyard'), { timeout: 14000 }).toBeGreaterThan(0);
  faces.open();
});

test('music and effects that fail once join the film later', async ({ page }) => {
  await keepRecordings(page);
  const failed = new Set();
  await page.route(/\/(first-contact|foley)\.mp3/, route => {
    const file = route.request().url().match(/first-contact|foley/)[0];
    if (failed.has(file)) return route.continue();
    failed.add(file);
    return route.fulfill({ status: 503, body: '' });
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  for (const file of ['first-contact', 'foley']) {
    await expect.poll(() => page.evaluate(file => {
      const recording = window.recordings[file];
      return recording && !recording.paused ? recording.currentTime : 0;
    }, file), { timeout: 15000 }).toBeGreaterThan(.3);
  }
});

test('music and effects are with the picture again after a recording that had to wait', async ({ page }) => {
  test.slow();
  await keepRecordings(page);
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect.poll(() => heard(page, 'lost'), { timeout: 15000 }).toBeGreaterThan(1);
  // The recording stops coming in for a while, the music does not.
  await page.evaluate(() => {
    const { lost } = window.recordings;
    lost.playbackRate = 0;
    setTimeout(() => { lost.playbackRate = 1; }, 4000);
  });
  await page.waitForTimeout(5500);
  const apart = await page.evaluate(async () => {
    const { scorePosition } = await import('/js/voidbound/foley.mjs');
    const { timing } = await import('/js/voidbound/edit.mjs');
    const { lost, foley, 'first-contact': music } = window.recordings;
    const place = scorePosition('lost', timing('lost').lead/1000 + lost.currentTime);
    return { music: Math.abs(music.currentTime-place), effects: Math.abs(foley.currentTime-place) };
  });
  expect(apart.effects).toBeLessThan(.2);
  expect(apart.music).toBeLessThan(1.6);
});
