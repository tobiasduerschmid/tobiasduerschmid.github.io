// Dead Air's replies hold over the whole design space (design section 27): at every step of phase 3 and in the
// stretch, every design the student can make gets a reply that fits what its run showed. The designs are measured
// once, by the walk that also lists Kite's wordings (scripts/stargazer-kite-board-lines.mjs `measuredSpace`).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const walk = import(path.join(root, 'scripts/stargazer-kite-board-lines.mjs'));
const phases = import(path.join(root, 'js/voidbound/exercises/dead-air-board-phases.mjs'));
const space = walk.then(module => module.measuredSpace());

const CRITERION = { conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop'], measure: 'longest-silence', limitTicks: 10, assumptions: [] };
const JUMP = { ...CRITERION, conditions: ['calm', 'after-jump'] };
const WISH = 4;

/** Lines a run that failed its criterion must never get, and lessons a run that passed must never get. */
const PASSING_LINES = new Set(['f1-passes-1', 'f1-passes-2', 'f1-passes-watchdog-lesson', 'c-offer', 'f2-passes-1', 'f2-passes-try',
  'f2-passes-between', 'f3-passive-untried', 'f3-passive-back', 'f3-done', 'f3-active-1', 'f3-active-2', 'mara-own-idea', 'st-warm', 'st-active']);
const LESSON_LINES = new Set(['f1-one-rail', 'f1-spare-only-1', 'f1-spare-only-2', 'f1-watchdog-only-1', 'f1-watchdog-only-2', 'f1-other',
  'f2-untouched', 's2-reveal-timeline', 'f2-too-short-1', 'f2-too-short-2', 'f2-too-long-1', 'f2-too-long-2', 'st-warm-fails']);
/** A lesson's "{ticks} ticks" names a drill that failed: over the limit. */
const OVER_LIMIT_LESSONS = new Set(['f1-one-rail', 'f1-spare-only-1', 'f1-watchdog-only-1', 'f1-other', 'f2-untouched', 'f2-too-short-2', 'f2-too-long-2']);
const RAW_ID = /\b(railLink|reserveA|reserveB|RailA|RailB|Reserve\b)|\b[a-z]+[A-Z][A-Za-z]*\b/;

function contexts(record) {
  const calm = spec => ({ kind: 'run', record: record(spec, CRITERION) });
  const jump = (spec, purpose) => ({ kind: 'run', record: record(spec, JUMP, purpose) });
  const ship = (timeoutTicks, readiness = 'passive') => ({ primary: 'RailA', spare: 'RailB', detector: 'RailB', readiness, timeoutTicks });
  const prefix = [calm(ship(4)), { kind: 'condition-added' }];
  const howReady = [...prefix, jump(ship(5)), { kind: 'readiness-revealed' }];
  const done = [...howReady, jump(ship(5, 'active')), jump(ship(5))];
  const stretch = [...done, { kind: 'stretch-opened' }];
  return [
    { name: 'either-rail', events: [], criterion: CRITERION },
    { name: 'after-jump, condition missing', events: [calm(ship(4))], criterion: CRITERION },
    { name: 'after-jump', events: prefix, criterion: JUMP },
    { name: 'after-jump, dial touched', events: [...prefix, jump(ship(3))], criterion: JUMP },
    { name: 'after-jump, both sides seen', events: [...prefix, jump(ship(3)), jump(ship(7))], criterion: JUMP },
    { name: 'how-ready, the switch not yet shown', events: howReady.slice(0, -1), criterion: JUMP },
    { name: 'how-ready', events: howReady, criterion: JUMP },
    { name: 'how-ready, idea tried', events: [...howReady, jump(ship(5, 'active'))], criterion: JUMP },
    { name: 'done', events: done, criterion: JUMP },
    { name: 'stretch', events: stretch, criterion: JUMP, purpose: 'stretch' },
    { name: 'stretch, both deciding measured', events: [...stretch, jump(ship(5, 'active'), 'stretch')], criterion: JUMP, purpose: 'stretch' },
  ];
}

/** Every problem with the reply to `run` after `events`: a throw, a line of the wrong set, a number that disagrees. */
function problemsOf(linesAfter, hintFor, events, criterion, run) {
  const where = `${JSON.stringify(run.record.choices)} ${run.record.purpose}`;
  let blocks;
  try {
    blocks = linesAfter({ criterion, events: [...events, run] });
    for (const strength of ['nudge', 'where', 'show']) blocks.push({ lines: [hintFor({ criterion, events: [...events, run] }, strength)] });
  } catch (error) {
    return [`${where}: ${error.message}`];
  }
  const { judged, limitTicks } = run.record;
  const problems = [];
  for (const line of blocks.flatMap(item => item.lines)) {
    const say = message => problems.push(`${where}: ${line.id} ${message}: “${line.text}”`);
    if (/\{\w+\}|undefined|NaN|null|\s\s| ticks? ticks| ,/.test(line.text)) say('has a value left unfilled');
    if (/\d\.\d/.test(line.text)) say('says a decimal');
    if (/the program down|the program failed|when the program/i.test(line.text)) say('names the program as a rail');
    if (RAW_ID.test(line.text)) say('names a raw id');
    if (!judged) continue;
    if (!judged.passes && PASSING_LINES.has(line.id)) say('is a passing line after a failing run');
    if (judged.passes && LESSON_LINES.has(line.id)) say('is a lesson after a passing run');
    const ticks = [...line.text.matchAll(/(\d+) ticks/g)].map(match => Number(match[1]));
    if (OVER_LIMIT_LESSONS.has(line.id) && !ticks.every(value => value > limitTicks)) say(`names a wait within the limit of ${limitTicks}`);
    const wish = /meets his four ticks: (\d+)/.exec(line.text);
    if (wish && Number(wish[1]) > WISH) say('meets the wish with a longer wait');
    const over = /waits up to (\d+) ticks, over the captain’s four/.exec(line.text) ?? /waits (\d+) ticks, still over four/.exec(line.text);
    if (over && Number(over[1]) <= WISH) say('calls a wait within four ticks over four');
    if (line.id === 'st-active-over-wish') {
      const worst = judged.drills.filter(drill => drill.ticks === judged.worst.ticks);
      if (!judged.passes || judged.worst.ticks <= WISH || !worst.every(drill => drill.condition === 'after-jump')) say('is said of a run that is not a pass over four ticks just after a jump');
    }
  }
  return problems;
}

test('every design, at every step and in the stretch, gets a reply that fits what its run showed', { timeout: 600000 }, async () => {
  const { recordFor } = await walk;
  const { specs, outsideSpecs, full, specKey } = await space;
  const { linesAfter, hintFor } = await phases;
  const record = (spec, criterion, purpose = 'criterion') => recordFor(full.get(specKey(spec)), criterion, purpose);
  const problems = [];
  for (const context of contexts(record)) {
    for (const spec of [...specs, ...outsideSpecs]) {
      const run = { kind: 'run', record: record(spec, context.criterion, context.purpose) };
      problems.push(...problemsOf(linesAfter, hintFor, context.events, context.criterion, run).map(problem => `${context.name}: ${problem}`));
    }
  }
  // The contrast run, offered after a warm spare split across the rails passed: that design with the watchdog moved to
  // the primary's rail.
  const offered = specs.filter(item => item.readiness === 'passive' && item.detector === item.spare && item.primary !== item.spare
    && [item.primary, item.spare].every(host => host !== 'Reserve'));
  for (const spec of offered) {
    const first = { kind: 'run', record: record(spec, CRITERION) };
    const run = { kind: 'run', record: record({ ...spec, detector: spec.primary }, CRITERION, 'contrast') };
    problems.push(...problemsOf(linesAfter, hintFor, [first], CRITERION, run).map(problem => `contrast: ${problem}`));
  }
  assert.deepEqual([...new Set(problems)].slice(0, 30), []);
});

test('every drill of every design waits a whole number of ticks, within is that number against the limit, and the watts are whole', { timeout: 600000 }, async () => {
  const { full } = await space;
  const problems = [];
  for (const [key, measured] of full) {
    if (measured.refused) continue;
    if (!Number.isInteger(measured.powerW)) problems.push(`${key}: ${measured.powerW} W`);
    for (const drill of measured.drills) {
      if (!Number.isInteger(drill.ticks)) problems.push(`${key} ${drill.key}: ${drill.ticks} ticks`);
      if (drill.within !== drill.ticks <= 10) problems.push(`${key} ${drill.key}: within ${drill.within} at ${drill.ticks}`);
    }
  }
  assert.deepEqual(problems.slice(0, 20), []);
});

test('the captain’s reading never says rail A is covered by a criterion without it', async () => {
  const { captainsReading, FAILURES } = await phases;
  const ids = Object.keys(FAILURES);
  const subsets = ids.reduce((all, id) => [...all, ...all.map(set => [...set, id])], [[]]);
  for (const failures of subsets) {
    const words = captainsReading({ ...CRITERION, failures }).lines.map(line => line.text).join(' ');
    if (!failures.includes('rail-a')) assert.doesNotMatch(words, /This covers rail A/, failures.join(', '));
  }
});

test('a wait the board says, shows on the strip and judges is one whole number of ticks, also where commands arrive off the cycle', { timeout: 120000 }, async () => {
  const { boardRuns } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-runs.mjs'));
  const { boardDesign } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-design.mjs'));
  const { CRITERION_DRILLS, measureDrill } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-measure.mjs'));
  const squaresGap = facts => {
    const ticks = facts.cells.filter(cell => cell.commanded).map(cell => cell.tick);
    return Math.max(...ticks.slice(1).map((tick, i) => tick - ticks[i]));
  };
  // Both deciding on one rail computer, and a primary on the reserve computer: their commands complete off the cycle.
  for (const [choices, key, wait] of [
    [{ primary: 'RailA', spare: 'RailA', detector: 'RailA', readiness: 'active', timeoutTicks: 2 }, 'calm/program-stop', 2],
    [{ primary: 'RailA', spare: 'RailA', detector: 'RailB', readiness: 'active', timeoutTicks: 3 }, 'after-jump/program-stop', 4],
    [{ primary: 'Reserve', spare: 'RailB', detector: 'RailB', readiness: 'passive', timeoutTicks: 4 }, 'calm/program-stop', 8],
  ]) {
    const model = boardDesign(choices);
    const facts = await boardRuns.runInPage(model, CRITERION_DRILLS[key]);
    const measured = measureDrill(model, CRITERION_DRILLS[key]);
    assert.deepEqual([measured.longestSilenceTicks, facts.longestSilenceTicks, facts.resumeTick - facts.lastCommandTick, squaresGap(facts)],
      [wait, wait, wait, wait], `${JSON.stringify(choices)} ${key}`);
  }
  assert.equal(measureDrill(boardDesign({ primary: 'RailA', spare: 'RailA', detector: 'RailB', readiness: 'active', timeoutTicks: 5 }), null).powerW, 6);
});
