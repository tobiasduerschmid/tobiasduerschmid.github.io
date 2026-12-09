const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tourStudio } = require('./helpers/architecture-studio-tour-studio');

const shop = `System "Shop" {
  Component mailer : Mailer { WaitingCapacity 32; }
  Connector send-mail { Role source; Role destination; Mode call; Delay 0 ms;
    Attachment orders.mail To send-mail.source; Attachment mailer.send To send-mail.destination; }
  Component orders : Orders { WaitingCapacity 32; }
  Library {
    ComponentType Orders { Port place Input Order; Port mail Output Order; Port confirmed Output Order;
      On place { Outcome { Probability 1; Duration 50 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port send Input Order; Port sent Output Order;
      On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate orders To Server; Allocate mailer To Server; }
  Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } }
}`;

/** A small valid script of two steps; each test changes the part it is about. */
function script() {
  return {
    version: 1,
    id: 'shop',
    title: 'A shop',
    summary: 'Look at a shop.',
    steps: [
      { id: 'look', title: 'Look', try: 'Look around.', cues: [
        { id: 'first', say: 'Sixty orders arrive every minute.' },
        { id: 'second', say: 'The mailer sends a mail for each.' },
      ] },
      { id: 'run', title: 'Run', try: 'Run it again.', cues: [{ id: 'third', say: 'Now run it.' }] },
    ],
  };
}

const spec = () => import('../../js/architecture-studio/tour-spec.mjs');

test('a valid script gets its defaults', async () => {
  const { checkTour } = await spec();
  const written = script();
  const checked = checkTour(written);
  const cues = checked.steps.flatMap(step => step.cues);
  assert.deepEqual(cues.map(cue => cue.pause_after), [0.55, 0.55, 0.55]);
  assert.deepEqual(cues.map(cue => cue.do), [[], [], []]);
  assert.equal(checked.start.view, 'architecture');
  assert.deepEqual(checked.start.overlays, []);
  assert.deepEqual(written, script(), 'the script itself is left as it was');
});

test('the overlays a tour can switch are the Studio\'s overlays', async () => {
  const { tourOverlays } = await spec();
  const { overlayKinds } = await import('../../js/architecture-studio/diagram-overlays.mjs');
  assert.deepEqual(tourOverlays, overlayKinds);
});

