// The student's turn at the end of a guided-tour step (tour-turns.mjs): its rules, the scene after its `complete`, its
// live checks in the expect language (tour-expect.mjs) on designs replayed with the real Studio functions and engine,
// its questions, and what the player does with it on Continue.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sceneContexts, tourStudio } = require('./helpers/architecture-studio-tour-studio');

const spec = () => import('../../js/architecture-studio/tour-spec.mjs');
const turns = () => import('../../js/architecture-studio/tour-turns.mjs');

// A runnable shop: checkout sends mail to mailer; jobs arrive every 100 ms for one second. No connector yet.
const shop = `System "Shop" {
  Component checkout : Checkout { WaitingCapacity 8; }
  Component mailer : Mailer { WaitingCapacity 8; }
  Library {
    ComponentType Checkout { Port place Input Event; Port mail Output Event; Port confirmed Output Event;
      On place { Outcome { Probability 1; Duration 10 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port mail Input Event; Port sent Output Event;
      On mail { Outcome { Probability 1; Duration 50 ms; Emit sent; } } }
  }
  Deployment { Host ShopServer { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate checkout To ShopServer; Allocate mailer To ShopServer; }
  Workloads {
    Workload customers { Target checkout.place; Completion checkout.confirmed; Schedule periodic; Start 0 ms; Interval 100 ms;
      Until 1000 ms; Deadline 30 ms; }
    Experiment { Horizon 2000 ms; Replications 1; Seed 1; }
  }
}`;
const sendMail = mode => `Connector send-mail { Role source; Role destination; Mode ${mode}; Delay 0 ms;
  Attachment checkout.mail To send-mail.source; Attachment mailer.mail To send-mail.destination; }`;
const connected = { say: 'checkout\'s mail is connected to mailer\'s mail.', value: 'design.connections[from=checkout.mail, to=mailer.mail]', exists: true };
const calls = { say: 'The connector is a Blocking call.', value: 'design.connections[from=checkout.mail, to=mailer.mail].mode', equals: 'call' };

/** The turn of the connect step: connect the mail as a blocking call. */
function connectTurn(checks = [connected, calls]) {
  return {
    task: 'Connect the mail.', steps: ['Press the output port mail on checkout.', 'Press the input port mail on mailer.'],
    show: { port: 'checkout.mail' }, checks, records: ['Connector send-mail'],
    complete: [{ add: sendMail('call'), to: 'System' }],
  };
}

/** A two-step tour of the shop: connect (with `turn`), then run. */
function shopTour(turn = connectTurn()) {
  return {
    version: 1, id: 'shop', title: 'A shop', summary: 'Connect and run a shop.', start: { design: shop, view: 'architecture' },
    steps: [
      { id: 'connect', title: 'Connect', cues: [{ id: 'look', say: 'Here are checkout and mailer.' }], turn },
      { id: 'next', title: 'Next', try: 'Look around.', cues: [{ id: 'on', say: 'On we go.' }] },
    ],
  };
}

async function played(written) {
  const { checkTour, tourScenes } = await spec();
  const tour = checkTour(written);
  return { tour, scenes: tourScenes(tour, await tourStudio()) };
}

const faultAt = async (written, where) => {
  const { checkTour, TourError } = await spec();
  assert.throws(() => checkTour(written), error => error instanceof TourError && error.where.startsWith(where), `a fault at ${where}`);
};

// --- The rules of a turn -------------------------------------------------------------------------------------------

test('a step has either a try text or a turn', async () => {
  const both = shopTour();
  both.steps[0].try = 'Try it.';
  await faultAt(both, 'steps[0].try');
  const neither = shopTour();
  delete neither.steps[0].turn;
  await faultAt(neither, 'steps[0].try');
  const { tour } = await played(shopTour());
  assert.deepEqual(tour.steps[0].turn.ask, [], 'a valid turn gets its defaults');
});

test('a turn\'s faults are named at their place', async () => {
  const withTurn = change => { const tour = shopTour(); change(tour.steps[0].turn); return tour; };
  await faultAt(withTurn(turn => { delete turn.task; }), 'steps[0].turn.task');
  await faultAt(withTurn(turn => { turn.extra = 1; }), 'steps[0].turn');
  await faultAt(withTurn(turn => { delete turn.complete; }), 'steps[0].turn.complete');
  await faultAt(withTurn(turn => { turn.checks = [{ value: 'design.title', equals: 'x' }]; }), 'steps[0].turn.checks[0].say');
  await faultAt(withTurn(turn => { turn.checks = [{ say: 'Typo.', value: 'design.title', equal: 'x' }]; }), 'steps[0].turn.checks[0]');
  await faultAt(withTurn(turn => { turn.records = ['Gadget x']; }), 'steps[0].turn.records[0]');
  await faultAt(withTurn(turn => { turn.complete = [{ run: 'twice' }]; }), 'steps[0].turn.complete[0]');
  await faultAt(withTurn(turn => { turn.complete = [{ version: { new: 'lanes', to: 'main' } }]; }), 'steps[0].turn.complete[0]');
  await faultAt(withTurn(turn => { turn.complete = [{ bogus: 'x' }]; }), 'steps[0].turn.complete[0]');
  await faultAt(withTurn(turn => { turn.show = { gadget: 'x' }; }), 'steps[0].turn.show');
});

