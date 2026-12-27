/**
 * Exercise 4, Last Light, as data: one processor with ten ticks a frame, four jobs that depend on the pods' position
 * report, and three questions kept apart. Who is served first is the processor's scheduling; who must be sure is the
 * connection; who gets less is the sampling. Three frame plans meet every card, and each gives a different ending.
 *
 * Predicates take `(products, view)` (voyage-save.mjs, exercise-flow.mjs). The design, its named options and its
 * counts live in last-light-design.mjs, the timing in measure-frame.mjs, the cards and the buffer plan the student
 * works in in last-light-views.mjs. Free of Architecture Studio and of `document`, so the registry can load it.
 */
import { lessons } from '../library-lessons.mjs';
import { CARD_QUOTES, lastLightScenario } from './last-light-interview.mjs';
import { DOCKING_FRAMES, bufferLastsFrames, lostAt } from './last-light-frame.mjs';

export { lastLightScenario };

const choice = (id, label, feedback, correct = false) => ({ id, label, feedback, correct });
const answeredRight = answer => answer?.correct === true;
const PASSING = ['call-voice-full', 'call-charts-full', 'call-both-sampled'];

// ---------------------------------------------------------------- Listen: four cards, ranked, one written

const AIR_FIRST = ['crew-air', 'pod-air'];

const card = {
  // The student ranks the crew's four cards and writes the response measure of Sophia's (last-light-views.mjs).
  mode: 'rank-and-write',
  quotesNeeded: 1,
  title: 'Requirements view: the crew’s scenario cards',
  waiting: 'The crew’s four cards appear here once you have pinned a quote in the crew interviews.',
  statement: 'When the pods’ position report arrives with rail B gone, crew air and pod air act within 4 ticks and docking ' +
    'knows that pod air acted, the voice channel finishes within 7 ticks and the charts within 10, and whatever runs ' +
    'sampled is agreed with the person it costs.',
  given: [
    { id: 'source', label: 'Source', text: 'The survey pods, flying back to dock' },
    { id: 'environment', label: 'Environment', text: 'Rail B has failed: one processor with one lane, ten ticks a frame' },
  ],
  // The four cards in the order the student first sees them, each backed by one crew quote.
  cards: [
    { id: 'voice', speaker: 'Malik Wright', quote: CARD_QUOTES.voice, quality: 'Performance',
      text: 'When a position report arrives, the voice channel finishes within 7 ticks, in full or sampled.' },
    { id: 'crew-air', speaker: 'Captain Minho Ko', quote: CARD_QUOTES['crew-air'], quality: 'Performance',
      text: 'When a position report arrives, crew air acts within 4 ticks, before any other job.' },
    { id: 'charts', speaker: 'Sophia Ko', quote: CARD_QUOTES.charts, quality: 'Performance',
      text: 'When a position report arrives, the charts record the position, in full or sampled.' },
    { id: 'pod-air', speaker: 'Mara Chawla', quote: CARD_QUOTES['pod-air'], quality: 'Performance and assurance',
      text: 'When a position report arrives, pod air at the collar acts within 4 ticks, and docking knows it acted before it opens the hatch.' },
  ],
  rank: {
    id: 'rank',
    prompt: 'Rank the four cards: the one to serve first at the top.',
    moveUp: 'Move up', moveDown: 'Move down',
    check: 'Check my ranking',
  },
  /** Whether a ranking puts the two air cards first, in either order; the voice channel and the charts are the student’s call. */
  rankRule(order) {
    if (AIR_FIRST.every(id => order.indexOf(id) < 2)) {
      return { ok: true, feedback: 'Both air cards come first: they keep people breathing. The voice channel and the charts can run sampled, so their order is yours to argue: your decision record names who gets less.' };
    }
    return { ok: false, feedback: 'Both air cards keep people breathing; the voice channel and the charts can run sampled. Put the two air cards first.' };
  },
  write: {
    partId: 'charts',
    label: 'Response measure for the charts',
    placeholder: 'What a test of the charts would count, with its limit',
    compareLabel: 'Compare with the checklist',
    checklistLegend: 'Tick what your measure has',
    checklist: [
      { id: 'limit', text: 'Has a limit in ticks', holds: text => /\d+\s*ticks?\b/i.test(text) },
      { id: 'untold', text: 'Says what happens to a position that is not charted in full', holds: text => /sampl|told|tell|report|not charted|missing|lost/i.test(text) },
    ],
    modelAnswer: 'The charts finish within 10 ticks of the report, and Sophia is told about every position that is not charted in full.',
    modelLabel: 'The measure the card keeps',
    missing: 'Write a response measure for the charts first.',
  },
  // The card as one Studio scenario for the design's Architecture review (decision-record.mjs cardScenario).
  parts: [
    { id: 'stimulus', label: 'Stimulus', text: 'The pods’ position report arrives' },
    { id: 'artifact', label: 'Artifact', text: 'The processor and the four jobs that depend on the position' },
    { id: 'response', label: 'Response', text: 'Every job finishes in the frame, in full or sampled, and docking learns that pod air acted' },
    { id: 'measure', label: 'Response measure', text: 'Crew air and pod air within 4 ticks, the voice channel within 7, the charts within 10; docking hears pod air’s reply; whoever gets less is told' },
  ],
};
// cardScenario reads the stimulus and the quality as the right choices of a question; Last Light gives them.
card.stimulus = { choices: [{ id: 'report', label: card.parts[0].text, correct: true }] };
card.quality = { choices: [{ id: 'performance', label: 'Performance', correct: true }] };

