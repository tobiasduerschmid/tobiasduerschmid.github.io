const assert = require('node:assert/strict');
const { test } = require('node:test');
const simulation = import('../../js/voidbound/simulation.mjs');
const models = import('../../js/voidbound/studio-model.mjs');
const projects = import('../../js/architecture-studio/project-versions.mjs');
const studio = import('../../js/architecture-studio/analysis.mjs');
const patches = import('../../js/voidbound/patch.mjs');

function assertOutcome({ passed, trace, feedback }, expected) {
  assert.equal(passed, expected, feedback);
  assert.match(feedback, /\S/, 'Explain the outcome to the player');
  assert.ok(Array.isArray(trace) && trace.length > 0, 'Show evidence from the simulation');
  for (const event of trace) assert.match(event, /\S/);
}

async function reopenDesign(index, plan, air) {
  const { missionDesign } = await models;
  const { projectOf, printProjectDsl, parseProject, openEntry } = await projects;
  const file = printProjectDsl(projectOf(missionDesign(index, plan, air)));
  return openEntry(parseProject(file)).design;
}

const isolatedReplicas = { replication: 'replicated', placement: 'isolated' };

for (const [replication, placement, survives, replies] of [
  ['single', 'together', false, 1],
  ['single', 'isolated', false, 1],
  ['replicated', 'together', false, 1],
  ['replicated', 'isolated', true, 1],
  ['active', 'together', false, 2],
  ['active', 'isolated', true, 2],
]) {
  const outcome = survives ? 'survives either outage' : 'fails when rail A loses power';
  test(`${replication} air service with ${placement} placement ${outcome}`, async () => {
    const { testAir } = await simulation;
    const { analyzeArchitecture, singlePointsOfFailure } = await studio;
    const plan = { replication, placement };
    const result = testAir(plan);
    assertOutcome(result, survives);
    assert.match(result.trace.join(' '), /rail A/i);
    assert.match(result.trace.join(' '), /rail B/i);
    assert.match(result.trace.join(' '), new RegExp(replies + ' reading'));
    const design = await reopenDesign(0, plan);
    const [check] = singlePointsOfFailure(design);
    assert.equal(check.reachable, true, 'Air is reachable before the outage');
    assert.equal(check.hosts.includes('RailA'), !survives);
    assert.equal(check.hosts.includes('RailB'), false);
    const [reading] = analyzeArchitecture(design).simulated.workloads[0].observations;
    assert.equal(reading.observed + reading.duplicates, replies, 'Replies to one probe with both rails online');
  });
}

test('the air service on rail A stays on during docking after its active peer loses rail B', async () => {
  const { testRescue } = await simulation;
  const air = { replication: 'active', placement: 'isolated' };
  const plan = { scheduling: 'deadline', voice: 'full', charts: 'short' };
  const result = testRescue(plan, air);
  assertOutcome(result, true);
  assert.match(result.trace.join(' '), /active.*rail A/i);
  const { analyzeArchitecture } = await studio;
  const design = await reopenDesign(3, plan, air);
  const [burst] = analyzeArchitecture(design).simulated.workloads;
  assert.equal(burst.observations.every(job => job.onTime === 1), true);
});

for (const [communication, scheduling, finish, expected] of [
  ['blocking', 'arrival', { archive: 4, beacon: 7, air: 9 }, false],
  ['blocking', 'deadline', { archive: 4, air: 6, beacon: 9 }, false],
  ['async', 'arrival', { archive: 4, beacon: 7, air: 9 }, false],
  ['async', 'deadline', { air: 2, beacon: 5, archive: 9 }, true],
]) {
  test(`${communication} archive with ${scheduling} scheduling ${expected ? 'meets' : 'misses'} the air deadline`, async () => {
    const { testQueue } = await simulation;
    const { analyzeArchitecture } = await studio;
    const plan = { communication, scheduling };
    const result = testQueue(plan);
    assertOutcome(result, expected);
    assert.deepEqual(result.trace.map(event => Number(/tick (\d+)/i.exec(event)?.[1])), Object.values(finish));
    const design = await reopenDesign(1, plan);
    const [burst] = analyzeArchitecture(design).simulated.workloads;
    assert.deepEqual(Object.fromEntries(burst.observations.map(job => [job.id, job.latency.meanMs])), finish);
    assert.equal(burst.assertions.every(job => job.passed === 1), expected);
    assert.equal(design.connections.some(link => link.mode === 'call'), communication === 'blocking');
  });
}

for (const [location, key, history, launches] of [
  ['sender', 'number', 'all', [41, 42, 41]],
  ['sender', 'number', 'last', [41, 42, 41]],
  ['sender', 'payload', 'all', [41, 42, 41]],
  ['sender', 'payload', 'last', [41, 42, 41]],
  ['receiver', 'number', 'all', [41, 42]],
  ['receiver', 'number', 'last', [41, 42, 41]],
  ['receiver', 'payload', 'all', [41]],
  ['receiver', 'payload', 'last', [41]],
]) {
  test(`${location} tracking ${key} with ${history} history launches pods for ${launches.join(', ')}`, async () => {
    const { testLaunch } = await simulation;
    const { analyzeArchitecture } = await studio;
    const plan = { location, key, history };
    const result = testLaunch(plan);
    assertOutcome(result, launches.length === 2);
    const fired = result.trace.filter(event => /pod \d+/i.test(event));
    assert.deepEqual(fired.map(event => Number(/\b(41|42)\b/.exec(event)?.[1])), launches);
    const design = await reopenDesign(2, plan);
    const { workloads } = analyzeArchitecture(design).simulated;
    assert.deepEqual(workloads.map(job => job.assertions[0].observed),
      [1, Number(launches.includes(42)), Number(launches.length === 3)]);
  });
}

for (const [scheduling, voice, charts, expected, podAir, signal, archive, outcome] of [
  ['deadline', 'full', 'short', true, 4, 7, 9, 'sends voice exactly at tick 7'],
  ['deadline', 'short', 'full', true, 4, 5, 9, 'fits full charts with coordinates'],
  ['deadline', 'short', 'short', true, 4, 5, 7, 'saves three ticks with both short transmissions'],
  ['deadline', 'full', 'full', false, 4, 7, 11, 'misses contact by one tick with both full transmissions'],
  ['arrival', 'short', 'short', false, 5, 3, 7, 'delivers pod air one tick late even with minimal messages'],
  ['arrival', 'full', 'short', false, 7, 5, 9, 'delivers pod air three ticks late with voice'],
  ['arrival', 'short', 'full', false, 5, 3, 9, 'delays pod air behind coordinates with full charts'],
  ['arrival', 'full', 'full', false, 7, 5, 11, 'misses both the pod air deadline and the link window'],
]) {
  test(`docking with ${scheduling} scheduling ${outcome}`, async () => {
    const { testRescue } = await simulation;
    const { analyzeArchitecture } = await studio;
    const plan = { scheduling, voice, charts };
    const result = testRescue(plan, isolatedReplicas);
    assertOutcome(result, expected);
    assert.match(result.trace.join(' '), /rail B/i);
    const design = await reopenDesign(3, plan, isolatedReplicas);
    const [burst] = analyzeArchitecture(design).simulated.workloads;
    const finish = Object.fromEntries(burst.observations.map(job => [job.id, job.latency.meanMs]));
    assert.deepEqual(finish, { air: 2, guests: podAir, signal, archive });
    assert.equal(burst.assertions.every(job => job.passed === 1), expected);
  });
}

for (const [voice, charts, discovery, evidence] of [
  ['short', 'short', 'uses spare time for a repeat scan', /scan again|second scan|repeat.*scan/i],
  ['full', 'short', 'lets the captain hear rain on Sophia’s pod', /Sophia.*rain/i],
  ['short', 'full', 'identifies another candidate in the star charts', /charts.*second (world|planet|candidate)/i],
]) {
  test(`the crew confirms liquid water and ${discovery}`, async () => {
    const { ending } = await import('../../js/voidbound/voyage.mjs');
    const { dialogue } = ending({ scheduling: 'deadline', voice, charts }, 0);
    assert.match(dialogue, /\b(24|twenty-four)\b.*aboard/i, 'Both teams rejoin the original crew');
    assert.match(dialogue, /both samples/i);
    assert.match(dialogue, /liquid water/i);
    assert.match(dialogue, evidence);
  });
}