/** A question with `options` (text, feedback, best). */
const question = (options, extra = {}) => ({ question: 'Which?', options, ...extra });
const option = (text, more = {}) => ({ text, feedback: `About ${text}.`, ...more });

test('a question has two to four options, feedback on every one and exactly one best', async () => {
  const asking = questions => ({ ...shopTour(), steps: [{ ...shopTour().steps[0], turn: { ask: questions } }, shopTour().steps[1]] });
  const { tour } = await played(asking([question([option('A', { best: true }), option('B')])]));
  assert.equal(tour.steps[0].turn.ask.length, 1, 'a turn may be questions only');
  await faultAt(asking([question([option('A', { best: true })])]), 'steps[0].turn.ask[0].options');
  await faultAt(asking([question([option('A'), option('B')])]), 'steps[0].turn.ask[0].options');
  await faultAt(asking([question([option('A', { best: true }), option('B', { best: true })])]), 'steps[0].turn.ask[0].options');
  await faultAt(asking([question([option('A', { best: true }), { text: 'B' }])]), 'steps[0].turn.ask[0].options[1].feedback');
  await faultAt(asking([question([option('A', { best: true }), option('B'), option('C'), option('D'), option('E')])]),
    'steps[0].turn.ask[0].options');
  await faultAt(asking([question([option('A', { best: true }), option('B')], { kind: 'quiz' })]), 'steps[0].turn.ask[0].kind');
});

test('a prediction has a resolved line on every option, and only a prediction has them', async () => {
  const asking = q => ({ ...shopTour(), steps: [{ ...shopTour().steps[0], turn: { ask: [q] } }, shopTour().steps[1]] });
  const resolved = (text, more) => option(text, { resolved: `The run says ${text}.`, ...more });
  await played(asking(question([resolved('A', { best: true }), resolved('B')], { kind: 'prediction' })));
  await faultAt(asking(question([resolved('A', { best: true }), option('B')], { kind: 'prediction' })), 'steps[0].turn.ask[0].options[1].resolved');
  await faultAt(asking(question([resolved('A', { best: true }), option('B')])), 'steps[0].turn.ask[0].options[0].resolved');
});

test('a question\'s answer: best or not with its feedback; a prediction has no mark until the design has run', async () => {
  const { questionFeedback } = await turns();
  const plain = question([option('A', { best: true }), option('B')]);
  assert.deepEqual(questionFeedback(plain, 0, false), { mark: 'best', text: 'Best answer. About A.' });
  assert.deepEqual(questionFeedback(plain, 1, false), { mark: 'other', text: 'Not the best answer. About B.' });
  const prediction = question([
    option('Yes', { resolved: 'Only 6 of 10 were on time.' }), option('No', { best: true, resolved: 'Right: 6 of 10 were on time.' }),
  ], { kind: 'prediction' });
  assert.deepEqual(questionFeedback(prediction, 0, false), { mark: null, text: 'About Yes.' }, 'before the run: neutral');
  assert.deepEqual(questionFeedback(prediction, 0, true),
    { mark: 'other', text: 'The run supports another answer: No Only 6 of 10 were on time.' });
  assert.deepEqual(questionFeedback(prediction, 1, true), { mark: 'best', text: 'The run supports your answer. Right: 6 of 10 were on time.' });
});

// --- The scene after a turn ----------------------------------------------------------------------------------------

test('the scene after a step is its turn\'s scene with complete applied; the next step starts there', async () => {
  const { scenes } = await played(shopTour());
  const connections = scene => scene.project.versions[0].design.connections.map(line => [line.id, line.mode]);
  assert.deepEqual(connections(scenes[0].end), [], 'the turn\'s scene is before the task');
  assert.deepEqual(connections(scenes[0].after), [['send-mail', 'call']]);
  assert.deepEqual(scenes[1].scenes[0].project, scenes[0].after.project);
});

