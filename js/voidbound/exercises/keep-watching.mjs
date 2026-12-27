/**
 * Exercise 3, Keep Watching the Star, as data: the two scenario cards (the student writes the timeliness measure and
 * compares it with a model answer), Diagnose's prediction and blocker, the plan that marks each connection, the
 * coach's tasks and controls, the quality impact table's columns, the decision record, Guard's words and the steps.
 *
 * Predicates take `(products, view)` as in dead-air.mjs. This module stays free of Architecture Studio and of the
 * page: the designs live in keep-watching-design.mjs, the measuring in measure-stream.mjs, and the card and plan
 * the shared steps do not build in keep-watching-views.mjs.
 */
import { pilot } from '../voyage.mjs';
import { keepWatchingScenario } from './keep-watching-interview.mjs';

export { keepWatchingScenario };

const choice = (id, label, feedback, correct = false) => ({ id, label, feedback, correct });
const answeredRight = answer => answer?.correct === true;
const seconds = ms => (ms / 1000).toFixed(1);
const PASSING = ['publish-subscribe', 'dispatcher-queues'];
const HOLDS_READINGS = ['publish-subscribe', 'dispatcher-queues'];

// ---------------------------------------------------------------- Listen

const timelinessMeasure = 'Every guidance update is at most 200 ms old, and no gap between updates exceeds 200 ms.';
const completenessMeasure = 'Every reading is in the archive within 5 seconds of capture, none missing.';