const firstDo = (entries) => tour => { tour.steps[0].cues[0].do = entries; };
const faults = [
  { name: 'an unknown action', change: firstDo([{ jump: 1 }]), where: 'steps[0].cues[0].do[0]', message: /Unknown action "jump"/ },
  { name: 'two actions in one entry', change: firstDo([{ view: 'components', select: 'none' }]), where: 'steps[0].cues[0].do[0]', message: /one action/ },
  { name: 'an unknown view', change: firstDo([{ view: 'library' }]), where: 'steps[0].cues[0].do[0]', message: /Unknown view "library"/ },
  { name: 'an unknown overlay', change: firstDo([{ overlay: { heat: 'on' } }]), where: 'steps[0].cues[0].do[0]', message: /Unknown overlay "heat"/ },
  { name: 'an unknown panel', change: firstDo([{ highlight: { panel: 'sidebar' } }]), where: 'steps[0].cues[0].do[0]', message: /Unknown panel "sidebar"/ },
  { name: 'a duplicate step id', change: tour => { tour.steps[1].id = 'look'; }, where: 'steps[1].id', message: /"look" is used twice/ },
  { name: 'a duplicate cue id', change: tour => { tour.steps[0].cues[1].id = 'first'; }, where: 'steps[0].cues[1].id', message: /"first" is used twice/ },
  { name: 'an anchor that is not in the narration', change: firstDo([{ view: 'components', at: 'sixty' }]),
    where: 'steps[0].cues[0].do[0].at', message: /"sixty" does not occur in this cue's narration/ },
  { name: 'an anchor that occurs only before the one before it',
    change: firstDo([{ view: 'components', at: 'every minute' }, { view: 'results', at: 'orders' }]),
    where: 'steps[0].cues[0].do[1].at', message: /"orders" does not occur in this cue's narration after/ },
  { name: 'an empty narration', change: tour => { tour.steps[0].cues[0].say = ' '; }, where: 'steps[0].cues[0].say', message: /say/ },
  { name: 'a step without cues', change: tour => { tour.steps[0].cues = []; }, where: 'steps[0].cues', message: /cue/ },
  { name: 'a step without try', change: tour => { delete tour.steps[1].try; }, where: 'steps[1].try', message: /try/ },
  { name: 'another version', change: tour => { tour.version = 2; }, where: 'version', message: /version 1/ },
  { name: 'a step id with capitals', change: tour => { tour.steps[0].id = 'Look'; }, where: 'steps[0].id', message: /lowercase letters, digits and hyphens/ },
  { name: 'a cue id with an underscore', change: tour => { tour.steps[1].cues[0].id = 'run_it'; }, where: 'steps[1].cues[0].id', message: /lowercase letters, digits and hyphens/ },
  ...byFaults(),
];

/** The faults of a change's `by`, the Studio form that shows the change being made. */
function byFaults() {
  const change = { set: 'Mode queue;', in: 'Connector send-mail' };
  const by = { open: { control: 'Edit' }, fill: [{ field: 'Mode', choose: 'Queued' }], submit: { control: 'Save' } };
  const withBy = (entry, written) => firstDo([{ ...entry, by: written }]);
  const where = 'steps[0].cues[0].do[0].by';
  return [
    { name: 'by on an action that presses nothing', change: withBy({ wait: 1 }, by), where, message: /press the Studio's controls/ },
    { name: 'by with an unknown key', change: withBy({ change }, { ...by, wait: 1 }), where, message: /Unknown key "wait"/ },
    { name: 'by with neither the control that opens the form nor presses that open it',
      change: withBy({ change }, { ...by, open: undefined, fill: undefined }), where, message: /opens the form with open/ },
    { name: 'by whose opener is no target', change: withBy({ change }, { ...by, open: 'Add' }),
      where: `${where}.open`, message: /as a map/ },
    { name: 'by whose submit is no target', change: withBy({ change }, { ...by, submit: { button: 'Save' } }),
      where: `${where}.submit`, message: /one of/ },
    { name: 'by without fields to fill', change: withBy({ change }, { ...by, fill: [] }), where: `${where}.fill`, message: /fields to fill/ },
    { name: 'a fill without a field label', change: withBy({ change }, { ...by, fill: [{ field: ' ', text: 'x' }] }),
      where: `${where}.fill[0]`, message: /Name the field/ },
    { name: 'a submit_at that is not in the narration', change: withBy({ change }, { ...by, submit_at: 'nowhere' }),
      where: `${where}.submit_at`, message: /does not occur in this cue's narration/ },
    { name: 'a submit_at found only before the change\'s own at, as the actions before it place it',
      change: firstDo([{ view: 'components', at: 'orders' }, {
        change, at: 'orders', by: { ...by, submit_at: 'arrive' },
      }]), where: `${where.replace('do[0]', 'do[1]')}.submit_at`, message: /does not occur in this cue's narration/,
      say: 'Sixty orders arrive, and more orders follow.' },
    { name: 'a fill with both text and choose', change: withBy({ change }, { ...by, fill: [{ field: 'Mode', text: 'x', choose: 'y' }] }),
      where: `${where}.fill[0]`, message: /exactly one of text or choose/ },
    { name: 'by of fields that save themselves with neither a control to press nor fields',
      change: withBy({ change }, {}), where, message: /Name the control to press with open, or the fields/ },
    { name: 'a submit_at on fields that save themselves',
      change: withBy({ change }, { fill: [{ field: 'Mode', choose: 'Queued' }], submit_at: 'orders' }),
      where: `${where}.submit_at`, message: /Only a form saved with submit has a submit_at/ },
    { name: 'a press that also names a field', change: withBy({ change }, { ...by, fill: [{ press: 'Add', field: 'Mode' }] }),
      where: `${where}.fill[0]`, message: /A press entry names one thing, alone/ },
    { name: 'a fill whose region is no text', change: withBy({ change }, { ...by, fill: [{ field: 'Port ID', text: 'x', in: 3 }] }),
      where: `${where}.fill[0].in`, message: /Name the region that holds it/ },
  ];
}

test('a change by fields that save themselves needs no submit, and may leave out open or fill', async () => {
  const { checkTour } = await spec();
  const change = { set: 'Mode queue;', in: 'Connector send-mail' };
  const checked = by => {
    const tour = script();
    tour.steps[0].cues[0].do = [{ change, by }];
    return checkTour(tour).steps[0].cues[0].do[0].by;
  };
  const pressOnly = { open: { control: 'Define a component type' } };
  assert.deepEqual(checked(pressOnly), pressOnly, 'a press alone makes the change');
  const fieldsOnly = { fill: [
    { field: 'Port ID', in: 'Input port receive', text: 'place' },
    { press: 'Add responsibility' },
    { field: 'Kind', in: 'New responsibility', choose: 'Decides' },
    { press: 'Close Elements', in: 'Elements' },
  ] };
  assert.deepEqual(checked(fieldsOnly), fieldsOnly, 'fields already on screen need no control to open them');
});

test('a change with by is accepted, and its scenes are those of the change alone', async () => {
  const { checkTour, tourScenes } = await spec();
  const studio = await tourStudio();
  const change = { set: 'Mode queue;', in: 'Connector send-mail' };
  const by = { open: { control: 'Edit' }, fill: [{ field: 'Mode', choose: 'Queued' }, { field: 'Note', text: 'x' }],
    submit: { control: 'Save' } };
  const scenesOf = entry => {
    const tour = script();
    tour.start = { design: shop };
    tour.steps[0].cues[0].do = [entry];
    return tourScenes(checkTour(tour), studio);
  };
  assert.deepEqual(scenesOf({ change, by }), scenesOf({ change }));
});

for (const fault of faults) {
  test(`each fault names its place: ${fault.name}`, async () => {
    const { checkTour, TourError } = await spec();
    const tour = script();
    if (fault.say) tour.steps[0].cues[0].say = fault.say;
    fault.change(tour);
    assert.throws(() => checkTour(tour), error => {
      assert.ok(error instanceof TourError);
      assert.equal(error.where, fault.where);
      assert.match(error.message, fault.message);
      return true;
    });
  });
}

test('narration lasts as long as its words take', async () => {
  const { narrationSeconds } = await spec();
  const thirteenWords = 'one two three four five six seven eight nine ten eleven twelve thirteen';
  assert.equal(narrationSeconds(thirteenWords), 5);
  assert.equal(narrationSeconds(thirteenWords, 2), 2.5);
  assert.equal(narrationSeconds('Hi.'), 1.5);
});

test('an anchor falls where its words start', async () => {
  const { anchorTime } = await spec();
  const say = 'aaaa bbbb cccc dddd';
  assert.equal(anchorTime(say, 'cccc', 4).time, 2);
  assert.equal(anchorTime(say, 'eeee', 4), undefined);
  assert.equal(anchorTime(say, 'aaaa', 4, 5), undefined);
  const first = anchorTime(say, 'bbbb', 4);
  assert.equal(anchorTime(say, 'bbbb', 4, first.offset), undefined, 'the next search continues after the anchor');
});

test('with the recording\'s word times, anchors and subtitles fall on their spoken words', async () => {
  const { anchorTime, subtitleSentences } = await spec();
  const say = 'aaaa bbbb. cccc dddd';
  // [character offset, seconds]: the speaker paused after the first sentence.
  const marks = [[0, 0], [5, 0.5], [11, 3], [16, 3.5]];
  assert.equal(anchorTime(say, 'cccc', 4, 0, marks).time, 3);
  assert.deepEqual(subtitleSentences(say, 4, marks).map(sentence => sentence.start), [0, 3]);
  const missed = [[0, 0], [16, 3.5]];
  assert.equal(anchorTime(say, 'cccc', 4, 0, missed).time, 3.5 * 9 / 13,
    'a word the transcript missed is placed between the words around it, by length');
});

test('a sentence too long for the subtitle is shown in two parts, split at the clause nearest its middle', async () => {
  const { subtitleSentences } = await spec();
  const first = 'The table shows that orders works on each order for only 50 milliseconds, but is blocked in calls for about 850 more:';
  const second = '250 milliseconds for payment and 600 milliseconds for the mailer.';
  const parts = subtitleSentences(`Why? ${first} ${second} Short.`, 10);
  assert.deepEqual(parts.map(part => part.text), ['Why?', first, second, 'Short.']);
  assert.ok(parts.every(part => part.text.length <= 140));
  assert.ok(parts[1].start < parts[2].start && parts[2].start < parts[3].start);
});

test('subtitles are the cue\'s sentences in order', async () => {
  const { subtitleSentences } = await spec();
  const sentences = subtitleSentences('First one. Second one? Third.', 6);
  assert.deepEqual(sentences.map(sentence => sentence.text), ['First one.', 'Second one?', 'Third.']);
  assert.equal(sentences[0].start, 0);
  assert.ok(sentences[0].start < sentences[1].start && sentences[1].start < sentences[2].start);
  assert.ok(sentences[2].start < 6);
});

test('a number with a decimal point does not end a sentence', async () => {
  const { subtitleSentences } = await spec();
  const sentences = subtitleSentences('Uptime is 0.87 now. Good.', 4);
  assert.deepEqual(sentences.map(sentence => sentence.text), ['Uptime is 0.87 now.', 'Good.']);
});

test('changeDesign applies a list as one change and a command through the Studio', async () => {
  const { changeDesign } = await spec();
  const studio = await tourStudio();
  const design = studio.parseDesign(shop);

  const both = changeDesign(design, [
    { set: 'Mode queue;', in: 'Connector send-mail' },
    { set: 'Duration 150 ms;', in: 'ComponentType Mailer / On send / Outcome' },
  ], studio);
  assert.equal(both.connections.find(connection => connection.id === 'send-mail').mode, 'queue');
  assert.equal(both.types.find(type => type.id === 'Mailer').handlers[0].outcomes[0].durationMs, 150);

  const converted = changeDesign(design, { convert: { connector: 'send-mail', to: 'message-queue' } }, studio);
  assert.equal(converted.connections.some(connection => connection.id === 'send-mail'), false);
  assert.equal(converted.connectorInstances.some(instance => instance.id === 'send-mail'), true);

  const watched = changeDesign(design, { watch: { component: 'mailer', with: 'heartbeat' } }, studio);
  assert.equal(watched.instances.length, design.instances.length + 1);
  const added = watched.instances.find(instance => !design.instances.some(old => old.id === instance.id));
  assert.equal(watched.types.find(type => type.id === added.type).watch.method, 'heartbeat');
});

test('a list of text edits is one change: only its result must be a design', async () => {
  const { changeDesign } = await spec();
  const studio = await tourStudio();
  const design = changeDesign(studio.parseDesign(shop), [
    { add: 'Component backup : Mailer { WaitingCapacity 8; }', to: 'System' },
    { add: 'Allocate backup To Server;', to: 'Deployment' },
  ], studio);
  assert.equal(design.instances.find(instance => instance.id === 'backup').host, 'Server');
});

test('a component, its type, its host and its allocation can be added to a blank design in any order', async () => {
  const { changeDesign } = await spec();
  const studio = await tourStudio();
  const design = changeDesign(studio.blankDesign(), [
    { add: 'Component mailer : Mailer { WaitingCapacity 8; }', to: 'System' },
    { add: 'ComponentType Mailer { Port send Input Order; On send { Outcome { Probability 1; Duration 600 ms; } } }', to: 'Library' },
    { add: 'Allocate mailer To Mail; Host Mail { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }', to: 'Deployment' },
  ], studio);
  assert.deepEqual(design.types.map(type => type.id), ['Mailer']);
  assert.deepEqual(design.instances.map(instance => [instance.id, instance.host]), [['mailer', 'Mail']]);
});

test('a command in a list sees the text edits before it', async () => {
  const { changeDesign } = await spec();
  const studio = await tourStudio();
  const design = changeDesign(studio.parseDesign(shop), [
    { set: 'Mode queue;', in: 'Connector send-mail' },
    { convert: { connector: 'send-mail', to: 'call' } },
  ], studio);
  assert.equal(design.connections.find(connection => connection.id === 'send-mail').mode, 'call');
});

test('a change that does not parse names the step', async () => {
  const { checkTour, tourScenes, TourError } = await spec();
  const tour = script();
  tour.start = { design: shop };
  tour.steps[0].cues[1].do = [{ change: { set: 'Duration many;', in: 'ComponentType Mailer / On send / Outcome' } }];
  const studio = await tourStudio();
  assert.throws(() => tourScenes(checkTour(tour), studio), error => {
    assert.ok(error instanceof TourError);
    assert.equal(error.where, 'steps[0].cues[1].do[0]');
    return true;
  });
});

test('scenes carry what came before', async () => {
  const { checkTour, tourScenes } = await spec();
  const { openEntry } = await import('../../js/architecture-studio/project-versions.mjs');
  const tour = script();
  tour.start = { design: shop };
  tour.steps[0].cues[0].do = [{ view: 'components' }, { open: { behavior: 'Orders' } }];
  tour.steps[0].cues[1].do = [
    { select: { type: 'Orders' } }, { overlay: { results: 'on' } }, { highlight: { panel: 'properties' }, label: 'What Orders does' },
  ];
  tour.steps[1].cues[0].do = [
    { run: 'simulation' }, { version: { new: 'queued' } }, { change: { set: 'Mode queue;', in: 'Connector send-mail' } },
    { view: 'architecture' },
  ];
  const [look, run] = tourScenes(checkTour(tour), await tourStudio());
  const summary = scene => ({
    view: scene.view, scope: scene.scope, selection: scene.selection, overlays: scene.overlays,
    highlight: scene.highlight, ran: scene.ran, version: openEntry(scene.project).name,
  });

  assert.deepEqual([look.id, run.id], ['look', 'run']);
  assert.deepEqual(summary(look.scenes[0]), {
    view: 'architecture', scope: null, selection: null, overlays: [], highlight: null, ran: false, version: 'main',
  });
  assert.deepEqual(summary(look.scenes[1]), {
    view: 'components', scope: { behavior: 'Orders' }, selection: null, overlays: [], highlight: null, ran: false, version: 'main',
  });
  assert.deepEqual(summary(look.end), {
    view: 'components', scope: { behavior: 'Orders' }, selection: { type: 'Orders' }, overlays: ['results'],
    highlight: { target: { panel: 'properties' }, label: 'What Orders does' }, ran: false, version: 'main',
  });
  assert.deepEqual(summary(run.scenes[0]), { ...summary(look.end), highlight: null });
  assert.deepEqual(summary(run.end), {
    view: 'architecture', scope: null, selection: null, overlays: ['results'], highlight: null, ran: true, version: 'queued',
  });

  const modeIn = (scene, name) => scene.project.versions.find(version => version.name === name).design
    .connections.find(connection => connection.id === 'send-mail').mode;
  assert.equal(modeIn(run.scenes[0], 'main'), 'call');
  assert.equal(modeIn(run.end, 'queued'), 'queue', 'the change goes to the version that is open');
  assert.equal(modeIn(run.end, 'main'), 'call');
});

test('an overlay written as YAML 1.1 reads "on" (true) switches it on', async () => {
  const { checkTour, tourScenes } = await spec();
  const tour = script();
  tour.steps[0].cues[0].do = [{ overlay: { allocation: true } }, { overlay: { results: 'on' } }];
  tour.steps[0].cues[1].do = [{ overlay: { allocation: false } }];
  const [look] = tourScenes(checkTour(tour), await tourStudio());
  assert.deepEqual(look.scenes[1].overlays, ['allocation', 'results']);
  assert.deepEqual(look.end.overlays, ['results']);
});

test('expectations read the design, the run and the scenarios', async () => {
  const { checkExpectations } = await spec();
  const studio = await tourStudio();
  const design = studio.parseDesign(shop);
  const check = (entry, run = {}, scenarioStatus = () => 'Met') => checkExpectations([entry], { design, run, scenarioStatus })[0];

  assert.equal(check({ value: 'design.types.length', equals: 2 }).ok, true);

  const onTime = { value: 'run.workloads.checkout.onTime', equals: 76 };
  assert.equal(check(onTime, { workloads: [{ id: 'checkout', onTime: 76 }] }).ok, true);
  const late = check(onTime, { workloads: [{ id: 'checkout', onTime: 75 }] });
  assert.equal(late.ok, false);
  assert.match(late.message, /75/);
  assert.match(late.message, /76/);

  const uptime = { value: 'run.instances.mailer.availability.uptime.mean', about: 0.87, within: 0.005 };
  const runWithUptime = mean => ({ instances: [{ id: 'mailer', availability: { uptime: { mean } } }] });
  assert.equal(check(uptime, runWithUptime(0.873)).ok, true);
  assert.equal(check(uptime, runWithUptime(0.86)).ok, false);

  assert.equal(check({ scenario: 'QS-1', is: 'Met' }, {}, () => 'Missed').ok, false);

  const nowhere = check({ value: 'run.workloads.none', equals: 1 }, { workloads: [{ id: 'checkout' }] });
  assert.equal(nowhere.ok, false);
  assert.match(nowhere.message, /nothing at "run\.workloads\.none"/);
});

test('given numbers are listed with their unit; bare numbers are refused', async () => {
  const { checkTour, TourError } = await spec();
  const tour = script();
  tour.given = [{ value: 250, unit: 'milliseconds' }, { value: 95, unit: 'percent' }];
  assert.deepEqual(checkTour(tour).given, tour.given);
  for (const given of [[250], [{ value: 250 }], [{ value: '250', unit: 'milliseconds' }], [{ value: 250, unit: ' ' }]]) {
    assert.throws(() => checkTour({ ...script(), given }), error => error instanceof TourError && error.where === 'given');
  }
});

/** A one-step script whose cues say `says` and expect `cueExpects`; the step expects `stepExpect`. */
function numbersScript({ says, cueExpects = [], stepExpect, given = [] }) {
  return {
    version: 1, id: 'numbers', title: 'Numbers', summary: 'Say numbers.', given,
    steps: [{
      id: 'say', title: 'Say', try: 'Try it.', expect: stepExpect,
      cues: says.map((say, index) => ({ id: `cue-${index + 1}`, say, expect: cueExpects[index] })),
    }],
  };
}

const numberFaults = async written => {
  const { checkTour, narrationNumberFaults } = await spec();
  return narrationNumberFaults(checkTour(written));
};

test('narration numbers: a given counts only with its own unit right after it', async () => {
  const given = [{ value: 50, unit: 'milliseconds' }, { value: 2000, unit: 'milliseconds' }, { value: 2, unit: 'seconds' }];
  const mail = [{ value: 'run.workloads.checkout.observations.mailed.latency.meanMs', about: 1400, within: 50 }];
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['It works for 50 milliseconds and starts in 2 seconds.'] })), []);
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['The mail goes out about 2 seconds later.'], cueExpects: [mail] })),
    [], 'the right unit: 2 seconds is a given here');
  assert.deepEqual(await numberFaults(numbersScript({ given: given.slice(0, 2), says: ['The mail goes out about 2 seconds later.'], cueExpects: [mail] })),
    ['say / cue-1: "2 seconds"'], 'a given of another unit (2000 milliseconds) does not cover 2 seconds');
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['For 50 of those milliseconds it is blocked.'] })),
    ['say / cue-1: "50"'], 'a given without its unit right after it does not count');
});