test('complete can run the design, make a version from another, change it and compare', async () => {
  const written = shopTour({
    task: 'Try a rival idea.', checks: [
      { say: 'The design has run.', run: 'current' },
    ],
    complete: [
      { add: sendMail('call'), to: 'System' }, { run: 'simulation' }, { version: { new: 'queued' } },
      { set: 'Mode queue;', in: 'Connector send-mail' }, { version: { new: 'lanes', from: 'main' } },
      { replace: 'Host ShopServer { Lanes 1;', with: 'Host ShopServer { Lanes 2;' }, { compare: 'versions' },
    ],
  });
  const { scenes } = await played(written);
  const { after } = scenes[0];
  assert.deepEqual(after.project.versions.map(version => version.name), ['main', 'queued', 'lanes']);
  assert.equal(after.project.open, 'lanes');
  assert.equal(after.project.versions.find(version => version.name === 'lanes').design.hosts[0].slots, 2);
  assert.equal(after.project.versions.find(version => version.name === 'main').design.hosts[0].slots, 1, 'main keeps its lane');
  assert.deepEqual(after.compared, ['main', 'queued', 'lanes'], 'the reference (where lanes came from) first');
  assert.equal(after.fresh, true);
  assert.equal(after.view, 'comparison');
});

test('a change of a compared version clears the comparison in the scene, as in the Studio', async () => {
  const written = shopTour({
    task: 'Compare.', complete: [
      { add: sendMail('call'), to: 'System' }, { version: { new: 'queued' } }, { compare: 'versions' },
      { set: 'Mode queue;', in: 'Connector send-mail' },
    ],
  });
  const { scenes } = await played(written);
  assert.equal(scenes[0].after.compared, null);
});

// --- Live checks ---------------------------------------------------------------------------------------------------

/** The scene after the turn of `complete`, and its context. */
async function contextAfter(complete) {
  const { scenes } = await played(shopTour({ task: 'Do it.', complete }));
  return { scene: scenes[0].after, context: (await sceneContexts())(scenes[0].after) };
}
const holds = async (entry, context) => (await import('../../js/architecture-studio/tour-expect.mjs')).evaluateExpectation(entry, context);

test('a connection is found by its two ports, with its id and mode; a list by position; a component\'s host; a host\'s lanes', async () => {
  const { context } = await contextAfter([{ add: sendMail('call'), to: 'System' }]);
  assert.equal((await holds(connected, context)).ok, true);
  assert.equal((await holds({ value: 'design.connections[from=checkout.mail, to=mailer.mail].id', equals: 'send-mail' }, context)).ok, true);
  assert.equal((await holds(calls, context)).ok, true);
  const missing = await holds({ value: 'design.connections[from=mailer.sent, to=checkout.place]', exists: true }, context);
  assert.deepEqual(missing, { ok: false, message: 'There is nothing at "design.connections[from=mailer.sent, to=checkout.place]".' });
  assert.equal((await holds({ value: 'design.connections[from=mailer.sent, to=checkout.place]', exists: false }, context)).ok, true);
  assert.equal((await holds({ value: 'design.types.Mailer.handlers.0.outcomes.0.durationMs', equals: 50 }, context)).ok, true);
  assert.equal((await holds({ value: 'design.types.Mailer.inputs.0.id', equals: 'mail' }, context)).ok, true);
  assert.equal((await holds({ value: 'design.types.Mailer.outputs.1.id', exists: true }, context)).ok, false, 'past the end');
  assert.equal((await holds({ value: 'design.instances.mailer.host', equals: 'ShopServer' }, context)).ok, true);
  assert.equal((await holds({ value: 'design.hosts.ShopServer.slots', equals: 1 }, context)).ok, true);
});

test('a run state: none before a run, current after it, stale after a change', async () => {
  const before = await contextAfter([{ add: sendMail('call'), to: 'System' }]);
  assert.equal(before.context.runState, 'none');
  const ran = await contextAfter([{ add: sendMail('call'), to: 'System' }, { run: 'simulation' }]);
  assert.equal((await holds({ run: 'current' }, ran.context)).ok, true);
  const changed = await contextAfter([{ add: sendMail('call'), to: 'System' }, { run: 'simulation' }, { set: 'Mode queue;', in: 'Connector send-mail' }]);
  assert.deepEqual(await holds({ run: 'current' }, changed.context), { ok: false, message: 'The open version\'s run is stale, not current.' });
});

test('an entry can read a named version and the comparison, while another version is open', async () => {
  const { context } = await contextAfter([
    { add: sendMail('call'), to: 'System' }, { version: { new: 'queued' } }, { set: 'Mode queue;', in: 'Connector send-mail' },
    { version: { new: 'lanes', from: 'main' } }, { replace: 'Host ShopServer { Lanes 1;', with: 'Host ShopServer { Lanes 2;' },
    { compare: 'versions' }, { version: { open: 'queued' } },
  ]);
  assert.equal(context.project.open, 'queued');
  assert.equal((await holds({ value: 'project.versions.lanes', exists: true }, context)).ok, true, 'a version exists');
  assert.equal((await holds({ value: 'design.hosts.ShopServer.slots', version: 'lanes', equals: 2 }, context)).ok, true);
  assert.equal((await holds({ value: 'design.connections.send-mail.mode', version: 'queued', equals: 'queue' }, context)).ok, true);
  assert.equal((await holds({ value: 'design.connections.send-mail.mode', version: 'main', equals: 'call' }, context)).ok, true);
  assert.equal((await holds({ compared: ['main', 'queued', 'lanes'] }, context)).ok, true);
  assert.deepEqual(await holds({ compared: ['main', 'other'] }, context),
    { ok: false, message: 'The comparison shows main, queued, lanes, not other.' });
  // The comparison's runs: queued hands the mail over, main waits 50 ms for it on every job and misses the 30 ms deadline.
  const onTime = version => holds({ value: 'run.workloads.customers.onTime', version, equals: 10 }, context);
  assert.equal((await onTime('queued')).ok, true);
  assert.equal((await onTime('main')).ok, false);
  assert.equal((await holds({ value: 'design.title', version: 'nowhere', exists: true }, context)).ok, false);
});