const card = {
  // The student writes the timeliness card's response measure and compares it with a model answer; Sophia's
  // completeness card is given in full. keep-watching-views.mjs builds both.
  mode: 'type-and-compare',
  quotesNeeded: 1,
  title: 'Two scenario cards',
  statement: 'When the archive drive stops for two seconds while the ship follows the beam, every guidance update is at most ' +
    '200 ms old with no gap between updates over 200 ms, and every reading is in the archive within 5 seconds of capture, none missing.',
  given: [
    { id: 'source', label: 'Source', text: 'The archive drive' },
    { id: 'environment', label: 'Environment', text: 'Following the beam, with the collector taking 20 readings a second' },
  ],
  // The order the Now line asks for quotes in: Malik first, whose words every student knows to look for.
  parts: [
    {
      id: 'artifact', label: 'Artifact', quotes: 'kw-light-need',
      text: 'The way each reading travels from the collector to guidance and to the archive',
      ask: 'ask Malik what guidance needs from the light',
    },
    {
      id: 'stimulus', label: 'Stimulus', quotes: 'kw-archive-stops', chosenBy: 'stimulus', text: null,
      ask: 'ask Mara whether the archive ever stops',
    },
    {
      id: 'response', label: 'Response', quotes: 'kw-every-reading',
      text: 'Guidance keeps steering by new readings, and the archive keeps every reading.',
      ask: 'ask Sophia what the archive needs from the light',
    },
    {
      // The model answers of both cards together, as the Studio's Architecture review records the measure.
      id: 'measure', label: 'Response measure', quotes: 'kw-light-need', written: true,
      text: timelinessMeasure + ' ' + completenessMeasure,
      ask: 'ask Malik what guidance needs from the light',
    },
  ],
  stimulus: {
    prompt: 'Stimulus: what must the readings get through?',
    source: 'kw-archive-stops',
    whoKnows: 'Mara knows the archive drive. Ask her whether it ever stops.',
    choices: [
      choice('stall', 'The archive stalls: its drive stops for about two seconds to recalibrate.',
        'Right. The stall is the event both cards must survive, and a test can make it happen at a set time.', true),
      choice('display-froze', 'Guidance’s display freezes.',
        'That is what Malik saw yesterday, the response gone wrong. The stimulus is the event that caused it, and the card asks the design to absorb that event.'),
      choice('new-reading', 'The collector takes a reading.',
        'That happens twenty times a second whatever the design. The card needs the unusual event the readings must get through.'),
    ],
  },
  // The measure the student types, compared with a model answer item by item; nothing grades the student's words.
  measure: {
    label: 'Response measure',
    hint: 'What a test of guidance would count, with its limit and unit',
    prompt: 'Write the response measure of Malik’s card in your own words: what must a test of guidance count, and against which limit?',
    whoKnows: 'The numbers in this measure come from Malik. Ask him what guidance needs from the light.',
    compareLabel: 'Compare with the model answer',
    modelLabel: 'Model answer',
    modelAnswer: timelinessMeasure,
    checklistLegend: 'Mark each line your measure meets. You can revise it first.',
    checklist: [
      { id: 'counted', text: 'Names what a test counts: how old a reading is, or the gap between updates', lacks: 'what a test counts', holds: text => /\b(old|age|gap)/i.test(text) },
      { id: 'limit', text: 'Gives a limit with a unit', lacks: 'a limit with a unit', holds: text => /\d+\s*(ms|milliseconds?|s|seconds?)\b/i.test(text) },
      { id: 'both', text: 'Covers both: how old a reading is and the gap between updates', lacks: 'one of the two: how old a reading is, or the gap between updates', holds: text => /\b(old|age)/i.test(text) && /\b(gap|between)/i.test(text) },
    ],
    useLabel: 'Put the model answer on the card',
    missing: 'Write a response measure first, then compare it with the model answer.',
    // Feedback starts from the mark the student gave: an item they left open, or one they marked that their words lack.
    leftOut: item => 'Yours leaves out ' + item.lacks + '. The model answer has it.',
    markedButMissing: item => 'You marked “' + item.text + '”, and the words you wrote do not show it yet. Compare them with the model answer.',
    kept: 'Your words are kept in your decision record. The card now carries the model answer, so every run is checked against the same limit.',
  },
  quality: {
    prompt: 'Quality: which quality is Malik’s card about?',
    choices: [
      choice('timeliness', 'Timeliness',
        'Right. The card asks how fresh guidance’s readings are: how old a reading is when guidance uses it. Timeliness is a kind of performance.', true),
      choice('completeness', 'Completeness',
        'That is Sophia’s card. Malik does not need every reading; he needs a new one often enough.'),
      choice('availability', 'Availability',
        'Availability asks whether a service keeps working after a fault. Guidance keeps working here; what fails is how old its readings are.'),
    ],
  },
  // The card view's own words (keep-watching-views.mjs), around the parts above.
  screen: {
    termBefore: 'Each card is a ', termText: 'quality attribute scenario', termAfter: '. A test can fail it.',
    firstTitle: 'Malik’s card',
    firstTitleNamed: quality => quality + ', from Malik',
    fill: ask => 'To fill this part, ' + ask + '.',
    noQuote: ask => 'No crew quote backs this part yet. To find one, ' + ask + '.',
    chooseStimulus: 'Choose the stimulus below.',
    writeMeasure: 'Write it below.',
    nameQuality: 'Name it below once the measure is on the card.',
    sameStimulus: 'The same stimulus as Malik’s card.',
    needQuote: ask => 'The cards need a crew quote: ' + ask + '.',
    stimulusMissing: 'Choose the stimulus both cards must survive.',
    measureMissing: 'Write the response measure and compare it with the model answer.',
    qualityMissing: 'Name the quality of Malik’s card.',
  },
  // Sophia's card, given in full once the first card has its measure.
  second: {
    title: 'Completeness, from Sophia',
    quotes: 'kw-every-reading',
    measure: completenessMeasure,
    quality: 'Completeness',
    note: 'Sophia’s card is given in full: it shares the stimulus and holds the archive to its own limit.',
  },
};

// ---------------------------------------------------------------- Diagnose

