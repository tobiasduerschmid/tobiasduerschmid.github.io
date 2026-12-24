// Dead Air on one board (design section 25): the system as found as a Studio model, and the measured design space
// that phase 3 relies on (docs/stargazer-dead-air-design-space.md). Each number below is pinned so that a change of
// Architecture Studio's simulator that moves a row of that document shows up here.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const designModule = import('../../js/voidbound/exercises/dead-air-board-design.mjs');
const measureModule = import('../../js/voidbound/exercises/dead-air-board-measure.mjs');

async function measured(choices, drillId, options) {
  const [{ boardDesign }, { measureDrill }] = await Promise.all([designModule, measureModule]);
  return measureDrill(boardDesign(choices), drillId, options);
}
const silence = async (choices, drillId, options) => (await measured(choices, drillId, options)).longestSilenceTicks;
// The primary on rail A and the spare on rail B, the watchdog on `detector`.
const split = (detector, timeoutTicks, rest = {}) => ({ primary: 'RailA', spare: 'RailB', detector, timeoutTicks, ...rest });

// ---------------------------------------------------------------- The system as found

test('as found, the sensor and fans run on reserve power and both controllers and the watchdog on rail A', async () => {
  const { asFound } = await designModule;
  const design = asFound();
  const hostOf = id => design.instances.find(item => item.id === id)?.host;
  assert.deepEqual(['sensor', 'cabin', 'fans'].map(hostOf), ['Reserve', 'Reserve', 'Reserve']);
  assert.equal(hostOf('primary'), 'RailA');
  assert.equal(hostOf('monitor'), 'RailA');
  const spare = design.tacticApplications[0].request.replicas[0];
  assert.deepEqual(spare, { id: 'spare', host: 'RailA', standby: true });
  assert.ok(design.hosts.some(host => host.id === 'RailB'));
  assert.ok(!design.instances.some(item => item.host === 'RailB'));
});

test('as found, the spare survives a stopped program but not rail A', async () => {
  const { asFound } = await designModule;
  const { measureDrill } = await measureModule;
  const stop = measureDrill(asFound(), 'program-stop');
  assert.deepEqual([stop.longestSilenceTicks, stop.takeovers], [8, 1]);
  const railA = measureDrill(asFound(), 'rail-a');
  assert.deepEqual([railA.longestSilenceTicks, railA.takeovers], [24, 0]);
  assert.equal(railA.powerW, 4);
});

// ---------------------------------------------------------------- Where the watchdog runs

test('a watchdog on the primary\'s rail dies with it, so a spare on the other rail is never woken', async () => {
  const lost = await measured(split('RailA', 4), 'rail-a');
  assert.deepEqual([lost.longestSilenceTicks, lost.takeovers], [24, 0]);
  for (const detector of ['RailB', 'Reserve']) {
    const woken = await measured(split(detector, 4), 'rail-a');
    assert.deepEqual([woken.longestSilenceTicks, woken.takeovers], [8, 1], detector);
  }
});

// ---------------------------------------------------------------- How long to wait

test('a stall of four ticks between the rail computers is a wrong suspicion exactly when the timeout is at most four', async () => {
  for (const timeoutTicks of [2, 3, 4, 5, 6]) {
    const late = await measured(split('RailB', timeoutTicks), 'late-heartbeats');
    const wrong = timeoutTicks <= 4;
    assert.equal(late.wrongSuspicions, wrong ? 1 : 0, `timeout ${timeoutTicks}`);
    assert.equal(late.takeovers, wrong ? 1 : 0, `timeout ${timeoutTicks}`);
    assert.equal(late.longestSilenceTicks, wrong ? 6 : 2, `timeout ${timeoutTicks}`);
  }
});

test('a wrong suspicion stops the primary before the spare serves, so two controllers never command at once', async () => {
  const late = await measured(split('RailB', 2), 'late-heartbeats');
  assert.equal(late.secondCommandsAt, null);
  assert.equal(late.doubleCommands, 0);
  const active = await measured(split('RailB', 2, { readiness: 'active' }), 'late-heartbeats');
  assert.equal(active.secondCommandsAt, 0);
  assert.deepEqual([active.wrongSuspicions, active.unnecessaryRestarts, active.longestSilenceTicks], [1, 1, 2]);
});

test('struck at tick 10, the wait after a rail fails grows with the timeout', async () => {
  const waits = [];
  for (const timeoutTicks of [2, 3, 4, 5, 6, 7, 8]) waits.push(await silence(split('RailB', timeoutTicks), 'rail-a'));
  assert.deepEqual(waits, [6, 8, 8, 10, 10, 12, 12]);
});

test('after a wrong takeover the watchdog shares the rail of the controller on duty, and rail B failing then stops the air', async () => {
  assert.equal(await silence(split('RailB', 4), 'after-jump-rail-b'), 24);
  assert.equal(await silence(split('RailB', 5), 'after-jump-rail-b'), 2);
  assert.equal(await silence(split('Reserve', 4), 'after-jump-rail-b'), 2);
});

