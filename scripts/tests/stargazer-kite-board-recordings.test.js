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
  assert.deepEqual(kitePlan('Every needle is inside your limit: the longest wait was 14 ticks.'), [piece(passes, 0), 'kiteu-ticks-final-14']);
  const measured = 'Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.';
  assert.deepEqual(kitePlan('Measured on your ship: 16 ticks at 4 watts, against 2 ticks at 6 watts.'),
    [piece(measured, 0), 'kiteu-ticks-mid-16', piece(measured, 2), 'kiteu-watts-mid-4', piece(measured, 4), 'kiteu-ticks-mid-2',
      piece(measured, 6), 'kiteu-watts-final-6']);
  const passed = 'The ship as it was passes. With rail A down the fans went up to {ticks} ticks without a command, and your limit allows {limit}.';
  assert.deepEqual(kitePlan('The ship as it was passes. With rail A down the fans went up to 26 ticks without a command, and your limit allows 30.'),
    [piece(passed, 0), 'kiteu-ticks-mid-26', piece(passed, 2), 'kiteu-bare-final-30']);
  // One tick or watt is said in the singular, from a unit of its own; other numbers keep the plural unit.
  const { unitKindFor } = await import(path.join(root, 'js/voidbound/kite-join.mjs'));
  assert.equal(unitKindFor('ticks-mid', '1'), 'tick-mid');
  assert.equal(unitKindFor('watts-final', '1'), 'watt-final');
  assert.equal(unitKindFor('ticks-mid', '10'), 'ticks-mid');
  assert.equal(unitKindFor('bare-final', '1'), 'bare-final');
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

test('every crew wording the board can show has a recording, its take record and mouth timing', { timeout: 600000 }, async () => {
  const { found } = await walk;
  const { crewClip, crewVoiced, boardCrewLines } = await import(path.join(root, 'js/voidbound/crew-clips.mjs'));
  const { performances } = await import(path.join(root, 'js/voidbound/speech-cues.mjs'));
  const { readFileSync, existsSync } = require('node:fs');
  const { createHash } = require('node:crypto');
  const takes = JSON.parse(readFileSync(path.join(root, 'assets/voidbound/speech/takes.json'), 'utf8'));
  const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.ok(found.crew.length > 0);
  assert.deepEqual(found.crewUnreached, []);
  const problems = [];
  for (const { text, speaker } of found.crew) {
    const clip = crewClip(text);
    const file = path.join(root, 'assets/voidbound/speech', clip + '.mp3');
    if (!crewVoiced(text) || !existsSync(file)) problems.push(`${speaker}: no recording for “${text}”`);
    else if (takes[clip]?.recording !== sha(file)) problems.push(`${speaker}: no take record for “${text}”`);
    else if (!performances[clip]) problems.push(`${speaker}: no mouth timing for “${text}”`);
  }
  assert.deepEqual(problems, []);
  // The generated list is the board's crew wordings, no more.
  assert.deepEqual(boardCrewLines.map(line => line.text).sort(), found.crew.map(item => item.text).sort());
});

test('the cue list times only crew clips that a line or a game module still speaks', () => {
  const { readFileSync, readdirSync } = require('node:fs');
  const cast = JSON.parse(execFileSync('node', [path.join(scripts, 'voidbound-cast.mjs')], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const spoken = new Set(cast.map(line => line.id));
  const dir = path.join(root, 'js/voidbound');
  // A clip a module names directly (an old mission's recording the game still plays) counts as spoken too.
  const sources = readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.mjs') && !/^(speech-cues|kite-clips|crew-clips)\.mjs$/.test(file))
    .map(file => readFileSync(path.join(dir, file), 'utf8')).join('\n');
  const cues = readFileSync(path.join(dir, 'speech-cues.mjs'), 'utf8');
  const timed = [...cues.split('export const openingPerformances')[0].matchAll(/^ {2}"([^"]+)":/gm)].map(found => found[1]);
  assert.deepEqual(timed.filter(clip => !spoken.has(clip) && !sources.includes(`'${clip}'`) && !sources.includes(`"${clip}"`)), []);
});
