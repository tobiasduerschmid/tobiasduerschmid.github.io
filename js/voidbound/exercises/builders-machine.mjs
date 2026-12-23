/**
 * Exercise 5, The Builders' Machine, as data: the transfer exercise, without a coach. The student first reads the
 * builders' shell, a design they did not make, then decides who holds the authority to open the shutters of the
 * crew's twelve probes. They write the whole scenario card, commit a plan in their own words, and write their decision
 * record as free text.
 *
 * Predicates take `(products, view)` as in Dead Air. The architectures live in builders-machine-design.mjs, the
 * measuring in builders-machine-measure.mjs and measure-trace.mjs (the probes are measured on a fixed trace, not
 * simulated, and every text that shows one of its numbers says so), and the card and plan forms the shared steps
 * do not build in builders-machine-views.mjs.
 */
import { captain } from '../voyage.mjs';
import { TRACE } from '../measure-trace.mjs';
export { buildersMachineScenario } from './builders-machine-interview.mjs';

const choice = (id, label, feedback, correct = false) => ({ id, label, feedback, correct });
const answeredRight = answer => answer?.correct === true;
const wordCount = text => (text ?? '').trim().split(/\s+/).filter(Boolean).length;
const PROBE_COUNT = TRACE.offsetsMs.length;
const CUT_OFF = TRACE.cutOffProbe;

// ---------------------------------------------------------------- Listen: the student writes the whole card

const hasTime = text => /\d+\s*(ms|milliseconds?|s|seconds?)\b/i.test(text) || /\b(milli)?seconds?\b/i.test(text);
const card = {
  // Every part is typed; the student checks each part against its list and then compares with the crew's card.
  mode: 'write',
  // The crew's card, shown only once the student has written and checked every part.
  statement: 'When the link to the probes drops shortly before a dim, all twelve shutters still open within 20 ms of the dim, ' +
    'and no shutter ever opens at another moment, not even at a time that has since been replaced.',
  given: [
    { id: 'source', label: 'Source', text: 'The shell’s edge, passing between the ship and the probes' },
    { id: 'environment', label: 'Environment', text: 'The next dim of the shell, with the twelve probes around its edge' },
  ],
  title: 'Your scenario card',
  intro: 'Write every part of the card yourself, from what the crew told you. Then check each part against its list.',
  parts: [
    {
      id: 'stimulus', label: 'Stimulus', hint: 'The event the design must cope with, and when it happens',
      model: 'The link to the probes drops shortly before a dim.',
      checklist: [
        { id: 'stimulus-event', text: 'It names one event that happens to the system, not a wish.', holds: text => wordCount(text) >= 3 },
        { id: 'stimulus-when', text: 'It says when the event happens, measured from the dim.', holds: text => /\b(before|after|during|while|at)\b/i.test(text) },
      ],
    },
    {
      id: 'artifact', label: 'Artifact', hint: 'The part of the system that must respond',
      model: 'The probes’ shutters, and whatever tells them when to open.',
      checklist: [{ id: 'artifact-part', text: 'It names the part that must respond, not the whole ship.', holds: text => wordCount(text) >= 2 }],
    },
    {
      id: 'response', label: 'Response', hint: 'What that part must do when the event happens',
      model: 'All twelve shutters open together at the dim, and no shutter opens at any other moment.',
      checklist: [{ id: 'response-what', text: 'It says what must happen, not how to build it.', holds: text => wordCount(text) >= 3 }],
    },
    {
      id: 'measure', label: 'Response measure', hint: 'What a test counts, and the limit it must stay within',
      model: 'Every shutter opens within 20 ms of the dim; none opens at any other moment.',
      checklist: [
        { id: 'measure-counts', text: 'It says what a test counts.', holds: text => wordCount(text) >= 4 },
        { id: 'measure-limit', text: 'It has a limit: a number with its unit.', holds: hasTime },
        { id: 'measure-never', text: 'It says what must never happen, as the captain asked.', holds: text => /\b(no|never|none|not)\b/i.test(text) },
      ],
    },
    {
      id: 'quality', label: 'Quality', hint: 'The quality attribute this card is about',
      model: 'Availability and safety',
      checklist: [{ id: 'quality-named', text: 'It names a quality attribute that fits what the measure counts.', holds: text => wordCount(text) >= 1 }],
    },
  ],
  // What a checked item that its own check does not find in the text says; the student may keep their mark.
  unsure: 'Your text may not say this yet. Read it again, then keep or change your mark.',
  compareLabel: 'Compare with the crew’s card',
  compareIntro: 'The crew’s card, written from the same interviews. Where yours differs, ask whether a test could still fail it. You can change your card.',
  missing: {
    write: part => 'Write the ' + part.toLowerCase() + ' of your card.',
    check: part => 'Check every item under the ' + part.toLowerCase() + '.',
    compare: 'Compare your card with the crew’s.',
  },
};
const written = products => products.card.written ?? null;
const partWritten = (products, part) => wordCount(written(products)?.parts?.[part.id]) >= 1;
const partChecked = (products, part) => part.checklist.every(item => written(products)?.marked?.includes(item.id));
const cardWritten = products => card.parts.every(part => partWritten(products, part) && partChecked(products, part));
const cardCompared = products => cardWritten(products) && written(products)?.compared === true;