function strings(value, seen = new Set()) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  return Object.values(value).flatMap(item => strings(item, seen));
}

test('nothing the crew says or the log shows names the old cast or ship', async () => {
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const endings = [0, 3].flatMap(recovered => ['short', 'full'].flatMap(voice => ['short', 'full'].map(charts =>
    voyage.ending({ scheduling: 'deadline', voice, charts }, recovered))));
  const scenarios = voyage.missions.map((_, index) => crewScenario(index));
  const text = strings([narrative, voyage, endings, scenarios]);
  assert.ok(text.length > 300, 'Collect the crew’s dialogue');
  // Internal keys such as the speaker id hana may stay. Player-facing text may not.
  const old = /\bHana\b|\bKim\b|Busan|Wanderer|[Ss]ister|[Pp]lanetary scientist/;
  assert.deepEqual(text.filter(item => old.test(item)), []);
  // The planet-building reveal belongs to a later part of the game.
  const later = /planet under construction|power plant|finished world|building a planet|builders/i;
  assert.deepEqual(text.filter(item => later.test(item)), []);
});

test('Sophia speaks in a voice of her own, never the player’s', async () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const { studentVoices } = await import('../../js/voidbound/interviewer.mjs');
  const cast = JSON.parse(execFileSync('node', [path.join(__dirname, '../voidbound-cast.mjs')]));
  const sophia = [...cast.flatMap(line => line.cues ?? []).filter(cue => cue.person === 'hana').map(cue => cue.voice),
    ...cast.filter(line => /^record-(air|radio)$/.test(line.id)).map(line => line.voice)];
  assert.ok(sophia.length > 10);
  const voices = new Set(sophia);
  assert.equal(voices.size, 1, 'One voice for every line she speaks');
  const [voice] = voices;
  const others = Object.values(studentVoices).concat(cast.flatMap(line => line.cues ?? [])
    .filter(cue => cue.person !== 'hana').map(cue => cue.voice));
  assert.ok(!others.includes(voice), voice + ' is shared with another speaker');
});

test('the ship is the Stargazer everywhere the player reads or hears its name', async () => {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const text = strings([narrative, voyage, voyage.missions.map((_, index) => crewScenario(index))]);
  const sources = ['js/voidbound/game.mjs', 'js/voidbound/prologue.mjs', 'js/voidbound/studio.mjs',
    'js/voidbound/studio-model.mjs', 'games/stargazer/index.html', 'games/stargazer/interview/index.html']
    .map(file => readFileSync(path.join(__dirname, '../..', file), 'utf8'));
  assert.deepEqual([...text, ...sources].filter(item => /First Light/.test(item)), []);
  assert.ok(text.some(item => /Stargazer/.test(item)), 'The crew and captions name the Stargazer');
});

test('the pilot is Malik Wright everywhere the player reads or hears his name', async () => {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const text = strings([narrative, voyage, voyage.missions.map((_, index) => crewScenario(index))]);
  // Lyra's coaching is composed in code, so read its strings from the source.
  const coaching = readFileSync(path.join(__dirname, '../../js/voidbound/library-coaching.mjs'), 'utf8')
    .match(/'(?:[^'\\]|\\.)*'/g);
  // Earlier names of the pilot.
  assert.deepEqual([...text, ...coaching].filter(item => /\bIris\b|\bIdris\b|\bBell\b/.test(item)), []);
  assert.equal(narrative.speakers.pilot, 'Malik Wright · Pilot');
  assert.ok(text.some(item => /\bMalik\b/.test(item)), 'Others call him by name');
});

async function evaluateEdited(index, design, airDesign) {
  const { evaluateMission } = await simulation;
  const { analyzeArchitecture } = await studio;
  return evaluateMission(index, design, analyzeArchitecture(design), airDesign);
}

function editedService(design, id) {
  const { type } = design.instances.find(item => item.id === id);
  return design.types.find(item => item.id === type);
}

test('moving a replica in Studio restores service without reselecting a tactic', async () => {
  const design = await reopenDesign(0, { replication: 'replicated', placement: 'together' });
  design.instances.find(item => item.id === 'backup').host = 'RailB';
  const deployed = await evaluateEdited(0, design);
  assertOutcome(deployed, true);
  assert.deepEqual(deployed.plan, isolatedReplicas);
  assert.match(deployed.trace.join(' '), /backup on rail B/);
  for (const link of design.connections.filter(item => item.from === 'monitor.check')) link.mode = 'queue';
  const active = await evaluateEdited(0, design);
  assertOutcome(active, true);
  assert.equal(active.plan.replication, 'active');
  assert.match(active.trace.join(' '), /2 readings/);
});

test('the crew finds the second controller created by Studio’s Replicate and distribute tactic', async () => {
  const { planTactic } = await studio;
  const design = await reopenDesign(0, { replication: 'single', placement: 'together' });
  const { after } = planTactic(design, {
    id: 'replicate-and-distribute', instanceId: 'primary', ingressConnectionId: 'primaryProbe',
    replicas: [{ id: 'peer', host: 'RailB' }],
  });
  const result = await evaluateEdited(0, after);
  assertOutcome(result, true);
  assert.deepEqual(result.plan, isolatedReplicas);
  assert.match(result.trace.join(' '), /peer on rail B/);
});

test('a replica outside the two power rails cannot pass the outage check', async () => {
  const design = await reopenDesign(0, isolatedReplicas);
  design.instances.find(item => item.id === 'backup').host = 'Reserve';
  const result = await evaluateEdited(0, design);
  assertOutcome(result, false);
  assert.match(result.feedback, /reserve/i);
});

test('docking checks the actual surviving air controller and the edited scope of the transmissions', async () => {
  const air = await reopenDesign(0, isolatedReplicas);
  air.instances.find(item => item.id === 'primary').host = 'RailB';
  air.instances.find(item => item.id === 'backup').host = 'RailA';
  const design = await reopenDesign(3, { scheduling: 'deadline', voice: 'full', charts: 'full' }, isolatedReplicas);
  editedService(design, 'archive').handlers[0].outcomes[0].durationMs = 2;
  const result = await evaluateEdited(3, design, air);
  assertOutcome(result, true);
  assert.deepEqual(result.plan, { scheduling: 'deadline', voice: 'full', charts: 'short' });
  assert.match(result.trace.join(' '), /backup on rail A/);
  air.instances.find(item => item.id === 'backup').host = 'RailB';
  assertOutcome(await evaluateEdited(3, design, air), false);
});

test('releasing the urgent requests before a blocking archive call is a valid alternative', async () => {
  const design = await reopenDesign(1, { communication: 'blocking', scheduling: 'arrival' });
  editedService(design, 'scheduler').handlers[0].outcomes[0].emit = ['air', 'beacon', 'archive'];
  const result = await evaluateEdited(1, design);
  assertOutcome(result, true);
  assert.deepEqual(result.plan, { communication: 'blocking', scheduling: 'deadline' });
  assert.match(result.trace.join(' '), /Crew air finished at tick 2/);
  assert.match(result.trace.join(' '), /Archive finished at tick 9/);
});

test('a delayed request can break a previously working scheduler', async () => {
  const design = await reopenDesign(1, { communication: 'async', scheduling: 'deadline' });
  design.connections.find(item => item.to === 'air.start').delayMs = 4;
  const result = await evaluateEdited(1, design);
  assertOutcome(result, false);
  assert.match(result.trace.join(' '), /Crew air .*due by 3. Late/);
});

test('dropping intermediate checks and relaxing deadlines cannot hide late air service', async () => {
  const design = await reopenDesign(1, { communication: 'async', scheduling: 'arrival' });
  const [burst] = design.workloads;
  burst.observations = [{ id: 'air', output: 'archive.done', deadlineMs: 20 }];
  burst.assertions = [{ output: 'archive.done', count: 1, withinMs: 20 }];
  design.experiment.horizonMs = 50;
  const before = structuredClone(design);
  const result = await evaluateEdited(1, design);
  assertOutcome(result, false);
  assert.match(result.trace.join(' '), /Crew air finished at tick 9, due by 3/);
  assert.deepEqual(design, before, 'Crew checks leave the student’s experiment intact');
});

test('a second processor slot cannot expand the crew’s docking budget', async () => {
  const design = await reopenDesign(3, { scheduling: 'deadline', voice: 'full', charts: 'full' }, isolatedReplicas);
  design.hosts[0].slots = 2;
  const result = await evaluateEdited(3, design, await reopenDesign(0, isolatedReplicas));
  assertOutcome(result, false);
  assert.match(result.feedback, /one processor/i);
});