const ranking = products => products.card.ranking;
const written = products => products.card.written;
const enoughQuotes = view => Object.values(CARD_QUOTES).filter(id => view.pins.has(id)).length >= card.quotesNeeded;

// ---------------------------------------------------------------- Diagnose

const diagnose = {
  prediction: {
    id: 'prediction',
    prompt: 'Kite runs the voice channel and the charts sampled, and the processor still takes the reports in the order they arrive. Is pod air on time?',
    choices: [
      choice('frees-time', 'Yes: sampling frees four ticks.',
        'It frees them: sampled, the four jobs need 7 of the 10 ticks. But pod air’s report still arrives last, after the charts and the voice channel, so pod air finishes at tick 7, three ticks late.'),
      choice('still-last', 'No: the order still puts pod air last.',
        'Right. Sampling changes how long the jobs take, not which goes first. Pod air finished at tick 7.', true),
    ],
  },
  run: { id: 'run-sampled', label: 'Run Kite’s sampled frame', stimulusId: 'kite-sampled', optionId: 'as-found', regionLabel: 'Kite’s sampled frame, design as found' },
  questions: [
    {
      id: 'blocker',
      prompt: 'What makes pod air late?',
      choices: [
        choice('calls-in-turn', 'The tracker calls each job in turn and waits for each reply, so pod air’s report reaches the processor last.',
          'Right. Only one report waits at the processor at a time, and pod air’s comes last, whatever runs sampled.', true),
        choice('too-much-work', 'The work does not fit in ten ticks.',
          'Sampled, it fits: the four jobs need 7 of the 10 ticks. The time is there; pod air gets it last.'),
        choice('pod-air-slow', 'Pod air takes too long.',
          'Pod air takes 2 ticks, like crew air, which made its deadline because its report came first.'),
      ],
    },
  ],
};

// ---------------------------------------------------------------- Options and Design

const options = [
  { id: 'as-found', label: 'The tracker calls each job in turn (as found)' },
  { id: 'all-subscribe', label: 'Every job subscribes, pod air too' },
  { id: 'call-both-full', label: 'A publication and a call for pod air, everything in full' },
  {
    id: 'call-voice-full', label: 'A publication and a call for pod air, the charts sampled',
    decision: 'Publish each position to crew air, the voice channel, the charts and docking; let docking call pod air and wait for its reply; let the processor take the air jobs first; and run the charts sampled.',
  },
  {
    id: 'call-charts-full', label: 'A publication and a call for pod air, the voice channel sampled',
    decision: 'Publish each position to crew air, the voice channel, the charts and docking; let docking call pod air and wait for its reply; let the processor take the air jobs first; and run the voice channel sampled.',
  },
  {
    id: 'call-both-sampled', label: 'A publication and a call for pod air, both sampled',
    decision: 'Publish each position to crew air, the voice channel, the charts and docking; let docking call pod air and wait for its reply; let the processor take the air jobs first; and run the voice channel and the charts sampled.',
  },
];