// ---------------------------------------------------------------- Diagnose: reading the builders' shell

const diagnose = {
  prediction: {
    id: 'prediction',
    prompt: 'Ring B’s computers lose power for 200 ms. What happens to ring A’s mirrors meanwhile?',
    choices: [
      choice('keeps-turning', 'Ring A keeps turning its mirrors, as before.',
        'Right. Each plate of ring A senses and decides on its own computer, and nothing in ring A waits for ring B.', true),
      choice('stops', 'Ring A stops too.',
        'Ring A’s plates sense and turn on their own computers. A rule in ring A hears only from its own ring, and nothing in it waits for ring B.'),
      choice('takes-over', 'Ring A takes over ring B’s mirrors.',
        'No plate can turn another plate’s mirrors: each mirror drive takes its turns only from its own plate’s rule.'),
    ],
  },
  // The run of the shell, simulated by the Studio. The probes' design as found takes no part in it.
  run: { id: 'run-shell', label: 'Cut ring B’s power', stimulusId: 'ring-b-power', optionId: 'central', regionLabel: 'The builders’ shell with ring B’s power cut' },
};

diagnose.questions = [
  {
    id: 'between',
    prompt: 'Between the plates, which style does the shell’s control follow?',
    choices: [
      choice('peer-to-peer', 'Peer-to-peer: equal parts, each telling another and hearing from another',
        'Right. Every plate runs the same rule, tells one neighbour and hears from another, and no part gives the others orders.', true),
      choice('central', 'Central control: one part decides, and the others carry out its orders',
        'Nothing in this design gives another part orders: a rule only tells its neighbour where its plate is, and every plate runs the same rule.'),
      choice('one-loop', 'One process-control loop for the whole shell',
        'There is a loop, but one per plate: each plate’s own sensor, rule and mirror drive. No loop spans the shell.'),
    ],
  },
  {
    id: 'inside',
    prompt: 'Inside one plate, which style do its sensor, rule and mirror drive follow?',
    choices: [
      choice('process-control', 'Process control: a sensor measures, a controller decides, an actuator acts',
        'Right. The sensor measures the plate’s position, the rule decides, the mirror drive acts, and the mirrors’ new position is the next measurement: the cabin air loop of Dead Air, once per plate.', true),
      choice('peer-to-peer', 'Peer-to-peer',
        'That is how the plates talk to one another. Inside one plate, the three parts do different jobs in a loop.'),
      choice('central', 'Central control',
        'Inside a plate the rule decides for its own mirror drive only. The question is what shape the three parts make together.'),
    ],
  },
  {
    id: 'tactic',
    prompt: 'Which tactic from Dead Air do you see in the shell?',
    choices: [
      choice('redundancy', 'Redundancy: many parts do the same job on their own computers',
        'Right. Ring A kept turning while ring B was dark: many copies of the same job, none sharing the other’s power, as your controllers did on two rails in Dead Air.', true),
      choice('heartbeat', 'A heartbeat: a watchdog notices when a part falls silent',
        'The plates tell a neighbour their position, but nothing in the shell watches for silence, and nothing takes over when a plate goes quiet.'),
      choice('warm-spare', 'A warm spare that takes over when the primary stops',
        'No plate stands by: every plate works all the time, on its own mirrors.'),
    ],
  },
  {
    id: 'blocker',
    prompt: 'What could stop every plate at once?',
    choices: [
      choice('shared-rule', 'A flaw in the rule that every plate runs',
        'Right. Every plate runs the same rule, so one mistake in it is in all of them at once. One shared thing is one shared way to fail, as the shared rail was in Dead Air.', true),
      choice('ring-power', 'One ring losing its power',
        'You have just watched that: ring A kept turning while ring B was dark.'),
      choice('silent-neighbour', 'A plate that stops telling its neighbour',
        'The neighbour’s rule hears nothing new, but its own sensor still measures and its own drive still turns its mirrors.'),
    ],
  },
];
const diagnoseAnswer = (products, id) => products.diagnose.questions?.[id];
// The Now line for each of Diagnose's questions while it is open.
const diagnoseNow = {
  between: 'name the style between the plates',
  inside: 'name the style inside one plate',
  tactic: 'name the tactic from Dead Air you see in the shell',
  blocker: 'name what could stop every plate at once',
};