test('a scenario\'s verdict is read in a named version', async () => {
  const scenario = 'Scenario QS-1 { Quality Performance; Source "a"; Stimulus "b"; Environment "c"; Artifact "d"; Response "e"; '
    + 'Workload customers; Metric on-time; Threshold 95; DeadlineMs 30; Measure "95% within 30 ms"; }';
  const { context } = await contextAfter([
    { add: sendMail('call'), to: 'System' }, { add: scenario, to: 'Review' }, { version: { new: 'queued' } },
    { set: 'Mode queue;', in: 'Connector send-mail' }, { compare: 'versions' },
  ]);
  assert.equal((await holds({ scenario: 'QS-1', is: 'Met', version: 'queued' }, context)).ok, true);
  assert.deepEqual(await holds({ scenario: 'QS-1', is: 'Met', version: 'main' }, context),
    { ok: false, message: 'Scenario QS-1 in main is Missed, not Met.' });
});

test('the replay\'s rule: every check holds after complete, and at least one fails before it', async () => {
  const { turnRuleFaults } = await turns();
  const contexts = await sceneContexts();
  const good = await played(shopTour());
  assert.deepEqual(turnRuleFaults(good.tour, good.scenes, contexts), []);
  const undone = await played(shopTour({ ...connectTurn(), complete: [{ add: sendMail('queue'), to: 'System' }] }));
  assert.deepEqual(turnRuleFaults(undone.tour, undone.scenes, contexts),
    ['connect: "The connector is a Blocking call." fails after complete: design.connections[from=checkout.mail, to=mailer.mail].mode is queue, not call.']);
  const alreadyDone = await played(shopTour({ ...connectTurn([{ say: 'mailer is on ShopServer.', value: 'design.instances.mailer.host', equals: 'ShopServer' }]) }));
  assert.deepEqual(turnRuleFaults(alreadyDone.tour, alreadyDone.scenes, contexts), ['connect: every check already holds before the task is done']);
});

test('the live context follows the editor: its run state, its results, its comparison and its kept runs', async () => {
  const { expectContext } = await turns();
  const studio = await tourStudio();
  const main = studio.parseDesign(shop);
  const queued = { ...main, title: 'Queued' };
  const project = { project: 1, open: 'main', versions: [{ name: 'main', design: main }, { name: 'queued', from: 'main', design: queued }] };
  const results = new Map([[main, { simulated: { name: 'main own' } }]]);
  const source = (runState, comparison = null) => ({
    project: () => project, runState: () => runState, result: () => results.get(main),
    comparison: () => comparison, cachedRun: (design, settings) => (settings === 'compared' ? { simulated: { name: `${design.title} compared` } } : null),
    scenarioChecks: () => [],
  });
  assert.equal(expectContext(source('current')).run.name, 'main own');
  assert.equal(expectContext(source('stale')).run, undefined, 'stale results are not read');
  assert.equal(expectContext(source('current')).versionRun('queued'), undefined, 'no run of queued is kept');
  const compared = expectContext(source('current', { names: ['main', 'queued'], settings: 'compared' }));
  assert.equal(compared.versionRun('queued').name, 'Queued compared');
  assert.deepEqual(compared.compared, ['main', 'queued']);
});

test('the host reads a turn\'s context from the editor\'s seam and passes its evidence events on', async () => {
  const { createTourHost } = await import('../../js/architecture-studio/tour-host.mjs');
  const studio = await tourStudio();
  const project = { project: 1, open: 'main', versions: [{ name: 'main', design: studio.parseDesign(shop) }] };
  let evidence = null;
  const host = createTourHost({
    onChange() {}, project: () => project, runState: () => 'stale', result: () => null, comparison: () => ({ names: ['main', 'x'], settings: {} }),
    cachedRun: () => null, onEvidence: listener => { evidence = listener; },
  });
  const context = host.turnContext();
  assert.equal(context.runState, 'stale');
  assert.deepEqual(context.compared, ['main', 'x']);
  const heard = [];
  host.onEvidence(() => heard.push('shown'));
  evidence();
  assert.deepEqual(heard, ['shown']);
});