// The plan before anything reacts: what Kite's buffer buys (last-light-views.mjs builds it). Calculated, not run.
const bufferFirst = [{ id: '2', label: '2 frames' }, { id: '4', label: '4 frames' }, { id: '8', label: '8 frames', right: true }];
const bufferTwice = [{ id: 'twice', label: 'Twice as long', right: true }, { id: 'docking', label: 'As long as docking needs' }];
const plan = {
  kind: 'predict-buffer',
  title: 'Your plan',
  intro: 'Kite suggests a buffer for the charts, so that the voice channel and the charts can both run in full: whatever the charts cannot finish in a frame waits in the buffer until later. Before anything runs, predict what the buffer buys.',
  questions: [
    { id: 'first', legend: 'A buffer holds two frames of charts: 8 ticks of chart work. How many frames does it last before it is full?', choices: bufferFirst },
    { id: 'twice', legend: 'And a buffer twice as large?', choices: bufferTwice },
  ],
  commitLabel: 'Commit my prediction',
  reviseLabel: 'Revise my prediction',
  missing: 'Answer both questions, then commit.',
  committed: 'Prediction committed. Kite’s calculation is below, and the frame instrument runs every change you make.',
  result: {
    title: 'What the buffer buys, calculated',
    lines: [
      'Calculated, not simulated: with crew air, pod air and the voice channel in full, the charts get 3 of their 4 ticks in each frame, so one tick piles up per frame.',
      `A buffer of two frames, 8 ticks, is full after ${bufferLastsFrames(2)} frames, and at frame ${lostAt(2)} a position is lost. One twice as large is full after ${bufferLastsFrames(4)} frames, and at frame ${lostAt(4)} a position is lost.`,
      `Docking takes ${DOCKING_FRAMES} frames, and nobody is told when a position is lost.`,
    ],
    feedback: {
      first: {
        2: 'Two frames is what the buffer holds, not how long it lasts: it fills by one tick a frame, so its 8 ticks last 8 frames.',
        4: 'The charts fall behind by one tick a frame, not two: 8 ticks of room last 8 frames.',
        8: 'Right: one tick a frame fills 8 ticks in 8 frames.',
      },
      twice: {
        twice: `Right: ${bufferLastsFrames(4)} frames instead of ${bufferLastsFrames(2)}. Docking that runs ${DOCKING_FRAMES} frames still loses the charts, and nobody is told.`,
        docking: 'A buffer fills whenever work arrives faster than it leaves. Doubling it doubles the time, not the rate.',
      },
    },
  },
  /** The prediction as one line, as the coach, Decide and the ship log show it. */
  sentence: ({ first, twice }) => 'A buffer of two frames lasts ' + bufferFirst.find(item => item.id === first).label +
    ', and one twice as large lasts ' + bufferTwice.find(item => item.id === twice).label.toLowerCase() + '.',
  saysWhy: () => false,
};
const latestPlan = products => products.design.plans?.at(-1) ?? null;
const controls = products => products.design.controls ?? {};