// ---------------------------------------------------------------- Options and Design

const options = [
  { id: 'central', label: 'Central: live commands' },
  { id: 'central-versioned', label: 'Central: live commands that carry a version' },
  { id: 'delegated-no-expiry', label: 'Delegated: a plan with a version, without an expiry time' },
  {
    id: 'delegated', label: 'Delegated: a plan with a version and an expiry time',
    decision: 'Delegate the opening to the probes: the ship sends each probe a plan with a version and an expiry time ahead of the dim, ' +
      'each probe opens its own shutter by its own clock, and a probe whose plan has expired keeps its shutter closed and reports why.',
  },
];

// The plan, before anything reacts: one line in the student's own words (builders-machine-views.mjs).
const plan = {
  kind: 'free',
  title: 'Your plan',
  intro: 'Before the Studio and the probe tests react, commit your plan in one line.',
  label: 'Your plan, in one line: which design, and why',
  hint: 'The design you will build first, and the reason for it',
  commitLabel: 'Commit my plan',
  reviseLabel: 'Revise my plan',
  missing: 'Write which design you will build, and why, in at least five words.',
  committed: 'Plan committed. You can change the design now, and the probe tests run on every change you make.',
  minWords: 5,
  /** The plan as one line, as Design, Decide and the ship log show it. */
  sentence: committedPlan => committedPlan?.text ?? '',
  // A free-text plan is not graded, so it never counts as having said why the design passes.
  saysWhy: () => false,
};
const latestPlan = products => products.design.plans?.at(-1) ?? null;

const stimuli = [
  { id: 'link-fails', label: 'Cut the link 250 ms before the dim' },
  { id: 'late-command', label: 'Deliver last count’s command 500 ms before the dim' },
  { id: 'cut-off-probe', label: `Cut probe ${CUT_OFF} off before this count’s command or plan reaches it` },
  // Diagnose's run of the shell, measured for Diagnose only.
  { id: 'ring-b-power', label: 'Cut ring B’s power in the shell', further: true },
];
const cardStimuli = stimuli.filter(stimulus => !stimulus.further).map(stimulus => stimulus.id);
// Every card test ran on the student's current design.
const ranAllTests = products => cardStimuli.every(stimulusId => (products.design.runs ?? [])
  .some(run => run.optionId === products.design.optionId && run.stimulusId === stimulusId));

