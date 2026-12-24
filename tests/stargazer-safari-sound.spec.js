// Safari's rule for sound, which every browser on an iPhone or iPad has too: an audio element may start by itself only
// if it was made or loaded during a press, or within a second after another sound has ended. Chromium has no such rule
// (one press opens the whole page), so the page gets it here, as measured in WebKit with "audio needs a user action" on.
const { test, expect } = require('@playwright/test');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });

test.use({ launchOptions: { args: ['--mute-audio'] } });

test.beforeEach(({ page }) => page.addInitScript(() => {
  const free = new WeakSet();
  // Safari lets a press count for five seconds. Playwright's own scripts count as presses in Chromium, so
  // navigator.userActivation cannot tell; only the student's clicks and keys are timed.
  let lastPress = -Infinity;
  for (const kind of ['click', 'keydown']) window.addEventListener(kind, event => { if (event.isTrusted) lastPress = performance.now(); }, true);
  const pressed = () => performance.now() - lastPress < 5000;
  window.forgetPress = () => { lastPress = -Infinity; };
  let lastEnd = -Infinity;
  window.refused = [];
  window.started = [];
  const BrowserAudio = window.Audio;
  window.Audio = function (...source) {
    const audio = new BrowserAudio(...source);
    if (pressed()) free.add(audio);
    audio.addEventListener('ended', () => { lastEnd = performance.now(); });
    return audio;
  };
  const { load, play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.load = function () {
    if (pressed()) free.add(this);
    return load.call(this);
  };
  HTMLMediaElement.prototype.play = function () {
    const clip = this.src.split('/').pop().split('.')[0];
    if (!free.has(this) && !pressed() && performance.now() - lastEnd > 1000) {
      window.refused.push(clip);
      return Promise.reject(new DOMException('Safari refuses this sound.', 'NotAllowedError'));
    }
    free.add(this);
    window.started.push(clip);
    if (this.src.includes('/speech/')) window.voice = this;
    return play.call(this);
  };
}));

const refused = page => page.evaluate(() => window.refused);

test('the film plays on by itself across a pause between two scenes', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  // By hand to the call from the ship; from there the film goes on without a press.
  for (let scene = 0; scene < 3; scene++) await button(page, 'Next scene').click();
  await expect.poll(() => page.evaluate(() => window.started)).toContain('distress');
  await page.evaluate(() => window.forgetPress());
  // Hurry each recording to its last second, until the scene that begins with a pause has its voice.
  await expect.poll(() => page.evaluate(() => {
    const { voice, refused, started } = window;
    if (voice.duration - voice.currentTime > 1.2) voice.currentTime = voice.duration - 1;
    return refused.length > 0 || started.includes('charter');
  }), { timeout: 60000, intervals: [500] }).toBe(true);
  expect(await refused(page)).toEqual([]);
  await expect(button(page, 'Retry dialogue')).toHaveCount(0);
});

test('Kite says what a run showed, once the press that started it no longer counts', async ({ page }) => {
  await page.goto('/games/stargazer/?mission=dead-air&phase=design&view=deployment');
  const kite = page.locator('.board-kite');
  await button(kite, 'Go on').click({ timeout: 30000 });
  await button(kite, 'Run my scenarios').click();
  await button(kite, 'Skip').click();
  await page.evaluate(() => window.forgetPress());
  await expect(kite.locator('.board-play-lines')).toContainText('26 ticks without a command', { timeout: 30000 });
  const { kiteClip } = await import('../js/voidbound/kite-clips.mjs');
  const result = kiteClip('Both controllers and the watchdog still share one computer, so one rail takes them all: 26 ticks without a command.');
  await expect.poll(() => page.evaluate(() => [...window.started, ...window.refused]), { timeout: 15000 }).toContain(result);
  // His opening line came before any press, so it may be refused; this one may not.
  expect(await refused(page)).not.toContain(result);
});
