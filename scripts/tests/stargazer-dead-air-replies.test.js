// Dead Air's replies hold over the whole design space (design section 27): at every step of phase 3, against the
// captain's wish and after the recommendation, every design the student can make gets a reply that fits what its run
// showed. The designs are measured
// once, by the walk that also lists Kite's wordings (scripts/stargazer-kite-board-lines.mjs `measuredSpace`).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const walk = import(path.join(root, 'scripts/stargazer-kite-board-lines.mjs'));
const phases = import(path.join(root, 'js/voidbound/exercises/dead-air-board-phases.mjs'));
const space = walk.then(module => module.measuredSpace());

// Phase 3 runs at the fans' coast: the self-check is ready only there, and the crew's criterion uses it.
const COAST = 16;
const CRITERION = { conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop'], measure: 'longest-silence', limitTicks: COAST, assumptions: [] };
const JUMP = { ...CRITERION, conditions: ['calm', 'after-jump'] };
const WISH = 4;

/** Lines a run that failed its criterion must never get, and lessons a run that passed must never get. */
const PASSING_LINES = new Set(['f1-passes-1', 'f1-passes-2', 'f1-passes-watchdog-lesson', 'c-offer', 'f2-passes-1', 'f2-passes-try',
  'f2-passes-between', 'f3-passive-untried', 'f3-passive-back', 'f3-done', 'f3-active-1', 'f3-active-2', 'mara-own-idea', 'mara-sixth-watt', 'st-warm',
  'st-bring', 'st-active-over-wish', 's3-margin', 'st-captain', 's3-wish', 's3-ask']);
const LESSON_LINES = new Set(['f1-one-rail', 'f1-spare-only-1', 'f1-spare-only-2', 'f1-watchdog-only-1', 'f1-watchdog-only-2', 'f1-other',
  'f2-untouched', 's2-reveal-timeline', 'f2-too-short-1', 'f2-too-short-2', 'f2-too-long-1', 'f2-too-long-2', 'f2-too-long-3', 'f2-too-long-where', 'st-warm-fails']);
/** A lesson's "{ticks} ticks" names a drill that failed: over the limit. */
const OVER_LIMIT_LESSONS = new Set(['f1-one-rail', 'f1-spare-only-1', 'f1-watchdog-only-1', 'f1-other', 'f2-untouched', 'f2-too-short-2', 'f2-too-long-3', 'f2-too-long-where']);
const RAW_ID = /\b(railLink|reserveA|reserveB|RailA|RailB|Reserve\b)|\b[a-z]+[A-Z][A-Za-z]*\b/;

function contexts(record) {
  const calm = spec => ({ kind: 'run', record: record(spec, CRITERION) });
  const jump = spec => ({ kind: 'run', record: record(spec, JUMP) });
  const ship = (timeoutTicks, readiness = 'passive') => ({ primary: 'RailA', spare: 'RailB', detector: 'RailB', readiness, timeoutTicks });
  const prefix = [calm(ship(4)), { kind: 'condition-added' }];
  const howReady = [...prefix, jump(ship(5)), { kind: 'readiness-revealed' }];
  const both = [...howReady, jump(ship(5, 'active'))];
  return [
    { name: 'either-rail', events: [], criterion: CRITERION },
    { name: 'after-jump, condition missing', events: [calm(ship(4))], criterion: CRITERION },
    { name: 'after-jump', events: prefix, criterion: JUMP },
    { name: 'after-jump, dial touched', events: [...prefix, jump(ship(3))], criterion: JUMP },
    { name: 'after-jump, both sides seen', events: [...prefix, jump(ship(3)), jump(ship(7))], criterion: JUMP },
    { name: 'how-ready, the switch not yet shown', events: howReady.slice(0, -1), criterion: JUMP },
    { name: 'how-ready', events: howReady, criterion: JUMP },
    { name: 'how-ready, a warm spare passed against the wish', events: [...howReady, jump(ship(5))], criterion: JUMP },
    { name: 'how-ready, both numbers', events: both, criterion: JUMP },
    { name: 'how-ready, both numbers and a warm spare', events: [...both, jump(ship(6))], criterion: JUMP },
    { name: 'done, the warm spare recommended', events: [...both, { kind: 'recommended', choice: 'passive' }], criterion: JUMP },
    // Mara's power pin reads at most 6 W from here on.
    { name: 'done, both deciding recommended', events: [...both, { kind: 'recommended', choice: 'active' }], criterion: JUMP, moved: true },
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
    if (line.id === 'f3-active-1' && judged.worst.ticks > WISH) say('is said of both deciding over his four ticks');
    if (line.id === 'f3-active-2' && judged.meetsAll) say('says “over Mara’s” of a run that holds every pin');
    if (line.id === 'f3-done' && !judged.meetsAll) say('says the job is done for a run that does not meet everything');
    const over = /waits up to (\d+) ticks, over the captain’s four/.exec(line.text) ?? /waits (\d+) ticks, still over four/.exec(line.text);
    if (over && Number(over[1]) <= WISH) say('calls a wait within four ticks over four');
    if (line.id === 'st-active-over-wish') {
      const worst = judged.drills.filter(drill => drill.ticks === judged.worst.ticks);
      if (!judged.passes || judged.worst.ticks <= WISH || !worst.every(drill => drill.condition === 'after-jump')) say('is said of a run that is not a pass over four ticks just after a jump');
    }
  }
  return problems;
}

test('every design, at every step, against the wish and after the recommendation, gets a reply that fits what its run showed', { timeout: 600000 }, async () => {
  const { recordFor } = await walk;
  const { specs, outsideSpecs, full, specKey } = await space;
  const { linesAfter, hintFor } = await phases;
  const record = (spec, criterion, purpose = 'criterion', moved = false) => recordFor(full.get(specKey(spec)), criterion, purpose, moved);
  const problems = [];
  for (const context of contexts(record)) {
    for (const spec of [...specs, ...outsideSpecs]) {
      const run = { kind: 'run', record: record(spec, context.criterion, 'criterion', context.moved) };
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
      if (drill.within !== drill.ticks <= COAST) problems.push(`${key} ${drill.key}: within ${drill.within} at ${drill.ticks}`);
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
