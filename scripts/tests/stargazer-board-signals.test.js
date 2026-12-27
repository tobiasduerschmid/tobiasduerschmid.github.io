// The console's instruments (design section 26): the ship's signals in the signal strip and Kite's emblem.
// Dead Air's signals are pure data read from the Studio's real run facts; the two DOM parts are mounted in Chromium,
// served from the repository, with the game's own instrument stylesheet.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { after, test } = require('node:test');
const { chromium } = require('playwright');
const { chromiumLaunchOptions } = require('../chromium-launch-options');

const REPO_ROOT = path.join(__dirname, '../..');
const load = file => import('../../js/voidbound/' + file);

/** Each stimulus of Dead Air's board run in the Studio's engine, read as the board reads a run in the frame. */
async function deadAirRuns() {
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { boardRuns } = await load('exercises/dead-air-board-runs.mjs');
  const runs = {};
  for (const id of ['normal', 'program-stop', 'rail-a']) {
    const model = boardRuns.prepare(boardRuns.design(), id);
    runs[id] = boardRuns.read(analyzeArchitecture(model), model, id);
  }
  return runs;
}

const ALL = ['cabin-air', 'fans', 'rail-a', 'rail-b', 'reserve'];

// ---------------------------------------------------------------- Dead Air's signals, pure

test('Dead Air names five signals in the order of the strip, each name short enough for the top rail', async () => {
  const { DEAD_AIR_SIGNALS } = await load('exercises/dead-air-board-signals.mjs');
  assert.deepEqual(DEAD_AIR_SIGNALS.map(item => [item.id, item.label]), [
    ['cabin-air', 'Cabin air'], ['fans', 'Fans'], ['rail-a', 'Rail A'], ['rail-b', 'Rail B'], ['reserve', 'Battery'],
  ]);
});

test('at rest the crew is on reserve air until the finished design passes, and everything else runs', async () => {
  const { signalsAtRest } = await load('exercises/dead-air-board-signals.mjs');
  const power = { tone: 'ok', words: 'On' };
  assert.deepEqual(signalsAtRest({ finished: false }), {
    'cabin-air': { tone: 'warn', words: 'Reserve air' }, fans: { tone: 'ok', words: 'Driven' },
    'rail-a': power, 'rail-b': power, reserve: power,
  });
  assert.deepEqual(signalsAtRest({ finished: true })['cabin-air'], { tone: 'ok', words: 'Moving' });
  assert.deepEqual(signalsAtRest({})['cabin-air'], { tone: 'warn', words: 'Reserve air' });
});

test('the rail A replay: driven with power on, then coasting with rail A off, then the air stops', async () => {
  const { signalsAt } = await load('exercises/dead-air-board-signals.mjs');
  const railA = (await deadAirRuns())['rail-a'];
  // What the Studio says, so the expectations below are checked against the run, not assumed.
  assert.deepEqual([5, 15, 27].map(tick => railA.cells[tick].air), ['driven', 'coasting', 'stopped']);
  assert.deepEqual(railA.outages, [{ id: 'RailA', fromTick: 10, toTick: 30 }]);
  const at = tick => signalsAt(railA, tick);
  assert.deepEqual(at(5), {
    'cabin-air': { tone: 'ok', words: 'Moving' }, fans: { tone: 'ok', words: 'Driven' },
    'rail-a': { tone: 'ok', words: 'On' }, 'rail-b': { tone: 'ok', words: 'On' }, reserve: { tone: 'ok', words: 'On' },
  });
  assert.deepEqual(at(15)['fans'], { tone: 'warn', words: 'Coasting' });
  assert.deepEqual(at(15)['cabin-air'], { tone: 'ok', words: 'Moving' });
  assert.deepEqual(at(15)['rail-a'], { tone: 'off', words: 'Off' });
  assert.deepEqual(at(15)['rail-b'], { tone: 'ok', words: 'On' });
  assert.deepEqual(at(27)['fans'], { tone: 'off', words: 'Stopped' });
  assert.deepEqual(at(27)['cabin-air'], { tone: 'off', words: 'Stopped' });
  assert.deepEqual(at(27)['rail-a'], { tone: 'off', words: 'Off' });
  // The outage ends where the run says it does.
  assert.deepEqual(at(30)['rail-a'], { tone: 'ok', words: 'On' });
});

