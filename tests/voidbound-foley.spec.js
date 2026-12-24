const { createHash } = require('node:crypto');
const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio'] } });

// The sound stem next to the picture it belongs to. Levels are in decibels.
async function hear(page) {
  await page.goto('/games/stargazer/');
  return page.evaluate(async () => {
    const [{ foleyCues, soundCaptions }, { bursts }, { openingAudio }, { hullStrike, fieldOff }] = await Promise.all(
      ['foley', 'bay-light', 'opening-cues', 'flight-clock'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const file = await (await fetch('/assets/voidbound/foley.mp3')).arrayBuffer();
    const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file);
    const stem = [0, 1].map(i => sound.getChannelData(i));
    const [ship] = foleyCues.crossing.lines, shouts = openingAudio.crossing.starts[4];
    const voices = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
      await (await fetch('/assets/voidbound/speech/crossing.mp3')).arrayBuffer());
    const pilot = [0, voices.numberOfChannels-1].map(i => voices.getChannelData(i));
    const level = (from, to, channels = stem) => {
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
    const core = foleyCues.kite.lines[0]+openingAudio.kite.starts[1];
    const strike = {
      hit: level(ship+hullStrike-.03, ship+hullStrike+.27),
      peak: Math.max(...stem.map(side => side.subarray(...[-.05, 2].map(at => Math.round((ship+hullStrike+at)*48000)))
        .reduce((most, v) => Math.max(most, Math.abs(v)), 0))),
      under: level(ship+shouts, ship+openingAudio.crossing.duration-.2),
      hum: Math.min(...Array.from({ length: 22 }, (_, i) => level(ship+shouts+.1*i, ship+shouts+.1*i+.1))),
      before: level(ship+fieldOff+.02, ship+hullStrike-.03),
      shout: level(shouts, openingAudio.crossing.duration-.2, pilot),
    };
    return { strike, standby: level(core, core+1.6), waking: level(core+2, core+3.5), crackles, quiet: Math.max(...quiet), turning: level(voice + tripped - .3, voice + tripped),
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

test('the rock hits harder than the pilot shouts, out of a silence, and then leaves him the word', async ({ page }) => {
  const { strike } = await hear(page);
  expect(strike.hit).toBeGreaterThan(strike.shout+3);
  expect(strike.peak, 'no clipping').toBeLessThan(.9);
  expect(strike.before).toBeLessThan(-60);
  expect(strike.under).toBeLessThan(strike.shout-10);
  expect(strike.hum, 'the ship runs down, it does not go mute').toBeGreaterThan(-65);
});

test('the core comes on with a sound when Mara says so', async ({ page }) => {
  const { standby, waking } = await hear(page);
  expect(standby).toBeLessThan(-70);
  expect(waking).toBeGreaterThan(-45);
});