test('just after a jump with rail A failing, a design measures as its mirror does with rail B failing', async () => {
  const mirror = { primary: 'RailB', spare: 'RailA', detector: 'RailA' };
  assert.equal(await silence({ ...mirror, timeoutTicks: 4 }, 'after-jump-rail-a'), 24);
  assert.equal(await silence({ ...mirror, timeoutTicks: 5 }, 'after-jump-rail-a'), 2);
  // The wrong takeover leaves the primary standing by on rail A, so rail A failing then costs only the switchover.
  assert.equal(await silence(split('RailB', 4), 'after-jump-rail-a'), 6);
});

test('a stopped watchdog beside a healthy primary costs nothing, calm or just after a jump', async () => {
  const { designChoices } = await measureModule;
  const waits = new Set();
  for (const choices of designChoices()) {
    waits.add(await silence(choices, 'watchdog-stop'));
    waits.add(await silence(choices, 'after-jump-watchdog-stop'));
  }
  assert.deepEqual([...waits], [2]);
});

test('every condition with every failure a criterion can hold runs a drill of its own, the stopped watchdog just after a jump too', async () => {
  const [{ CRITERION_DRILLS, DRILLS }, { CONDITIONS, FAILURES }] = await Promise.all([measureModule, import('../../js/voidbound/exercises/dead-air-board-phases.mjs')]);
  for (const condition of Object.keys(CONDITIONS)) for (const failure of Object.keys(FAILURES)) {
    const key = `${condition}/${failure}`;
    assert.equal(typeof DRILLS[CRITERION_DRILLS[key]], 'function', key);
  }
  assert.equal(CRITERION_DRILLS['after-jump/watchdog-stop'], 'after-jump-watchdog-stop');
});

test('just after a jump, a stopped watchdog cannot suspect the stalled primary, so even a two-tick timeout wakes nothing', async () => {
  const stalled = await measured(split('RailB', 2), 'late-heartbeats');
  assert.deepEqual([stalled.wrongSuspicions, stalled.takeovers], [1, 1]);
  const stopped = await measured(split('RailB', 2), 'after-jump-watchdog-stop');
  assert.deepEqual([stopped.longestSilenceTicks, stopped.wrongSuspicions, stopped.takeovers, stopped.missedTakeovers], [2, 0, 0, 0]);
});

test('just after a jump, a stopped program differs from the calm drill only for two deciding controllers watched across the rails at a short timeout', async () => {
  const { designChoices } = await measureModule;
  const differing = [];
  for (const choices of designChoices()) {
    const calm = await silence(choices, 'program-stop');
    const jump = await silence(choices, 'after-jump-program-stop');
    if (calm !== jump) differing.push([choices, jump]);
  }
  assert.equal(differing.length, 12);
  assert.ok(differing.every(([choices, jump]) => choices.readiness === 'active' && choices.timeoutTicks <= 4 && choices.detector !== 'Reserve' && jump <= 6));
});

test('a spare that starts slowly turns a wrong suspicion alone into a wait past the coast', async () => {
  assert.equal(await silence(split('RailB', 2, { startupTicks: 6 }), 'late-heartbeats'), 10);
  assert.equal(await silence(split('RailB', 2, { startupTicks: 8 }), 'late-heartbeats'), 12);
});

// ---------------------------------------------------------------- How ready, and the whole space

test('a warm spare keeps the rails at 4 W and two deciding controllers at 6 W', async () => {
  assert.equal((await measured(split('RailB', 4), 'rail-a')).powerW, 4);
  assert.equal((await measured(split('RailB', 4, { readiness: 'active' }), 'rail-a')).powerW, 6);
});

test('each drill struck at tick 10 alone, twenty designs meet ten ticks under every drill within 5 W, and none meets four ticks', async () => {
  // The space as section 25 measured it, before a scenario tried its fault at many moments and the coast became 16
  // (docs/stargazer-dead-air-design-space.md, "The table at one moment"); the every-moment space is
  // stargazer-dead-air-moments.test.js.
  const [{ boardDesign }, { designChoices, measureDesign, meetsCriteria }] = await Promise.all([designModule, measureModule]);
  const space = designChoices().map(choices => ({ choices, measured: measureDesign(boardDesign(choices)) }));
  assert.equal(space.length, 168);
  const meeting = space.filter(row => meetsCriteria(row.measured, { limitTicks: 10 })).map(row => row.choices);
  assert.equal(meeting.length, 20);
  for (const choice of meeting) {
    assert.equal(choice.readiness, 'passive');
    assert.notEqual(choice.primary, choice.spare);
    assert.notEqual(choice.detector, choice.primary);
    assert.ok(choice.timeoutTicks <= 6);
  }
  assert.equal(space.filter(row => meetsCriteria(row.measured, { limitTicks: 4 })).length, 0);
  const strict = space.filter(row => meetsCriteria(row.measured, { limitTicks: 4, limitW: Infinity }));
  assert.ok(strict.length > 0);
  assert.ok(strict.every(row => row.choices.readiness === 'active' && row.measured.powerW >= 6));
  // A warm spare never has two controllers serving at once; two deciding controllers always do.
  for (const row of space) {
    for (const drill of Object.values(row.measured.drills)) {
      assert.equal(drill.secondCommandsAt === null, row.choices.readiness === 'passive');
    }
  }
});