test('the drill replay keeps every computer powered while the fans coast', async () => {
  const { signalsAt } = await load('exercises/dead-air-board-signals.mjs');
  const drill = (await deadAirRuns())['program-stop'];
  const tick = drill.cells.findIndex(cell => cell.air === 'coasting');
  const states = signalsAt(drill, tick);
  assert.equal(states.fans.words, 'Coasting');
  assert.equal(states['cabin-air'].words, 'Moving');
  for (const id of ['rail-a', 'rail-b', 'reserve']) assert.equal(states[id].words, 'On', id);
});

test('older saved facts without outages read the computers from what was down', async () => {
  const { signalsAt } = await load('exercises/dead-air-board-signals.mjs');
  const { outages, ...older } = (await deadAirRuns())['rail-a'];
  assert.ok(outages.length, 'the run has an outage to drop');
  assert.deepEqual(signalsAt(older, 15)['rail-a'], { tone: 'off', words: 'Off' });
  // A part that was down is not a computer: primary's outage must not darken a lamp.
  assert.deepEqual(signalsAt({ cells: older.cells, down: [{ id: 'primary', fromTick: 0, toTick: 60 }] }, 15)['rail-b'],
    { tone: 'ok', words: 'On' });
});

test('a signal is revealed when Kite’s words first name its thing, and every one from phase 2 on', async () => {
  const { revealedSignals } = await load('exercises/dead-air-board-signals.mjs');
  const { deadAirBoard } = await load('exercises/dead-air-board.mjs');
  const keys = deadAirBoard.beats.flatMap(beat => beat.stops.map(stop => beat.id + '/' + stop.id));
  // The keys chosen below are real stops of the board, so a renamed stop fails here instead of hiding a lamp forever.
  for (const key of ['watch/run-normal', 'survive/drill-seen', 'where/computers', 'where/named']) assert.ok(keys.includes(key), key);
  const upTo = key => keys.slice(0, keys.indexOf(key) + 1);
  assert.deepEqual(revealedSignals([]), ['cabin-air']);
  assert.deepEqual(revealedSignals(upTo('loop/fans')), ['cabin-air']);
  assert.deepEqual(revealedSignals(upTo('watch/run-normal')), ['cabin-air', 'fans']);
  assert.deepEqual(revealedSignals(upTo('survive/drill')), ['cabin-air', 'fans']);
  assert.deepEqual(revealedSignals(upTo('survive/drill-seen')), ['cabin-air', 'fans', 'rail-a', 'rail-b']);
  assert.deepEqual(revealedSignals(upTo('where/computers')), ALL);
  // A board resumed in phase 2 or 3 shows them all, whatever its record of phase 1 says.
  assert.deepEqual(revealedSignals(['talk/crew']), ALL);
  assert.deepEqual(revealedSignals(['criterion/intro']), ALL);
  assert.deepEqual(revealedSignals(['design/work']), ALL);
  assert.deepEqual(revealedSignals(['where/named']), ALL);
});

// ---------------------------------------------------------------- The two DOM parts, in Chromium

const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
let server;
let browser;
let origin;

/**
 * The page server and Chromium, started by the first test that opens a page, not before every run: a run filtered
 * to the tests above (--test-name-pattern) then starts neither and exits.
 */
let started = null;
function start() {
  started ??= (async () => {
    server = http.createServer((request, response) => {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/') {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end('<!doctype html><html lang="en"><head><link rel="stylesheet" href="/css/voidbound.css">'
          + '<link rel="stylesheet" href="/css/voidbound-console.css"></head><body><main id="host"></main></body></html>');
        return;
      }
      const file = path.join(REPO_ROOT, path.normalize(url.pathname));
      if (!file.startsWith(REPO_ROOT) || !fs.existsSync(file)) { response.writeHead(404); response.end(); return; }
      response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      response.end(fs.readFileSync(file));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ ...chromiumLaunchOptions(), args: ['--mute-audio'] });
  })();
  return started;
}

after(async () => {
  if (!started) return;
  await started.catch(() => {});
  await browser?.close();
  server?.closeAllConnections();
  await new Promise(resolve => server?.close(resolve));
});