test('narration numbers: a measured number belongs to its own cue\'s expect, or to its step\'s when the cue has none', async () => {
  const uptime = about => [{ value: 'run.instances.mailer.availability.uptime.mean', about, within: 0.005 }];
  const says = ['It is up only 87 percent of the time.', 'Now it is up 87 percent of the time.'];
  assert.deepEqual(await numberFaults(numbersScript({ says, cueExpects: [uptime(0.45), uptime(0.87)] })),
    ['say / cue-1: "87 percent"'], 'another cue\'s value does not count');
  assert.deepEqual(await numberFaults(numbersScript({ says: says.slice(0, 1), cueExpects: [uptime(0.45)], stepExpect: uptime(0.87) })),
    ['say / cue-1: "87 percent"'], 'the step\'s value does not count for a cue with its own expect');
  assert.deepEqual(await numberFaults(numbersScript({ says: says.slice(1), stepExpect: uptime(0.87) })), [],
    'a cue without expect uses its step\'s');
});

test('narration numbers: every number is checked, with or without a unit, but not inside a name', async () => {
  const sent = [{ value: 'run.workloads.checkout.observations.mailed.observed', equals: 418 }];
  const given = [{ value: 600, unit: 'milliseconds' }];
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['Only 417 mails go out, and QS-1 is met.'], cueExpects: [sent] })),
    ['say / cue-1: "417"']);
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['It is blocked 700 for the mailer.'] })), ['say / cue-1: "700"']);
  assert.deepEqual(await numberFaults(numbersScript({ given, says: ['418 mails go out; the mailer works 600 milliseconds.'], cueExpects: [sent] })), []);
});

