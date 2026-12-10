// The guided tour's actions through the Studio's own controls (package B of the teaching redesign, rules W1–W8 of
// docs/superpowers/specs/2026-12-08-architecture-studio-tour-teaching-design.md): the script's new targets, actions and
// fill entries, the controls each action presses, where the words of a form's fields fall, and the teaching rules'
// checks. Pressing in the live Studio is covered by tests/architecture-studio-tour-controls.spec.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const spec = () => import('../../js/architecture-studio/tour-spec.mjs');
const timing = () => import('../../js/architecture-studio/tour-form-timing.mjs');

/** A one-cue tour saying `say` with the actions `actions`; `extra` adds to the script. */
function tour(say, actions, extra = {}) {
  return {
    version: 1, id: 'controls', title: 'Controls', summary: 'Press the controls.', ...extra,
    steps: [{ id: 'one', title: 'One', try: 'Try it.', cues: [{ id: 'cue', say, do: actions }] }],
  };
}

const fault = async (script, where, message) => {
  const { checkTour, TourError } = await spec();
  assert.throws(() => checkTour(script), error => error instanceof TourError && error.where === where && message.test(error.message));
};

test('the new targets are accepted: a path step, a card, a table row and cell, a requirement, a scenario, a port, in', async () => {
  const { checkTour } = await spec();
  const targets = [
    { path: 'Workload' }, { path: 'summary' }, { card: 'Introduce concurrency' },
    { region: 'Where the time goes', row: 'checkout' }, { region: 'Quality attributes by version', row: 'QS-1', cell: 'queued' },
    { requirement: 'FR-2' }, { scenario: 'QS-1' }, { port: 'checkout.mail' }, { control: 'Results', in: 'Show from other views' },
  ];
  const checked = checkTour(tour('Look here.', targets.map(highlight => ({ highlight }))));
  assert.deepEqual(checked.steps[0].cues[0].do.map(entry => entry.highlight), targets);
});

test('a row belongs to a region and a cell to a row', async () => {
  await fault(tour('Look.', [{ highlight: { control: 'Run', row: 'x' } }]), 'steps[0].cues[0].do[0].row', /Only a region has a row/);
  await fault(tour('Look.', [{ highlight: { region: 'Results', cell: 'x' } }]), 'steps[0].cues[0].do[0].cell', /in a row/);
});

test('press is an action of its own, of any target; select takes a requirement or a scenario', async () => {
  const { checkTour, tourScenes } = await spec();
  const { tourStudio } = require('./helpers/architecture-studio-tour-studio');
  const checked = checkTour(tour('We press it.', [
    { press: { control: 'Tactic catalog' } }, { press: { port: 'checkout.charge' }, at: 'press' }, { select: { scenario: 'QS-1' }, at: 'it' },
  ]));
  const [step] = tourScenes(checked, await tourStudio());
  assert.deepEqual(step.end.selection, { scenario: 'QS-1' }, 'a press changes no scene; a select does');
  await fault(tour('We press it.', [{ press: 'Run' }]), 'steps[0].cues[0].do[0]', /Write the control to press as a map/);
});

test('by belongs to actions that press controls; a fill entry may look, press any target, and carry at and unspoken', async () => {
  const { checkTour } = await spec();
  const by = { open: { control: 'Version' }, fill: [
    { look: 'Versions', at: 'Its list' }, { press: { port: 'a.b' }, unspoken: 'shown, not named' }, { press: 'Run and compare', at: 'press Run' },
  ] };
  checkTour(tour('We press the Version control. Its list shows two. We press Run and compare.', [{ compare: 'versions', by, at: 'We press' }]));
  await fault(tour('Wait.', [{ wait: 1, by }]), 'steps[0].cues[0].do[0].by', /Only change, view, select, run, overlay, version, compare/);
  await fault(tour('Look.', [{ view: 'results', by: { fill: [{ look: 'X', field: 'Y' }] } }]), 'steps[0].cues[0].do[0].by.fill[0]', /names one thing, alone/);
  await fault(tour('Look.', [{ view: 'results', unspoken: 3 }]), 'steps[0].cues[0].do[0].unspoken', /why/);
});

