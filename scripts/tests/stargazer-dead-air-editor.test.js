// Dead Air's diagram editor allows only what the exercise can run: in every phase the Studio refuses a new computer, a
// renamed one and a changed rule of how a part works, while the board's own controls (Move a part, the timeout dial,
// the readiness switch) still change the design. A design the judge still cannot run is said to be so, never answered
// with an old result. The Studio's refusal is its own check (exercise-given.mjs), read here on the missions' data.
const assert = require('node:assert/strict');
const { test } = require('node:test');

async function load() {
  const [{ deadAirBoard }, design, play, given, mission] = await Promise.all([
    import('../../js/voidbound/exercises/dead-air-board.mjs'),
    import('../../js/voidbound/exercises/dead-air-board-design.mjs'),
    import('../../js/voidbound/exercises/dead-air-board-play.mjs'),
    import('../../js/architecture-studio/exercise-given.mjs'),
    import('../../js/architecture-studio/embedding-mission.mjs'),
  ]);
  const { DESIGN_GIVEN } = await import('../../js/voidbound/exercises/dead-air-board-parts.mjs');
  const show = deadAirBoard.studio.mission.show;
  /** The Studio's refusal of `candidate` under `givenList`, with the fields the mission opens left out, or null. */
  const refusal = (givenList, start, candidate) => given.brokenGiven(givenList, start, mission.withoutOpenFields(candidate, start, show));
  return { deadAirBoard, design, play, refusal, phases: { 'phases 1 and 2': deadAirBoard.studio.mission.given, 'phase 3': DESIGN_GIVEN } };
}

const withNewComputer = model => ({ ...structuredClone(model), hosts: [...model.hosts, { id: 'Host1', slots: 1, idleW: 1, activeW: 4, downW: 0, mttfMs: null, mttrMs: null }] });
const withRenamedComputer = model => {
  const copy = structuredClone(model);
  copy.hosts.find(host => host.id === 'RailB').id = 'Galley';
  return copy;
};
const withoutARule = model => {
  const copy = structuredClone(model);
  const controller = copy.types.find(type => type.handlers?.length);
  controller.handlers = controller.handlers.slice(1);
  return copy;
};
const withNewCable = model => ({ ...structuredClone(model), networkLinks: [...model.networkLinks, { id: 'extra', from: 'Reserve', to: 'RailA', latencyMs: 0.2, bandwidthMbps: 1000, bidirectional: true }] });

test('in every phase the Studio refuses a new computer, a renamed one, a new cable and a removed rule', async () => {
  const { design, refusal, phases } = await load();
  const start = design.asFound();
  for (const [phase, givenList] of Object.entries(phases)) {
    for (const [gesture, edit] of Object.entries({ 'a new computer': withNewComputer, 'a renamed computer': withRenamedComputer, 'a new cable': withNewCable, 'a removed rule': withoutARule })) {
      assert.ok(refusal(givenList, start, edit(start)), `${phase}: ${gesture} is refused`);
    }
  }
});

test('in phase 3 the board’s own controls still change the design: Move a part, the timeout dial and the readiness switch', async () => {
  const { design, play, refusal, phases } = await load();
  const start = design.asFound();
  const given = phases['phase 3'];
  assert.equal(refusal(given, start, play.movePart(start, 'spare', 'RailB')), null, 'moving the warm spare');
  assert.equal(refusal(given, start, play.movePart(start, 'monitor', 'RailB')), null, 'moving the watchdog');
  assert.equal(refusal(given, start, play.movePart(start, 'primary', 'RailB')), null, 'moving the primary');
  assert.equal(refusal(given, start, play.withTimeout(start, 6)), null, 'the timeout dial');
  assert.equal(refusal(given, start, play.withReadiness(start, 'active')), null, 'the switch to both deciding');
  assert.equal(refusal(given, start, play.withReadiness(play.withReadiness(start, 'active'), 'passive')), null, 'the switch back');
});

test('a design the judge cannot run gives the Studio’s own sentence, and any other error is not taken for one', async () => {
  const { design, play } = await load();
  const { judgeOnShip } = await import('../../js/voidbound/exercises/dead-air-board-phases.mjs');
  const criterion = { conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'], limitTicks: 10 };
  const cannotRun = play.movePart(withNewComputer(design.asFound()), 'primary', 'Host1');
  const thrown = (() => { try { judgeOnShip(criterion, cannotRun); } catch (error) { return error; } return null; })();
  assert.ok(thrown, 'the judge cannot run a controller on a computer no cable reaches');
  assert.match(play.engineRefusal(thrown), /^No physical network path carries Reading from Reserve to Host1\./);
  assert.equal(play.engineRefusal(new TypeError('Cannot read properties of undefined')), null);
});