test('narration numbers: seconds compare with milliseconds, percent with a fraction, thousands and decimals as written', async () => {
  const expect = [
    { value: 'run.workloads.checkout.latency.meanMs', about: 1400, within: 50 },
    { value: 'run.workloads.checkout.deadlineProbability.mean', about: 0.45, within: 0.01 },
    { value: 'run.workloads.checkout.onTime', equals: 1250 },
  ];
  assert.deepEqual(await numberFaults(numbersScript({
    says: ['1,250 orders are on time, 45 percent, about 1.4 seconds each, or 1400 milliseconds.'], cueExpects: [expect],
  })), []);
  assert.deepEqual(await numberFaults(numbersScript({ says: ['About 1.5 seconds each.'], cueExpects: [expect] })),
    ['say / cue-1: "1.5 seconds"'], 'the stated value itself must be the expected value, not a rounding of it');
});

test('narration numbers: a number joined to its unit by a hyphen or written against it is still checked', async () => {
  assert.deepEqual(await numberFaults(numbersScript({ says: ['Each order waits a 7-second delay and a 500ms pause.'] })),
    ['say / cue-1: "7 second"', 'say / cue-1: "500"']);
  const latency = [{ value: 'run.workloads.checkout.latency.meanMs', about: 7000, within: 50 },
    { value: 'run.workloads.checkout.queue.meanMs', equals: 500 }];
  assert.deepEqual(await numberFaults(numbersScript({ says: ['Each order waits a 7-second delay and a 500ms pause.'], cueExpects: [latency] })),
    [], 'a singular second is read in milliseconds too');
  assert.deepEqual(await numberFaults(numbersScript({ given: [{ value: 1, unit: 'second' }], says: ['One order every 1-second tick.'] })), []);
});