const design = {
  plan,
  tasks: [
    {
      id: 'schedule', now: 'choose how the processor picks the next job',
      text: 'Choose how the processor picks the next waiting job.',
      done: products => Boolean(controls(products).scheduling) && controls(products).scheduling !== 'arrival',
    },
    {
      id: 'reach', now: 'let every report reach the processor without waiting for another job',
      text: 'Let every report reach the processor without waiting for another job’s reply, so the processor has a choice.',
      done: products => Boolean(controls(products).connection) && controls(products).connection !== 'called-in-turn',
    },
    {
      id: 'sample', now: 'decide what runs sampled, and who you will tell',
      text: 'Decide what runs sampled so every job meets its deadline, and who you will tell.',
      done: products => products.design.controlsChosen.some(id => id === 'voice' || id === 'charts') &&
        [controls(products).voice, controls(products).charts].includes('sampled'),
    },
    {
      id: 'pod-air', now: 'make sure docking learns that pod air acted',
      text: 'Keep docking sure that pod air acted: it opens the hatch only after pod air’s reply.',
      done: products => Boolean(controls(products).connection) && controls(products).connection !== 'all-subscribe',
    },
  ],
  // Coach controls: the design holds each value (last-light-entry.mjs controlValues and applyControl).
  controls: [
    {
      id: 'connection', prompt: 'How does the position reach the jobs?',
      choices: [
        { id: 'called-in-turn', label: 'The tracker calls each job in turn, docking last, and docking calls pod air' },
        { id: 'all-subscribe', label: 'The tracker publishes it, and every job subscribes, pod air too' },
        { id: 'call-for-pod-air', label: 'The tracker publishes it to crew air, the voice channel, the charts and docking, and docking calls pod air' },
      ],
      cards: [{ card: 'publish-subscribe', text: 'publish–subscribe' }, { card: 'call-return', text: 'call–return' }],
    },
    {
      id: 'scheduling', prompt: 'How does the processor pick the next waiting job?',
      choices: [
        { id: 'arrival', label: 'First come, first served' },
        { id: 'deadline', label: 'Earliest deadline first' },
        { id: 'priority', label: 'Fixed priority: crew air 9, pod air 8, the voice channel 5, the charts 3' },
      ],
      cards: [{ card: 'schedule-resources', text: 'schedule resources' }, { card: 'prioritize-events', text: 'prioritize events' }],
    },
    {
      id: 'voice', prompt: 'The voice channel runs',
      choices: [{ id: 'full', label: 'In full: 3 ticks' }, { id: 'sampled', label: 'Sampled: 1 tick' }],
      cards: [{ card: 'manage-sampling-rate', text: 'manage sampling rate' }],
    },
    {
      id: 'charts', prompt: 'The charts run',
      choices: [{ id: 'full', label: 'In full: 4 ticks' }, { id: 'sampled', label: 'Sampled: 2 ticks' }],
    },
  ],
  stuck: {
    hint: lessons.find(lesson => lesson.id === 'overload').hint,
    card: 'schedule-resources',
    showMeLabel: 'Show me',
    showMe: {
      schedule: { focusControl: 'scheduling' }, reach: { focusControl: 'connection' },
      sample: { focusControl: 'voice' }, 'pod-air': { focusControl: 'connection' },
    },
  },
  // Every decision here is a coach control; the Studio shows the same design.
  simpleControls: [],
  why: {
    prompt: 'Your plan meets every card. Why is pod air on time now, when Kite’s sampled frame had it at tick 7?',
    choices: [
      choice('waiting-together', 'Every report now waits at the processor together, and its scheduling takes the air jobs first.',
        'Right. The publication lets the reports wait together; the scheduling decides who goes first.', true),
      choice('sampling', 'Something runs sampled.',
        'Sampling makes everything fit, but Kite’s sampled frame still had pod air at tick 7. What changed is that pod air no longer waits behind the others.'),
      choice('subscribed', 'Pod air subscribes to the position.',
        'In your design docking calls pod air; pod air does not subscribe. That call is how docking learns it acted.'),
    ],
  },
};

// ---------------------------------------------------------------- Decide

const POD_AIR_DUE = 4;
const whoGetsLess = { 'call-voice-full': 'Sophia: the charts run sampled', 'call-charts-full': 'Malik: the voice channel runs sampled',
  'call-both-sampled': 'Malik and Sophia: both run sampled', 'all-subscribe': 'Malik and Sophia: both run sampled' };

