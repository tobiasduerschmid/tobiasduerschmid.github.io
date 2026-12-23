// Kite speaks through the whole of Dead Air's board: every wording the board can reach (walked by
// scripts/stargazer-kite-board-lines.mjs over the game's own logic and the measured design space) has a recording,
// or, for a line the board says with many numbers, a plan that joins it from recorded pieces (kite-join.mjs).
// A changed wording, a new line or a new path through the phases names a wording with neither, and this fails.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const walk = import(path.join(root, 'scripts/stargazer-kite-board-lines.mjs')).then(module => module.boardKiteWordings().then(found => ({ module, found })));

test('every wording Kite can say on Dead Air’s board has a recording, or a complete plan that joins it', { timeout: 600000 }, async () => {
  const { found } = await walk;
  const { kiteVoiced } = await import(path.join(root, 'js/voidbound/kite-clips.mjs'));
  const { kitePlan } = await import(path.join(root, 'js/voidbound/kite-join.mjs'));
  const { kitePieces } = await import(path.join(root, 'js/voidbound/kite-pieces.mjs'));
  const { existsSync } = require('node:fs');
  const pieceFile = id => path.join(root, 'assets/voidbound/speech/kite-pieces', id + '.mp3');
  const missing = found.spoken.filter(item => {
    if (kiteVoiced(item.text)) return false;
    const plan = kitePlan(item.text);
    return !plan || !plan.every(id => kitePieces.pieces[id] > 0 && existsSync(pieceFile(id)));
  }).map(item => `${item.from}: “${item.text}”`);
  assert.deepEqual(missing, []);
});

test('a joined line is the pieces of its sentence with the unit of each number, in order', async () => {
  const { kitePlan } = await import(path.join(root, 'js/voidbound/kite-join.mjs'));
  const { kitePieces } = await import(path.join(root, 'js/voidbound/kite-pieces.mjs'));
  const { wordsClip } = await import(path.join(root, 'js/voidbound/kite-clips.mjs'));
  const piece = (text, index) => wordsClip('kitep', text + '#' + index);
  const passes = 'Every needle is inside your limit: the longest wait was {worst} ticks.';
  assert.deepEqual(kitePlan('Every needle is inside your limit: the longest wait was 8 ticks.'), [piece(passes, 0), 'kiteu-ticks-final-8']);
  const measured = 'Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.';
  assert.deepEqual(kitePlan('Measured on your ship: 10 ticks at 4 watts, against 2 ticks at 6 watts.'),
    [piece(measured, 0), 'kiteu-ticks-mid-10', piece(measured, 2), 'kiteu-watts-mid-4', piece(measured, 4), 'kiteu-ticks-mid-2',
      piece(measured, 6), 'kiteu-watts-final-6']);
  const strict = 'Last night fails, good. But your limit asks for {limit} ticks, and on the strip the air kept moving longer than that.';
  assert.deepEqual(kitePlan('Last night fails, good. But your limit asks for 7 ticks, and on the strip the air kept moving longer than that.'),
    [piece(strict, 0), 'kiteu-ticks-mid-7', piece(strict, 2)]);
  // One tick is said in the singular, from a unit of its own.
  assert.deepEqual(kitePlan('Last night fails, good. But your limit asks for 1 tick, and on the strip the air kept moving longer than that.'),
    [piece(strict, 0), 'kiteu-tick-mid-1', piece(strict, 2)]);
  // Every piece a plan names is in the manifest with its length.
  for (const variant of kitePieces.variants) for (const part of variant.parts) if (typeof part === 'string') assert.ok(kitePieces.pieces[part] > 0, part);
});

test('a number with no recorded unit, or a sentence no variant knows, has no plan', async () => {
  const { kitePlan } = await import(path.join(root, 'js/voidbound/kite-join.mjs'));
  assert.equal(kitePlan('Every needle is inside your limit: the longest wait was 61 ticks.'), null);
  assert.equal(kitePlan('Every needle is inside your limit: the longest wait was 7.5 ticks.'), null);
  assert.equal(kitePlan('Every needle is inside the limit: the longest wait was 8 ticks.'), null);
  assert.equal(kitePlan(''), null);
});

test('the walk reaches every line of Kite’s that carries a value, except a part the student names', { timeout: 600000 }, async () => {
  const { found } = await walk;
  assert.deepEqual(found.unreached.filter(id => !/^out-extra/.test(id)), []);
});