test('compare: versions is an action; anything else under compare is refused', async () => {
  const { checkTour, TourError } = await spec();
  const tour = script();
  tour.steps[0].cues[0].do = [{ compare: 'versions' }];
  assert.doesNotThrow(() => checkTour(tour));
  tour.steps[0].cues[0].do = [{ compare: 'everything' }];
  assert.throws(() => checkTour(tour), error => error instanceof TourError && error.where === 'steps[0].cues[0].do[0]');
});

test('results are fresh after a run, a comparison or awaited results, and stale after a change or a new version', async () => {
  const { checkTour, tourScenes } = await spec();
  const tour = script();
  tour.start = { design: shop };
  const mode = value => ({ change: { set: `Mode ${value};`, in: 'Connector send-mail' } });
  tour.steps[0].cues[0].do = [{ run: 'simulation' }];
  tour.steps[0].cues[1].do = [mode('queue')];
  tour.steps[1].cues = [
    { id: 'awaited', say: 'Wait.', do: [{ wait: 'results' }] },
    { id: 'branch', say: 'Branch.', do: [{ version: { new: 'queued' } }] },
    { id: 'compared', say: 'Compare.', do: [{ compare: 'versions' }] },
    { id: 'opened', say: 'Open.', do: [{ version: { open: 'main' } }] },
    { id: 'end', say: 'End.' },
  ];
  const [look, run] = tourScenes(checkTour(tour), await tourStudio());
  assert.deepEqual([look.scenes[0].fresh, look.scenes[1].fresh, look.end.fresh], [false, true, false]);
  assert.deepEqual(run.scenes.map(scene => scene.fresh), [false, true, false, true, false]);
  assert.equal(run.scenes[3].view, 'comparison', 'compare: versions opens the comparison');
  assert.equal(look.end.ran, true, 'ran stays true once a run happened');
});

