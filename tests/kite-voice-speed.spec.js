// @ts-check
// Kite's voice plays at the speed the student chose (js/voidbound/kite-voice.mjs `setSpeed`, kite-speed.mjs), with
// his pitch kept, for a recorded clip and for a line joined from recorded pieces (kite-join.mjs), and a change of
// speed reaches a line while it plays. The pages come from the repository itself, so no site build is needed, as in
// tests/kite-joined-voice.spec.js. Runs muted.
const { test, expect } = require('@playwright/test');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const origin = 'http://kite.test';
const types = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.json': 'application/json' };

test.use({
  launchOptions: [async ({ browserName }, use) => {
    if (browserName === 'chromium') await use({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
    else if (browserName === 'firefox') await use({ firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 0 } });
    else await use({});
  }, { scope: 'worker' }],
});

test.beforeEach(async ({ page }) => {
  await page.route(origin + '/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Kite</title>' });
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root) || !existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: types[path.extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  await page.goto(origin + '/');
  await page.evaluate(() => import('/js/voidbound/kite-voice.mjs'));
  // Kite stays silent until the student's first press on the page.
  await page.mouse.click(5, 5);
});

const lines = {
  'a recorded clip': 'He signed it off. Now we change the ship until it passes.',
  'a line joined from pieces': 'Measured on your ship: 10 ticks at 4 watts, against 2 ticks at 6 watts.',
};

for (const [kind, line] of Object.entries(lines)) {
  test(`${kind} plays at the chosen speed with its pitch kept, and a new speed reaches it while it plays`, async ({ page }) => {
    const heard = await page.evaluate(async text => {
      const { createKiteVoice } = await import('/js/voidbound/kite-voice.mjs');
      const voice = createKiteVoice({ on: () => true, quiet: () => false });
      voice.setSpeed(1.5);
      // The element Kite plays, as the browser is asked to play it.
      const played = new Promise(resolve => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          resolve(this);
          return play.call(this);
        };
      });
      voice.say(text);
      const audio = await played;
      await new Promise(resolve => (audio.paused ? audio.addEventListener('playing', resolve, { once: true }) : resolve()));
      const chosen = { rate: audio.playbackRate, pitchKept: audio.preservesPitch };
      voice.setSpeed(0.75);
      const changed = { rate: audio.playbackRate, pitchKept: audio.preservesPitch, playing: !audio.paused };
      voice.dispose();
      return { voiced: voice.voiced(text), chosen, changed };
    }, line);
    expect(heard.voiced, 'Kite has a voice for this line').toBe(true);
    expect(heard.chosen).toEqual({ rate: 1.5, pitchKept: true });
    expect(heard.changed, 'the line goes on at the new speed').toEqual({ rate: 0.75, pitchKept: true, playing: true });
  });
}

test('without a choice Kite speaks at 1×', async ({ page }) => {
  const rate = await page.evaluate(async text => {
    const { createKiteVoice } = await import('/js/voidbound/kite-voice.mjs');
    const voice = createKiteVoice({ on: () => true, quiet: () => false });
    const played = new Promise(resolve => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        resolve(this);
        return play.call(this);
      };
    });
    voice.say(text);
    const audio = await played;
    voice.dispose();
    return audio.playbackRate;
  }, lines['a recorded clip']);
  expect(rate).toBe(1);
});