test('a job cannot be shortened below its fixed service cost', async () => {
  const design = await reopenDesign(1, { communication: 'async', scheduling: 'deadline' });
  editedService(design, 'air').handlers[0].outcomes[0].durationMs = 0;
  const result = await evaluateEdited(1, design);
  assertOutcome(result, false);
  assert.match(result.feedback, /2 ticks/);
});

const idempotentReceiver = { location: 'receiver', key: 'number', history: 'all' };

test('editing the receiver’s state transitions can make a formerly safe retry launch a third pod', async () => {
  const design = await reopenDesign(2, idempotentReceiver);
  const retry = editedService(design, 'filter').handlers.find(row => row.state === 'SeenBoth' && row.requestClass === 'Order41');
  retry.outcomes[0].emit = ['forward'];
  const result = await evaluateEdited(2, design);
  assertOutcome(result, false);
  assert.match(result.trace.join(' '), /41 launched pod 3/);
});

test('the crew still sends the retry even when the student deletes it from the experiment', async () => {
  const design = await reopenDesign(2, { ...idempotentReceiver, history: 'last' });
  design.workloads.pop();
  const result = await evaluateEdited(2, design);
  assertOutcome(result, false);
  assert.match(result.trace.join(' '), /41 launched pod 3/);
});

test('a retry still in the queue is no evidence of duplicate detection', async () => {
  const design = await reopenDesign(2, { ...idempotentReceiver, history: 'last' });
  for (const row of editedService(design, 'filter').handlers) row.outcomes[0].durationMs = 7;
  const result = await evaluateEdited(2, design);
  assertOutcome(result, false);
  assert.match(result.feedback, /process all three/i);
});

test('a retry forwarded too late to launch during the experiment is still a live command', async () => {
  const design = await reopenDesign(2, { ...idempotentReceiver, history: 'last' });
  design.connections.find(link => link.to === 'bay.fire').delayMs = 16;
  const result = await evaluateEdited(2, design);
  assertOutcome(result, false);
  assert.match(result.feedback, /forwarded the retry/i);
});

test('the crew gives a repair instruction for a structurally different Studio project', async () => {
  const design = await reopenDesign(2, idempotentReceiver);
  const result = await evaluateEdited(1, design);
  assertOutcome(result, false);
  assert.match(result.feedback, /ShipProcessor/);
});

const deadlineQueue = { communication: 'async', scheduling: 'deadline' };
const chartDocking = { scheduling: 'deadline', voice: 'short', charts: 'full' };

async function reviewPatch(index, design, air) {
  const { proposePatch } = await patches;
  const submitted = structuredClone(design);
  const deployed = structuredClone(air);
  const baseline = await evaluateEdited(index, design, air);
  assertOutcome(baseline, true);

  const patch = proposePatch(index, design, air);
  const probes = patch.tests.map(probe => ({ ...probe, before: probe.run() }));
  const failures = probes.filter(probe => !probe.before.passed);
  assert.equal(failures.length, 1, 'One check must expose the regression');
  assert.ok(probes.some(probe => probe.before.passed), 'An ordinary check misses it');
  assertOutcome(await evaluateEdited(index, patch.draft, air), false);

  const repair = patch.repair();
  assertOutcome(repair, true);
  assert.deepEqual(repair.plan, baseline.plan);
  assert.deepEqual(repair.trace, baseline.trace, 'Retest the submitted design with the full crew workload');
  for (const probe of probes) {
    assert.equal(probe.verify().passed, true, probe.question);
    assert.match(probe.before.observation, /\S/);
  }
  assert.deepEqual(design, submitted, 'Review leaves the signed design intact');
  assert.deepEqual(air, deployed, 'A docking patch cannot alter the deployed air service');
  assert.deepEqual(patch.approved, submitted, 'The correction returns to the approved architecture');
  return { patch, regression: failures[0] };
}

for (const [index, title, plan, question, before, after, correction] of [
  [0, 'shared supply', isolatedReplicas, /rail A/i, /no reachable/i, /answered/i, /^\+.*backup.*RailB/m],
  [1, 'archive priority', deadlineQueue, /crew air/i, /tick 6\b/, /tick 2\b/, /beacon\.send[\s\S]+^\+.*archive\.send/m],
  [2, 'forgotten retry', idempotentReceiver, /41.*42.*41/, /^\D*1, 1, 1/, /^\D*1, 1, 0/, /^\+.*SeenBoth/m],
  [3, 'guidance priority', chartDocking, /pod air/i, /tick 5\b/, /tick 4\b/, /guests\.send[\s\S]+^\+.*signal\.send/m],
]) {
  test(`Kite’s ${title} regression has a distinguishing test and a visible Python correction`, async () => {
    const { pythonDiff } = await patches;
    const air = index === 3 ? await reopenDesign(0, isolatedReplicas) : undefined;
    const design = await reopenDesign(index, plan, isolatedReplicas);
    const { patch, regression } = await reviewPatch(index, design, air);
    assert.match(regression.question, question);
    assert.match(regression.before.observation, before);
    assert.match(regression.verify().observation, after);
    const diff = await pythonDiff(patch.draft, patch.approved);
    assert.match(diff, /^--- a\/.+\.py\n\+\+\+ b\/.+\.py\n@@/m);
    assert.match(diff, correction);
  });
}

test('Kite preserves a custom deployment, crew evidence, decision and layout through a repair', async () => {
  const { pythonDiff } = await patches;
  const design = await reopenDesign(0, { replication: 'active', placement: 'isolated' });
  design.instances.find(item => item.id === 'primary').host = 'RailB';
  design.instances.find(item => item.id === 'backup').host = 'RailA';
  design.diagramLayout = { topology: { 'instance:primary': { x: 180, y: 80 } } };
  design.experiment.horizonMs = 40;
  design.review.requirements = [{ id: 'survival', title: 'Cabin air', markdown: 'Rail A tripped during the jump.' }];
  design.review.decisions = [{
    id: 'backup', driver: 'air', choice: 'Two active copies', evidence: 'Two replies',
    alternatives: 'Standby on rail B', consequences: 'Higher power use', owner: 'Mara',
  }];
  const { patch } = await reviewPatch(0, design);
  const proposal = await pythonDiff(patch.approved, patch.draft);
  assert.match(proposal, /^-.*primary.*RailB/m);
  assert.match(proposal, /^\+.*primary.*RailA/m);
  assert.equal(await pythonDiff(patch.approved, design), '', 'No Python changes remain after repair');
});

test('a queued archive with a transit delay still gives the reviewer a failing test', async () => {
  const design = await reopenDesign(1, deadlineQueue);
  design.connections.find(link => link.to === 'archive.start').delayMs = 1;
  await reviewPatch(1, design);
});

test('a custom initial state on the approved launch filter survives the review', async () => {
  const design = await reopenDesign(2, idempotentReceiver);
  const filter = editedService(design, 'filter');
  const original = filter.initialState;
  filter.states = filter.states.map(state => state === original ? 'Fresh' : state);
  filter.initialState = 'Fresh';
  for (const handler of filter.handlers) if (handler.state === original) handler.state = 'Fresh';
  await reviewPatch(2, design);
});

test('a delayed third launch cannot make both review checks pass', async () => {
  const design = await reopenDesign(2, idempotentReceiver);
  design.connections.find(link => link.to === 'bay.fire').delayMs = 16;
  await reviewPatch(2, design);
});

test('a fast custom receiver still exposes a third launch in the retry demonstration', async () => {
  const design = await reopenDesign(2, idempotentReceiver);
  for (const row of editedService(design, 'filter').handlers) row.outcomes[0].durationMs = 0;
  design.connections.find(link => link.to === 'bay.fire').delayMs = 17;
  const { regression } = await reviewPatch(2, design);
  assert.match(regression.before.observation, /^\D*1, 1, 1/);
});

test('a docking plan that serves pod air first can still expose Kite’s shortcut', async () => {
  const design = await reopenDesign(3, chartDocking, isolatedReplicas);
  editedService(design, 'scheduler').handlers[0].outcomes[0].emit = ['guests', 'air', 'signal', 'archive'];
  await reviewPatch(3, design, await reopenDesign(0, isolatedReplicas));
});