const columns = [
  {
    id: 'frame', quality: 'Performance', scenario: 'The docking frame', evidence: 'measured',
    cell({ frame }) {
      if (frame.late.includes('podAir')) return { value: `Pod air late: tick ${frame.finish.podAir}, due ${POD_AIR_DUE}`, rank: 2 };
      if (frame.late.length) return { value: `The charts late: tick ${frame.finish.charts}, due 10`, rank: 1 };
      return { value: `On time; pod air done at tick ${frame.finish.podAir}, due ${POD_AIR_DUE}: no slack`, rank: 0 };
    },
  },
  {
    id: 'docking', quality: 'Assurance', scenario: 'Docking knows pod air acted', evidence: 'counted',
    cell: ({ frame }) => (frame.dockingKnows ? { value: 'Yes: docking calls pod air and waits for its reply', rank: 0 }
      : { value: 'No: pod air only receives the publication', rank: 1 }),
  },
  {
    id: 'display', quality: 'Modifiability', scenario: 'Adding the bridge display', evidence: 'counted',
    cell: (all, option) => (option.id === 'as-found' ? { value: '1 existing component edited: the tracker gains a call', rank: 1 }
      : { value: 'No existing component edited: the display subscribes', rank: 0 }),
  },
  {
    id: 'served-worse', quality: 'Performance', scenario: 'Who gets less', evidence: 'counted',
    cell: (all, option) => (whoGetsLess[option.id] ? { value: whoGetsLess[option.id], rank: option.id.includes('both') || option.id === 'all-subscribe' ? 2 : 1 }
      : { value: 'Nobody: everything runs in full', rank: 0 }),
  },
];

const JOBS = [['crewAir', 'Crew air'], ['podAir', 'Pod air'], ['voice', 'The voice channel'], ['charts', 'The charts']];
const frameCell = (frame, id) => ({ value: `tick ${frame.finish[id]}, ${frame.late.includes(id) ? 'late' : 'on time'}`, evidence: 'measured' });

// The second table: the frame tick by tick for the design as found and the three plans that meet the cards.
const tables = [{
  caption: 'The docking frame for the design as found and each plan that meets the cards: when each job finished',
  build(entry, products) {
    const yours = products.design.optionId;
    const rows = ['as-found', ...PASSING].map(id => {
      const builder = entry.design.options.find(option => option.id === id);
      const all = entry.measuring.measureAll(builder.build(entry.design.startingDesign()));
      return {
        label: options.find(option => option.id === id).label, isYours: id === yours, meetsCard: entry.measuring.meetsCard(all),
        cells: JOBS.map(([job]) => frameCell(all.frame, job)),
      };
    });
    const due = { crewAir: 4, podAir: 4, voice: 7, charts: 10 };
    return { columns: JOBS.map(([job, name]) => ({ quality: name, scenario: 'due by tick ' + due[job] })), rows };
  },
}];

const crewNames = /\b(Malik|Sophia|captain|Minho|Mara)\b/i;
const record = {
  title: 'Decision record',
  mechanism: 'What blocked the cards: the tracker called each job in turn and waited for each reply, so pod air’s report reached the processor last. Your design publishes the position, so the reports wait at the processor together and its scheduling takes the air jobs first, while docking still calls pod air for its answer.',
  cost: {
    label: 'The cost you accept, with a number from your row of the table',
    placeholder: 'What your plan gives up against the other plans that meet the cards',
    askForNumber: 'Which number in your row of the table shows this cost? Add it, or save again to keep your words.',
  },
  fields: [{
    id: 'who-pays', label: 'Who is served worse, and did they agree?', lineLabel: 'Who pays',
    placeholder: 'The crew member who gets less, and whether they agreed',
    problems(value) {
      if (!value.trim()) return ['Name who is served worse, and whether they agreed.'];
      return crewNames.test(value) ? [] : ['Name the crew member who gets less: Malik, Sophia, or both.'];
    },
  }],
  revisitLegend: 'Reverse this decision if',
};