// --- Continue ------------------------------------------------------------------------------------------------------

/** A clock the test moves (as the player tests' fakeClock). */
function fakeClock() {
  let time = 0;
  let timers = [];
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return {
    now: () => time,
    after(ms, fn) {
      const timer = { at: time + ms, fn };
      timers.push(timer);
      return () => { timers = timers.filter(other => other !== timer); };
    },
    async advance(ms) {
      const end = time + ms;
      await settle();
      for (;;) {
        const [due] = timers.filter(timer => timer.at <= end).sort((a, b) => a.at - b.at);
        if (!due) break;
        timers = timers.filter(timer => timer !== due);
        time = due.at;
        due.fn();
        await settle();
      }
      time = end;
      await settle();
    },
  };
}

/** A Studio stand-in holding a project: what the tour shows, the tour's and the student's changes, its context. */
function fakeHost(studio) {
  const host = { live: null, shown: [], applied: [] };
  const open = () => host.live.versions.find(version => version.name === host.live.open);
  Object.assign(host, {
    show: async scene => { host.live = structuredClone(scene.project); host.shown.push(structuredClone(scene.project)); },
    project: () => host.live,
    design: () => open().design,
    apply: design => { open().design = design; host.applied.push(design); return true; },
    studentEdits: change => { open().design = studio.parseDesign(change(studio.printDesign(open().design))); },
    turnContext: async () => {},
    openView() {}, openScope() {}, select() {}, setOverlay() {}, highlight() {}, pulse() {},
    run: async () => {}, compare: async () => {}, results: async () => {}, newVersion() {}, openVersion() {},
  });
  return host;
}

/** The player of `written` at its first turn, with the student's edit `edit` (on the design's text) made there. */
async function atTurn(written, edit) {
  const { createTourPlayer } = await import('../../js/architecture-studio/tour-player.mjs');
  const { silentSpeaker } = await import('../../js/architecture-studio/tour-speech.mjs');
  const { expectContext } = await turns();
  const studio = await tourStudio();
  const { tour, scenes } = await played(written);
  const clock = fakeClock();
  const host = fakeHost(studio);
  host.turnContext = () => expectContext({
    project: () => host.live, runState: () => 'none', result: () => null, comparison: () => null, cachedRun: () => null, scenarioChecks: () => [],
  });
  const player = createTourPlayer({ tour, scenes, studio, host, speaker: silentSpeaker(clock), clock });
  player.play();
  await clock.advance(60000);
  assert.equal(player.state().status, 'your-turn');
  host.studentEdits(edit);
  player.studentChanged();
  player.play();
  await clock.advance(0);
  const design = host.shown.at(-1).versions[0].design;
  return { player, design, host, clock };
}
const withConnector = (id, mode) => text => text.replace('Library {', `${sendMail(mode).replaceAll('send-mail', id)}\n  Library {`);
const retitled = text => text.replace('System "Shop"', 'System "My shop"');

test('Continue with every check done: the student\'s record stands, and their other work too', async () => {
  const { player, design } = await atTurn(shopTour(), text => retitled(withConnector('send-mail', 'call')(text)));
  assert.deepEqual(design.connections.map(line => [line.id, line.mode]), [['send-mail', 'call']]);
  assert.equal(design.title, 'My shop');
  assert.equal(player.state().message, '', 'nothing to say: the tour finished nothing');
});

test('Continue with every check done keeps a connector the student made under another id, as the tour\'s one record', async () => {
  const { design } = await atTurn(shopTour(), withConnector('connection1', 'call'));
  assert.deepEqual(design.connections.map(line => [line.id, line.from, line.to, line.mode]),
    [['send-mail', 'checkout.mail', 'mailer.mail', 'call']], 'one connector, named as the narration will say it');
});

test('Continue with a check open: the tour\'s record replaces the student\'s, the status says what it finished, the rest stays', async () => {
  const { player, design } = await atTurn(shopTour(), text => retitled(withConnector('connection1', 'queue')(text)));
  assert.deepEqual(design.connections.map(line => [line.id, line.mode]), [['send-mail', 'call']], 'the student\'s queued connector is gone');
  assert.equal(design.title, 'My shop', 'the student\'s unrelated change survives');
  assert.equal(player.state().message, 'The tour finished what was still open: The connector is a Blocking call.');
  assert.equal(player.state().stepIndex, 1);
});

test('Continue with the task not started: the tour does it, and says every check it finished', async () => {
  const { player, design } = await atTurn(shopTour(), retitled);
  assert.deepEqual(design.connections.map(line => line.id), ['send-mail']);
  assert.equal(design.title, 'My shop');
  assert.equal(player.state().message,
    'The tour finished what was still open: checkout\'s mail is connected to mailer\'s mail. The connector is a Blocking call.');
});

