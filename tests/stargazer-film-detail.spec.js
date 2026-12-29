const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// A narrow window puts live playback on the compact path. A recording
// made in that same window must still get the full material treatment.
test.use({
  viewport: { width: 736, height: 414 },
  reducedMotion: 'reduce',
  launchOptions: graphicsLaunchOptions(),
});

test.beforeEach(async ({ page }) => {
  test.slow();
  // Start on the game's origin without its title screen. That screen
  // has a camera of its own and fetches a sky for the held picture.
  await page.goto('/robots.txt');
  for (const sheet of ['voidbound', 'voidbound-workspace', 'voidbound-film']) {
    await page.addStyleTag({ url: '/css/' + sheet + '.css' });
  }
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still-picture player has no live camera');
});

const sky = '/assets/voidbound/space.webp';
const fineSky = '/assets/voidbound/retina/space.webp';
const ship = '/assets/voidbound/other-astronomers/';
const smallBridge = ship + 'models/ship-bridge-small.bin';
const fullBridge = ship + 'models/ship-bridge.bin';
const plateColour = ship + 'textures/ship-plates-colour.webp';

// Use the public reels, including the compositing stage of Cold Plates.
// Stop on the very first frame that a viewer would see after a seek.
async function firstFrame(page, id, time, recording) {
  const requests = new Set();
  page.on('request', request => requests.add(new URL(request.url()).pathname));
  const frame = await page.evaluate(async ({ id, time, recording }) => {
    const { storyFilms } = await import('/js/voidbound/story-films.mjs');
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const host = document.createElement('div');
    host.className = 'film-picture';
    host.style.width = innerWidth + 'px';
    host.style.height = innerHeight + 'px';
    document.body.append(host);
    const view = createVista(() => {}, recording ? innerWidth : undefined);
    const film = await storyFilms[id].live(host, view);
    const controller = new AbortController();
    try {
      await film.open(time, controller.signal);
      while (!film.show(time)) {
        if (view.needsFallback()) throw Error('The camera could not draw ' + id);
        await new Promise(requestAnimationFrame);
      }
      const picture = host.querySelector('.film-scenery, .clip-scenery canvas');
      const sample = document.createElement('canvas').getContext('2d');
      sample.drawImage(picture, 0, 0, 160, 90);
      const data = sample.getImageData(0, 0, 160, 90).data;
      let brightest = 0;
      for (let i = 0; i < data.length; i += 4) brightest = Math.max(brightest, data[i + 1]);
      return { width: picture.width, screen: host.clientWidth, brightest };
    } finally {
      controller.abort();
      film.dispose();
      host.remove();
    }
  }, { id, time, recording });
  expect(frame.width, 'a hidden canvas does not shrink the requested exposure').toBe(frame.screen);
  expect(frame.brightest, 'the first exposure has lit scenery').toBeGreaterThan(32);
  return requests;
}

test('a small live camera opens on the compact sky, at the width of the film', async ({ page }) => {
  const requests = await firstFrame(page, 'opening', 3, false);
  expect(requests.has(sky)).toBe(true);
  expect(requests.has(fineSky)).toBe(false);
});

test('a small live camera shows the new bridge without the full hull textures', async ({ page }) => {
  const requests = await firstFrame(page, 'opening', 80, false);
  expect(requests.has(smallBridge)).toBe(true);
  expect(requests.has(fullBridge)).toBe(false);
  expect(requests.has(plateColour)).toBe(false);
});

test('a close pass in Cold Plates records the full bridge and finish', async ({ page }) => {
  const requests = await firstFrame(page, 'new-instrument', 237.25, true);
  expect(requests.has(fullBridge)).toBe(true);
  expect(requests.has(plateColour)).toBe(true);
  expect(requests.has(smallBridge)).toBe(false);
});

test('the Stargazer still appears when an optional surface is missing', async ({ page }) => {
  await page.route('**' + plateColour, route => route.abort());
  const requests = await firstFrame(page, 'dead-air', 12.72, true);
  expect(requests.has(plateColour)).toBe(true);
  expect(requests.has(smallBridge)).toBe(true);
});

