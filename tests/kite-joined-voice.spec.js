// @ts-check
// Kite's lines with numbers are joined from recorded pieces in the browser (js/voidbound/kite-join.mjs). Each
// piece file starts with a marker pulse, so every decoder cuts it at the same sample whatever an MP3 decoder adds at
// the start. This checks, in the browser that runs it, that a decoded piece lines up with the recording it was cut
// from, that a joined line is its pieces in order with only the crossfade between them, and that Kite's voice says
// it as one line, speaking from its first piece to its last. The pages come from the repository itself, so no site
// build is needed. Runs muted.
const { test, expect } = require('@playwright/test');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const origin = 'http://kite.test';
const types = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.json': 'application/json', '.html': 'text/html' };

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
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Kite</title><button id="sound">Sound</button>' });
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root) || !existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: types[path.extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  await page.goto(origin + '/');
});

const check = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/kite-pieces-check.json'), 'utf8'));

test('a decoded piece starts at the sample it was cut at', async ({ page }) => {
  const lags = await page.evaluate(async ({ pieces }) => {
    const { pieceSamples } = await import('/js/voidbound/kite-join.mjs');
    const out = {};
    for (const [id, data] of Object.entries(pieces)) {
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const reference = Array.from(new Int16Array(bytes.buffer), value => value / 32767);
      const decoded = await pieceSamples(id);
      // The lag at which the decoded piece best matches the recording, within 10 ms either way.
      let best = { lag: null, score: -Infinity };
      for (let lag = -240; lag <= 240; lag++) {
        let score = 0;
        for (let i = 2400; i < Math.min(reference.length, decoded.length) - 240; i++) score += reference[i] * decoded[i + lag];
        if (score > best.score) best = { lag, score };
      }
      out[id] = best.lag;
    }
    return out;
  }, check);
  expect(Object.keys(lags).length).toBeGreaterThan(0);
  for (const lag of Object.values(lags)) expect(Math.abs(lag)).toBeLessThanOrEqual(2);
});

const line = 'Measured on your ship: 10 ticks at 4 watts, against 2 ticks at 6 watts.';

test('a joined line is its pieces in order, each at its gain, overlapping only by the crossfade', async ({ page }) => {
  const result = await page.evaluate(async text => {
    const { kitePlan, pieceSamples, joinedSamples, seamGains } = await import('/js/voidbound/kite-join.mjs');
    const { kitePieces } = await import('/js/voidbound/kite-pieces.mjs');
    const plan = kitePlan(text);
    const pieces = await Promise.all(plan.map(pieceSamples));
    const joined = await joinedSamples(text);
    // Each piece's middle is found where the plan puts it, at the gain that matches its loudness to the line's.
    const gains = seamGains(plan).map(db => 10 ** (db / 20));
    let at = 0;
    const places = pieces.map((piece, index) => {
      const middle = Math.floor(piece.length / 2);
      let same = true;
      for (let i = middle - 50; i < middle + 50; i++) if (Math.abs(joined[at + i] - piece[i] * gains[index]) > 1e-5) same = false;
      const place = { index, at, same };
      at += piece.length - kitePieces.fade;
      return place;
    });
    return { plan, lengths: pieces.map(piece => piece.length), total: joined.length, fade: kitePieces.fade, places };
  }, line);
  expect(result.plan.length).toBe(8);
  expect(result.total).toBe(result.lengths.reduce((sum, length) => sum + length, 0) - result.fade * (result.lengths.length - 1));
  for (const place of result.places) expect(place.same, `piece ${place.index} in its place`).toBe(true);
});

test('Kite says a joined line as one line, speaking from its first piece to its last', async ({ page }) => {
  // Headless Firefox and WebKit play the 8-second line slower than real time on a busy machine.
  test.setTimeout(120000);
  await page.evaluate(() => import('/js/voidbound/kite-voice.mjs'));
  await page.mouse.click(5, 5);
  const seen = await page.evaluate(async text => {
    const { createKiteVoice } = await import('/js/voidbound/kite-voice.mjs');
    const { joinedSamples } = await import('/js/voidbound/kite-join.mjs');
    const { kitePieces } = await import('/js/voidbound/kite-pieces.mjs');
    const voice = createKiteVoice({ on: () => true, quiet: () => false });
    const samples = [];
    const began = performance.now();
    voice.say(text);
    const started = await new Promise(resolve => {
      const look = () => (voice.speaking() ? resolve(performance.now() - began) : performance.now() - began > 5000 ? resolve(null) : setTimeout(look, 10));
      look();
    });
    const from = performance.now();
    while (voice.speaking() && performance.now() - from < 60000) {
      samples.push(voice.speaking());
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    // Measured after the line, so the first play above starts from a cold cache.
    const seconds = (await joinedSamples(text)).length / kitePieces.rate;
    return { voiced: voice.voiced(text), started, spoke: (performance.now() - from) / 1000, seconds, gaps: samples.filter(value => !value).length };
  }, line);
  test.info().annotations.push({ type: 'first play', description: `speaking ${Math.round(seen.started)} ms after say(), cold cache` });
  expect(seen.voiced).toBe(true);
  expect(seen.started).not.toBeNull();
  expect(seen.gaps).toBe(0);
  // Speaking lasts at least the joined line, and ends when it does: headless Firefox and WebKit play a little slower
  // than real time on a busy machine, so the end is only bounded.
  expect(seen.spoke).toBeGreaterThan(seen.seconds - 0.3);
  expect(seen.spoke).toBeLessThan(seen.seconds * 1.5 + 1);
});