// --- The cue that opens the turn: its instructions read aloud while they are on screen --------------------------------

/** shopTour with a last cue in the first step that opens its turn, saying `say`. */
function openingTour(say = 'Your turn: connect the port mail on checkout to mailer.', turn = connectTurn()) {
  const tour = shopTour(turn);
  tour.steps[0].cues.push({ id: 'your-turn', say, opens_turn: true });
  return tour;
}

test('opens_turn: only on a step\'s last cue, only where the step has a turn, and only as true', async () => {
  const { tour } = await played(openingTour());
  assert.equal(tour.steps[0].cues.at(-1).opens_turn, true);
  const notLast = openingTour();
  notLast.steps[0].cues.push({ id: 'after', say: 'And more.' });
  await faultAt(notLast, 'steps[0].cues[1].opens_turn');
  const noTurn = openingTour();
  noTurn.steps[1].cues[0].opens_turn = true;
  await faultAt(noTurn, 'steps[1].cues[0].opens_turn');
  const notTrue = openingTour();
  notTrue.steps[0].cues.at(-1).opens_turn = 'yes';
  await faultAt(notTrue, 'steps[0].cues[1].opens_turn');
});

test('the teaching rules: a step with a turn has a cue that opens it, and that cue names the turn\'s ringed control', async () => {
  const { checkTour, teachingRuleFaults } = await spec();
  const teaching = written => teachingRuleFaults(checkTour({ ...written, rules: 'teaching' }));
  assert.deepEqual(teaching(openingTour()), []);
  assert.deepEqual(teaching(shopTour()), ['connect: the step has a turn, but no cue opens it (opens_turn).']);
  assert.deepEqual(teaching(openingTour('Your turn: connect checkout to mailer.')),
    ['connect / your-turn (opens_turn): the narration does not name "mail", which the turn rings.']);
});

/** The player of `written` and its fake host, played `ms` into the tour. */
async function playing(written, ms) {
  const { createTourPlayer } = await import('../../js/architecture-studio/tour-player.mjs');
  const { silentSpeaker } = await import('../../js/architecture-studio/tour-speech.mjs');
  const { expectContext } = await turns();
  const studio = await tourStudio();
  const { tour, scenes } = await played(written);
  const clock = fakeClock();
  const host = fakeHost(studio);
  const rings = [];
  host.highlight = target => rings.push(target);
  host.turnContext = () => expectContext({
    project: () => host.live, runState: () => 'none', result: () => null, comparison: () => null, cachedRun: () => null, scenarioChecks: () => [],
  });
  const player = createTourPlayer({ tour, scenes, studio, host, speaker: silentSpeaker(clock), clock });
  player.play();
  await clock.advance(ms);
  return { player, host, clock, rings, tour };
}

test('while the cue that opens the turn plays, the turn is open and its show is ringed; it ends in the turn as before', async () => {
  const { player, clock, rings } = await playing(openingTour(), 3000);
  assert.deepEqual([player.state().status, player.state().cueIndex, player.state().turnOpen], ['playing', 1, true]);
  assert.deepEqual(rings.at(-1), { port: 'checkout.mail' });
  await clock.advance(60000);
  assert.deepEqual([player.state().status, player.state().turnOpen], ['your-turn', false]);
});

test('an edit while the turn is open does not pause the tour, and counts at Continue', async () => {
  const { player, host, clock } = await playing(openingTour(), 3000);
  host.studentEdits(withConnector('connection1', 'call'));
  player.studentChanged();
  assert.equal(player.state().status, 'playing', 'not "Paused, because you changed something"');
  await clock.advance(60000);
  assert.equal(player.state().status, 'your-turn');
  player.play();
  await clock.advance(0);
  assert.equal(player.state().message, '', 'every check is Done: the tour finished nothing');
  assert.deepEqual(host.shown.at(-1).versions[0].design.connections.map(line => [line.id, line.mode]), [['send-mail', 'call']]);
});

test('Continue while the turn\'s cue plays ends the cue and goes on, finishing what is open', async () => {
  const { player, clock } = await playing(openingTour(), 3000);
  player.play();
  await clock.advance(0);
  assert.equal(player.state().stepIndex, 1);
  assert.match(player.state().message, /^The tour finished what was still open/);
});

test('Read the task again replays the cue that opens the turn, with its subtitles, and leaves the tour in the turn', async () => {
  const { player, clock } = await playing(openingTour('Your turn. Connect the port mail.'), 60000);
  assert.equal(player.state().status, 'your-turn');
  player.readTurnAgain();
  await clock.advance(100);
  assert.equal(player.state().subtitle, 'Your turn.');
  assert.deepEqual([player.state().status, player.state().stepIndex], ['your-turn', 0]);
  await clock.advance(60000);
  assert.equal(player.state().subtitle, '');
  assert.equal(player.state().status, 'your-turn');
});