test('link delays that preserve both air deadlines cannot block completion of the review', async () => {
  const design = await reopenDesign(3, chartDocking, isolatedReplicas);
  design.connections.find(link => link.to === 'signal.start').delayMs = 1;
  design.connections.find(link => link.to === 'archive.start').delayMs = 2;
  await reviewPatch(3, design, await reopenDesign(0, isolatedReplicas));
});

test('the player can animate every recorded crew reply with its own performance', async () => {
  const { readFile } = require('node:fs/promises');
  const path = require('node:path');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const { preloadPerformances, facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  await preloadPerformances(tracks, async file => JSON.parse(await readFile(
    path.join(__dirname, '../../assets/voidbound/metahuman', file), 'utf8')));
  assert.deepEqual([...tracks.keys()].sort(), Object.keys(performances).sort());
  for (const [name, track] of tracks) {
    const frames = track.channels.jawOpen.map((_, i) => facialControls(track, i / track.fps));
    assert.ok(frames.every(pose => Object.values(pose).every(Number.isFinite)), name + ' has an invalid pose');
    assert.ok(frames.some(pose => pose.jaw > 0), name + ' never opens the mouth');
    assert.ok(frames.some(pose => pose.arch || pose.tilt || pose.brow), name + ' has a frozen brow');
  }
});

// Three boundary samples isolate the interpolation and lip-seal cases.
function curveFixture(clip) {
  return {
    version: 1, clip, fps: 30, duration: 2 / 30,
    channels: { jawOpen: [0, 1, 1], mouthClose: [0, 0, 1], eyeBlink: [0, .5, 1] },
  };
}

test('facial controls interpolate at audio time and close the lips over a lowered jaw', async () => {
  const { facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const track = curveFixture('outage');
  const middle = facialControls(track, 1 / 60);
  assert.equal(middle.jaw, .5);
  assert.equal(middle.blink, .25);
  assert.equal(facialControls(track, 1 / 30).jaw, 1);
  const sealed = facialControls(track, 2 / 30);
  assert.equal(sealed.jaw, 0);
  assert.equal(sealed.mandible, 1, 'The chin stays down even as the lips meet');
  assert.equal(facialControls(track, 1).blink, 1, 'Hold the last key across audio padding');
});

test('facial motion between recorded keys never overshoots or breaks a lip closure', async () => {
  const { facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const keys = [0, .63, .65, .08, 0, 0, .52, .46, .46, .05];
  const track = { fps: 30, duration: (keys.length-1)/30, channels: { jawOpen: keys } };
  for (let i=0; i<keys.length-1; i++) {
    const a = keys[i], b = keys[i+1];
    for (let k=1; k<8; k++) {
      const pose = facialControls(track, (i+k/8)/track.fps);
      assert.ok(pose.jaw >= Math.min(a,b) && pose.jaw <= Math.max(a,b), 'Overshoot at key ' + i);
    }
  }
});

test('only complete, matching, animated crew tracks become available after an optional download', async () => {
  const { preloadPerformances } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  const files = {
    'index.json': { clips: ['outage', 'voice', 'orders', 'deck', 'budget', 'intent', 'sizes'] },
    'outage.json': curveFixture('outage'),
    'voice.json': curveFixture('orders'),
    'orders.json': curveFixture('orders'),
    'deck.json': curveFixture('deck'),
    'budget.json': curveFixture('budget'),
    'intent.json': curveFixture('intent'),
  };
  files['orders.json'].channels.eyeBlink.pop();
  files['deck.json'].channels.jawOpen.fill(.5);
  files['budget.json'].channels.jawOpen[1] = 1.01;
  files['intent.json'].version = 2;
  await preloadPerformances(tracks, async file => {
    if (!files[file]) throw new Error('offline');
    return files[file];
  });
  assert.deepEqual([...tracks.keys()], ['outage']);
});

test('Minho listens differently to a personal question and a deadline without mouthing either question', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  function listen(reply, voice) {
    const audio = { currentSrc: '/speech/ask-' + voice + '-' + reply + '.mp3',
      duration: 2, paused: false, ended: false };
    const stage = { dataset: { speaking: 'student', person: 'captain', reply },
      querySelector: selector => selector === '[data-stage-audio]' ? audio : null };
    const sample = createPerformance(stage, null);
    const frames = [];
    for (let i=0; i<=90; i++) {
      audio.currentTime = i/60;
      frames.push(sample(i*1000/60));
    }
    return frames;
  }
  for (const voice of ['male','female']) {
    const personal = listen('voice', voice);
    const deadline = listen('deadline', voice);
    assert.ok([...personal,...deadline].every(frame => frame.jaw === 0 && frame.tongue === 0));
    assert.ok(personal.at(-1).gazeY > deadline.at(-1).gazeY, 'Minho lowers his gaze at the mention of a voice channel');
  }
});

test('a late track waits for replay and the selected performance stays frozen on pause', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const tracks = new Map();
  const play = createPerformance(null, null, tracks);
  const audio = {
    currentSrc: '/speech/outage.mp3?mix=4', paused: false, ended: false,
    currentTime: 0, duration: 2 / 30, hasAttribute: key => key === 'src',
  };
  play(0, 'engineer', audio);
  tracks.set('outage', curveFixture('outage'));
  audio.currentTime = 1 / 30;
  const local = createPerformance(null, null, new Map())(33, 'engineer', audio);
  assert.equal(play(33, 'engineer', audio).jaw, local.jaw, 'Keep the original phoneme timing');
  audio.ended = true;
  play(67, 'engineer', audio);
  audio.ended = false;
  const replay = play(100, 'engineer', audio);
  assert.equal(replay.jaw, 1);
  assert.equal(replay.round, local.round, 'Use local rounding when the take omits that curve');
  audio.paused = true;
  assert.deepEqual(play(1800, 'engineer', audio), replay);
  audio.paused = false;
  audio.currentTime = 2 / 30;
  assert.equal(play(1833, 'engineer', audio).jaw, 0, 'Resume on the audio clock');
});

test('a track for an older cut leaves the current recording’s phoneme gestures intact', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const play = createPerformance(null, null, new Map([['outage', curveFixture('outage')]]));
  const local = createPerformance(null, null, new Map());
  const audio = { currentSrc: '/speech/outage.mp3', duration: 9.312 };
  for (const t of [.15, .5, 1.5]) {
    audio.currentTime = t;
    const actual = play(t * 1000, 'engineer', audio);
    const expected = local(t * 1000, 'engineer', audio);
    for (const key of ['jaw', 'wide', 'round', 'dental', 'tongue', 'blink']) {
      assert.equal(actual[key], expected[key], key + ' at ' + t + 's');
    }
  }
});

async function engineeringReply(clip) {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const track = require('../../assets/voidbound/metahuman/' + clip + '.json');
  const sample = createPerformance(null, null, new Map([[clip, track]]));
  const audio = { currentSrc:'/speech/' + clip + '.mp3', duration:track.duration };
  return {
    duration:track.duration,
    at(seconds) {
      audio.currentTime = Math.min(seconds, track.duration);
      audio.ended = seconds >= track.duration;
      return sample(seconds*1000, 'engineer', audio);
    },
  };
}

test('Mara closes her lips on P, B and M without snapping her chin shut', async () => {
  // The consonants in “repair”, “number” and “primary” in the shipped recordings.
  for (const [clip, consonant, vowel] of [['cut', 3.30, 3.50], ['retry', 8.58, 8.71], ['drill', .97, 1.07]]) {
    const reply = await engineeringReply(clip);
    const contact = reply.at(consonant);
    assert.ok(contact.jaw < .04, clip + ' needs a lip seal');
    assert.ok(contact.mandible > .10, clip + ' should preserve jaw travel under the seal');
    assert.ok(reply.at(vowel).jaw > .10, clip + ' should reopen on the next vowel');
  }
});

test('Mara finds the failed rail with her eyes before turning her head to it', async () => {
  for (const fps of [30, 60]) {
    const reply = await engineeringReply('outage');
    const frames = Array.from({ length: 3*fps }, (_, i) => reply.at(i/fps));
    const at = time => frames[Math.round(time*fps)];
    const before = at(1.3), rail = at(1.65), tripped = at(2.4);
    assert.ok(rail.gazeX < before.gazeX-.3 && rail.gazeY > before.gazeY+.3, 'Look down and left on “rail A”');
    assert.ok(Math.abs(rail.turn-before.turn) < .05, 'The chin should still be facing the listener');
    assert.ok(tripped.turn < rail.turn-.09, 'The head follows the eyes');
    assert.ok(Math.abs(tripped.gazeY-rail.gazeY) < .07, 'Hold the indicator in view');
  }
});