test('a comparison counts as a run: after compare: versions the scene has ran', async () => {
  const { checkTour, tourScenes } = await spec();
  const tour = script();
  tour.start = { design: shop };
  tour.steps[0].cues[1].do = [{ version: { new: 'queued' } }];
  tour.steps[1].cues = [{ id: 'compared', say: 'Compare.', do: [{ compare: 'versions' }] }];
  const [look, run] = tourScenes(checkTour(tour), await tourStudio());
  assert.equal(look.end.ran, false, 'nothing has run before the comparison');
  assert.equal(run.end.ran, true);
});

test('wait: results needs an earlier run of the open version', async () => {
  const { checkTour, tourScenes, TourError } = await spec();
  const studio = await tourStudio();
  const fault = async (first, second) => {
    const tour = script();
    tour.start = { design: shop };
    tour.steps[0].cues[0].do = first;
    tour.steps[1].cues[0].do = second;
    try {
      tourScenes(checkTour(tour), studio);
      return undefined;
    } catch (error) {
      assert.ok(error instanceof TourError);
      return [error.where, error.message];
    }
  };
  const message = 'wait: results needs an earlier run of this version. Use run: simulation.';
  assert.deepEqual(await fault([], [{ wait: 'results' }]), ['steps[1].cues[0].do[0]', `steps[1].cues[0].do[0]: ${message}`]);
  assert.deepEqual(await fault([{ run: 'simulation' }], [{ version: { new: 'queued' } }, { wait: 'results' }]),
    ['steps[1].cues[0].do[1]', `steps[1].cues[0].do[1]: ${message}`], 'a new version has not been run');
  assert.equal(await fault([{ run: 'simulation' }], [{ change: { set: 'Mode queue;', in: 'Connector send-mail' } }, { wait: 'results' }]),
    undefined);
});