const diagnose = {
  prediction: {
    id: 'prediction',
    prompt: 'The archive recalibrates for two seconds at second 1. What does guidance do?',
    choices: [
      choice('keeps-updating', 'It keeps updating; the archive is a different component.',
        'They are different components, but one dispatcher serves both and waits for each reply in turn.'),
      choice('waits-then-catches-up', 'It gets nothing new for about two seconds, then works through the readings that waited.',
        'Right. The dispatcher waits for the archive’s reply before it calls guidance, so guidance gets the readings that waited late, oldest first.', true),
      choice('stops-for-good', 'It stops for good.',
        'When the archive resumes, the dispatcher’s waiting readings go through. Guidance gets them late, not never.'),
    ],
  },
  run: { id: 'run-broken', label: 'Run the archive’s stall', stimulusId: 'stall', optionId: 'as-found', regionLabel: 'The archive’s stall, design as found' },
  questions: [
    {
      id: 'blocker',
      prompt: 'Why does the archive’s stall reach guidance?',
      choices: [
        choice('dispatcher-waits', 'The dispatcher waits for the archive’s reply, so guidance waits with it.',
          'Right. A call makes its sender wait, so whatever stops the archive stops everything behind the dispatcher.', true),
        choice('guidance-slow', 'Guidance is too slow.',
          'Guidance takes 10 ms per reading; it sat idle for two seconds.'),
        choice('queue-small', 'The archive’s queue is too small.',
          'The archive held its readings; nothing was lost. The time went into waiting.'),
      ],
    },
  ],
};

// ---------------------------------------------------------------- Options and Design

const options = [
  { id: 'as-found', label: 'The dispatcher calls the archive, then guidance (as found)' },
  { id: 'reordered', label: 'The dispatcher calls guidance, then the archive' },
  {
    id: 'publish-subscribe', label: 'Publish–subscribe, each consumer with its own queue of 64',
    decision: 'Publish every reading to the archive and guidance as subscribers, each with a queue of 64 of its own, so nothing on guidance’s way waits for the archive.',
  },
  {
    id: 'dispatcher-queues', label: 'The dispatcher with a queue of 64 for each consumer',
    decision: 'Keep the dispatcher, and give the archive and guidance each a queue of 64 that drops the newest reading when full, so the dispatcher never waits for either.',
  },
];

// The plan marks, for each consumer, the connection that brings it readings. keep-watching-views.mjs builds it.
const SENDER_WAITS = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }];
const WHEN_FULL = [
  { id: 'wait', label: 'the sender waits' },
  { id: 'drop-newest', label: 'the new reading is dropped' },
  { id: 'drop-oldest', label: 'the oldest is dropped' },
];
const CONNECTIONS = [{ id: 'archive', label: 'The connection that brings the archive its readings' }, { id: 'guidance', label: 'The connection that brings guidance its readings' }];
const markText = (mark = {}) => `the sender ${mark.waits === 'yes' ? 'waits' : 'does not wait'}, it holds ${mark.holds} ${mark.holds === 1 ? 'reading' : 'readings'}, and when it is full ${WHEN_FULL.find(item => item.id === mark.whenFull)?.label ?? 'nothing is said'}`;

const plan = {
  kind: 'mark-connections',
  title: 'Your plan',
  intro: 'Before you change anything, plan the two connections your design will have: the one that brings the archive its readings and the one that brings guidance its readings. The Studio and the instrument stay still until you commit.',
  connections: CONNECTIONS,
  fields: {
    waits: { legend: 'Does the sender wait while this connection delivers a reading?', choices: SENDER_WAITS },
    holds: { label: 'How many readings can it hold?', hint: 'Readings it can hold before it is full' },
    whenFull: { legend: 'When it is full', choices: WHEN_FULL },
  },
  commitLabel: 'Commit my plan',
  reviseLabel: 'Revise my plan',
  missing: 'Mark all three for both connections, then commit.',
  holdsProblem: 'Write how many readings it can hold as a whole number, 0 or more.',
  committed: 'Plan committed. You can change the design now, and the stream instrument runs every change you make.',
  compareTitle: 'Your plan against your design',
  /** The plan as one line, as the coach, Decide and the ship log show it. */
  sentence: plan => CONNECTIONS.map(connection => (connection.id === 'archive' ? 'To the archive: ' : 'To guidance: ') + markText(plan?.[connection.id]) + '.').join(' '),
  /** One sentence per connection comparing the plan with the design as built (`built` from the entry's `marksOf`). */
  compare: (plan, built) => CONNECTIONS.map(connection => {
    const name = connection.id === 'archive' ? 'the archive' : 'guidance';
    const mine = plan?.[connection.id];
    const actual = built?.[connection.id];
    if (!actual) return `To ${name}: build your design to compare it with your plan.`;
    const same = mine && ['waits', 'holds', 'whenFull'].every(key => mine[key] === actual[key]);
    return same ? `To ${name}: built as you planned.` : `To ${name}: you planned that ${markText(mine)}; in your design ${markText(actual)}.`;
  }),
};
const latestPlan = products => products.design.plans?.at(-1) ?? null;

