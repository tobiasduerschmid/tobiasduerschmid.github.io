const { test, expect } = require('@playwright/test');

// The subtitles follow the recordings in real time.
test.describe.configure({ timeout: 150000 });

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function sceneTitles(page) {
  return page.evaluate(async () =>
    (await import('/js/voidbound/narrative.mjs')).prologue.map(shot => shot.title));
}

// Everything the film shows besides its subtitles and buttons. A heading for
// screen readers takes up no more than a point.
async function otherMarks(page) {
  return page.evaluate(() => {
    const story = document.querySelector('#story');
    const copy = story.parentElement;
    return [...copy.querySelectorAll('*')]
      .filter(mark => !story.contains(mark) && !mark.childElementCount && !mark.closest('.crew-name'))
      .filter(mark => {
        const { width, height } = mark.getBoundingClientRect();
        return width * height > 1;
      }).map(mark => mark.textContent || mark.outerHTML);
  });
}

// The words now on screen, line by line, or nothing between two subtitles.
async function subtitle(page) {
  return page.evaluate(() => {
    const cue = [...document.querySelectorAll('#story > span')].find(line =>
      line.checkVisibility({ visibilityProperty: true }));
    if (!cue) return null;
    const words = document.createRange();
    words.selectNodeContents(cue);
    const { left, top, right, bottom } = words.getBoundingClientRect();
    const speaker = cue.querySelector('strong');
    if (speaker) words.setStartAfter(speaker);
    const lines = new Set([...words.getClientRects()].filter(line => line.width > 1).map(line => Math.round(line.bottom)));
    return { left, top, right, bottom, lines: lines.size };
  });
}

async function controlsHidden(page) {
  return button(page, 'Next scene').evaluate(control => !control.checkVisibility({ opacityProperty: true }));
}

async function playTo(page, scene) {
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  for (let i = 1; i < scene; i++) await button(page, 'Next scene').click();
}

for (const start of ['Play intro', 'Read silently']) {
  test(`after “${start}” every scene keeps its title to screen readers`, async ({ page }) => {
    await page.goto('/games/stargazer/');
    const titles = await sceneTitles(page);
    await button(page, start).click();
    for (const [i, title] of titles.entries()) {
      if (i) await button(page, 'Next scene').click();
      await expect(page.getByRole('dialog', { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeAttached();
      expect(await otherMarks(page), title).toEqual([]);
    }
  });
}

test('short and long subtitles end on the same line at the lower edge', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await playTo(page, 3);
  const ends = new Map();
  // Wait until the words have settled where the controls were.
  await expect.poll(async () => await controlsHidden(page) && (await subtitle(page))?.bottom, { timeout: 40000 })
    .toBeGreaterThan(720 * .95);
  await expect.poll(async () => {
    const words = await subtitle(page);
    if (words && await controlsHidden(page)) ends.set(words.lines, words.bottom);
    return ends.has(1) && ends.has(2);
  }, { timeout: 90000, intervals: [200] }).toBe(true);
  expect(Math.abs(ends.get(1) - ends.get(2))).toBeLessThan(1);
  expect(ends.get(1)).toBeLessThan(720);
});

for (const [width, height] of [[1280, 720], [844, 390], [568, 320], [390, 844], [320, 568]]) {
  test(`the controls never cover a subtitle at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await playTo(page, 3);
    await expect.poll(() => controlsHidden(page), { timeout: 40000 }).toBe(true);
    await expect.poll(async () => !!await subtitle(page), { timeout: 30000 }).toBe(true);
    // A tap on the picture pauses the film and brings the controls back.
    await page.mouse.click(width / 2, height * .3);
    await expect(button(page, 'Resume')).toBeVisible();
    await expect.poll(() => controlsHidden(page)).toBe(false);
    await expect.poll(async () => {
      const words = await subtitle(page);
      const buttons = await page.getByRole('dialog').getByRole('button').evaluateAll(all =>
        all.filter(one => one.checkVisibility()).map(one => one.getBoundingClientRect().toJSON()));
      return buttons.filter(box => box.left < words.right && box.right > words.left
        && box.top < words.bottom && box.bottom > words.top).length;
    }).toBe(0);
  });
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`subtitles stand out from the newspapers and photographs behind them (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      const { play } = HTMLMediaElement.prototype;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.includes('shipyard')) window.voice = this;
        return play.call(this);
      };
    });
    await playTo(page, 2);
    // The Gazette, "Who is counting?", the desk, and the photograph over it.
    for (const time of [2, 6, 8.6, 9.6]) {
      await page.waitForFunction(time => window.voice?.currentTime >= time, time, { timeout: 40000 });
      const { left, top, right, bottom } = await subtitle(page);
      // Take the words away, and their own dark edge with them.
      const colors = await page.evaluate(() => {
        const cue = [...document.querySelectorAll('#story > span')].find(line => line.checkVisibility({ visibilityProperty: true }));
        cue.style.opacity = 0;
        return [cue, cue.querySelector('strong')].map(part => getComputedStyle(part).color.match(/\d+/g).map(Number));
      });
      const picture = await page.screenshot({ clip: { x: left, y: top, width: right-left, height: bottom-top } });
      const contrast = await page.evaluate(async ({ bytes, colors }) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const view = new OffscreenCanvas(image.width, image.height).getContext('2d');
        view.drawImage(image, 0, 0);
        const { data } = view.getImageData(0, 0, image.width, image.height);
        const linear = value => (value /= 255) <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4;
        const light = ([r, g, b]) => .2126*linear(r) + .7152*linear(g) + .0722*linear(b);
        let brightest = 0;
        for (let i = 0; i < data.length; i += 4) brightest = Math.max(brightest, light(data.subarray(i, i+3)));
        return (Math.min(...colors.map(light))+.05) / (brightest+.05);
      }, { bytes: [...picture], colors });
      expect(contrast, `${time} seconds into the scene`).toBeGreaterThan(4.5);
      await page.evaluate(() => { for (const line of document.querySelectorAll('#story > span')) line.style.opacity = ''; });
    }
  });
}

test('the faces of a wide scene stay in their corners', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playTo(page, 3);
  const film = page.getByRole('dialog');
  const place = async name => {
    const { x, y, width, height } = await film.locator(`img[${name}]`).boundingBox();
    return [x, y, width, height].map(Math.round);
  };
  await expect(film.locator('img[data-narrator]')).toBeVisible({ timeout: 30000 });
  expect(await place('data-narrator')).toEqual([-4, 405, 384, 315]);
  // The captain, the first of the crew to be introduced.
  expect(await place('data-speaker')).toEqual([900, 413, 384, 307]);
});

test('words and sounds of the jump never stand on top of each other', async ({ page }) => {
  await playTo(page, 5);
  await page.evaluate(() => {
    const story = document.querySelector('#story');
    window.together = [];
    new MutationObserver(() => {
      const shown = [...story.children].filter(line => !line.hasAttribute('aria-hidden')).map(line => line.textContent);
      if (shown.length > 1) window.together.push(shown);
    }).observe(story, { attributes: true, childList: true, subtree: true });
  });
  await expect(page.getByText('[Music swells]', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByText(/^\[Hull groans/)).toBeVisible({ timeout: 40000 });
  expect(await page.evaluate(() => window.together)).toEqual([]);
});
