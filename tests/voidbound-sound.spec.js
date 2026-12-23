const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 960, height: 540 }, reducedMotion: 'no-preference' });

const button = (page, name) => page.getByRole('button', { name, exact: true });

// Starts the film, and gives the test its recordings and the handlers that the
// page has given to the media keys.
async function play(page) {
  await page.addInitScript(() => {
    window.recordings = {};
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.recordings[this.src.split('/').pop().split('.')[0]] = this;
      return play.call(this);
    };
    window.mediaKeys = {};
    const { setActionHandler } = MediaSession.prototype;
    MediaSession.prototype.setActionHandler = function (action, handler) {
      window.mediaKeys[action] = handler;
      return setActionHandler.call(this, action, handler);
    };
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect.poll(() => heard(page), { timeout: 20000 }).toBeGreaterThan(.3);
}
const heard = page => page.evaluate(() => window.recordings.lost?.currentTime ?? 0);
const sounding = page => page.evaluate(() => Object.values(window.recordings).filter(audio => !audio.paused).length);

async function goesOn(page) {
  const before = await heard(page);
  await expect.poll(() => heard(page)).toBeGreaterThan(before + .3);
  await expect(button(page, 'Pause dialogue')).toHaveCount(1);
  // The voice, the music and the effects.
  await expect.poll(() => sounding(page)).toBe(3);
}

test('a voice that something outside the page pauses counts as a pause of the film', async ({ page }) => {
  await play(page);
  await page.evaluate(() => window.recordings.lost.pause());
  await expect(button(page, 'Resume dialogue')).toBeVisible();
  await expect.poll(() => sounding(page)).toBe(0);
  // Longer than the film waits for a recording that is stuck.
  await page.waitForTimeout(11000);
  await expect(page.getByText('Dialogue stopped.')).toHaveCount(0);
  await button(page, 'Resume dialogue').click();
  await goesOn(page);
});

test('music and effects that something outside the page pauses come back while the voice goes on', async ({ page }) => {
  await play(page);
  await page.evaluate(() => { for (const name of ['first-contact', 'foley']) window.recordings[name].pause(); });
  await goesOn(page);
});

test('the media keys pause and resume the whole film, and are given back at its end', async ({ page }) => {
  await play(page);
  for (const key of ['pause', 'stop']) {
    await page.evaluate(key => window.mediaKeys[key]({ action: key }), key);
    await expect(button(page, 'Resume dialogue')).toBeVisible();
    await expect.poll(() => sounding(page)).toBe(0);
    await page.evaluate(() => window.mediaKeys.play({ action: 'play' }));
    await goesOn(page);
  }
  await button(page, 'Skip intro').press('Enter');
  await expect.poll(() => page.evaluate(() => Object.values(window.mediaKeys))).toEqual([null, null, null]);
});

test('the film gets its sound back when the system stops it', async ({ page }) => {
  await page.addInitScript(() => {
    const { AudioContext } = window;
    window.AudioContext = class extends AudioContext {
      constructor(...options) {
        super(...options);
        window.mixer = this;
      }
    };
  });
  await play(page);
  await page.evaluate(() => window.mixer.suspend());
  await expect.poll(() => page.evaluate(() => window.mixer.state)).toBe('running');
  await goesOn(page);
});

test('effects that the browser refused at first play once the viewer has asked for sound again', async ({ page }) => {
  await page.addInitScript(() => {
    const { play } = HTMLMediaElement.prototype;
    window.refuse = true;
    HTMLMediaElement.prototype.play = function () {
      return window.refuse ? Promise.reject(new DOMException('No sound yet', 'NotAllowedError')) : play.call(this);
    };
  });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await expect(button(page, 'Retry dialogue')).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => { window.refuse = false; });
  const seen = page.evaluate(() => new Promise(resolve => {
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('foley')) resolve(true);
      return play.call(this);
    };
  }));
  await button(page, 'Retry dialogue').click();
  expect(await seen).toBe(true);
});
