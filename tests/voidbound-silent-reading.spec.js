const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

// "Read silently" for people who read the film instead of hearing it.
test.use({ launchOptions: graphicsLaunchOptions(), viewport: { width: 1280, height: 720 } });
test.describe.configure({ timeout: 120000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function readTo(page, id) {
  await page.goto('/games/stargazer/');
  const before = await page.evaluate(async id =>
    (await import('/js/voidbound/narrative.mjs')).prologue.findIndex(shot => shot.id === id), id);
  await button(page, 'Read silently').click();
  for (let i = 0; i < before; i++) await button(page, 'Next scene').click();
}

const backdrop = page => page.locator('#prologue .opening')
  .evaluate(opening => getComputedStyle(opening).backgroundImage.match(/[^/]+\.webp/)?.[0]);

test('the reader sees the fan that Mara reports, standing still', async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
  await readTo(page, 'charter');
  await expect(page.locator('#prologue canvas.orbital-view:not(.last-frame)')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#prologue .last-frame')).toHaveCount(0);
  const { fan, turned } = await page.evaluate(async () => {
    const small = source => {
      const frame = new OffscreenCanvas(320, 180);
      const ctx = frame.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(source, 0, 0, 320, 180);
      return ctx.getImageData(0, 0, 320, 180).data;
    };
    const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
    // A canvas can only be read in a frame in which it was painted.
    const camera = async () => {
      for (;;) {
        await new Promise(requestAnimationFrame);
        const picture = small(document.querySelector('#prologue canvas.orbital-view:not(.last-frame)'));
        if (picture.some((value, i) => i % 4 < 3 && value)) return picture;
      }
    };
    // The film, once Mara has spoken.
    const [{ createVista }, { openingAudio }] = await Promise.all(['vista', 'opening-cues']
      .map(name => import(`/js/voidbound/${name}.mjs`)));
    const { duration } = openingAudio.charter;
    const film = createVista(() => {}, 1280), stage = document.createElement('div');
    while (!film(stage, 'orders', duration, 0, undefined, undefined, undefined, duration)) {
      if (film.needsFallback()) throw new Error('No picture of the fan');
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    const heard = small(stage.querySelector('canvas'));
    const first = await camera();
    await new Promise(resolve => setTimeout(resolve, 700));
    return { fan: difference(first, heard), turned: difference(first, await camera()) };
  });
  // The bridge that used to stand here differs from the fan by almost 30.
  expect(fan).toBeLessThan(5);
  expect(turned).toBeLessThan(.5);
});

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`the picture behind the camera is the fan, too (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.route('**/js/voidbound/vista.mjs*', route => route.abort());
    await readTo(page, 'charter');
    // The player asks for its camera three times before it does without.
    await expect.poll(() => backdrop(page), { timeout: 15000 }).toBe('vent.webp');
  });
}

test('on a phone nothing shines through the fan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await readTo(page, 'charter');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
  await expect(page.locator('#prologue canvas.orbital-view:not(.last-frame)')).toBeVisible({ timeout: 30000 });
  // The camera fades out at its edges, so a picture below it would be seen.
  expect(await backdrop(page)).toBeUndefined();
});

test('the reader is told in words what the picture shows, in the order of the story', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const shots = await page.evaluate(async () => {
    const [{ prologue }, { descriptions }] = await Promise.all(['narrative', 'descriptions']
      .map(name => import(`/js/voidbound/${name}.mjs`)));
    return prologue.map(({ id, lines }) => ({ id, notes: descriptions[id].map(([, words]) => words), last: lines.at(-1).words }));
  });
  await button(page, 'Read silently').click();
  const story = page.locator('#story');
  for (const [i, { id, notes, last }] of shots.entries()) {
    if (i) await button(page, 'Next scene').click();
    await expect(story).toContainText(last);
    for (const words of notes) await expect(story.getByText(words, { exact: true }), id).toBeVisible();
    const text = await story.innerText();
    const places = notes.map(words => text.indexOf(words));
    expect(places, id).toEqual([...places].sort((a, b) => a - b));
  }
  // A shot opens with its picture, and what happens in it stands where it happens.
  await button(page, 'Previous scene').click();
  await expect(story).toHaveText(/^A dark hall\./);
  for (let i = 0; i < 4; i++) await button(page, 'Previous scene').click();
  await expect(story).toHaveText(/Jumping now\..*glowing tunnel.*Twelve\..*tears her bow open.*a rock just hit our ship/);
});

test('a text longer than the screen begins at its first line', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto('/games/stargazer/');
  await button(page, 'Read silently').click();
  await expect(page.getByText(/^Night on a hill\./)).toBeInViewport();
  await button(page, 'Next scene').click();
  await expect(page.getByText(/^Newspapers from all over the world\./)).toBeInViewport();
});