test('a fill entry\'s words follow the action\'s own, may be the same words, and must be in order', async () => {
  const { checkTour, actionAnchors } = await spec();
  const say = 'We press Edit. Under Name we type it. Under Note we type more. We press Save.';
  const by = { fill: [{ press: 'Edit', at: 'We press Edit' }, { field: 'Name', text: 'x', at: 'Under Name' },
    { field: 'Note', text: 'y', at: 'Under Note' }], submit: { control: 'Save' }, submit_at: 'We press Save' };
  const checked = checkTour(tour(say, [{ change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' }, by, at: 'We press Edit' }]));
  const [anchors] = actionAnchors(checked.steps[0].cues[0], 1000);
  assert.deepEqual([anchors.at.start, ...anchors.fill.map(anchor => anchor.start), anchors.submit.start],
    [0, 0, say.indexOf('Under Name'), say.indexOf('Under Note'), say.indexOf('We press Save')]);
  const swapped = { ...by, fill: [by.fill[0], by.fill[2], by.fill[1]] };
  await fault(tour(say, [{ change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' }, by: swapped, at: 'We press Edit' }]),
    'steps[0].cues[0].do[0].by.fill[2].at', /"Under Name" does not occur/);
});

test('each action presses its own controls, and a by of its own replaces them', async () => {
  const { controlPath } = await spec();
  const presses = entry => controlPath(entry)?.fill.map(item => item.press ?? item.field);
  assert.deepEqual(presses({ view: 'results' }), [{ view: 'results' }]);
  assert.deepEqual(presses({ select: { component: 'checkout' } }), [{ component: 'checkout' }]);
  assert.deepEqual(presses({ run: 'simulation' }), ['Run simulation']);
  assert.deepEqual(presses({ overlay: { results: true } }), ['Overlays', 'Results', undefined], 'then Overlays is closed');
  assert.deepEqual(presses({ compare: 'versions' }), ['Version', 'Compare versions', 'Run and compare']);
  assert.deepEqual(presses({ version: { open: 'main' } }), ['Version', 'main']);
  const made = controlPath({ version: { new: 'queued' } });
  assert.deepEqual([made.open, presses({ version: { new: 'queued' } }), made.submit],
    [{ control: 'Menu' }, ['New version from this one', 'Version name'], { control: 'Create version' }]);
  assert.equal(controlPath({ highlight: { control: 'Run' } }), null);
  assert.equal(controlPath({ select: 'none' }), null);
  const by = { open: { control: 'Back to the diagram' } };
  assert.equal(controlPath({ view: 'architecture', by }), by);
});

test('the schedule times every press and places each fill entry on its words, and the timeline keeps them for a seek', async () => {
  const { checkTour, cueSchedule, tourTimeline } = await spec();
  const { lookBeforeMs, afterOpenMs } = await timing();
  const say = 'aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii jjjj';
  const by = { fill: [{ press: 'Edit', at: 'cccc' }, { press: 'Save', at: 'gggg' }] };
  const actions = [{ view: 'results' }, { highlight: { control: 'Edit' }, at: 'aaaa' }, { select: { component: 'a' }, by, at: 'bbbb' }];
  const [cue] = checkTour(tour(say, actions)).steps[0].cues;
  const { starts, ends, entries, late } = cueSchedule(cue, 10000);
  const press = lookBeforeMs + afterOpenMs;
  // The view's press (1.4 s) pushes the ring on "aaaa" (0 s) and the select on "bbbb" (1 s) back to 1.4 s; the select's
  // entries are on their words, "cccc" at 2 s and "gggg" at 6 s.
  assert.deepEqual(starts, [0, press, press]);
  assert.deepEqual(entries, [[0], null, [2000, 6000]]);
  assert.deepEqual(ends, [press, press, 6000 + press]);
  assert.deepEqual(late.map(({ index, by: ms }) => [index, Math.round(ms)]), [[1, press], [2, press - 1000]]);
  const line = tourTimeline(checkTour(tour(say, cue.do)), () => ({ narration: 10000, marks: [] }));
  assert.deepEqual(line.steps[0].cues[0].entries, entries);
});

// The teaching rules, for scripts that declare them.

const clean = tour('We press Results. Under Where the time goes, the row checkout waits.', [
  { view: 'results', at: 'We press Results' },
  { highlight: { region: 'Where the time goes', row: 'checkout' }, at: 'the row checkout' },
], { rules: 'teaching' });

test('a clean cue keeps the teaching rules, and a script without rules: teaching is not checked', async () => {
  const { checkTour, teachingRuleFaults } = await spec();
  assert.deepEqual(teachingRuleFaults(checkTour(clean)), []);
  await fault({ ...clean, rules: 'strict' }, 'rules', /teaching/);
  const unruled = structuredClone(clean);
  delete unruled.rules;
  unruled.steps[0].cues[0].do[1].at = undefined;
  assert.deepEqual(teachingRuleFaults(checkTour(unruled)), []);
});

test('an action after a cue\'s first without words is a fault', async () => {
  const { checkTour, teachingRuleFaults } = await spec();
  const script = structuredClone(clean);
  delete script.steps[0].cues[0].do[1].at;
  assert.deepEqual(teachingRuleFaults(checkTour(script)), ['one / cue / do[1] (highlight): starts on no words; give it an at.']);
});

test('a ringed or pressed control the narration does not name is a fault, unless the entry says why', async () => {
  const { checkTour, teachingRuleFaults } = await spec();
  const script = structuredClone(clean);
  script.steps[0].cues[0].do.push({ press: { port: 'checkout.charge' }, at: 'waits' });
  assert.deepEqual(teachingRuleFaults(checkTour(script)),
    ['one / cue / do[2] (press): the narration does not name "charge", which it rings or presses.']);
  script.steps[0].cues[0].do[2].unspoken = 'the subtitle shows it';
  assert.deepEqual(teachingRuleFaults(checkTour(script)), []);
  // A field's unit in brackets is not spoken: "Interval (ms)" is named by "Interval".
  const field = tour('Under Interval we type 500.', [{ change: { set: 'Interval 500 ms;', in: 'Workload w' },
    by: { fill: [{ field: 'Interval (ms)', text: '500' }] } }], { rules: 'teaching' });
  assert.deepEqual(teachingRuleFaults(checkTour(field)), []);
});

test('an action still running when the next one\'s words come, and editing that overruns the speech, are faults', async () => {
  const { checkTour, teachingRuleFaults, narrationSeconds } = await spec();
  // Two views pressed on neighbouring words: the first press (1.4 s) still runs when the second's words come.
  const say = 'We press Results and Architecture.';
  const crowded = checkTour(tour(say, [{ view: 'results', at: 'We press' }, { view: 'architecture', at: 'Architecture' }], { rules: 'teaching' }));
  const faults = teachingRuleFaults(crowded);
  assert.equal(faults.length, 1);
  assert.match(faults[0], /^one \/ cue \/ do\[1\] \(view\): starts \d\.\d\d s after its words "Architecture"/);
  // Three presses (4.2 s) under a sentence of 1.5 s end more than a second after it.
  const short = 'We press Results.';
  assert.equal(narrationSeconds(short), 1.5);
  const by = { fill: [{ press: 'Menu', unspoken: 'a test' }, { press: 'Results' }, { press: 'Results' }] };
  const long = checkTour(tour(short, [{ view: 'results', by }], { rules: 'teaching' }));
  assert.deepEqual(teachingRuleFaults(long), ['one / cue: its editing ends 2.70 s after its speech.']);
});

// What is open at a moment: the scene says it, derived from the actions up to there, so a seek, a step chosen, Replay
// step or a reload brings the Studio back to it (tour-host.mjs show, editor-tour.mjs reopening what the scene lists).

/** A tour from `start` whose one step has the cues `cues` ({ say, do }), and its scenes. */
async function scenesOf(start, cues) {
  const { checkTour, tourScenes } = await spec();
  const { tourStudio } = require('./helpers/architecture-studio-tour-studio');
  const script = tour('x', [], { start });
  script.steps[0].cues = cues.map((cue, index) => ({ id: `c${index}`, ...cue }));
  return tourScenes(checkTour(script), await tourStudio())[0];
}

const twoTypes = `System "S" { Library {
  ComponentType Checkout { Port place Input Event; Port charge Output Event; On place { Outcome { Probability 1; Duration 50 ms; Emit charge; } } }
  ComponentType Payment { Port charge Input Event; Port charged Output Event; On charge { Outcome { Probability 1; Duration 250 ms; Emit charged; } } }
} Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }`;
const host1 = 'Host Host1 { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }';

test('an element a press makes is selected, as the Studio selects it; a rename keeps it selected', async () => {
  const { scenes, end } = await scenesOf({ design: twoTypes, view: 'architecture' }, [
    { say: 'We press Add Checkout.', do: [{ change: [{ add: 'Component checkout1 : Checkout { WaitingCapacity 8; }', to: 'System' },
      { add: `${host1} Allocate checkout1 To Host1;`, to: 'Deployment' }], by: { open: { control: 'Add Checkout' } } }] },
    { say: 'We name it checkout.', do: [{ change: [{ replace: 'Component checkout1 :', with: 'Component checkout :' },
      { replace: 'Allocate checkout1 To', with: 'Allocate checkout To' }], by: { fill: [{ field: 'Instance ID', text: 'checkout' }] } }] },
    { say: 'Payment is placed the same way, here.', do: [{ change: [{ add: 'Component payment : Payment { WaitingCapacity 8; }', to: 'System' },
      { add: 'Allocate payment To Host1;', to: 'Deployment' }] }] },
  ]);
  assert.deepEqual(scenes[1].selection, { component: 'checkout1' }, 'Add Checkout selects the component it places');
  assert.deepEqual(scenes[2].selection, { component: 'checkout' }, 'the rename keeps it selected under its new name');
  assert.deepEqual(end.selection, { component: 'checkout' }, 'a change applied at once selects nothing');
});

test('a disclosure the tour opens stays open in the scene until it is closed, its box closed, or the view changes', async () => {
  const { scenes, end } = await scenesOf({ design: twoTypes, view: 'architecture' }, [
    { say: 'We open Components and Ports.', do: [{ press: { control: 'Components', in: 'Add to' } }, { press: { control: 'Ports' } }] },
    { say: 'We close Components.', do: [{ press: { control: 'Close Components' } }] },
    { say: 'We open Overlays, and close it.', do: [{ press: { control: 'Overlays' } }, { press: { control: 'Tactic catalog' } }, { change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' },
      by: { fill: [{ close: 'Overlays' }] } }] },
    { say: 'We press Requirements.', do: [{ view: 'requirements' }] },
  ]);
  assert.deepEqual(scenes[1].opened, [{ control: 'Components', in: 'Add to' }, { control: 'Ports' }]);
  assert.deepEqual(scenes[2].opened, [{ control: 'Ports' }], 'Close Components closes the box Components opened');
  assert.deepEqual(scenes[3].opened, [{ control: 'Ports' }, { control: 'Tactic catalog' }], 'a close closes what it names');
  assert.deepEqual(end.opened, [], 'another view shows none of them');
});

test('a form saved as a whole, a view press and a select leave nothing open of their own', async () => {
  const { end } = await scenesOf({ design: twoTypes, view: 'architecture' }, [
    { say: 'We add a version.', do: [{ version: { new: 'queued' } }, { view: 'architecture' }, { select: { type: 'Payment' } }] },
  ]);
  assert.deepEqual(end.opened, []);
  assert.deepEqual(end.selection, { type: 'Payment' });
});

test('a requirement or scenario its form saves is selected, as the Requirements list selects it', async () => {
  const { end } = await scenesOf({ view: 'requirements' }, [
    { say: 'We save FR-1.', do: [{ change: { add: 'Requirement FR-1 { Title "X"; }', to: 'Review' },
      by: { open: { control: '+ Functional requirement' }, fill: [{ field: 'Title', text: 'X' }], submit: { control: 'Save functional requirement' } } }] },
  ]);
  assert.deepEqual(end.selection, { requirement: 'FR-1' });
});

test('an element pressed in a form\'s presses is selected, as its press selects it', async () => {
  const { end } = await scenesOf({ view: 'requirements', design: `System "S" { Library { } Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } Review { Requirement FR-1 { Title "X"; } Requirement FR-2 { Title "Y"; } } }` }, [
    { say: 'We select FR-1 and edit it.', do: [{ change: { replace: 'Title "X";', with: 'Title "Z";' },
      by: { fill: [{ press: { requirement: 'FR-1' } }, { press: 'Edit' }, { field: 'Title', text: 'Z' }], submit: { control: 'Save' } } }] },
  ]);
  assert.deepEqual(end.selection, { requirement: 'FR-1' });
});

test('selecting another element closes what was opened in Properties', async () => {
  const { end } = await scenesOf({ design: twoTypes, view: 'components' }, [
    { say: 'We select Checkout and open Ports, then select Payment.', do: [{ select: { type: 'Checkout' } }, { press: { control: 'Ports' } },
      { select: { type: 'Payment' } }] },
  ]);
  assert.deepEqual(end.opened, []);
});