test('a long explanation leaves the eyes open for the deadline and a blink for the pause', async () => {
  const reply = await engineeringReply('collar');
  const frames = Array.from({length: 6*60}, (_, i) => reply.at(i/60));
  const word = frames.slice(5*60, Math.round(5.4*60));
  const pause = frames.slice(5.5*60, Math.round(5.89*60));
  assert.ok(word.every(frame => frame.blink < .1), 'Keep eye contact through “four”');
  assert.ok(pause.some(frame => frame.blink > .9 && frame.jaw < .05), 'Blink during the break');
  assert.ok(frames.at(-1).blink < .05, 'Look up before the next phrase');
});

test('Mara rests her mouth between “tick four” and “one feeds our cabins”', async () => {
  const reply = await engineeringReply('collar');
  assert.ok(reply.at(5.21).round > .25, 'The lips round on “four”');
  for (const time of [5.63, 5.66, 5.68]) {
    const face = reply.at(time);
    for (const key of ['jaw', 'mandible', 'round', 'wide', 'tongue', 'dental']) {
      assert.ok(face[key] < .09, key + ' should relax in the recorded pause');
    }
  }
  assert.ok(reply.at(5.90).jaw > .20, '“One” should be fully articulated');
});

test('the warning about a failed power supply lingers briefly after Mara finishes speaking', async () => {
  const reply = await engineeringReply('drill');
  // Play through the last second, then give the listener time to respond.
  const frames = Array.from({ length:106 }, (_, i) => reply.at(reply.duration-1+i/30));
  const warning = frames[29], held = frames[54], idle = frames.at(-1);
  assert.ok(warning.brow < -.2, 'The warning should knit her brows');
  assert.ok(held.jaw < .03 && Math.abs(held.brow-warning.brow) < .08, 'Hold the reaction with the mouth at rest');
  assert.ok(idle.brow > held.brow+.14, 'Release the warning into the listening pose');
});

const openingBundle = require('../../assets/voidbound/opening-performances.json');

async function openingScene(id) {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  return { shot: prologue.find(item => item.id === id), ...openingAudio[id] };
}

// Seconds on the scene's voice clock at which a recorded word or phone begins.
async function spoken(id, line, word) {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { starts } = await openingScene(id);
  return starts[line] + openingPerformances[id + '-' + line][1][word] / 100;
}

async function phones(id, line, sound) {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { starts } = await openingScene(id);
  return openingPerformances[id + '-' + line][0].split(' ')
    .filter(key => key.replace(/^\d+/, '') === sound)
    .map(key => starts[line] + parseInt(key, 10) / 100);
}

// Consecutive dims a single beat apart belong to one group.
async function countedGroups(id) {
  const { dims, beat } = await import('../../js/voidbound/count.mjs');
  const groups = [];
  let previous;
  for (const time of dims((await openingScene(id)).shot)) {
    if (previous === undefined || time - previous > beat + 1e-6) groups.push([]);
    groups.at(-1).push(time);
    previous = time;
  }
  return groups;
}

test('the star dims in groups of two, three and five as the narrator names them', async () => {
  const { beat, dimLength } = await import('../../js/voidbound/count.mjs');
  const { shot, duration } = await openingScene('lost');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const groups = await countedGroups('lost');
  assert.deepEqual(groups.slice(0, 3).map(group => group.length), [2, 3, 5]);
  assert.deepEqual(groups.map(group => group.length), shot.count.slice(0, groups.length),
    'Later groups continue the primes');
  for (const [i, [line, word]] of [[3, 'twice'], [4, 'three'], [4, 'five']].entries()) {
    const delay = groups[i][0] - await spoken('lost', line, word);
    assert.ok(delay >= 0 && delay <= .5, `The group of ${shot.count[i]} starts ${delay.toFixed(2)} s after “${word}”`);
  }
  for (const group of groups) {
    for (let i = 1; i < group.length; i++) assert.ok(Math.abs(group[i] - group[i - 1] - beat) < 1e-9);
  }
  const end = duration + timing('lost').tail / 1000;
  assert.ok(groups.flat().every(time => time + dimLength <= end), 'The scene’s end cuts off the count');
});

test('Sophia counts each group only after the bridge light has finished it', async () => {
  const { dimLength } = await import('../../js/voidbound/count.mjs');
  const { shot, starts } = await openingScene('arrival-dark');
  const groups = await countedGroups('arrival-dark');
  // The ship arrives mid-count. Sophia knows the next prime.
  assert.deepEqual(groups.map(group => group.length), [7, 11]);
  for (const [i, word] of ['seven', 'eleven'].entries()) {
    const line = shot.lines.findIndex(part => part.words.toLowerCase().startsWith(word));
    const first = i === 0 ? line - 1 : line;
    assert.ok(groups[i][0] >= starts[first] - shot.lines[first].pause, 'The previous report has finished');
    if (i === 0) {
      assert.equal(shot.lines[first].words, 'Could that be the Prime Star?');
      assert.ok(groups[i][0] < starts[first], 'She notices the light before asking');
      assert.ok(starts[line] - shot.lines[line].pause < groups[i].at(-1), 'She finishes before the seventh dip');
    }
    assert.ok(groups[i].at(-1) + dimLength < await spoken('arrival-dark', line, word),
      `The last dim ends before she says “${word}”`);
  }
});

test('the count is slower than three dims a second and uses no round beat', async () => {
  const { beat, dimLength, dims } = await import('../../js/voidbound/count.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  assert.ok(1 / beat < 3);
  assert.ok(dimLength < beat, 'Full light returns between two dims');
  for (const round of [1, .5]) assert.notEqual(beat, round);
  for (const shot of prologue) {
    const times = dims(shot);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= beat - 1e-9, shot.id);
  }
});

// Primes in order, as the star counts them, until it starts again after 8191.
function primes(limit) {
  const list = [];
  for (let n = 2; n <= limit; n++) if (list.every(p => n % p)) list.push(n);
  return list;
}

// Group sizes of the shutter between two times. Within a group the dims
// are one unit apart; a longer pause starts the next group.
function shutterGroups(shutter, from, to, unit) {
  const step = unit / 8;
  const groups = [];
  let dimmed = false, last = -Infinity;
  for (let t = from; t < to; t += step) {
    const now = shutter(t) > .05;
    if (now && !dimmed) {
      if (t - last > 1.5 * unit) groups.push(0);
      groups[groups.length - 1]++;
      last = t;
    }
    dimmed = now;
  }
  return groups;
}