test('a criterion’s record cut from a design’s full run is the game’s own run record', { timeout: 600000 }, async () => {
  const { module } = await walk;
  const { runRecord, judgeOnShip } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-phases.mjs'));
  const { boardDesign } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-design.mjs'));
  const full = { conditions: ['calm', 'after-jump'], failures: ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'], measure: 'longest-silence', limitTicks: 10, assumptions: [] };
  const criteria = [
    { conditions: ['calm'], failures: ['program-stop', 'rail-b', 'rail-a'], measure: 'longest-silence', limitTicks: 10, assumptions: [] },
    { conditions: ['calm', 'after-jump'], failures: ['rail-b', 'watchdog-stop', 'rail-a', 'program-stop'], measure: 'longest-silence', limitTicks: 10, assumptions: [] },
  ];
  // A warm spare split across the rails, everything on one rail with both deciding, and the watchdog on the reserve.
  for (const choices of [{ primary: 'RailA', spare: 'RailB', detector: 'RailB', timeoutTicks: 6 },
    { primary: 'RailB', spare: 'RailB', detector: 'RailB', readiness: 'active', timeoutTicks: 3 },
    { primary: 'RailA', spare: 'RailB', detector: 'Reserve' }]) {
    const model = boardDesign(choices);
    const judged = judgeOnShip(full, model);
    const measured = { drills: judged.drills, powerW: judged.powerW, limits: judged.limits, read: judged.read };
    for (const criterion of criteria) {
      assert.deepEqual(module.recordFor(measured, criterion, 'stretch'), runRecord(criterion, model, 'stretch'));
    }
  }
});

// Kite's patch and verified lines have one owner: his own pipeline (render_kite_voice.py, kite-wordings.mjs).
const { execFileSync, spawnSync } = require('node:child_process');
const scripts = path.join(root, 'scripts');
const python = code => JSON.parse(execFileSync('python3', ['-c', `import sys, json\nsys.path.insert(0, ${JSON.stringify(scripts)})\n${code}`], { encoding: 'utf8' }));
const kept = /^(patch|verified)-\d+$/;
const kites = /^(patch|verified)-\d+$|^kite-[0-9a-f]{8}$/;

test('the old renderer leaves Kite’s patch and verified lines to his own pipeline, which holds all eight', { timeout: 600000 }, async () => {
  const cast = execFileSync('node', [path.join(scripts, 'voidbound-cast.mjs')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const ids = python(`from voidbound_render_plan import rendered\nprint(json.dumps([line['id'] for line in rendered(json.loads(sys.stdin.read()))]))`.replace('sys.stdin.read()', JSON.stringify(cast)));
  assert.deepEqual(ids.filter(id => kites.test(id)), []);
  // The cast still names them, so every list of the game's recordings holds them.
  assert.equal(JSON.parse(cast).filter(line => kept.test(line.id)).length, 8);
  const { kiteWordings } = await import(path.join(scripts, 'kite-wordings.mjs'));
  assert.deepEqual((await kiteWordings()).map(item => item.clip).filter(clip => kept.test(clip)).sort(),
    ['patch-0', 'patch-1', 'patch-2', 'patch-3', 'verified-0', 'verified-1', 'verified-2', 'verified-3']);
});

test('the old renderer’s check reports nothing about Kite’s lines', { timeout: 900000 }, () => {
  const run = spawnSync('uv', ['run', '-q', path.join(scripts, 'render_voidbound.py'), '--check'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.doesNotMatch(run.stdout + run.stderr, /\b(patch|verified)-\d|\bkite-[0-9a-f]{8}\b/);
});

test('a manifest rebuild names every line that would lose its joined voice without a whole recording', () => {
  const lost = recorded => python(`from kite_pieces_guard import silenced
print(json.dumps(silenced(['Wait 2 ticks.', 'Wait 3 ticks.', 'Run 4 ticks.', 'Plain line.'],
  [r'^Wait (\\d+) ticks?\\.$', r'^Run (\\d+) ticks?\\.$'], [r'^Run (\\d+) ticks?\\.$'], lambda clip: clip in ${JSON.stringify(recorded)})))`);
  // Only the wordings the old plans joined, the new ones do not, and no whole clip covers.
  assert.deepEqual(lost([]), ['Wait 2 ticks.', 'Wait 3 ticks.']);
  const clip = python(`from kite_pieces_guard import kite_clip\nprint(json.dumps(kite_clip('Wait 2 ticks.')))`);
  assert.deepEqual(lost([clip]), ['Wait 3 ticks.']);
});

test('the guard names a recording as the game does', async () => {
  const { kiteClip } = await import(path.join(root, 'js/voidbound/kite-clips.mjs'));
  for (const text of ['Wait 2 ticks.', 'Kite’s “quoted” line — with a dash.']) {
    assert.equal(python(`from kite_pieces_guard import kite_clip\nprint(json.dumps(kite_clip(${JSON.stringify(text)})))`), kiteClip(text));
  }
});