test('compare: versions needs two versions', async () => {
  const { checkTour, tourScenes, TourError } = await spec();
  const tour = script();
  tour.start = { design: shop };
  tour.steps[1].cues[0].do = [{ compare: 'versions' }];
  const studio = await tourStudio();
  assert.throws(() => tourScenes(checkTour(tour), studio), error => error instanceof TourError
    && error.where === 'steps[1].cues[0].do[0]' && /compare: versions needs two versions\./.test(error.message));
});

// The tour's timeline, which seeking moves along.

test('a cue\'s schedule starts each action at its words or after the one before, and waits take their time', async () => {
  const { checkTour, cueSchedule } = await spec();
  const tour = script();
  // 'Sixty orders arrive every minute.': 'every' starts after 17 of its 29 letters.
  const ring = control => ({ highlight: { control } });
  tour.steps[0].cues[0].do = [ring('Run simulation'), { ...ring('Overlays'), at: 'every' }, { wait: 2 }, ring('Menu')];
  const [cue] = checkTour(tour).steps[0].cues;
  const { starts, ends, end } = cueSchedule(cue, 2900);
  assert.deepEqual(starts, [0, 1700, 1700, 3700]);
  assert.deepEqual(ends, [0, 1700, 3700, 3700]);
  assert.equal(end, 3700, 'actions past the narration lengthen the cue');
  assert.equal(cueSchedule(checkTour(script()).steps[0].cues[0], 2900).end, 2900, 'otherwise the narration sets its length');
});