test('during play the bridge carries on counting from the prime after the arrival, and starts again at two after the last prime Sophia names', async () => {
  const { orbitShutter } = await import('../../js/voidbound/scene-sun.mjs');
  const { beat, lastPrime } = await import('../../js/voidbound/count.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const arrival = prologue.find(shot => shot.scene === 'bridge' && shot.count).count;
  // The narrator tells the viewer where the count turns back.
  assert.ok(prologue[0].lines.some(line => line.words.includes('until ' + lastPrime)));
  const list = primes(lastPrime);
  const next = list.slice(list.indexOf(arrival.at(-1)) + 1, list.indexOf(arrival.at(-1)) + 4);
  const unit = 3 * beat;
  const opening = shutterGroups(orbitShutter, 0, unit * (next.reduce((a, b) => a + b + 2, 0) + 1), unit);
  assert.deepEqual(opening.slice(0, 3), next, 'Play continues after the arrival’s last group');
  // The signal restarts at two once the count passes its last prime.
  const units = list.reduce((sum, p) => sum + p + 2, 0);
  const shown = list.slice(0, list.indexOf(arrival.at(-1)) + 1).reduce((sum, p) => sum + p + 2, 0) - 2;
  const wrap = (units - shown) * unit;
  const after = shutterGroups(orbitShutter, wrap - unit * 1.5, wrap + unit * 8.5, unit);
  assert.deepEqual(after, [2, 3], 'After the last prime the count starts again at two');
});

test('the count resumes exactly after a seek and never runs outside its two scenes', async () => {
  const { dims, dimming, dimLength } = await import('../../js/voidbound/count.mjs');
  const { prologue, passages } = await import('../../js/voidbound/narrative.mjs');
  for (const id of ['lost', 'arrival-dark']) {
    const { shot } = await openingScene(id);
    const groups = await countedGroups(id);
    const times = Array.from({ length: 400 }, (_, i) => i * .07);
    const forward = times.map(time => dimming(shot, time));
    const seeking = [...times].reverse().map(time => dimming(shot, time)).reverse();
    assert.deepEqual(seeking, forward, 'The light depends only on the voice time');
    for (const start of dims(shot)) {
      assert.ok(dimming(shot, start + dimLength / 2) > .9, id + ' dims at ' + start);
      assert.equal(dimming(shot, start), 0);
    }
    for (let i = 1; i < groups.length; i++) {
      assert.equal(dimming(shot, (groups[i - 1].at(-1) + dimLength + groups[i][0]) / 2), 0, 'Full light between groups');
    }
    assert.equal(dimming(shot, groups[0][0] - .5), 0);
    assert.equal(dimming(shot, groups.at(-1).at(-1) + dimLength + .01), 0);
  }
  const uncounted = [...prologue.filter(shot => !shot.count), ...Object.values(passages), undefined];
  assert.ok(uncounted.length > 2);
  for (const shot of uncounted) {
    assert.deepEqual(dims(shot), []);
    for (let time = -1; time < 30; time += .05) assert.equal(dimming(shot, time), 0, shot?.id);
  }
});

test('every counted group has a sound caption for viewers who cannot hear the pulses', async () => {
  const { countCaptions } = await import('../../js/voidbound/foley.mjs');
  const { dimLength } = await import('../../js/voidbound/count.mjs');
  for (const [id, subject] of [['lost', /^Star dims/], ['arrival-dark', /^Light dims/]]) {
    const groups = await countedGroups(id);
    const captions = countCaptions[id];
    assert.equal(captions.length, groups.length, id);
    const { starts } = await openingScene(id);
    for (const [i, [start, end, label]] of captions.entries()) {
      assert.equal(start, groups[i][0]);
      // It lasts through the group, or until a spoken line takes over the caption.
      const speech = starts.find(at => at > start) ?? Infinity;
      assert.ok(end >= Math.min(groups[i].at(-1) + dimLength, speech), 'The caption lasts through the group');
      assert.ok(end <= speech, 'The caption never covers the next spoken line');
      assert.match(label, subject);
      const times = [, 'once', 'twice', 'three times', , 'five times', , 'seven times', , , , 'eleven times'][groups[i].length];
      assert.match(label, new RegExp(' ' + times + '$'));
    }
  }
});

test('the speaker is on camera for every line except where the picture is the point', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { coverage, openingTracks } = await import('../../js/voidbound/opening-acting.mjs');
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  // The jump's count and the impact, and the roll call that shows each person named.
  const pictures = { crossing: [3, 4], preface: [0, 1, 2] };
  for (const shot of prologue) {
    const cuts = coverage(shot, openingTracks(shot, openingBundle));
    for (const [i, { person }] of shot.lines.entries()) {
      const shown = cuts.some(cut => cut.person === person && cut.indices.includes(i));
      const expected = !!faces[person] && !pictures[shot.id]?.includes(i);
      assert.equal(shown, expected, `${shot.id}-${i} (${person})`);
    }
  }
});

test('the roll call shows the captain, Malik and Mara, silent, each for the sentence about them', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('preface');
  const cuts = coverage(shot);
  const named = cuts.filter(cut => !cut.indices.length);
  assert.deepEqual(named.map(cut => cut.person), ['captain', 'pilot', 'engineer']);
  for (const [cut, [line, word]] of named.map((cut, i) => [cut, [[0, 'captain'], [1, 'malik'], [2, 'mara']][i]])) {
    assert.ok(Math.abs(cut.start - await spoken('preface', line, word)) < .3, cut.person + ' appears as Sophia names them');
    for (let time = cut.start; time < cut.end; time += .1) {
      const face = performanceAt(shot, cut, time);
      assert.ok(face.jaw === 0 && Number.isFinite(face.blink), cut.person + ' listens without speaking');
    }
  }
  for (let i = 1; i < named.length; i++) assert.ok(named[i].start >= named[i - 1].end - .01);
  const back = cuts.find(cut => cut.person === 'hana');
  assert.ok(back.indices.includes(3), 'The film returns to Sophia for “And all of this would not be possible without you”');
});

test('in scene 1 Sophia stands clear of the star and glances up at it during the run of numbers', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('lost');
  const [cut] = coverage(shot);
  assert.equal(cut.person, 'hana');
  // The star shines in the upper left of the frame.
  assert.equal(cut.placement, 'right');
  const listener = performanceAt(shot, cut, await spoken('lost', 0, 'night'));
  const run = performanceAt(shot, cut, await spoken('lost', 4, 'seven'));
  assert.ok(run.gazeY < listener.gazeY - .25, 'She looks up at the star');
  const after = performanceAt(shot, cut, await spoken('lost', 6, 'counts') + .6);
  assert.ok(Math.abs(after.gazeY - listener.gazeY) < .12, 'She returns to the listener');
});

test('a narration caption shows one sentence at a time', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { sentenceCues } = await import('../../js/voidbound/narration-cues.mjs');
  const word = text => text.split(/[\s-]+/)[0].toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, '');
  let split = 0;
  for (const shot of prologue) {
    const { starts } = openingAudio[shot.id];
    for (const [i, line] of shot.lines.entries()) {
      if (!line.narration) continue;
      const sentences = line.words.split(/(?<=[.!?]) /);
      const cues = sentenceCues(shot, i);
      assert.deepEqual(cues.map(cue => cue.words), sentences, shot.id + '-' + i);
      assert.equal(cues[0].start, starts[i]);
      const marks = openingPerformances[shot.id + '-' + i][1];
      for (let j = 1; j < cues.length; j++) {
        split++;
        const first = word(sentences[j]);
        const earlier = sentences.slice(0, j).join(' ').split(/[\s-]+/).map(word);
        const onset = starts[i] + marks[first] / 100;
        if (!earlier.includes(first)) {
          assert.ok(Math.abs(cues[j].start - onset) < .005, `“${sentences[j]}” starts on its first word`);
        } else {
          // The alignment keeps a repeated word's first onset only.
          assert.ok(cues[j].start > onset + .3, `“${sentences[j]}” does not start at an earlier “${first}”`);
        }
        assert.ok(cues[j].start > cues[j - 1].start);
      }
      const next = shot.lines[i + 1];
      const end = next ? starts[i + 1] : openingAudio[shot.id].duration;
      assert.ok(cues.at(-1).start < end);
    }
  }
  assert.ok(split >= 1, 'A narration line of several sentences is split into captions');
});

test('a repeated first word still starts its sentence at the recorded pause', async () => {
  const { sentenceCues } = await import('../../js/voidbound/narration-cues.mjs');
  const shot = { id: 'lost', lines: [{ words: 'Each group is the next prime number. The count climbs.' }] };
  // The alignment keeps only the first “the”, inside the first sentence.
  const marks = { each: 8, group: 34, is: 65, the: 86, next: 95, prime: 137, number: 172, count: 271, climbs: 310 };
  const paused = '0SIL 8IY 172N 220SIL 264DH 268AH 271K 310K 380SIL';
  const recording = phones => ({ starts: [10], performance: [phones, marks] });
  assert.deepEqual(sentenceCues(shot, 0, recording(paused)).map(cue => cue.start), [10, 12.64],
    'The sentence starts after the pause, not at the earlier “the”');
  const unbroken = '0SIL 8IY 172N 264DH 268AH 271K 310K 380SIL';
  assert.deepEqual(sentenceCues(shot, 0, recording(unbroken)).map(cue => cue.start), [10, 12.71],
    'Without a pause the sentence starts at its first new word');
});