const design = {
  plan,
  tasks: [
    {
      id: 'authority',
      now: 'choose who holds the authority to open the shutters, and run the three tests',
      text: 'Choose who holds the authority to open the shutters, and run the three tests on your design. All three must pass.',
      done: products => products.design.meetsCard === true && ranAllTests(products),
    },
  ],
  controls: [],
  // No coach: no hint, no card, no Show me.
  stuck: null,
  // The same decisions as the Studio's: who sends the command that opens a shutter, and what it carries.
  simpleControls: [
    {
      id: 'authority', legend: 'Who holds the authority to open the shutters',
      choices: [
        { id: 'central', label: 'Central: the ship sends each shutter its command live' },
        { id: 'delegated', label: 'Delegated: each probe holds a plan and opens its own shutter' },
      ],
    },
    {
      id: 'versions', legend: 'With central control, each command carries a version',
      choices: [{ id: 'on', label: 'Yes' }, { id: 'off', label: 'No' }],
    },
    {
      id: 'expiry', legend: 'With delegated control, each plan carries an expiry time',
      choices: [{ id: 'on', label: 'Yes' }, { id: 'off', label: 'No' }],
    },
  ],
  why: {
    prompt: 'Your design passes all three tests. Why do all twelve shutters open when the link fails?',
    choices: [
      choice('holds-plan', 'Each probe already holds the plan and opens its own shutter, so nothing has to cross the link at the dim.',
        'Right. The authority to act reached every probe before the link dropped.', true),
      choice('version', 'The plan carries a version.',
        'A version tells a newer plan from an older one. It does not get anything across a link that is down.'),
      choice('clocks', 'The probes’ clocks agree within 10 ms.',
        'They do, and that keeps the twelve together. But the clocks matter only because each probe acts on its own: a live command would not need them.'),
    ],
  },
  notes: [],
};

// ---------------------------------------------------------------- Decide

const FIXED = '(fixed trace)';
const columns = [
  {
    id: 'link-fails', quality: 'Availability', scenario: 'The link fails 250 ms before the dim ' + FIXED, evidence: 'measured',
    cell(all) {
      const { onTime } = all['link-fails'];
      return { value: `${onTime} of ${PROBE_COUNT} open on time`, rank: PROBE_COUNT - onTime };
    },
  },
  {
    id: 'late-command', quality: 'Safety', scenario: 'Last count’s command arrives 500 ms before the dim ' + FIXED, evidence: 'measured',
    cell(all) {
      const { wrongMoment } = all['late-command'];
      return { value: wrongMoment ? `${wrongMoment} open 500 ms early` : 'No shutter acts on it', rank: wrongMoment };
    },
  },
  {
    id: 'cut-off', quality: 'Safety', scenario: `Probe ${CUT_OFF} is cut off before this count’s command or plan reaches it ` + FIXED, evidence: 'measured',
    cell(all) {
      const run = all['cut-off-probe'];
      const probe = run.outcomes.find(item => item.probe === CUT_OFF);
      const others = `${run.onTime} others on time`;
      if (probe.outcome === 'wrong-moment') return { value: `Probe ${CUT_OFF} opens ${probe.atMs} ms after the dim; ${others}`, rank: run.wrongMoment };
      if (probe.outcome === 'rests') return { value: `Probe ${CUT_OFF} stays closed and reports why later; ${others}`, rank: 0 };
      return { value: `Probe ${CUT_OFF} gets no command and stays closed; ${others}`, rank: 0 };
    },
  },
  {
    id: 'change-late', quality: 'Changeability', scenario: 'Changing the time at the last moment', evidence: 'argued',
    cell(all, option) {
      return option.id.startsWith('central')
        ? { value: 'Possible while the link is up', rank: 0 }
        : { value: 'Not possible once a probe is cut off', rank: 1 };
    },
  },
];

// The exercises file's "What the exercise never claims", in the words the student reads under the table.
const neverClaims = 'What this exercise never claims: that a change or a cancellation reaches a probe that is cut off; ' +
  'that a shutter opened when no report came back from it; that the delegated design is safe beyond the three tests on this trace; ' +
  'or that the builders’ shell cannot fail. One rule that every plate runs is one shared way to be wrong, as the shared rail was in Dead Air.';