const design = {
  plan,
  tasks: [
    {
      id: 'connections', now: 'open a connection’s properties and set how it behaves when full',
      text: 'Open a connection’s properties and set how it behaves when full.',
      aside: 'Guidance and the archive are joined to the dispatcher by its two calls; the Studio draws each as a line.',
      // A design whose consumers get their readings through connections that hold them.
      done: products => HOLDS_READINGS.includes(products.design.optionId),
    },
    {
      id: 'fresh', now: 'make guidance stay fresh through the stall, with the archive complete',
      text: 'Make a design whose guidance stays fresh through the stall, with the archive complete.',
      done: products => products.design.meetsCard === true,
    },
    {
      id: 'style', now: 'claim a style for your design and run the style check',
      text: 'Claim a style for your design and run the style check.',
      // The design holds its claim; the entry's controlValues reads the Studio's check of it.
      done: products => products.design.meetsCard === true && products.design.controls?.styleCheck === 'passes',
    },
  ],
  // The style the student claims for the design, applied to it as a style claim; the Studio's check reads it.
  controls: [{
    id: 'style',
    prompt: 'The style you claim for your design',
    choices: [
      { id: 'call-return', label: 'Call–return' },
      { id: 'publish-subscribe', label: 'Publish–subscribe' },
      { id: 'asynchronous-messaging', label: 'Asynchronous messaging: queues between senders and receivers' },
    ],
    cards: [{ card: 'call-return', text: 'call–return' }, { card: 'publish-subscribe', text: 'publish–subscribe' }],
  }],
  // On a narrow screen the connections are chosen here, each the same design the Studio would build.
  simpleControls: [{
    id: 'delivery',
    legend: 'How readings reach guidance and the archive',
    choices: [
      { id: 'as-found', label: 'The dispatcher calls the archive, then guidance' },
      { id: 'reordered', label: 'Swap the order of the dispatcher’s calls' },
      { id: 'publish-subscribe', label: 'Publish readings to subscribers, each with its own queue' },
      { id: 'dispatcher-queues', label: 'Give each consumer its own queue behind the dispatcher' },
    ],
  }],
  stuck: {
    hint: 'Follow one reading from the collector to guidance while the archive stalls. Where does it wait, and for whom?',
    card: 'introduce-concurrency',
    showMeLabel: 'Show me',
    showMe: { connections: { applyOption: 'publish-subscribe' }, fresh: { applyOption: 'publish-subscribe' }, style: { focusControl: 'style' } },
  },
  why: {
    prompt: 'Your design passes. Why does guidance stay fresh in it?',
    choices: [
      choice('nothing-waits', 'Nothing between the collector and guidance waits for the archive.',
        'Right. The archive still stops for two seconds, and its readings wait in its own queue; guidance’s readings never queue behind them.', true),
      choice('the-style', 'It is publish–subscribe.',
        'The name alone does not keep guidance fresh: the dispatcher with its own queues passes too. What matters is whether anything on guidance’s way waits for the archive.'),
      choice('archive-faster', 'The archive is faster.',
        'The archive’s speed is fixed; it still stops for two seconds.'),
    ],
  },
};

// ---------------------------------------------------------------- Decide