// The script file is where the words are edited. Captions use typographic
// apostrophes; the file may use either.
function readScript() {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const text = readFileSync(path.join(__dirname, '../../docs/who-is-counting-opening-script.md'), 'utf8');
  const speakers = { Sophia: 'hana', Captain: 'captain', Mara: 'engineer', Malik: 'pilot', Kite: 'kite' };
  const scenes = [];
  for (const row of text.split('\n')) {
    const heading = row.match(/^## \d+\. (.+)$/);
    if (heading) scenes.push({ title: heading[1], location: '', lines: [] });
    const place = row.match(/^Place: (.+)$/);
    if (place) scenes.at(-1).location = place[1];
    const spoken = scenes.length && row.match(/^(Sophia|Captain|Mara|Malik|Kite)( \(narrating\))?: (.+)$/);
    if (spoken) scenes.at(-1).lines.push({ person: speakers[spoken[1]], narration: !!spoken[2], words: spoken[3] });
  }
  return scenes;
}

test('the game’s opening says exactly what the script file says', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const plain = text => text.replace(/[’‘]/g, "'").replace(/\s*\/\s*/g, ' / ').trim();
  const script = readScript();
  assert.equal(script.length, 10);
  assert.deepEqual(prologue.map(shot => ({
    title: plain(shot.title), location: plain(shot.location),
    lines: shot.lines.map(({ person, narration, words }) => ({ person, narration: !!narration, words: plain(words) })),
  })), script.map(scene => ({
    title: plain(scene.title), location: plain(scene.location),
    lines: scene.lines.map(line => ({ ...line, words: plain(line.words) })),
  })));
});

test('the emergency report keeps the opening within two seconds of its original score timing', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const seconds = prologue.reduce((sum, { id }) => {
    const { lead, tail } = timing(id);
    return sum + lead / 1000 + openingAudio[id].duration + tail / 1000;
  }, 0);
  // Compare the same cue sheet on both sides of the edit. The splice
  // between the private answer and public order is unchanged.
  const original = 224.573;
  assert.ok(Math.abs(seconds - original) <= 2, seconds.toFixed(3) + ' s');
});

test('every on-screen prologue line moves its own mouth, and no stale solve is kept', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { coverage, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const visible = [];
  for (const shot of prologue) {
    const { starts, duration } = openingAudio[shot.id];
    const tracks = openingTracks(shot, openingBundle);
    const cuts = coverage(shot, tracks);
    for (const cut of cuts) {
      for (const i of cut.indices) {
        const id = shot.id + '-' + i;
        visible.push(id);
        assert.equal(cut.person, shot.lines[i].person, id);
        assert.ok(openingPerformances[id], id + ' needs its own phoneme timing');
        const end = i + 1 < starts.length ? starts[i + 1] - shot.lines[i + 1].pause : duration;
        const track = tracks.get(id);
        if (track) {
          // A solve covers exactly the spoken part of its line.
          assert.equal(track.clip, id);
          assert.ok(Math.abs(starts[i] + track.duration - end) < .002, id + ' includes the wrong amount of audio');
        }
        const frames = Array.from({ length: Math.ceil((end - starts[i]) * 30) },
          (_, frame) => performanceAt(shot, cut, starts[i] + frame / 30));
        assert.ok(frames.every(pose => [pose.jaw, pose.mandible, pose.blink, pose.nod, pose.turn].every(Number.isFinite)),
          id + ' has an invalid face pose');
        const gaps = frames.map(pose => pose.jaw);
        assert.ok(Math.max(...gaps) - Math.min(...gaps) > .1, id + ' has no visible speech');
      }
    }
  }
  const stale = Object.keys(openingBundle).filter(id => !visible.includes(id));
  assert.deepEqual(stale, [], 'The bundle holds solves for lines nobody sees');
  for (const id of Object.keys(openingBundle)) {
    const shot = prologue.find(item => id.startsWith(item.id + '-'));
    assert.ok(openingTracks(shot, openingBundle).has(id), id + ' no longer matches its recording');
  }
});

async function closeup(id, line, bundle = openingBundle) {
  const { coverage, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const scene = await openingScene(id);
  const tracks = openingTracks(scene.shot, bundle);
  const cut = coverage(scene.shot, tracks).find(item => item.indices.includes(line));
  return { ...scene, cut, tracks, at: time => performanceAt(scene.shot, cut, time) };
}

test('Sophia stays in one continuous shot from her question through both counts, resting between lines', async () => {
  const { dims, dimLength } = await import('../../js/voidbound/count.mjs');
  const { cut, shot, starts, at } = await closeup('arrival-dark', 3);
  assert.equal(cut.person, 'hana');
  assert.deepEqual(cut.indices, [3, 4, 5]);
  const [vowel] = await phones('arrival-dark', 3, 'AY');
  assert.ok(at(vowel + .05).jaw > .1, 'She articulates “Prime”');
  for (const dim of dims(shot)) {
    const time = dim + dimLength / 2;
    if (time >= starts[3] && time < starts[4] - shot.lines[4].pause) continue;
    const watching = at(time);
    assert.ok(watching.jaw < .03 && watching.mandible < .03, 'She watches the light without speaking');
  }
  for (const line of cut.indices.slice(1)) {
    const before = at(starts[line] - .001), after = at(starts[line] + .001);
    for (const key of ['nod', 'turn', 'jaw', 'mandible', 'blink']) {
      assert.ok(Math.abs(before[key] - after[key]) < .02, key + ' jumps at the start of line ' + line);
    }
  }
});

test('Sophia closes and reopens her lips on the M sounds in “my life” and “primes”', async () => {
  for (const [id, line, word] of [['distress', 1, 'my'], ['shipyard', 0, 'primes']]) {
    const { at } = await closeup(id, line);
    const onset = await spoken(id, line, word);
    const [stop] = (await phones(id, line, 'M')).filter(time => time >= onset);
    // Coarticulation leads the recorded sound slightly.
    const contact = at(stop + .01);
    assert.ok(contact.jaw < .04, `Lips meet for M in “${word}”`);
    assert.ok(contact.mandible > .1, 'The chin should not snap shut');
    assert.ok(at(stop + .13).jaw > .12, 'The following vowel remains audible on the lips');
  }
});

test('Sophia looks up toward the star and comes back to her father as she wonders what is waiting there', async () => {
  const { at } = await closeup('distress', 1);
  const star = at(await spoken('distress', 1, 'star') + .4);
  const father = at(await spoken('distress', 1, 'waiting') + .3);
  assert.ok(star.gazeY < father.gazeY - .25 && star.gazeX > father.gazeX + .4);
  assert.ok(star.blink < .2 && father.blink < .2, 'Her change of focus should be visible');
  assert.ok(star.turn > father.turn + .15, 'The head follows her eyes');
  assert.deepEqual(at(await spoken('distress', 1, 'star') + .4), star, 'The timing holds on replay');
});

test('Sophia rests after “an answer.” and brings her tongue forward only for the TH in “this”', async () => {
  const { at } = await closeup('distress', 1);
  const life = await spoken('distress', 1, 'answer');
  const next = await spoken('distress', 1, 'what');
  const [silence] = (await phones('distress', 1, 'SIL')).filter(time => time > life && time < next);
  // The pause may be short: the lips settle within it and the tongue stays back throughout.
  const pause = Array.from({ length: 11 }, (_, i) => at(silence + (next - silence) * i / 10));
  assert.ok(Math.min(...pause.map(face => face.jaw)) < .05, 'Relax in the recorded pause');
  assert.ok(pause.every(face => face.tongue < .1), 'The tongue stays back in the pause');
  const [th] = await phones('distress', 1, 'DH');
  // Coarticulation leads the recorded sound slightly.
  assert.ok(at(th).tongue > .8, 'The tongue tip reaches between the incisors');
  assert.ok(at(th + .1).tongue < .5, 'Withdraw the tip for the following vowel');
  const [m] = await phones('distress', 1, 'M');
  assert.ok(at(m + .03).tongue < .04, 'The tongue stays behind the seal on M');
});

test('Sophia leaves the beat between “Seven.” and “Wait.” silent', async () => {
  const { at } = await closeup('arrival-dark', 4);
  const seven = await spoken('arrival-dark', 4, 'seven');
  const wait = await spoken('arrival-dark', 4, 'wait');
  const [vowel] = await phones('arrival-dark', 4, 'EH');
  assert.ok(at(vowel + .03).jaw > .12, 'Open on “seven”');
  const [silence] = (await phones('arrival-dark', 4, 'SIL')).filter(time => time > seven && time < wait);
  for (const time of [silence + .15, (silence + wait) / 2, wait - .12]) {
    assert.ok(at(time).jaw < .04, 'Leave the pause after “seven” silent');
  }
  const [open] = await phones('arrival-dark', 4, 'EY');
  assert.ok(at(open + .05).jaw > .2, 'Open on “wait”');
});

test('the captain enters the jump looking at his daughter, without a partial blink from the preceding shot', async () => {
  const { cut, at } = await closeup('crossing', 0);
  assert.equal(cut.person, 'captain');
  for (const offset of [-.05, 0, .05]) {
    assert.ok(at(cut.start + offset).blink < .15, 'Eyes should stay open across the cut');
  }
});

test('Malik listens silently while Sophia names him, and seeking back restores her exact reaction', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('preface');
  const cut = coverage(shot).find(item => item.person === 'pilot' && !item.indices.length);
  const listening = (cut.start + cut.end) / 2;
  const reaction = performanceAt(shot, cut, listening);
  assert.ok(reaction.jaw === 0 && reaction.mandible === 0, 'Malik must not mouth Sophia’s words');
  performanceAt(shot, cut, cut.end - .05);
  performanceAt(shot, cut, cut.start);
  const replay = performanceAt(shot, cut, listening);
  for (const key of ['jaw', 'mandible', 'blink', 'nod', 'turn', 'gazeX', 'gazeY']) {
    assert.equal(replay[key], reaction[key], key + ' depends on playback order');
  }
});