// --- Faults found with the finished script (2026-12-09) ------------------------------------------------------------

/** shopTour whose turn asks for a second requirement, as the first tour's first turn does. */
const requirementTour = () => shopTour({
  task: 'Write the second functional requirement.',
  checks: [{ say: 'A second functional requirement is saved.', value: 'design.review.requirements.length', equals: 2 }],
  records: ['Requirement FR-2'],
  complete: [{ add: 'Requirement FR-2 { Title "The tour\'s wording"; }', to: 'Review' }],
});
const withRequirements = text => text.replace('Library {', 'Review { Requirement FR-1 { Title "Orders are placed"; } }\n  Library {');
const ownRequirement = text => text.replace(/(Requirement FR-1 \{[^}]*\})/, '$1\n Requirement FR-2 { Title "My own wording"; }');

test('a turn the student did stays theirs: back before the turn, at the turn and after it, never the tour\'s wording', async () => {
  const written = requirementTour();
  written.start.design = withRequirements(written.start.design);
  const { host, player, clock } = await atTurn(written, ownRequirement);
  const titles = () => host.shown.at(-1).versions[0].design.review.requirements.map(record => record.title);
  assert.deepEqual(titles(), ['Orders are placed', 'My own wording'], 'the next step');
  player.seek(0);
  await clock.advance(0);
  assert.deepEqual(titles(), ['Orders are placed', 'My own wording'], 'back in the step of the turn');
  player.skip(60000);
  await clock.advance(0);
  assert.equal(player.state().status, 'your-turn');
  assert.deepEqual(titles(), ['Orders are placed', 'My own wording'], 'at the turn again');
  player.play();
  await clock.advance(0);
  assert.deepEqual(titles(), ['Orders are placed', 'My own wording'], 'and after it');
});

test('the tour\'s own work while it finishes a turn is not the student\'s: Continue reaches the next step', async () => {
  const written = shopTour();
  const { createTourPlayer } = await import('../../js/architecture-studio/tour-player.mjs');
  const { silentSpeaker } = await import('../../js/architecture-studio/tour-speech.mjs');
  const { expectContext } = await turns();
  const studio = await tourStudio();
  written.steps[0].turn.complete.push({ compare: 'versions' });
  written.steps[0].turn.complete.unshift({ version: { new: 'queued' } });
  const { tour, scenes } = await played(written);
  const clock = fakeClock();
  const host = fakeHost(studio);
  host.turnContext = () => expectContext({
    project: () => host.live, runState: () => 'none', result: () => null, comparison: () => null, cachedRun: () => null, scenarioChecks: () => [],
  });
  const player = createTourPlayer({ tour, scenes, studio, host, speaker: silentSpeaker(clock), clock });
  // The Studio reports the comparison's own changes after the call has returned, as its runs come in.
  host.compare = async () => {
    await Promise.resolve();
    player.studentChanged();
  };
  player.play();
  await clock.advance(60000);
  player.play();
  await clock.advance(0);
  assert.deepEqual([player.state().status, player.state().stepIndex], ['playing', 1]);
});

test('Cancel during the run that finishes a turn leaves the tour paused in that turn', async () => {
  const written = shopTour();
  written.steps[0].turn.complete.push({ run: 'simulation' });
  const { createTourPlayer } = await import('../../js/architecture-studio/tour-player.mjs');
  const { silentSpeaker } = await import('../../js/architecture-studio/tour-speech.mjs');
  const { expectContext } = await turns();
  const studio = await tourStudio();
  const { tour, scenes } = await played(written);
  const clock = fakeClock();
  const host = fakeHost(studio);
  host.turnContext = () => expectContext({
    project: () => host.live, runState: () => 'none', result: () => null, comparison: () => null, cachedRun: () => null, scenarioChecks: () => [],
  });
  let cancel;
  host.run = () => new Promise((_resolve, reject) => { cancel = reject; });
  const player = createTourPlayer({ tour, scenes, studio, host, speaker: silentSpeaker(clock), clock });
  player.play();
  await clock.advance(60000);
  player.play();
  await clock.advance(0);
  // Cancel, as the Studio reports it: the run is refused, and the student's change is told.
  cancel(new Error('Analysis cancelled.'));
  player.studentChanged();
  await clock.advance(60000);
  assert.equal(player.state().stepIndex, 0, 'the tour does not go on to the next step');
  assert.equal(player.state().status, 'your-turn', 'it stays in the turn');
  assert.equal(player.state().message, 'The run did not finish, so the tour waits in this turn. Continue tries again.');
});