test('the roll call clears the outgoing card before the next portrait, including on a seek', async ({ page }) => {
  const names = await page.evaluate(async () => {
    const { openingReel } = await import('/js/voidbound/opening-film.mjs');
    const { createGuide } = await import('/js/voidbound/opening-guides.mjs');
    const { shot, voice } = openingReel.cuts.find(cut => cut.shot.id === 'preface');
    const host = document.createElement('div');
    const guide = createGuide(host);
    return [74.5, 74.86, 75, 79.95, 80, 75].map(time => {
      guide(shot, time - voice);
      return host.firstElementChild.hidden ? '' : host.textContent;
    });
  });
  expect(names).toEqual(['Minho Ko Captain', '', 'Malik Wright Pilot', '', 'Mara Chawla Chief engineer', 'Malik Wright Pilot']);
});

for (const [id, time] of [['opening', 3], ['dead-air', 12.72], ['new-instrument', 153]]) {
  test(id + ' records against the fine sky even on a small screen', async ({ page }) => {
    const requests = await firstFrame(page, id, time, true);
    expect(requests.has(fineSky)).toBe(true);
    expect(requests.has(sky)).toBe(false);
  });
}

test('an exposure can shed optical detail and recover it at the same time and resolution', async ({ page }) => {
  const change = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const host = document.createElement('div');
    const camera = createVista(() => {}, 960);
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    async function eye(filmLevel) {
      while (!camera(host, 'core', 4, { filmLevel })) {
        if (camera.needsFallback()) throw Error('The core failed to draw');
        await new Promise(requestAnimationFrame);
      }
      pen.drawImage(host.querySelector('canvas'), 390, 75, 180, 150, 0, 0, 180, 150);
      return pen.getImageData(0, 0, 180, 150).data;
    }
    function apart(a, b) {
      return a.reduce((total, value, i) => total + Math.abs(value-b[i]), 0) / (.75 * a.length);
    }
    const sharp = await eye(2), economical = await eye(1), plain = await eye(), restored = await eye(2);
    return { drop: apart(sharp, economical), plain: apart(economical, plain), recovery: apart(sharp, restored) };
  });
  expect(change.drop, 'extra reflections are visible in the lens').toBeGreaterThan(.05);
  expect(change.plain, 'low detail matches a non-film exposure').toBeLessThan(.01);
  expect(change.recovery, 'the next full exposure is unchanged').toBeLessThan(.01);
});

test('the shuttle visibly eclipses the Sun as Sophia says “dim a star”', async ({ page }) => {
  const light = await page.evaluate(async () => {
    const { storyFilms } = await import('/js/voidbound/story-films.mjs');
    const { openingPerformances } = await import('/js/voidbound/speech-cues.mjs');
    const { dockSun } = await import('/js/voidbound/light-places.mjs');
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { opening } = storyFilms;
    const line = opening.lines.find(line => line.words.includes('dim a star'));
    const [, words] = openingPerformances['shipyard-3'];
    const dim = line.at + words.dim / 100, star = line.at + words.star / 100;
    const host = document.createElement('div');
    host.className = 'film-picture';
    document.body.append(host);
    const camera = createVista(() => {}, 1280);
    const film = await opening.live(host, camera);
    const controller = new AbortController();
    const sample = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    async function sunlight(time) {
      await film.open(time, controller.signal);
      while (!film.show(time)) {
        if (camera.needsFallback()) throw Error('The yard could not be drawn');
        await new Promise(requestAnimationFrame);
      }
      // The disc and its immediate halo, before the launch tips the camera.
      const frame = host.querySelector('.film-scenery, .clip-scenery canvas');
      const [x, y] = dockSun, scale = frame.width / 1672;
      sample.drawImage(frame, (x-12)*scale, (y-12)*scale, 24*scale, 24*scale, 0, 0, 24, 24);
      const { data } = sample.getImageData(0, 0, 24, 24);
      let total = 0;
      for (let i = 0; i < data.length; i += 4) total += .2126*data[i] + .7152*data[i+1] + .0722*data[i+2];
      return total / (24*24);
    }
    try {
      return {
        before: await sunlight(dim-.5), dim: await sunlight((dim+star)/2),
        star: await sunlight(star), after: await sunlight(star+1),
      };
    } finally {
      controller.abort();
      film.dispose();
      host.remove();
    }
  });
  const clear = Math.min(light.before, light.after);
  expect(clear, 'the Sun shines both before and after the crossing').toBeGreaterThan(180);
  expect(Math.max(light.dim, light.star), 'the disc darkens across the phrase').toBeLessThan(.8*clear);
});