const columns = [
  {
    id: 'fresh', quality: 'Timeliness', scenario: 'Guidance stays fresh through the stall', evidence: 'measured',
    cell({ stall }) {
      const fresh = stall.worstAgeMs !== null && stall.worstAgeMs <= 200 && stall.gapBoundMs !== null && stall.gapBoundMs <= 200;
      return fresh ? { value: 'Yes', rank: stall.worstAgeMs } : { value: 'No: readings up to ' + seconds(stall.worstAgeMs) + ' s old', rank: stall.worstAgeMs };
    },
  },
  {
    id: 'complete', quality: 'Completeness', scenario: 'The archive gets every reading through the stall', evidence: 'measured',
    cell({ stall }) {
      if (stall.missingArchive) return { value: 'No: ' + stall.missingArchive + ' lost', rank: 1e6 + stall.missingArchive };
      return { value: 'Yes, worst reading ' + seconds(stall.worstArchiveDelayMs) + ' s late', rank: stall.worstArchiveDelayMs };
    },
  },
  {
    // Counted from the structure: the existing component types a third consumer edits (measure-stream.mjs measureAll).
    id: 'third-consumer', quality: 'Modifiability', scenario: 'Adding a third consumer', evidence: 'counted',
    cell({ stall: { edited } }) {
      return { value: edited.length ? edited.length + ' existing component edited' : 'No existing component edited', rank: edited.length };
    },
    predict: {
      choices: [{ id: 'none', label: 'No existing component' }, { id: 'one', label: 'One existing component' }],
      correct: optionId => (optionId === 'publish-subscribe' ? 'none' : 'one'),
    },
  },
];

const record = {
  title: 'Decision record',
  mechanism: 'What blocked the measure: the dispatcher waited for the archive’s reply before it called guidance, so the archive’s stall reached guidance. Your design removes that wait.',
  cost: {
    label: 'The cost you accept, with a number from your row of the table',
    placeholder: 'What your design gives up against the other design that meets both cards',
    askForNumber: 'Which number in your row of the table shows this cost? Add it, or save again to keep your words.',
  },
  evidence: {
    id: 'evidence-run',
    prompt: 'Which of your runs could have proved this decision wrong?',
    right: 'Right. That run stalled the archive under your own design, and it could have shown guidance going stale or a reading lost. It did not.',
    wrong: label => 'That run tested ' + label + ', not your design, so nothing it showed could prove your decision wrong.',
    // A run with no stall cannot fail any of the designs (runChoices needs `stimulus.cannotFail`; see the entry).
    cannotFail: 'A run with no stall could not have failed your design; every design passes it. The stall run could.',
  },
  revisitLegend: 'Reverse this decision if',
};

const revisit = [
  // 64 places fill at 60 a second in and 40 out, 20 a second net: 64 / 20 = 3.2 s.
  { id: 'faster-readings', label: 'Readings rise to 60 a second for longer than 3.2 seconds', evidence: 'comes due', survives: () => false },
  { id: 'fourth-consumer', label: 'A fourth consumer joins', evidence: 'counted', survives: optionId => optionId === 'publish-subscribe' },
  { id: 'long-stall', label: 'The archive stalls for 4 seconds', evidence: 'measured', survives: () => false },
];

// ---------------------------------------------------------------- Guard

// Every text of Guard is built from one `words` object, keep-watching-entry.mjs guardWords(design, controls):
// `{ consumers, fullAfter, worstAge, freshAge }` for the student's design and Kite's patch of it.
const guard = {
  // Kite's Guard lines are new, on screen as text until the story script is recorded.
  unrecorded: true,
  patchText: () => 'I made the readings publish–subscribe through a broker in front of both consumers. It waits when a queue is full, ' +
    'so no reading is ever dropped, and I shrank the archive’s queue to 16 to save memory. Every reading still reached the archive in my test.',
  checkQuestion: 'Which check should I run before we go live?',
  brokenLine: {
    prompt: 'Which line of your decision record does Kite’s patch break?',
    correct: 'decision',
    feedback: {
      scenario: 'The driver still says what Malik and Sophia need. The patch changes the design underneath it.',
      decision: 'Your decision kept anything on guidance’s way from waiting for the archive. A broker that waits when the archive’s queue is full brings that wait back.',
      mechanism: 'That line is what you found in Diagnose about the design as found, and it is still true. The patch brings the wait back by undoing your decision.',
      alternatives: 'The alternative is still the other design that meets both cards. The patch changes your own design.',
      costs: 'The cost you accepted is unchanged. What the patch breaks is the decision itself.',
      evidence: 'Your run still shows your design meeting both cards. Kite’s patch is a different design, and nobody has stalled its archive yet.',
      revisit: 'That line names what would make you reverse the decision, and none of it happened. Kite changed the design, not the ship.',
    },
  },
  checks: () => [
    { id: 'calm', label: 'Run normal collection with no stall', stimulusId: 'calm', right: false },
    {
      id: 'complete', label: 'Check that every reading reaches the archive during the stall', right: false,
      run: (model, entry) => entry.measuring.measure(model, { stimulusId: 'stall' }).missingArchive === 0,
    },
    { id: 'stall', label: 'Replay the stall and read guidance’s worst age', stimulusId: 'stall', right: true },
  ],
  weakPassed: () => 'Passed. This check never asks how old guidance’s readings get while the archive stalls. Here is the stall it missed.',
  missedStimulus: () => 'stall',
  chooseAnother: 'Choose another check.',
  rightFailed: ({ fullAfter, worstAge }) => `Failed: after the archive’s queue filled, about ${fullAfter} s into the stall, guidance’s readings were up to ${worstAge} old. ` +
    'Kite called his broker publish–subscribe; the Studio’s style check disagrees too, because a channel that waits is not the style’s channel.',
  repairLabel: 'Ask Kite to repair',
  repairPassed: ({ freshAge }) => `Kite’s repair passed: through the stall guidance’s readings were at most ${freshAge} old, and the archive lost none.`,
  diffUnavailable: 'The Python preview is unavailable. Compare the connections in Studio’s Architecture view.',
  correction: () => 'You caught a broker that waits. Each consumer has its own queue of 64 again, and guidance stayed fresh through the stall.',
};