test('work kept from a turn returns as soon as a scene played after a seek has the place for it', async () => {
  // The first requirement is made by the tour in the first step; the student adds a second one in the turn.
  const written = requirementTour();
  written.steps[0].cues.unshift({ id: 'make-fr-1', say: 'We write the first requirement.',
    do: [{ change: { add: 'Requirement FR-1 { Title "Orders are placed"; }', to: 'Review' } }] });
  const { host, player, clock } = await atTurn(written, ownRequirement);
  player.seek(0);
  await clock.advance(0);
  const titles = () => (host.design().review?.requirements ?? []).map(record => record.title);
  assert.equal(host.shown.at(-1).versions[0].design.review, undefined, 'the scene sought to has no requirements yet');
  assert.deepEqual(titles(), ['Orders are placed', 'My own wording'], 'once the tour makes the list, the student\'s requirement is in it');
  assert.equal(player.state().status, 'playing', 'the tour plays on');
});

// --- The final review of the finishing of a turn (2026-12-09) -----------------------------------------------------------

/** shopTour whose turn asks for a version `lanes` and a run; its complete makes the version and runs it. */
const versionTour = () => shopTour({
  task: 'Try lanes.',
  checks: [{ say: 'A version lanes exists.', value: 'project.versions.lanes', exists: true }, { say: 'The design has run.', run: 'current' }],
  records: ['Version lanes'],
  complete: [{ version: { new: 'lanes' } }, { run: 'simulation' }],
});

/** At the turn of `written`, with runs the test ends (`pendingRun()` → { resolve, reject }) and versions the host makes. */
async function atTurnWithRun(written) {
  const opened = await playing(written, 60000);
  const { host } = opened;
  host.newVersion = name => { host.live.versions.push({ name, from: host.live.open, design: structuredClone(host.design()) }); host.live.open = name; };
  let pending = null;
  host.run = () => new Promise((resolve, reject) => { pending = { resolve, reject }; });
  opened.pendingRun = () => pending;
  return opened;
}

test('a run of the turn\'s complete that is cancelled gives the student back all of their work, and says what happened', async () => {
  const { player, host, clock, pendingRun } = await atTurnWithRun(versionTour());
  // The student made lanes but did not run it.
  host.live.versions.push({ name: 'lanes', from: 'main', design: { ...structuredClone(host.design()), title: 'Mine' } });
  player.studentChanged();
  player.play();
  await clock.advance(0);
  pendingRun().reject(new Error('Analysis cancelled.'));
  await clock.advance(0);
  assert.equal(player.state().status, 'your-turn');
  const lanes = host.shown.at(-1).versions.find(version => version.name === 'lanes');
  assert.equal(lanes?.design.title, 'Mine', 'the student\'s lanes is back, as they made it');
  assert.equal(player.state().message, 'The run did not finish, so the tour waits in this turn. Continue tries again.');
});

test('an edit while the tour finishes a turn, paused, is the student\'s: the tour goes back to the turn and keeps it', async () => {
  const written = shopTour();
  written.steps[0].turn.complete.push({ run: 'simulation' });
  const { player, host, clock } = await atTurnWithRun(written);
  player.play();
  await clock.advance(0);
  player.pause();
  host.studentEdits(retitled);
  player.studentChanged();
  await clock.advance(0);
  assert.equal(player.state().status, 'your-turn');
  assert.equal(host.shown.at(-1).versions[0].design.title, 'My shop', 'the edit is shown, not overwritten');
  assert.match(player.state().message, /Paused, because you changed something/);
});

test('a seek while the tour finishes a turn does not take the tour\'s own complete for the student\'s work', async () => {
  const written = shopTour();
  written.steps[0].turn.complete.push({ run: 'simulation' });
  const { player, host, clock } = await atTurnWithRun(written);
  player.play();
  await clock.advance(0);
  assert.deepEqual(host.design().connections.map(line => line.id), ['send-mail'], 'the tour made its connector, and runs');
  player.seek(0);
  await clock.advance(0);
  assert.deepEqual(host.shown.at(-1).versions[0].design.connections, [], 'back at the start there is no connector yet');
  assert.equal(player.state().kept, false, 'nothing of the student\'s is kept');
});

test('once the tour\'s design wins over the student\'s for a scene, their waiting work is not laid back over it', async () => {
  const written = requirementTour();
  written.start.design = withRequirements(written.start.design);
  written.steps[1].cues[0].do = [
    { change: { replace: 'System "Shop"', with: 'System "Store"' } },
    { change: { add: 'Requirement FR-3 { Title "Orders are stored"; }', to: 'Review' } },
  ];
  const { host, player, clock } = await atTurn(written, text => retitled(ownRequirement(text)));
  await clock.advance(60000);
  assert.match(player.state().notCombined, /tour's design/);
  const design = host.design();
  assert.equal(design.title, 'Store', 'the tour\'s design is on show');
  assert.deepEqual(design.review.requirements.map(record => record.title), ['Orders are placed', 'The tour\'s wording', 'Orders are stored'],
    'the student\'s wording is not laid back while the notice says the tour\'s design is shown');
});