test('a change shown through a form takes its filling-in, ends no sooner than its submit_at words, and the next action starts then', async () => {
  const { checkTour, cueSchedule } = await spec();
  const { formFillMs } = await import('../../js/architecture-studio/tour-form-timing.mjs');
  const scheduleWith = (submitAt, narration) => {
    const tour = script();
    const by = { open: { control: 'Edit' }, fill: [{ field: 'Note', text: 'x' }], submit: { control: 'Save' }, submit_at: submitAt };
    tour.steps[0].cues[0].do = [{ change: { set: 'Mode queue;', in: 'Connector send-mail' }, by }, { highlight: { view: 'results' } }];
    const [cue] = checkTour(tour).steps[0].cues;
    return { schedule: cueSchedule(cue, narration), fill: formFillMs(by) };
  };
  // 'every' starts after 17 of the say's 29 letters: at 17 s of a 29 s narration, after the form's own time.
  const late = scheduleWith('every', 29000);
  assert.ok(late.fill < 17000);
  assert.deepEqual(late.schedule.starts, [0, 17000]);
  assert.deepEqual(late.schedule.ends, [17000, 17000], 'the form waits for its words');
  // In a 2.9 s narration the words come before the form is filled in: the form's time counts.
  const early = scheduleWith('every', 2900);
  assert.deepEqual(early.schedule.ends, [early.fill, early.fill]);
  assert.equal(early.schedule.end, early.fill, 'a form longer than the narration lengthens the cue');
});

test('the timeline lays every cue and its pause after the one before, through all steps', async () => {
  const { checkTour, tourTimeline } = await spec();
  const tour = script();
  tour.steps[0].cues[0].pause_after = 0.5;
  const narration = { first: 1000, second: 2000, third: 4000 };
  const line = tourTimeline(checkTour(tour), cue => ({ narration: narration[cue.id], marks: [] }));
  const pause = 550; // the default pause_after
  assert.deepEqual(line.steps.map(step => [step.start, step.end]), [[0, 1500 + 2000 + pause], [3500 + pause, 3500 + 4000 + 2 * pause]]);
  assert.deepEqual(line.steps[0].cues.map(cue => [cue.start, cue.end]), [[0, 1500], [1500, 3500 + pause]]);
  assert.equal(line.total, 7500 + 2 * pause);
});

test('a place on the timeline is a step, a cue and an offset; a step boundary is the later step, and times clamp', async () => {
  const { checkTour, timelinePlace, tourTimeline } = await spec();
  const tour = script();
  for (const step of tour.steps) for (const cue of step.cues) cue.pause_after = 0;
  const line = tourTimeline(checkTour(tour), () => ({ narration: 1000, marks: [] }));
  assert.deepEqual(timelinePlace(line, 1250), { end: false, stepIndex: 0, cueIndex: 1, offset: 250 });
  assert.deepEqual(timelinePlace(line, 2000), { end: false, stepIndex: 1, cueIndex: 0, offset: 0 });
  assert.deepEqual(timelinePlace(line, -40), { end: false, stepIndex: 0, cueIndex: 0, offset: 0 });
  assert.deepEqual(timelinePlace(line, 3000), { end: true, stepIndex: 1 });
  assert.deepEqual(timelinePlace(line, 9e9), { end: true, stepIndex: 1 });
});

test('the scene within a cue is its starting scene with the actions done so far applied', async () => {
  const { checkTour, sceneWithin, tourScenes } = await spec();
  const studio = await tourStudio();
  const tour = script();
  tour.start = { design: shop };
  tour.steps[0].cues[0].do = [
    { view: 'components' }, { change: { add: 'ComponentType Audit { Port note Input Order; }', to: 'Library' } },
    { highlight: { panel: 'canvas' } }, { run: 'simulation' },
  ];
  const checked = checkTour(tour);
  const scenes = tourScenes(checked, studio);
  const [start] = scenes[0].scenes;
  const cue = checked.steps[0].cues[0];
  const types = scene => scene.project.versions[0].design.types.map(type => type.id).sort();
  assert.deepEqual(sceneWithin(start, cue, 0, studio), start);
  const two = sceneWithin(start, cue, 2, studio);
  assert.equal(two.view, 'components');
  assert.deepEqual(types(two), ['Audit', 'Mailer', 'Orders']);
  assert.equal(two.highlight, null);
  assert.deepEqual(sceneWithin(start, cue, 4, studio), scenes[0].scenes[1], 'all of them make the next cue\'s scene');
  assert.deepEqual(types(start), ['Mailer', 'Orders'], 'the starting scene is not changed');
});