const record = {
  title: 'Decision record',
  mechanism: 'What decides the card: what each probe already holds when its link drops. A live command cannot cross a link that is down; ' +
    'a plan the probe already holds can, and its version and expiry time keep the probe from acting on an old one.',
  fields: [
    {
      id: 'free',
      label: 'Your decision in your own words. Name the cause, cite a number and say whether it was measured on the trace, counted or argued, ' +
        'name the cost and who pays it, and say what would make you reverse the decision.',
      lineLabel: 'In your words',
      placeholder: 'Your reasons for this decision, in at least 15 words',
      problems(value) {
        if (!value.trim()) return ['Write your decision in your own words.'];
        if (wordCount(value) < 15) return ['Write at least 15 words: the cause, a number, the cost and who pays it, and when you would reverse it.'];
        return [];
      },
    },
  ],
};

// ---------------------------------------------------------------- Guard

// Every text of Guard is built from `words`, builders-machine-entry.mjs guardWords(design): `{ probe, atMs }`, the
// probe Kite's patch leaves holding last count's plan and the ship time its shutter opens on the fixed trace.
const guard = {
  // Kite's patch and correction are new lines, on screen as text until the story script is recorded; his check
  // question is the one he recorded for Dead Air.
  unrecorded: true,
  patchText: () => 'I sent the probes the plan with a version but without an expiry time, so a probe that misses an update still has something to do. ' +
    'On the fixed trace, I cut the link 250 ms before the dim and all twelve opened.',
  checkQuestion: 'Which check should I run before we go live?',
  brokenLine: {
    prompt: 'Which line of your decision record does Kite’s patch break?',
    correct: 'decision',
    feedback: {
      scenario: 'The driver still says what the crew needs. The patch changes the design underneath it.',
      decision: 'Your decision gave every plan an expiry time, so a probe never acts on a plan that has run out. The patch sends plans without one.',
      mechanism: 'That line explains what decides the card, and it still holds. The patch takes away the expiry time the line relies on, by changing your decision.',
      alternatives: 'That line lists the designs you did not choose. The patch changes the one you did.',
      free: 'Your own words still stand. What the patch breaks is the decision they explain.',
    },
  },
  checks: () => [
    { id: 'link', label: 'Cut the link 250 ms before the dim', stimulusId: 'link-fails', right: false },
    { id: 'late', label: 'Deliver last count’s command 500 ms before the dim', stimulusId: 'late-command', right: false },
    { id: 'cut-off', label: 'Cut one probe off before the new plan reaches it, and run to the dim', stimulusId: 'cut-off-probe', right: true },
  ],
  weakPassed: () => 'Passed on the fixed trace. This check never leaves a probe holding last count’s plan. Here is the test it missed.',
  missedStimulus: () => 'cut-off-probe',
  chooseAnother: 'Choose another check.',
  rightFailed: ({ probe, atMs }) => `Failed on the fixed trace: probe ${probe} opened ${atMs} ms after the dim, on a plan that had been replaced.`,
  repairLabel: 'Ask Kite to repair',
  repairPassed: ({ probe }) => `Kite’s repair passed on the fixed trace: probe ${probe}, cut off, keeps its shutter closed and will report why when its link returns.`,
  diffUnavailable: 'The Python preview is unavailable. In Studio’s Architecture view, compare what the coordinator sends: PlanWithExpiry in your design, Plan in Kite’s patch.',
  correction: () => 'You caught a plan that never expires. Every plan carries its expiry time again, and a probe that is cut off keeps its shutter closed and reports why once it can.',
};

// ---------------------------------------------------------------- Steps