const revisit = [
  { id: 'fifth-job', label: 'A fifth job needs 4 ticks in every frame', evidence: 'counted', survives: () => false },
  { id: 'malik-full', label: 'Malik needs the full voice channel to talk a pod through a fault', evidence: 'argued', survives: optionId => optionId === 'call-voice-full' },
  { id: 'sophia-full', label: 'Sophia needs every position charted in full', evidence: 'argued', survives: optionId => optionId === 'call-charts-full' },
];

// ---------------------------------------------------------------- Guard

// Every text of Guard is built from one `words` object, last-light-entry.mjs guardWords(design, controls):
// `{ podAir }`, the tick pod air finishes in the student's design and in Kite's patch, which keeps the timing.
const guard = {
  // Kite's patch, correction and check question are new lines, on screen as text until the story script is recorded.
  unrecorded: true,
  patchText: ({ podAir }) => 'I made pod air a subscriber like the others, so docking no longer waits for its reply. ' +
    `I replayed the docking frame and pod air still finished at tick ${podAir}.`,
  checkQuestion: 'Which check should I run before the pods reach the collar?',
  brokenLine: {
    prompt: 'Which line of your decision record does Kite’s patch break?',
    correct: 'decision',
    feedback: {
      scenario: 'The driver still asks that docking knows pod air acted. The patch changes the design underneath it.',
      decision: 'Your decision has docking call pod air and wait for its reply. The patch makes pod air a subscriber, so no reply comes back.',
      mechanism: 'That line is what you found in Diagnose about the design as found, and it is still true. The patch undoes a different part of your decision.',
      alternatives: 'The alternatives are still the other plans that meet the cards. The patch changes your own design.',
      costs: 'The cost you accepted is unchanged: pod air still finishes at tick 4. What the patch breaks is how docking learns it.',
      revisit: 'That line names what would make you reverse the decision, and none of it happened. Kite changed the design, not the ship.',
      'who-pays': 'Who gets less is unchanged: the same jobs run sampled. The patch takes away docking’s answer instead.',
    },
  },
  // The two weak checks are about time and change; only the style check asks whether docking still calls pod air.
  checks: () => [
    { id: 'frame', label: 'Replay the docking frame and read pod air’s finish tick', stimulusId: 'frame', right: false },
    { id: 'display', label: 'Add the bridge display and count what it edits', run: (design, entry) => entry.counts.bridgeDisplayEdits(design).length === 0, right: false },
    { id: 'style', label: 'Run the style check on the claim that docking calls pod air', run: (design, entry) => entry.counts.dockingKnows(design), right: true },
  ],
  weakPassed: ({ podAir }) => 'Passed. This check never asks whether docking hears from pod air. ' +
    `Here is the frame again: pod air acted at tick ${podAir}, and docking was never told.`,
  missedStimulus: () => 'frame',
  chooseAnother: 'Choose another check.',
  rightFailed: () => 'Failed: docking no longer calls pod air, so nothing tells it that pod air acted.',
  repairLabel: 'Ask Kite to repair',
  repairPassed: ({ podAir }) => `Kite’s repair passed: docking calls pod air again and waits for its reply, and pod air still finishes at tick ${podAir}.`,
  diffUnavailable: 'The Python preview is unavailable. Compare how pod air is connected in Studio’s Architecture view.',
  correction: () => 'You caught a lost answer. Docking calls pod air again and opens the hatch only after the reply.',
};

// ---------------------------------------------------------------- Steps