test('Sophia turns from the window to her father on “We are finally here”, eyes before head', async () => {
  const { at } = await closeup('arrival-dark', 5);
  const dad = await spoken('arrival-dark', 5, 'we');
  const window = at(dad - .3);
  const shift = at(dad + .02);
  const facing = at(dad + .9);
  assert.ok(shift.gazeX < window.gazeX - .2, 'Eyes turn to her father first');
  assert.ok(Math.abs(shift.turn - window.turn) < Math.abs(facing.turn - window.turn) / 2, 'The head is still on its way');
  assert.ok(facing.turn < window.turn - .12, 'The head follows');
});

test('a damaged or mismatched prologue line uses phoneme timing without losing the other performance', async () => {
  const original = openingBundle['kite-1'];
  const { channels } = original;
  const local = await closeup('kite', 0, {});
  const solved = await closeup('kite', 0);
  const speech = (scene, i) => [.25, .5, .75, 1].map(offset => scene.at(scene.starts[i] + offset).jaw);
  assert.deepEqual(solved.cut.indices, [0, 1]);
  for (const i of [0, 1]) {
    assert.notDeepEqual(speech(solved, i), speech(local, i), 'Mara uses her solved performance for kite-' + i);
  }
  for (const [fault, track] of [
    ['malformed', { ...original, channels: null }],
    ['truncated', { ...original, channels: { ...channels, eyeBlink: channels.eyeBlink.slice(1) } }],
    ['wrong clip', { ...original, clip: 'kite-0' }],
    ['wrong duration', { ...openingBundle['kite-0'], clip: 'kite-1' }],
  ]) {
    const scene = await closeup('kite', 0, { ...openingBundle, 'kite-1': track });
    assert.deepEqual([...scene.tracks.keys()], ['kite-0'], fault);
    assert.deepEqual(speech(scene, 0), speech(solved, 0), fault + ' should preserve the first take');
    assert.deepEqual(speech(scene, 1), speech(local, 1), fault + ' should use phonemes for the second take');
  }
});

test('the jump clock follows each spoken number and stops at twelve when the rock hits', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { pilotCues, jumpSeconds } = await import('../../js/voidbound/flight-clock.mjs');
  const { lines } = prologue.find(shot => shot.id === 'crossing');
  const count = lines.flatMap(({ words }, index) => pilotCues(index, words) ?? []);
  assert.equal(count.map(cue => cue.words).join(' '), 'Ten seconds. Eleven. Twelve.');
  const words = ['Ten seconds.', 'Eleven.', 'Twelve.'];
  for (const [i, word] of words.entries()) {
    const cue = count.find(part => part.words === word);
    assert.ok(cue, word + ' has its own caption');
    assert.equal(Math.floor(jumpSeconds(cue.start - .05)), i + 9);
    assert.equal(Math.floor(jumpSeconds(cue.start)), i + 10);
  }
  // The jump does not overshoot: the clock holds at twelve through the impact.
  const { starts } = await openingScene('crossing');
  assert.equal(Math.floor(jumpSeconds(starts.at(-1) + 1)), 12);
  assert.equal(Math.floor(jumpSeconds(count[2].start + 4)), 12);
});

test('the ship computer recognizes a specific concept before a broader topic and carries it into follow-ups', async () => {
  const { ask } = await import('../../js/voidbound/library-dialogue.mjs');
  const { lessons } = await import('../../js/voidbound/library-lessons.mjs');
  const { concepts } = await import('../../js/voidbound/library-concepts.mjs');
  const start = { lesson: lessons[0] };
  for (const concept of concepts) {
    const response = ask('Could you explain ' + concept.term + '?', start);
    assert.equal(response.lesson.id, concept.lesson, concept.term);
    assert.equal(response.text, concept.answer, concept.term);
    const worked = ask('Show me an example', response);
    assert.match(worked.text, /\S/);
    assert.equal(worked.text, concept.example, concept.term);
    assert.equal(ask('What’s the tradeoff?', worked).text, concept.cost, concept.term);
  }
  const question = ask('How does an idempotent receiver handle repeated deliveries?', start);
  assert.match(question.text, /same intended effect/i);
  const example = ask('Show me an example.', question);
  assert.match(example.text, /reserv/i);
  assert.match(ask('What’s the risk?', example).text, /storage|space/);
  assert.match(ask('Explain a neutron star', question).text, /try a term/i);
  assert.match(ask('Can a style also be a tactic?', question).text, /rules.*measurable/);
  assert.match(ask('Compare a queue and publish-subscribe', question).text, /one worker.*all three/i);
});

test('each ship library prediction supports an explained retry and an unambiguous spoken choice', async () => {
  const { ask } = await import('../../js/voidbound/library-dialogue.mjs');
  const { lessons } = await import('../../js/voidbound/library-lessons.mjs');
  for (const lesson of lessons) {
    const check = ask('Quiz me!', { lesson });
    assert.equal(check.text, lesson.check.prompt);
    assert.equal(lesson.check.choices.filter(item => item.correct).length, 1);
    assert.equal(ask('2', check).kind, 'retry', 'A calculated number alone is ambiguous');
    for (const [i, choice] of lesson.check.choices.entries()) {
      const answer = ask(choice.label, check);
      assert.equal(answer.kind, choice.correct ? 'correct' : 'retry');
      assert.equal(answer.text, choice.feedback);
      assert.equal(ask('Option ' + (i + 1), check).text, choice.feedback);
    }
  }
});

test('the full camera gate, including offscreen portrait pixels, respects each GPU limit', async () => {
  const { renderBudget, filmWidth } = await import('../../js/voidbound/render-budget.mjs');
  const hardware = { texture: 8192, buffer: 4096, viewport: [8192, 8192] };
  for (const limits of [{ texture: 2048 }, { buffer: 1536 }, { viewport: [1280, 2048] }, { viewport: [8192, 720] }]) {
    const device = { ...hardware, ...limits };
    const budget = renderBudget(device);
    const width = filmWidth(budget, 1440, 900, 3);
    assert.equal(width % 16, 0);
    assert.ok(width >= 640 && width <= Math.min(device.texture, device.buffer, device.viewport[0]));
    assert.ok(width * 9 / 16 <= device.viewport[1]);
    assert.ok(budget.texture <= device.texture);
  }
  assert.equal(filmWidth(renderBudget(hardware), 1440, 900, 2), 3200);
  for (const hint of [{ mobile: true }, { memory: 2 }, { saveData: true }]) {
    const budget = renderBudget({ ...hardware, ...hint });
    assert.ok(filmWidth(budget, 390, 844, 3) <= 1920);
    assert.ok(budget.texture <= 2048);
  }
  assert.equal(renderBudget({ ...hardware, mobile: true, fixedWidth: 3840 }).width, 3840);
  assert.throws(() => renderBudget({ ...hardware, texture: 512 }), /Unsupported render target/);
});

test('preparing a conversation never downloads unrelated performances', async () => {
  const { preloadPerformances } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  const requests = [];
  await preloadPerformances(tracks, async name => {
    requests.push(name);
    return name === 'index.json' ? { clips: ['outage', 'retry', 'outage'] } : curveFixture('outage');
  }, clip => clip === 'outage');
  assert.deepEqual(requests, ['index.json', 'outage.json']);
  assert.ok(tracks.has('outage'));
});
