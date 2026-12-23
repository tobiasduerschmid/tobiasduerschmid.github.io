const { createHash } = require('node:crypto');
const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] } });

// The sound stem next to the picture it belongs to. Levels are in decibels.
async function hear(page) {
  await page.goto('/games/stargazer/');
  return page.evaluate(async () => {
    const [{ foleyCues, soundCaptions }, { bursts }, { openingAudio }] = await Promise.all(
      ['foley', 'bay-light', 'opening-cues'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const file = await (await fetch('/assets/voidbound/foley.mp3')).arrayBuffer();
    const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file);
    const channels = [0, 1].map(i => sound.getChannelData(i));
    const level = (from, to) => {
      const [a, b] = [from, to].map(at => Math.round(at * 48000));
      let sum = 0;
      for (const channel of channels) for (let i = a; i < b; i++) sum += channel[i] ** 2;
      return 10 * Math.log10(sum / 2 / (b - a) + 1e-12);
    };
    const bay = foleyCues['air-loss'].start, [voice] = foleyCues.charter.lines;
    const crackles = bursts.map(({ at }) => level(bay + at, bay + at + .15));
    const quiet = [];
    for (let at = 1.2; at < 15; at += .1) {
      if (!bursts.some(burst => at + .1 > burst.at - .05 && at < burst.at + .5)) quiet.push(level(bay + at, bay + at + .1));
    }
    const [[tripped, stopped]] = soundCaptions.charter;
    return { crackles, quiet: Math.max(...quiet), turning: level(voice + tripped - .3, voice + tripped),
      stopped: level(voice + stopped + .1, voice + openingAudio.charter.duration) };
  });
}

test('the torn cable crackles when it spits, and only then', async ({ page }) => {
  const { crackles, quiet } = await hear(page);
  expect(Math.min(...crackles)).toBeGreaterThan(-55);
  expect(quiet).toBeLessThan(-75);
});

test('the hum of the fan ends with the fan', async ({ page }) => {
  const { turning, stopped } = await hear(page);
  expect(turning).toBeGreaterThan(-35);
  expect(stopped).toBeLessThan(-75);
});

test('a new sound stem has a new address, so no browser keeps the old one', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const played = page.waitForRequest(/\/foley\.mp3/);
  await page.getByRole('button', { name: 'Play intro', exact: true }).click();
  const address = new URL((await played).url());
  const stem = await (await page.request.get(address.pathname)).body();
  expect(address.search).toBe('?mix=' + createHash('sha256').update(stem).digest('hex').slice(0, 16));
});