// ---------------------------------------------------------------- Steps

const enoughQuotes = view => card.parts.filter(part => view.pins.has(part.quotes)).length >= card.quotesNeeded;
const measureWritten = products => answeredRight(products.card.measure) && Boolean(products.card.written?.measure?.trim());
const diagnoseWhere = 'Diagnose';

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: (products, view) => enoughQuotes(view) && answeredRight(products.card.stimulus) && measureWritten(products) && answeredRight(products.card.quality),
    next(products, view) {
      if (!enoughQuotes(view)) return { text: card.parts.find(part => !view.pins.has(part.quotes)).ask, where: 'Crew interviews' };
      if (!answeredRight(products.card.stimulus)) return { text: 'choose the stimulus both cards must survive', where: 'Scenario cards' };
      if (!measureWritten(products)) return { text: 'write the response measure of Malik’s card and compare it with the model answer', where: 'Scenario cards' };
      if (!answeredRight(products.card.quality)) return { text: 'name the quality of Malik’s card', where: 'Scenario cards' };
      return null;
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true && answeredRight(products.diagnose.questions?.blocker),
    next(products) {
      const d = products.diagnose;
      if (d.prediction === null) return { text: 'predict what guidance does while the archive stalls', where: diagnoseWhere };
      if (!d.ranBroken) return { text: 'run the archive’s stall', where: diagnoseWhere };
      return { text: 'say why the archive’s stall reaches guidance', where: diagnoseWhere };
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => latestPlan(products) !== null && products.design.optionId !== null &&
      design.tasks.every(task => task.done(products, view)) && answeredRight(products.design.why),
    next(products, view) {
      if (!latestPlan(products)) return { text: 'commit a plan: mark the connection to each consumer', where: 'Coach panel' };
      const open = design.tasks.find(task => !task.done(products, view));
      if (open) return { text: open.now, where: 'Coach panel' };
      return { text: 'say why guidance stays fresh in your design', where: 'Coach panel' };
    },
  },
  {
    id: 'decide', label: 'Decide',
    done: ({ design: chosen, decide }) => decide.record !== null && decide.record.optionId === chosen.optionId &&
      typeof decide.record.cost === 'string' && decide.sheetWritten === true,
    next: () => ({ text: 'write the cost you accept and complete your decision record', where: 'Decide' }),
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'stall' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      if (g.checks.some(check => check.checkId === 'stall' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

const words = {
  listenIntro: 'The mirrors throw the star’s light somewhere, and the ship follows the beam. Malik steers by its readings; Sophia keeps every one in her archive. Pin at least one crew quote in the crew interviews, then build their two scenario cards.',
  diagnoseIntro: 'Before anything changes, find out what the archive’s stall does to guidance. In the design as found, a dispatcher takes each reading from the collector and calls the archive, then guidance. A call makes the dispatcher wait for the reply before it does anything else.',
  designIntro: 'Guidance and the archive are the two consumers of the readings. Plan the connection that brings each its readings, then build a design that meets both cards in Architecture Studio or with simple controls. The coach beside the Studio lists what to do.',
  decideIntro: 'Your design and the others, measured against both cards. Read your own row, then write what your decision costs.',
  stimulusGroupLabel: 'What to run',
};

const stimuli = [
  { id: 'stall', label: 'Run the archive’s stall' },
  // Every design passes a run with no stall, so it cannot prove a decision wrong.
  { id: 'calm', label: 'Run normal collection, no stall', cannotFail: true },
  { id: 'long-stall', label: 'The archive stalls for four seconds', further: true },
];

design.notes = [];

export const keepWatching = {
  id: 'keep-watching', number: 3, title: 'Keep Watching the Star', objective: 'Follow the beam', style: ['call-return', 'publish-subscribe'],
  // The bridge before the exercise: new text, read on screen until the story script is recorded.
  bridge: {
    speaker: pilot,
    dialogue: 'If the plates are mirrors, all that light is going somewhere, and I’m taking us after the beam. Two teams are ready to take the survey pods down to the planet once we’re back.',
    recap: 'The plates stayed cold under the heat camera: they are mirrors. The light they throw goes somewhere, and Malik is flying the Stargazer after the beam. Two teams wait to take the survey pods down to the planet.',
  },
  missionIndex: 2, words,
  card, diagnose, stimuli, design, options, record, revisit, guard, steps,
  questions: [
    ['card', 'stimulus'], ['card', 'quality'], ['diagnose', 'prediction'], ['diagnose', 'questions', 'blocker'],
    ['design', 'why'], ['decide', 'evidenceRun'], ['guard', 'brokenLine'],
  ],
  studio: { startView: 'topology' },
  sampleWords: { consumers: ['archive', 'guidance'], fullAfter: '0.9', worstAge: '1,135 ms', freshAge: '10 ms' },
  console: {
    visibleAtStart: [],
    moments: ['task-open:connections', 'task-open:style'],
    // Queue depth over time (R3.2) waits for the Studio's feature: its reveal is added when the Studio branch merges.
    reveals: [
      {
        id: 'keep-watching-connection-properties', moment: 'task-open:connections', parts: ['connection-properties'],
        highlight: 'connection-properties', task: 'connections', style: 'line',
        kite: 'A connection’s properties say whether the sender waits, how many readings it holds, and what happens when it is full. Open one now and set how it behaves when full.',
      },
      {
        id: 'keep-watching-style-check', moment: 'task-open:style', parts: ['style-check'], highlight: 'style-check', task: 'style', style: 'line',
        kite: 'The style check reads your connections and says whether they follow the style you claim. Claim a style for your design and run it.',
      },
    ],
  },
  table: {
    columns,
    notes: [
      'The archive’s stall is a recalibration job that holds it for two seconds; readings wait for it.',
      'Freshness comes from the connection; who has to know the consumers comes from the style. The dispatcher with its own queues meets both cards too: it differs from publish–subscribe in the last column only.',
      'The third consumer is the bridge display. The count is of the existing component types the Studio shows as changed when it is added.',
    ],
  },
  handbook: {
    arrivals: {
      listen: ['scenario'],
      afterDiagnose: ['call-return'],
      design: ['publish-subscribe', 'introduce-concurrency', 'bound-queue-sizes'],
      decide: ['safe-to-repeat'],
    },
    needed: ['call-return', 'publish-subscribe', 'bound-queue-sizes', 'introduce-concurrency'],
    movedLessons: ['retry'],
    cards: [
      {
        id: 'call-return', term: 'Call–return', alsoCalled: 'Blocking call',
        definition: 'The caller hands work to the callee and waits until it is done before it does anything else.',
        example: 'A galley computer asks the pantry for the day’s stock and waits for the answer before it prints the menu. While the pantry counts, nothing prints.',
        promotes: 'The simplest connection to reason about: when the call returns, the work is done.',
        costs: 'The caller’s time includes the callee’s, so a callee that stops holds up the caller and everything behind it.',
        usedBy: ['as-found', 'reordered'], book: 'SEBook/architecture/connectors.html#blocking-call',
      },
      {
        id: 'publish-subscribe', term: 'Publish–subscribe', alsoCalled: 'Event-based style',
        definition: 'A publisher announces each event to a channel and moves on; every subscriber that registered for it receives it. Publishers and subscribers do not know each other.',
        example: 'The galley announces “dinner served”; the dining-room screens and the stock counter each subscribe, and a new screen joins without anyone editing the galley.',
        promotes: 'Extensibility: a new subscriber joins without an edit to the publisher. A slow subscriber does not hold up the publisher or the others, as long as publishing does not wait.',
        costs: 'The publisher never learns who received an event, and the order of events is harder to test.',
        usedBy: ['publish-subscribe'], book: 'SEBook/architectural_styles/pubsub.html#the-essence-of-publish-subscribe',
      },
      {
        id: 'introduce-concurrency', term: 'Introduce concurrency',
        definition: 'Process independent work in parallel, so that work waiting for one thing no longer blocks other work.',
        example: 'The medical bay sends a blood sample to three analysers at once instead of one after another.',
        promotes: 'Response time, where much of it was spent waiting.',
        costs: 'Simplicity and testability: parallel paths can interfere, and once they exist something must decide which work goes next.',
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#introduce-concurrency',
      },
      {
        id: 'bound-queue-sizes', term: 'Bound queue sizes',
        definition: 'Set how many requests may wait for a resource, and decide what happens when the queue is full: refuse, drop, or make the sender wait.',
        example: 'The ship’s printer holds at most 50 jobs; a 51st is refused with “printer busy”.',
        promotes: 'Memory stays bounded, and a long wait is replaced by a clear refusal.',
        costs: 'A small queue keeps waits short but loses or refuses more; a large one loses less but lets work wait longer.',
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#bound-queue-sizes',
      },
      {
        id: 'safe-to-repeat', term: 'Safe to repeat', alsoCalled: 'Idempotence',
        definition: 'A receiver that can get the same message twice handles it so that the second copy has no further effect.',
        example: 'The archive keeps each reading’s source and sequence number, so a reading delivered again after a stall is stored once.',
        promotes: 'A sender can deliver again after a stall or a lost reply without doubling the record.',
        costs: 'The receiver must remember what it has seen for as long as a repeat can arrive.',
        usedBy: [], book: 'SEBook/architectural_tactics.html#retry',
      },
    ],
  },
  checkIns: {
    askedBy: 'sophia',
    framing: {
      'filter-order': 'Before we chase the light, Malik asked me about his gyro. It’s the same question as our burst of twelve.',
      'camera-change': 'And Mara has one about the camera she’s fitting.',
    },
  },
  checkInsOnFinish: [{ lesson: 'styles', due: 'last-light' }, { lesson: 'retry', due: 'last-light' }],
  calledIn: [{
    at: 4, stimulusId: 'long-stall', label: 'The archive stalled again, for four seconds',
    // Called with (measurement, design, products): what the student's record said about a longer stall.
    sentence: ({ missingArchive, worstAgeMs }, design, products) => 'The archive stalled for four seconds. ' +
      (worstAgeMs <= 200 ? 'Guidance stayed fresh, ' : 'Guidance’s readings got up to ' + seconds(worstAgeMs) + ' s old, ') +
      (missingArchive ? 'and the archive’s queue of 64 overflowed: ' + missingArchive + ' readings were lost. ' : 'and the archive lost no reading. ') +
      (products?.decide?.record?.revisitIf?.includes('long-stall')
        ? 'Your record named a longer stall as a condition to revisit.' : 'Your record did not name a longer stall, and it has come due.'),
    entry: ({ missingArchive }) => ({ quality: 'Completeness', scenario: 'A four-second stall', value: missingArchive + ' readings lost', evidence: 'comes due' }),
  }],
  payoff: {
    shownWhen: products => products.design.meetsCard === true,
    speaker: 'Malik Wright', text: 'Fresh readings the whole way through. I can see where the light goes.', unrecorded: true,
  },
  finished: { text: 'Keep Watching the Star is done. Continue to the bridge.', where: 'Bridge' },
};