async function openPage({ reducedMotion = 'no-preference' } = {}) {
  await start();
  const page = await browser.newPage({ reducedMotion });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/');
  return { page, errors };
}

const SIGNALS = [{ id: 'air', label: 'Cabin air' }, { id: 'fans', label: 'Fans' }];

async function mountSignalsIn(page) {
  await page.evaluate(async signals => {
    const { mountSignals } = await import('/js/voidbound/board-signals.mjs');
    window.strip = mountSignals(document.getElementById('host'), { signals });
  }, SIGNALS);
}

test('the signals are a named list, each hidden until revealed, its state in words beside a hidden lamp', async () => {
  const { page, errors } = await openPage();
  await mountSignalsIn(page);
  const list = page.getByRole('list', { name: 'Ship signals' });
  await assertHidden(page.locator('[data-signal="air"]'));
  await page.evaluate(() => {
    window.strip.reveal(['air']);
    window.strip.update({ air: { tone: 'warn', words: 'Reserve air' }, fans: { tone: 'ok', words: 'Driven' } });
  });
  // The text a screen reader reads: the label, then the state, apart.
  assert.deepEqual(await list.getByRole('listitem').allTextContents().then(texts => texts.map(text => text.replace(/\s+/g, ' ').trim())),
    ['Cabin air: Reserve air']);
  assert.equal(await page.locator('[data-signal="fans"]').isVisible(), false);
  await page.evaluate(() => window.strip.reveal(['fans']));
  assert.deepEqual(await list.getByRole('listitem').count(), 2);
  assert.equal(await page.locator('[data-signal="air"]').getAttribute('data-tone'), 'warn');
  assert.equal(await page.locator('[data-signal="air"] svg').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.locator('[aria-live], [role="status"], [role="alert"]').count(), 0, 'the board announces runs elsewhere');
  await page.evaluate(() => window.strip.update({ air: { tone: 'off', words: 'Stopped' } }));
  assert.match(await page.locator('[data-signal="air"]').innerText(), /Stopped/);
  assert.equal(await page.locator('[data-signal="air"]').getAttribute('data-tone'), 'off');
  assert.equal(await page.evaluate(() => window.strip.element.matches('ul')), true);
  await page.evaluate(() => window.strip.dispose());
  assert.equal(await page.locator('[data-signal]').count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('an unknown signal or tone is refused instead of drawn', async () => {
  const { page } = await openPage();
  await mountSignalsIn(page);
  const message = await page.evaluate(() => {
    const out = [];
    for (const states of [{ nope: { tone: 'ok', words: 'x' } }, { air: { tone: 'red', words: 'x' } }]) {
      try { window.strip.update(states); out.push('drawn'); } catch (error) { out.push('refused'); }
    }
    return out;
  });
  assert.deepEqual(message, ['refused', 'refused']);
  await page.close();
});

test('a quiet signal draws its words only out of its quiet tone, and a screen reader hears them in both', async () => {
  const { page, errors } = await openPage();
  await page.evaluate(async () => {
    const { mountSignals } = await import('/js/voidbound/board-signals.mjs');
    window.strip = mountSignals(document.getElementById('host'), { signals: [{ id: 'rail', label: 'Rail A', quiet: 'ok' }] });
    window.strip.reveal(['rail']);
  });
  const item = page.locator('[data-signal="rail"]');
  const drawn = () => item.locator('.ship-signal-state').evaluate(state => state.getBoundingClientRect().width > 1);
  await page.evaluate(() => window.strip.update({ rail: { tone: 'ok', words: 'Power' } }));
  assert.equal(await drawn(), false, 'a lit lamp needs no word on screen');
  assert.match(await item.textContent(), /Rail A: Power/);
  await page.evaluate(() => window.strip.update({ rail: { tone: 'off', words: 'No power' } }));
  assert.equal(await drawn(), true, 'a dark lamp says so in words');
  assert.match(await item.textContent(), /Rail A: No power/);
  assert.deepEqual(errors, []);
  await page.close();
});

async function assertHidden(locator) { assert.equal(await locator.isVisible(), false); }

/** The longest transition or animation on the lamps and their words, in seconds. */
const motionOf = (page, selector) => page.evaluate(selector => {
  const seconds = value => Math.max(...value.split(',').map(part => parseFloat(part) * (part.trim().endsWith('ms') ? 0.001 : 1)));
  let longest = 0;
  for (const node of document.querySelectorAll(selector)) {
    const style = getComputedStyle(node);
    longest = Math.max(longest, seconds(style.transitionDuration), style.animationName === 'none' ? 0 : seconds(style.animationDuration));
  }
  return longest;
}, selector);

test('a changing lamp fades briefly, and not at all under the still setting or reduced motion', async () => {
  const lamps = '.ship-signal, .ship-signal *';
  let { page } = await openPage();
  await mountSignalsIn(page);
  await page.evaluate(() => window.strip.reveal(['air', 'fans']));
  const fade = await motionOf(page, lamps);
  assert.ok(fade > 0 && fade <= 0.5, `a short fade, found ${fade} s`);
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'nothing moves on its own');
  await page.evaluate(() => document.documentElement.classList.add('still'));
  assert.equal(await motionOf(page, lamps), 0);
  await page.close();
  ({ page } = await openPage({ reducedMotion: 'reduce' }));
  await mountSignalsIn(page);
  await page.evaluate(() => window.strip.reveal(['air']));
  assert.equal(await motionOf(page, lamps), 0);
  await page.close();
});

/** WCAG relative-luminance contrast of two computed `rgb()` colours. */
function contrast(a, b) {
  const lum = rgb => {
    const [r, g, bl] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => value / 255)
      .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('words and lamps keep AA contrast on the console panel, and print light', async () => {
  const { page } = await openPage();
  await mountSignalsIn(page);
  await page.evaluate(() => {
    window.strip.reveal(['air', 'fans']);
    window.strip.update({ air: { tone: 'warn', words: 'Reserve air' }, fans: { tone: 'off', words: 'Stopped' } });
  });
  for (const media of ['screen', 'print']) {
    await page.emulateMedia({ media });
    const found = await page.evaluate(() => [...document.querySelectorAll('.ship-signal')].map(item => {
      const panel = getComputedStyle(item.closest('.ship-signals')).backgroundColor;
      const lamp = getComputedStyle(item.querySelector('.ship-signal-lamp-shape'));
      return {
        panel,
        text: [...item.querySelectorAll('.ship-signal-label, .ship-signal-state')].map(node => ({
          color: getComputedStyle(node).color, size: parseFloat(getComputedStyle(node).fontSize) })),
        lamp: lamp.fill !== 'none' ? lamp.fill : lamp.stroke,
      };
    }));
    for (const item of found) {
      for (const text of item.text) {
        assert.ok(contrast(text.color, item.panel) >= 4.5, `${media}: text ${text.color} on ${item.panel}`);
        assert.ok(text.size >= 14.4, `${media}: text at ${text.size} px`);
      }
      assert.ok(contrast(item.lamp, item.panel) >= 3, `${media}: lamp ${item.lamp} on ${item.panel}`);
    }
    if (media === 'print') for (const item of found) assert.equal(item.panel, 'rgb(255, 255, 255)');
  }
  await page.close();
});

// ---------------------------------------------------------------- Kite's emblem

async function mountEmblemIn(page) {
  await page.evaluate(async () => {
    const { mountKiteEmblem } = await import('/js/voidbound/kite-emblem.mjs');
    window.emblem = mountKiteEmblem(document.getElementById('host'));
  });
}

const FACES = ['idle', 'working', 'pleased', 'concerned'];

/** The emblem's visible marks, each with its transform: what a sighted player sees of his face. */
const visibleMarks = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.kite-emblem [data-part]')]
  .filter(node => getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility !== 'hidden')
  .map(node => [node.dataset.part, getComputedStyle(node).transform])));

test('Kite’s emblem is a decorative kite with four faces, each drawn with marks of its own', async () => {
  const { page, errors } = await openPage();
  await mountEmblemIn(page);
  const root = page.locator('.kite-emblem');
  assert.equal(await root.getAttribute('data-state'), 'idle');
  assert.equal(await page.evaluate(() => window.emblem.state()), 'idle');
  assert.deepEqual(await page.evaluate(async () => (await import('/js/voidbound/kite-emblem.mjs')).KITE_STATES), FACES);
  const svg = root.locator('svg');
  assert.equal(await svg.getAttribute('aria-hidden'), 'true');
  assert.equal(await svg.getAttribute('focusable'), 'false');
  assert.equal(await page.getByRole('img').count(), 0, 'no image for assistive technology');
  const marks = {};
  for (const face of FACES) {
    await page.evaluate(face => window.emblem.setState(face), face);
    assert.equal(await root.getAttribute('data-state'), face);
    marks[face] = JSON.stringify(await visibleMarks(page));
  }
  assert.equal(new Set(Object.values(marks)).size, FACES.length, JSON.stringify(marks, null, 1));
  const gold = await page.evaluate(() => getComputedStyle(document.querySelector('.kite-emblem [data-part="body"]')).fill);
  assert.equal(gold, 'rgb(255, 189, 96)', 'in Kite’s gold');
  for (const refusedState of ['angry', 'speaking']) {
    const refused = await page.evaluate(state => { try { window.emblem.setState(state); return false; } catch { return true; } }, refusedState);
    assert.equal(refused, true, `"${refusedState}" is not a face`);
  }
  await page.evaluate(() => window.emblem.dispose());
  assert.equal(await root.count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('while he speaks every face keeps its own look and adds the voice mark beside the kite', async () => {
  const { page, errors } = await openPage();
  await mountEmblemIn(page);
  // Each look at rest, not part way through the eyes' short move from the face before.
  await page.evaluate(() => document.documentElement.classList.add('still'));
  const root = page.locator('.kite-emblem');
  for (const face of FACES) {
    await page.evaluate(face => { window.emblem.setSpeaking(false); window.emblem.setState(face); }, face);
    const silent = await visibleMarks(page);
    assert.equal(await root.getAttribute('data-speaking'), null, `${face}: silent`);
    assert.equal('voice' in silent, false, `${face}: no voice mark while silent`);
    await page.evaluate(() => window.emblem.setSpeaking(true));
    const speaking = await visibleMarks(page);
    assert.equal(await page.evaluate(() => window.emblem.speaking()), true);
    assert.equal(await root.getAttribute('data-speaking'), '', `${face}: marked as speaking`);
    assert.equal(await root.getAttribute('data-state'), face, `${face}: speaking does not change the face`);
    assert.equal('voice' in speaking, true, `${face}: the voice mark shows`);
    const { voice, ...rest } = speaking;
    assert.deepEqual(Object.keys(rest).sort(), Object.keys(silent).sort(), `${face}: the same marks as the silent face`);
    // Only the idle face glances toward his words; the others keep their eyes as they are.
    if (face === 'idle') assert.notEqual(rest.eyes, silent.eyes, 'idle: the eyes glance toward his words');
    else assert.deepEqual(rest, silent, `${face}: each mark keeps its look`);
  }
  await page.evaluate(() => window.emblem.setSpeaking(false));
  assert.equal(await page.evaluate(() => window.emblem.speaking()), false);
  assert.equal(await root.getAttribute('data-speaking'), null);
  assert.deepEqual(errors, []);
  await page.close();
});

test('pleased and concerned go back to idle after about four seconds unless set again', async () => {
  const { page } = await openPage();
  await page.clock.install();
  await mountEmblemIn(page);
  const state = () => page.evaluate(() => window.emblem.state());
  await page.evaluate(() => window.emblem.setState('pleased'));
  await page.clock.runFor(3500);
  assert.equal(await state(), 'pleased');
  await page.evaluate(() => window.emblem.setState('concerned'));
  await page.clock.runFor(3500);
  assert.equal(await state(), 'concerned', 'setting it again restarts the wait');
  await page.clock.runFor(1000);
  assert.equal(await state(), 'idle');
  assert.equal(await page.locator('.kite-emblem').getAttribute('data-state'), 'idle');
  // A longer hold, and a face kept until it is changed.
  await page.evaluate(() => window.emblem.setState('pleased', { hold: 10000 }));
  await page.clock.runFor(6000);
  assert.equal(await state(), 'pleased');
  await page.clock.runFor(5000);
  assert.equal(await state(), 'idle');
  await page.evaluate(() => window.emblem.setState('concerned', { hold: Infinity }));
  await page.clock.runFor(60000);
  assert.equal(await state(), 'concerned');
  await page.close();
});

test('a passing face holds for as long as he speaks and goes idle about four seconds after his last word', async () => {
  const { page } = await openPage();
  await page.clock.install();
  await mountEmblemIn(page);
  const state = () => page.evaluate(() => window.emblem.state());
  // The face first, then his line about the run.
  await page.evaluate(() => { window.emblem.setState('concerned'); window.emblem.setSpeaking(true); });
  await page.clock.runFor(8000);
  assert.equal(await state(), 'concerned', 'the face holds through his words');
  await page.evaluate(() => window.emblem.setSpeaking(false));
  await page.clock.runFor(3500);
  assert.equal(await state(), 'concerned', 'the wait starts anew after his last word');
  await page.clock.runFor(1000);
  assert.equal(await state(), 'idle');
  // A face set while he is already speaking waits the same way.
  await page.evaluate(() => { window.emblem.setSpeaking(true); window.emblem.setState('pleased'); });
  await page.clock.runFor(8000);
  assert.equal(await state(), 'pleased');
  await page.evaluate(() => window.emblem.setSpeaking(false));
  await page.clock.runFor(3500);
  assert.equal(await state(), 'pleased');
  await page.clock.runFor(1000);
  assert.equal(await state(), 'idle');
  await page.close();
});

test('a short pause between two clips of his words does not drop the face', async () => {
  const { page } = await openPage();
  await page.clock.install();
  await mountEmblemIn(page);
  const state = () => page.evaluate(() => window.emblem.state());
  await page.evaluate(() => { window.emblem.setState('pleased'); window.emblem.setSpeaking(true); });
  await page.clock.runFor(3000);
  await page.evaluate(() => window.emblem.setSpeaking(false));
  await page.clock.runFor(300);
  await page.evaluate(() => window.emblem.setSpeaking(true));
  await page.clock.runFor(5000);
  assert.equal(await state(), 'pleased', 'the gap’s wait does not run on into the second clip');
  await page.evaluate(() => window.emblem.setSpeaking(false));
  await page.clock.runFor(3500);
  assert.equal(await state(), 'pleased');
  await page.clock.runFor(1000);
  assert.equal(await state(), 'idle');
  await page.close();
});

test('the emblem animates only while working, slower than twice a second, and never under still or reduced motion', async () => {
  const parts = '.kite-emblem, .kite-emblem *';
  const repeating = page => page.evaluate(() => document.getAnimations()
    .filter(animation => animation.playState === 'running' && animation.effect.getComputedTiming().iterations === Infinity)
    .map(animation => animation.effect.getComputedTiming().duration / 1000));
  let { page } = await openPage();
  await mountEmblemIn(page);
  for (const speaking of [false, true]) {
    await page.evaluate(on => window.emblem.setSpeaking(on), speaking);
    for (const face of ['idle', 'pleased', 'concerned']) {
      await page.evaluate(face => window.emblem.setState(face), face);
      assert.deepEqual(await repeating(page), [], `${face}${speaking ? ' while speaking' : ''}`);
    }
    await page.evaluate(() => window.emblem.setState('working'));
    const cycles = await repeating(page);
    assert.equal(cycles.length, 3, `working${speaking ? ' while speaking' : ''}: only its three dots, found ${cycles}`);
    assert.ok(Math.min(...cycles) >= 0.5, `working cycles every ${Math.min(...cycles)} s`);
  }
  await page.evaluate(() => document.documentElement.classList.add('still'));
  for (const face of FACES) {
    await page.evaluate(face => window.emblem.setState(face), face);
    assert.equal(await motionOf(page, parts), 0, `${face} while speaking, under still`);
  }
  await page.close();
  ({ page } = await openPage({ reducedMotion: 'reduce' }));
  await mountEmblemIn(page);
  await page.evaluate(() => window.emblem.setSpeaking(true));
  for (const face of FACES) {
    await page.evaluate(face => window.emblem.setState(face), face);
    assert.equal(await motionOf(page, parts), 0, `${face} while speaking, under reduced motion`);
  }
  await page.close();
});