const whySaid = products => answeredRight(products.design.why);
const where = 'Coach panel';

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: (products, view) => enoughQuotes(view) && ranking(products)?.correct === true && written(products)?.compared === true,
    next(products, view) {
      if (!enoughQuotes(view)) return { text: 'ask the crew what they need and pin a quote', where: 'Crew interviews' };
      if (ranking(products)?.correct !== true) return { text: 'rank the crew’s four scenario cards', where: 'Requirements view' };
      if (!written(products)?.text?.trim()) return { text: 'write the response measure on Sophia’s card', where: 'Requirements view' };
      return { text: 'compare your measure with the checklist', where: 'Requirements view' };
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true &&
      answeredRight(products.diagnose.questions?.blocker),
    next(products) {
      const d = products.diagnose;
      if (d.prediction === null) return { text: 'predict whether sampling saves pod air', where: 'Diagnose' };
      if (!d.ranBroken) return { text: 'run Kite’s sampled frame', where: 'Diagnose' };
      return { text: 'choose what makes pod air late', where: 'Diagnose' };
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => latestPlan(products) !== null && products.design.optionId !== null && products.design.meetsCard === true &&
      design.tasks.every(task => task.done(products, view)) && whySaid(products),
    next(products, view) {
      if (!latestPlan(products)) return { text: 'predict what Kite’s buffer buys, and commit', where };
      const open = design.tasks.find(task => !task.done(products, view));
      if (open) return { text: open.now, where };
      if (!products.design.meetsCard) return { text: 'read the frame instrument until every job meets its card', where };
      return { text: 'say why pod air is on time in your plan', where };
    },
  },
  {
    id: 'decide', label: 'Decide',
    done: ({ design: chosen, decide }) => decide.record !== null && decide.record.optionId === chosen.optionId && decide.sheetWritten === true,
    next: () => ({ text: 'write the cost you accept and who pays, and complete your decision record', where: 'Decide' }),
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'style' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      if (g.checks.some(check => check.checkId === 'style' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

const words = {
  listenIntro: 'Rail B has failed, and one processor now serves every job that depends on the pods’ position. ' +
    'Each pass of the survey probe brings one position report from the pods, and ten ticks later the probe passes out of sight: that is one docking frame. ' +
    'A job can run sampled, doing less work in fewer ticks and losing detail. ' +
    'Ask the crew what they need and pin at least one quote, then rank their scenario cards and finish Sophia’s.',
  diagnoseIntro: 'As found, the tracker, which works out each position from the pods’ report, passes it on by calling the jobs in turn and waiting for each reply: crew air, ' +
    'the charts, the voice channel, then docking, which calls pod air. Eleven ticks of work do not fit in a ten-tick frame, so Kite wants to sample. ' +
    'Predict what that does, then run it.',
  designIntro: 'First predict what Kite’s suggestion for the charts buys, then make a frame plan that meets every card: how the position reaches each job, ' +
    'who is served first, and what runs sampled. The coach beside the Studio lists what to do.',
  studioGuide: 'The Studio’s own guide at the lower left, which counts “Step … of 8”, is not part of this exercise. You can ignore it.',
  stimulusGroupLabel: 'Frame to run',
  decideIntro: 'Your plan and the others, measured against the cards. Read your own row, then write what your plan costs and who pays.',
};

const stimuli = [
  { id: 'frame', label: 'Run the docking frame' },
  { id: 'kite-sampled', label: 'Kite’s sampled frame', further: true },
];

export const lastLight = {
  id: 'last-light', number: 4, title: 'Last Light', objective: 'Dock both survey pods', style: ['implicit-invocation', 'call-return'],
  missionIndex: 3, words,
  card, diagnose, stimuli, design, options, record, revisit, guard, steps, tables,
  questions: [['card', 'ranking'], ['diagnose', 'prediction'], ['diagnose', 'questions', 'blocker'], ['design', 'why'], ['guard', 'brokenLine']],
  studio: { startView: 'deployment-diagram' },
  sampleWords: { podAir: 4 },
  console: {
    visibleAtStart: [],
    moments: ['task-open:schedule'],
    reveals: [
      {
        id: 'last-light-requirements-view', moment: 'step-open:listen', parts: ['requirements-view'], highlight: 'requirements-view',
        task: 'rank', style: 'line',
        kite: 'The Requirements view holds the crew’s scenario cards side by side. Rank the four cards in it before you design.',
      },
      {
        id: 'last-light-host-scheduling', moment: 'task-open:schedule', parts: ['host-scheduling'], highlight: 'host-scheduling',
        task: 'schedule', style: 'line',
        kite: 'A host’s scheduling decides which waiting job its processor takes next when it frees up. Choose the policy for the processor.',
      },
    ],
  },
  table: {
    columns,
    notes: [
      'The docking frame is the Studio’s run of the four reports at tick 0, each job with its own deadline and priority, on one lane.',
      'With calls in turn, the tracker waits for each reply, so the processor takes the reports one at a time in the tracker’s order.',
      'Docking knows pod air acted when the Studio’s style check passes the claim that docking calls pod air.',
      'The bridge display, the third consumer from Keep Watching the Star, now wants each position too, to show it on the bridge. Adding it counts the components that already exist and change: a call in turn changes the tracker; a subscription changes none.',
      'Sampled, the voice channel takes 1 tick instead of 3 and the charts 2 instead of 4.',
    ],
  },
  handbook: {
    arrivals: {
      afterDiagnose: ['schedule-resources'],
      design: ['prioritize-events', 'manage-sampling-rate', 'bound-queue-sizes'],
      decide: ['degradation'],
    },
    needed: ['schedule-resources', 'prioritize-events', 'manage-sampling-rate', 'call-return'],
    movedLessons: ['overload'],
    cards: [
      {
        id: 'schedule-resources', term: 'Schedule resources',
        definition: 'When several requests wait for one resource, a policy chooses which goes next: first come, first served, earliest deadline first, or fixed priority.',
        example: 'The galley’s one oven has a roast due in an hour and bread due in twenty minutes. Earliest deadline first bakes the bread first.',
        promotes: 'The most urgent request meets its deadline when not everything fits.',
        costs: 'Requests the policy puts last wait longer, and a policy can choose only among requests that are waiting.',
        assumes: ['The requests wait for the resource together. A caller that waits for each reply sends one request at a time.'],
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#schedule-resources',
      },
      {
        id: 'prioritize-events', term: 'Prioritize events',
        definition: 'Serve more important events first when they compete for a resource: each event carries a priority, and a resource that schedules by fixed priority takes the highest first.',
        example: 'The infirmary’s alarms carry a priority, so a heart monitor’s alarm is shown before a supply reminder.',
        promotes: 'Response times of the important events under load.',
        costs: 'Response times of the less important events, which may wait a long time.',
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#prioritize-events',
      },
      {
        id: 'manage-sampling-rate', term: 'Manage sampling rate',
        definition: 'Capture fewer of the arriving events, or treat each in less detail, so that the work fits the time.',
        example: 'The hull camera sends one frame in four while the ship turns, and every frame again once it is steady.',
        promotes: 'Lower latency and more headroom, because less work competes for the same resource.',
        costs: 'Fidelity: the system sees less of what happens, and whoever relies on the detail has to know it is missing.',
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#manage-sampling-rate',
      },
      (({ answer, example, cost, hint }) => ({
        id: 'degradation', term: 'Degradation', alsoCalled: 'Graceful degradation',
        definition: answer, example, costs: cost, hint, lessonId: 'overload',
        usedBy: PASSING, book: 'SEBook/architectural_tactics.html#degradation',
      }))(lessons.find(lesson => lesson.id === 'overload')),
    ],
  },
  checkIns: {
    askedBy: 'pilot',
    framing: {
      styles: 'Before the pods reach us, something from the stall has been on my mind.',
      retry: 'And one about the archive, now that we know it can stall.',
    },
  },
  checkInsOnFinish: [{ lesson: 'overload', due: 'builders-machine' }, { lesson: 'queue', due: 'builders-machine' }],
  finished: { text: 'Last Light is done. Continue to the bridge for the docking.', where: 'Bridge' },
};

/** What the student kept in full during docking, for the ending (voyage.mjs ending): `{ voice, charts }`. */
export function dockingPlan(controls) {
  return { voice: controls.voice === 'full' ? 'full' : 'sampled', charts: controls.charts === 'full' ? 'full' : 'sampled' };
}