const whySaid = products => answeredRight(products.design.why);
const diagnoseQuestionIds = diagnose.questions.map(question => question.id);

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: products => cardCompared(products),
    next(products, view) {
      if (!view?.heard?.size) return { text: 'ask the crew about the probes', where: 'Crew interviews' };
      const open = card.parts.find(part => !partWritten(products, part));
      if (open) return { text: 'write the ' + open.label.toLowerCase() + ' of your scenario card', where: 'Scenario card' };
      const unchecked = card.parts.find(part => !partChecked(products, part));
      if (unchecked) return { text: 'check every item under the ' + unchecked.label.toLowerCase(), where: 'Scenario card' };
      if (!cardCompared(products)) return { text: 'compare your card with the crew’s', where: 'Scenario card' };
      return null;
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true &&
      diagnoseQuestionIds.every(id => answeredRight(diagnoseAnswer(products, id))),
    next(products) {
      const d = products.diagnose;
      if (d.prediction === null) return { text: 'read the shell, then predict what ring A does when ring B loses power', where: 'Diagnose' };
      if (!d.ranBroken) return { text: 'cut ring B’s power', where: 'Diagnose' };
      const open = diagnose.questions.find(question => !answeredRight(diagnoseAnswer(products, question.id)));
      if (open) return { text: diagnoseNow[open.id], where: 'Diagnose' };
      return null;
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => latestPlan(products) !== null && products.design.optionId !== null &&
      design.tasks.every(task => task.done(products, view)) && whySaid(products),
    next(products, view) {
      if (!latestPlan(products)) return { text: 'commit your plan in one line: which design, and why', where: 'Design' };
      const open = design.tasks.find(task => !task.done(products, view));
      if (open) return { text: open.now, where: 'Design' };
      if (!whySaid(products)) return { text: 'say why your design keeps all twelve shutters on time', where: 'Design' };
      return null;
    },
  },
  {
    id: 'decide', label: 'Decide',
    done: ({ design: chosen, decide }) => decide.record !== null && decide.record.optionId === chosen.optionId && decide.sheetWritten === true,
    next() {
      return { text: 'read your row of the table, then write your decision record in your own words', where: 'Decide' };
    },
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'cut-off' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      if (g.checks.some(check => check.checkId === 'cut-off' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

const words = {
  listenIntro: 'Back at the shell: the builders’ plates, all around the star. The crew has twelve probes out at the shell’s edge to watch the plates during the next dim. ' +
    'There is no coach this time. Ask the crew what they need, then write the scenario card yourself.',
  diagnoseIntro: 'The crew has rebuilt the shell’s control from Sophia’s scans, and you read it before anything runs. ' +
    'The shell has eight plates in two rings of four, ring A and ring B. Each plate has its own computer with three parts: a sensor that measures where the plate’s mirrors point, ' +
    'a rule that decides when to turn them, and a mirror drive that turns them. Every plate runs the same rule, and each plate’s rule tells the next plate’s rule in its ring where its mirrors point.',
  designIntro: 'Now the twelve probes. Decide who holds the authority to open their shutters. With central control, the ship sends each shutter its command live, 100 ms before the dim, so that it arrives at the dim. ' +
    'With delegated control, the ship sends each probe a plan a minute ahead, and each probe opens its own shutter by its own clock. ' +
    `The ship plans each count of the star: this count’s plan is version ${TRACE.current.version}, and last count’s, 19 minutes ago, was version ${TRACE.previous.version}. ` +
    'Make your choices with the simple controls; the Studio shows the structure of the design you choose. ' +
    'The probe tests are calculated on a fixed trace, not simulated: Architecture Studio has no clocks.',
  stimulusGroupLabel: 'Test to run on the fixed trace',
  decideIntro: 'Your design and the others, tested on the fixed trace. Read your own row, then write your decision record in your own words.',
};

export const buildersMachine = {
  id: 'builders-machine', number: 5, title: 'The Builders’ Machine', objective: 'Catch the next dim with all twelve probes',
  // The bridge before the exercise: new text, read on screen until the story script is recorded.
  bridge: {
    speaker: captain,
    dialogue: 'All 24 aboard. Before we turn for home, Sophia wants one more look at the plates around the star. Our twelve probes are out there, and the next dim is coming. Mara has a question for you first.',
    recap: 'Both pods are docked, and all 24 of us are aboard. The crew has twelve probes out among the plates to watch them during the next dim.',
  },
  style: ['peer-to-peer', 'client-server'], missionIndex: 4, words,
  card, diagnose, stimuli, design, options, record, guard, steps,
  questions: [
    ['diagnose', 'prediction'], ...diagnoseQuestionIds.map(id => ['diagnose', 'questions', id]),
    ['design', 'why'], ['guard', 'brokenLine'],
  ],
  studio: { startView: 'deployment-diagram' },
  sampleWords: { probe: CUT_OFF, atMs: 299 },
  console: {
    visibleAtStart: [],
    // Exercise 5 brings back every part of the console not yet back, at once (design section 22, rule 6).
    revealAllAtOnce: true,
    reveals: [{
      id: 'builders-machine-whole-console', moment: 'step-open:diagnose', parts: ['all-remaining'], highlight: null, task: 'between', style: 'line',
      kite: 'The whole console is back online. Everything you used is where you left it, and the rest is yours to explore.',
    }],
  },
  table: {
    columns,
    notes: [
      'The first three columns are calculated on one fixed trace, not simulated: Architecture Studio has no clocks. The probe instrument’s “What this assumes” lists the trace.',
      'A probe acts on the newest plan it holds; a central probe acts on every command that reaches it, unless the command carries a version it has already obeyed.',
      neverClaims,
    ],
  },
  handbook: {
    arrivals: {
      listen: ['scenario'],
      diagnoseLoop: ['process-control', 'heartbeat'],
      afterDiagnose: ['peer-to-peer'],
      design: [],
      decide: ['delegated-authority', 'safe-default', 'trade-off'],
    },
    needed: ['peer-to-peer', 'delegated-authority', 'safe-default'],
    movedLessons: [],
    cards: [
      {
        id: 'peer-to-peer', term: 'Peer-to-peer',
        definition: 'Equal components, usually of one type, each of which both asks other components and answers them. There is no central server.',
        example: 'The builders’ shell: every plate runs the same rule, tells the next plate in its ring where it is, and turns its own mirrors.',
        promotes: 'Availability and growth: no single point of failure, and every new peer adds capacity.',
        costs: 'Finding other peers, keeping shared data consistent and trusting other peers get harder, and one rule shared by every peer is one shared way to be wrong.',
        usedBy: [], book: 'SEBook/architectural_styles/catalog.html#peer-to-peer',
      },
      {
        id: 'delegated-authority', term: 'Delegated authority', alsoCalled: 'Bounded authorisation',
        definition: 'A central part hands a remote part the authority to act on its own: a plan with a version, so the newest plan wins, and an expiry time, after which the authority ends.',
        example: 'The ship sends each probe plan 7 a minute ahead; each probe opens its own shutter by its own clock, and a probe whose plan has expired keeps its shutter closed.',
        promotes: 'Availability when the link fails: the remote part needs nothing more from the centre at the moment it acts.',
        costs: 'Once a probe is cut off, nobody can change or cancel its plan. The plan can only be as right as it was when it was sent.',
        usedBy: ['delegated'], book: 'SEBook/architectural_tactics.html#availability-tactics',
      },
      {
        id: 'safe-default', term: 'Safe default', alsoCalled: 'Fail safe',
        definition: 'What a component does when it cannot be sure it may act: the action that does least harm, chosen in advance.',
        example: 'A probe whose plan has expired keeps its shutter closed and reports why: missing a dim is better than pointing the sensor into the full star.',
        costs: 'The component does nothing useful while it waits, and someone has to notice and decide again.',
        usedBy: ['delegated'], book: 'SEBook/architectural_tactics.html#recover-from-faults',
      },
    ],
  },
  checkIns: {
    askedBy: 'engineer',
    framing: {
      overload: 'Before we read the builders’ machine, one thing from docking.',
      queue: 'And one more about that single processor.',
    },
  },
  checkInsOnFinish: [{ lesson: 'delegated', due: 'debrief' }],
  checks: [{
    id: 'delegated', title: 'Delegated authority',
    prompt: 'A rover is given a drive plan valid until noon. Its radio fails at eleven. At one, it still has the plan. What should it do?',
    choices: [
      { label: 'Stay put and report that its plan expired.', correct: true, feedback: 'Right. The plan’s authority ended at noon, so the rover does the least harmful thing and says why.' },
      { label: 'Finish the plan.', correct: false, feedback: 'The plan’s authority ended at noon; acting on it now is acting on nobody’s orders.' },
      { label: 'Drive back to base.', correct: false, feedback: 'That is a new action nobody authorised either. The safe default is to stop.' },
    ],
  }],
  finished: { text: 'The Builders’ Machine is done. Continue to the bridge.', where: 'Bridge' },
};
