/**
 * Exercise 2, A New Instrument Before Dawn, as data: the scenario card, the questions with their feedback, the plan,
 * the coach's tasks, the named options' words, the quality impact table's columns, the decision record's prompts,
 * Guard's words, the handbook cards, the check-ins and the steps.
 *
 * Sophia wants her heat camera in the analysis before the star's next count. Today's analysis is a pipeline; the
 * student counts what adding the heat stream touches in pipes and filters and in a shared repository, and finds that
 * one change tells the two designs apart and another does not. Quality: modifiability.
 *
 * Predicates take `(products, view)` as in dead-air.mjs. The architecture lives in new-instrument-design.mjs, the
 * counting in measure-change.mjs, the crew interview in new-instrument-interview.mjs. Every sentence a character
 * says is new and shown as text (`unrecorded: true`) until it is recorded with the story script.
 */
import { captain } from '../voyage.mjs';
import { newInstrumentScenario } from './new-instrument-interview.mjs';
import { newInstrumentBoard } from './new-instrument-board.mjs';
import { LINES, NEXT_EXERCISE_QUESTIONS } from './new-instrument-board-script.mjs';

export { newInstrumentScenario };

const choice = (id, label, feedback, correct = false) => ({ id, label, feedback, correct });
const answeredRight = answer => answer?.correct === true;
const HEAT_OPTIONS = ['pipeline-heat', 'repository-heat', 'repository-raw-heat'];
const PASSING = ['pipeline-heat', 'repository-heat'];

// ---------------------------------------------------------------- Listen

const card = {
  // The student chooses the stimulus, the response measure and the quality, as in Dead Air, without being told who
  // knows each answer: that help has faded.
  mode: 'choose-stimulus-and-measure',
  quotesNeeded: 1,
  statement: 'When Sophia’s heat camera joins the analysis before dawn, the change edits as few existing modules as it can, ' +
    'changes no public contract and breaks no module rule, and last night’s replay gives the same optical report.',
  given: [
    { id: 'source', label: 'Source', text: 'Sophia Ko, the ship’s astrophysicist' },
    { id: 'environment', label: 'Environment', text: 'The analysis computer, the night before the star’s next count' },
  ],
  parts: [
    {
      id: 'stimulus', label: 'Stimulus', quotes: 'heat-question', chosenBy: 'stimulus', text: 'Sophia’s heat camera joins the analysis.',
      smell: 'Without a stimulus nobody can say which change the design must absorb.',
      ask: 'ask Sophia what she wants to find out',
    },
    {
      id: 'artifact', label: 'Artifact', quotes: 'heat-connect',
      text: 'The analysis code that turns the cameras’ frames into Sophia’s report',
      smell: 'Without an artifact the card does not say what the change reaches.',
      ask: 'ask Mara how the heat camera connects',
    },
    {
      id: 'response', label: 'Response', quotes: 'replay-same',
      text: 'The heat data joins the analysis, and the optical report stays as it was.',
      smell: 'Without a response the card names a change but not what must still hold.',
      ask: 'ask Sophia what must stay the same, once you know what she wants to find out',
    },
    {
      id: 'measure', label: 'Response measure', quotes: 'fewer-parts', chosenBy: 'measure',
      text: 'No existing public contract changes, no module rule breaks, and the replayed report is the same.',
      smell: 'Without a response measure no count or run can fail this card.',
      ask: 'ask the captain what matters to him here',
    },
  ],
  stimulus: {
    prompt: 'Stimulus: which event must the design absorb?',
    choices: [
      choice('heat-joins', 'The heat camera joins the analysis.',
        'Right. Sophia’s question needs the heat data in the analysis, and the card asks what that change costs.', true),
      choice('heat-fails', 'The heat camera fails during the night.',
        'That would be a question for availability, as in the air repair. Sophia is asking for something new to be added.'),
      choice('report-printed', 'The optical report is printed.',
        'Printing happens either way. The card needs the event the design must absorb, and that is the new camera.'),
    ],
  },
  measure: {
    // The words the measure's choices need, shown above them: the student has not met modules yet.
    intro: 'The ship’s analysis is code split into modules, each a unit of code with one job. A module’s public contract is what ' +
      'other modules may rely on: what it takes in and what it gives back. A module rule says which other modules a module may use.',
    prompt: 'Response measure: what must a count or a run check?',
    choices: [
      choice('contracts-rules-replay', 'No existing public contract changes, no module rule breaks, and the replayed report is the same.',
        'Right. Each part can be checked: a contract either changed or did not, a rule breaks or holds, and the replay matches or does not.', true),
      choice('easy-to-change', 'The analysis is easy to change.',
        'Easy for whom, by what count? Nobody could run a test that fails this. A response measure says what to count and how much is too much.'),
      choice('under-an-hour', 'The change takes under an hour.',
        'The captain counts the finished parts a change touches, not the clock. The time also depends on who types it; what the design decides is how many modules a change touches.'),
    ],
  },
  quality: {
    prompt: 'Quality: which quality is this card about?',
    smell: 'Until the quality is named, this card cannot be weighed against other concerns, such as what happens when a part fails mid-run.',
    choices: [
      choice('modifiability', 'Modifiability',
        'Right. Modifiability is how easily a change can be made. The card asks what this change costs, not how the analysis behaves while it runs.', true),
      choice('availability', 'Availability',
        'Availability asks whether a service keeps working after a fault. Nothing fails here; something is added.'),
      choice('performance', 'Performance',
        'Performance is how fast the analysis responds. The card counts what a change touches, not how fast anything runs.'),
    ],
  },
};

// ---------------------------------------------------------------- Diagnose

const diagnose = {
  prediction: {
    id: 'prediction',
    prompt: 'Kite adds the heat stream to today’s pipeline. Which existing modules must change?',
    choices: [
      choice('none', 'None: new filters are added beside it.',
        'A pipe in this pipeline has one reader. The matcher needs the pulses, so it has to sit in the pipe between the detector and the report, and the report’s input moves.'),
      choice('report', 'The report, because its input now comes from the matcher.',
        'Right. The report still writes one line per pulse, but it now takes its pulses from the matcher, and that is an edit to a module that was finished.', true),
      choice('every', 'Every filter.',
        'Normalize and the detector produce what they always did. Only the module after the new filter feels it.'),
    ],
  },
  // The design as found, with the heat stream added the way a pipeline adds one, counted.
  run: { id: 'run-heat', label: 'Run the heat stream on today’s pipeline', stimulusId: 'add-heat', optionId: 'as-found', regionLabel: 'Adding the heat stream to today’s pipeline' },
  questions: [
    {
      id: 'blocker',
      prompt: 'What makes adding a stream cost an edit here?',
      choices: [
        choice('wired-in-order', 'Each filter is wired to the next, so a filter put in between changes the next one’s input.',
          'Right. In a pipeline the order of the filters is part of the design, so adding a step moves a connection.', true),
        choice('own-format', 'The heat camera has its own format.',
          'Its format is handled by its own input filter, which is new anyway. The edit lands on the report.'),
        choice('too-slow', 'The pipeline is too slow.',
          'Nothing here is about time. The count is about which finished modules have to change.'),
      ],
    },
  ],
};

// ---------------------------------------------------------------- Options and Design

const options = [
  { id: 'as-found', label: 'Today’s pipeline, no heat stream (as found)', style: 'pipeline' },
  {
    id: 'pipeline-heat', label: 'Pipes and filters with the heat stream', style: 'pipeline',
    decision: 'Add the heat stream as filters: a heat input filter turns the camera’s raw format into readings, and a matcher in the pipe before the report pairs each pulse with the heat around it.',
  },
  {
    id: 'repository-heat', label: 'Shared repository, an adapter per camera', style: 'repository',
    decision: 'Move the analysis onto a shared store: an adapter per camera turns its raw format into observations in the store, and every analysis module reads and writes through the store.',
  },
  { id: 'repository-raw-heat', label: 'Shared repository, the matcher reading the heat camera directly', style: 'repository' },
];

const STYLES = [{ id: 'pipeline', label: 'pipes and filters' }, { id: 'repository', label: 'a shared repository' }];
const COUNTS = ['0', '1', '2'].map(id => ({ id, label: id }));
const modulesWord = count => (count === '1' ? '1 existing module' : count + ' existing modules');

// The plan the student commits before anything in Design reacts: the design they will build and two predicted cells.
const plan = {
  kind: 'predict-cells',
  title: 'Your plan',
  // Introduces the two designs before the student chooses one: Diagnose has shown only the pipeline.
  intro: 'Two designs can take the heat stream. Pipes and filters keeps today’s pipeline and adds filters. ' +
    'A shared repository moves the analysis onto one store that every module reads and writes, with an adapter per camera ' +
    'that turns its raw format into observations in the store.',
  ask: 'Choose the design you will build, and predict what two changes edit in it, counted from that design without the heat stream. The Studio and the change count stay still until you commit.',
  blanks: [
    { id: 'style', legend: 'I will build', choices: STYLES },
    { id: 'add-heat', legend: 'Adding the heat stream edits this many existing modules', choices: COUNTS },
    { id: 'widen-window', legend: 'Widening the matcher’s window from 100 to 200 ms edits this many', choices: COUNTS },
  ],
  commitLabel: 'Commit my plan',
  reviseLabel: 'Revise my plan',
  missing: 'Choose a design and both numbers, then commit.',
  committed: 'Plan committed. You can change the design now, and the change count reacts to every change you make.',
  /** The plan as one line, as the coach, Decide and the ship log show it. */
  sentence: chosen => 'I will build ' + STYLES.find(item => item.id === chosen.style).label + '; adding the heat stream will edit ' +
    modulesWord(chosen['add-heat']) + ', and widening the window ' + chosen['widen-window'] + '.',
};
const latestPlan = products => products.design.plans?.at(-1) ?? null;
const ranOn = (products, stimulusId) => (products.design.runs ?? [])
  .some(run => run.optionId === products.design.optionId && run.stimulusId === stimulusId);

const stimuli = [
  { id: 'add-heat', label: 'Add the heat stream' },
  { id: 'widen-window', label: 'Widen the match window' },
  { id: 'replace-optical', label: 'Replace the optical camera' },
];

const design = {
  plan,
  tasks: [
    {
      id: 'build', now: 'build a design that adds the heat stream',
      text: 'Build a design that adds the heat stream. The style control below builds each style in the Studio, and each style keeps its own module list in the Studio’s Architecture review.',
      done: products => HEAT_OPTIONS.includes(products.design.optionId),
    },
    {
      id: 'rules', now: 'check that no module skips a layer',
      text: 'Check that no module skips a layer: the module rules check in the Studio’s Architecture review lists every use that reaches further down, and the change count names any rule broken.',
      done: products => PASSING.includes(products.design.optionId),
    },
    {
      id: 'compare', now: 'compare your design with the design without the heat stream',
      text: 'Compare your design with the design without the heat stream: save it as a version in the Studio, then open Compare versions. The change count’s “Add the heat stream” shows the same difference, module by module.',
      done: products => HEAT_OPTIONS.includes(products.design.optionId) && ranOn(products, 'add-heat'),
    },
    {
      id: 'count', now: 'read the change count for each change request',
      text: 'Read the change count for each change request on your design: adding the heat stream, widening the window and replacing the optical camera.',
      done: products => HEAT_OPTIONS.includes(products.design.optionId) && stimuli.every(stimulus => ranOn(products, stimulus.id)),
    },
  ],
  controls: [{
    id: 'style',
    prompt: 'How does the heat stream join the analysis?',
    choices: [
      { id: 'pipeline', label: 'Pipes and filters: a heat input filter, and a matcher in the pipe before the report' },
      { id: 'repository', label: 'A shared repository: every module reads and writes one store, with an adapter per camera' },
    ],
    cards: [{ card: 'pipes-and-filters', text: 'pipes and filters' }, { card: 'repository', text: 'shared repository' }],
  }],
  stuck: {
    hint: 'Follow the heat camera’s data from its raw format to the match log. Which module turns the raw format into readings, which modules read them, and does a finished module have to change?',
    card: 'layers',
    showMeLabel: 'Show me',
    // Show me points at the control that builds a style; which style is the student's decision.
    showMe: { build: { focusControl: 'style' }, rules: { focusControl: 'style' }, compare: { focusControl: 'style' }, count: { focusControl: 'style' } },
  },
  simpleControls: [{ id: 'style', legend: 'The heat stream joins the analysis through', choices: STYLES }],
  why: {
    prompt: 'Your design passes. Why does it pass the card?',
    choices: [
      choice('own-part', 'Each camera’s raw format stays behind its own input filter or adapter, and no finished module’s public contract changes.',
        'Right. A module of its own handles the new camera’s format, so the finished modules keep what they promise, and no module skips a layer to reach a camera.', true),
      choice('fewer-boxes', 'It has fewer boxes.',
        'Box counts are not the measure. The card counts public contracts, module rules and the replay.'),
      choice('no-edit', 'No existing module had to change.',
        'In the pipeline the report’s input moved, and the pipeline passes too. The card asks for no changed public contract, not for no edit.'),
    ],
  },
  notes: [],
};

// ---------------------------------------------------------------- Decide

const PREDICTED = { 'add-heat': { 'pipeline-heat': '1', 'repository-heat': '0' }, 'widen-window': { 'pipeline-heat': '1', 'repository-heat': '1' } };
const moduleCount = count => (count === 1 ? '1 module' : count + ' modules');
const editedCell = (measurement) => {
  const names = [...measurement.edited, ...measurement.schemaReaders.filter(id => !measurement.edited.includes(id))];
  return { value: names.length ? moduleCount(measurement.counted) + ' edited: ' + names.join(', ') : '0 modules edited', rank: measurement.counted };
};
const noHeat = { value: 'No heat stream', rank: Infinity };

const columns = [
  {
    id: 'add-heat', quality: 'Modifiability', scenario: 'Adding the heat stream', evidence: 'counted',
    cell: all => (all['add-heat'].heatJoined ? editedCell(all['add-heat']) : noHeat),
    // The student predicts this cell in the plan; the right choice is the counted value (checked by a test).
    predict: { choices: COUNTS, correct: optionId => PREDICTED['add-heat'][optionId] },
  },
  {
    id: 'widen-window', quality: 'Modifiability', scenario: 'Widening the match window from 100 to 200 ms', evidence: 'counted',
    cell: all => (all['widen-window'].heatJoined ? editedCell(all['widen-window']) : noHeat),
    predict: { choices: COUNTS, correct: optionId => PREDICTED['widen-window'][optionId] },
  },
  {
    id: 'replace-optical', quality: 'Modifiability', scenario: 'Replacing the optical camera', evidence: 'comes due',
    cell: (all, option) => {
      const { counted } = all['replace-optical'];
      return { value: moduleCount(counted) + ': ' + (option.style === 'repository' ? 'its adapter' : 'its input filter'), rank: counted };
    },
  },
  {
    id: 'rules', quality: 'Modifiability', scenario: 'Module rules broken', evidence: 'counted',
    cell: all => ({ value: String(all['add-heat'].rulesBroken), rank: all['add-heat'].rulesBroken }),
  },
  {
    id: 'mid-run', quality: 'Availability', scenario: 'A part fails mid-run', evidence: 'argued',
    cell: (all, option) => (option.style === 'repository'
      ? { value: 'Every reader waits on the store', rank: 1 }
      : { value: 'Half-processed data stays in the pipes', rank: 0 }),
  },
];

const record = {
  title: 'Decision record',
  mechanism: 'In a pipeline each filter is wired to the next, so a new filter in between moves the next one’s input. A shared store keeps writers and readers apart, at the price of one part every reader waits on.',
  cost: {
    label: 'The cost you accept, with a number from your row of the table',
    placeholder: 'What your design gives up against the other design that meets the card',
    askForNumber: 'Which number in your row of the table shows this cost? Add it, or save again to keep your words.',
  },
  evidence: {
    id: 'evidence-run',
    prompt: 'Which of your runs could have proved this decision wrong?',
    right: 'Right. That count ran on your own design, and it could have shown a changed contract or a broken rule. It did not.',
    wrong: label => 'That run counted ' + label + ', not your design, so nothing it showed could prove your decision wrong.',
  },
  revisitLegend: 'Reverse this decision if',
};

const revisit = [
  { id: 'replay-old', label: 'A second team needs to replay old observations with new questions', evidence: 'argued', survives: optionId => optionId === 'repository-heat' },
  { id: 'faster-stream', label: 'The analysis must keep up with a stream faster than the store can write', evidence: 'argued', survives: optionId => optionId === 'pipeline-heat' },
  { id: 'part-fails', label: 'A part fails mid-run', evidence: 'argued', survives: () => false },
];

// ---------------------------------------------------------------- Guard

// Every text of Guard is built from one `words` object, new-instrument-entry.mjs guardWords(design, controls):
// `{ style, reader, skipped, replayLines }` for the student's design and Kite's patch of it.
const measureOf = (entry, model, stimulusId) => entry.measuring.measure(model, { stimulusId });
const guard = {
  // Not recorded yet: the recordings test lists these lines as on screen as text.
  unrecorded: true,
  patchText: () => 'I let the matcher read the heat camera’s raw format directly, which skips a conversion. ' +
    'I replayed last night’s data and the report came out identical.',
  checkQuestion: 'Which check should I run before we go live?',
  brokenLine: {
    prompt: 'Which line of your decision record does Kite’s patch break?',
    correct: 'decision',
    feedback: {
      scenario: 'The driver still says what the crew needs. The patch changes the design underneath it.',
      decision: 'Your decision kept each camera behind its own input filter or adapter. The patch lets the matcher reach past it.',
      mechanism: 'That line is what the counts showed about pipelines and stores, and it is still true. The patch changes your design, not how the styles work.',
      alternatives: 'The alternative is still the other design that meets the card. The patch changes your own design.',
      costs: 'The cost you accepted is unchanged. What the patch breaks is the decision itself.',
      evidence: 'Your count still shows your design meeting the card. Kite’s patch is a different design, and nobody has counted it yet.',
      revisit: 'That line names what would make you reverse the decision, and none of it happened. Kite changed the design, not the ship.',
    },
  },
  checks: () => [
    { id: 'replay', label: 'Replay last night’s data and compare the report', right: false,
      run: (model, entry) => measureOf(entry, model, 'add-heat').replayLines === 10 },
    { id: 'window', label: 'Count what widening the window touches', right: false,
      run: (model, entry) => measureOf(entry, model, 'widen-window').counted <= 1 },
    { id: 'rules', label: 'Run the module rules check', right: true,
      run: (model, entry) => measureOf(entry, model, 'add-heat').rulesBroken === 0 },
  ],
  weakPassed: () => 'Passed. This check never looks at which module uses which. Here is what it missed.',
  missedStimulus: () => 'add-heat',
  chooseAnother: 'Choose another check.',
  rightFailed: ({ reader }) => 'Failed: ' + reader + ' on layer 3 uses heatInstrument on layer 1.',
  repairLabel: 'Ask Kite to repair',
  repairPassed: ({ replayLines }) => 'Kite’s repair passed: the module rules check is clean, and the replay still gives ' + replayLines + ' report lines of 10.',
  diffUnavailable: 'The Python preview is unavailable. Compare what matchHeat uses in the Studio’s Architecture review.',
  correction: ({ style }) => 'You caught a layer bypass. ' + (style === 'repository'
    ? 'The matcher reads heat observations from the store again, and the module rules check is clean.'
    : 'The matcher reads the heat input’s readings again, and the module rules check is clean.'),
};

// ---------------------------------------------------------------- Steps

const enoughQuotes = view => card.parts.filter(part => view.pins.has(part.quotes)).length >= card.quotesNeeded;
const whySaid = products => answeredRight(products.design.why);
const blocker = products => products.diagnose.questions?.blocker;

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: (products, view) => enoughQuotes(view) && answeredRight(products.card.stimulus) &&
      answeredRight(products.card.measure) && answeredRight(products.card.quality),
    next(products, view) {
      if (!enoughQuotes(view)) return { text: card.parts.find(part => !view.pins.has(part.quotes)).ask, where: 'Crew interviews' };
      if (!answeredRight(products.card.stimulus)) return { text: 'choose the stimulus the design must absorb', where: 'Scenario card' };
      if (!answeredRight(products.card.measure)) return { text: 'choose the response measure a count or a run can check', where: 'Scenario card' };
      if (!answeredRight(products.card.quality)) return { text: 'name the quality this card is about', where: 'Scenario card' };
      return null;
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true && answeredRight(blocker(products)),
    next(products) {
      const d = products.diagnose;
      if (d.prediction === null) return { text: 'predict which existing modules adding the heat stream changes', where: 'Diagnose' };
      if (!d.ranBroken) return { text: 'run the heat stream on today’s pipeline', where: 'Diagnose' };
      if (!answeredRight(blocker(products))) return { text: 'choose what makes adding a stream cost an edit', where: 'Diagnose' };
      return null;
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => latestPlan(products) !== null && products.design.optionId !== null &&
      design.tasks.every(task => task.done(products, view)) && whySaid(products),
    next(products, view) {
      if (!latestPlan(products)) return { text: 'commit a plan: the design you will build, and what two changes edit in it', where: 'Coach panel' };
      const open = design.tasks.find(task => !task.done(products, view));
      if (open) return { text: open.now, where: 'Coach panel' };
      if (!whySaid(products)) return { text: 'say why your design passes the card', where: 'Coach panel' };
      return null;
    },
  },
  {
    id: 'decide', label: 'Decide',
    done: ({ design: chosen, decide }) => decide.record !== null && decide.record.optionId === chosen.optionId &&
      typeof decide.record.cost === 'string' && decide.sheetWritten === true,
    next() {
      return { text: 'write the cost you accept and complete your decision record', where: 'Decide' };
    },
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'rules' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      if (g.checks.some(check => check.checkId === 'rules' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

// The steps' own sentences, walked by the ledger test (new-instrument-ledger.mjs).
const words = {
  listenIntro: 'The survey probe watches the star with its optical camera, and the ship’s analysis turns the camera’s frames into Sophia’s report: ' +
    'one line each time the star dims. The probe also carries a heat camera nobody has used yet. ' +
    'Build the scenario card from the crew’s own words: pin at least one quote in the crew interviews.',
  diagnoseIntro: 'Today’s analysis is a pipeline. Each step is a filter, one code module that does one step and passes its output down a pipe ' +
    'to the next filter, and each pipe has one reader. The optical input turns the camera’s raw frames into frames, normalize evens them out, ' +
    'the detector finds each dim of the star as a pulse, and the report writes one line per pulse. To add the heat stream Kite needs a heat input ' +
    'filter, a matcher, matchHeat, that pairs each pulse with the heat readings in a window of 100 ms around it, and a match log. Predict what that costs, then run it.',
  designIntro: 'Choose how the heat stream joins the analysis and predict what it costs, then build it in Architecture Studio or with simple controls. ' +
    'The coach beside the Studio lists what to do.',
  studioGuide: 'The Studio’s own guide at the lower left, which counts “Step … of 8”, is not part of this exercise. You can ignore it.',
  stimulusGroupLabel: 'Change request to count',
  decideIntro: 'Each design counted against the card: what each change touches, and the module rules it breaks. Read your own row, then write what your decision costs.',
};

export const newInstrument = {
  id: 'new-instrument', number: 2, title: 'A New Instrument Before Dawn', objective: 'Add the heat camera to the analysis',
  // The bridge before the exercise: new text, read on screen until the story script is recorded.
  bridge: {
    speaker: captain,
    dialogue: 'Air’s flowing again, thanks to you. Sophia wants to put the survey probe’s heat camera to work before the star starts its next count at dawn. She wants a word with you first.',
    recap: 'The fans are running. The survey probe watches the star with its optical camera, and Sophia’s report has a line for every dim. The probe also carries a heat camera nobody has used yet.',
  },
  style: ['pipes-and-filters', 'repository'], missionIndex: 1, words,
  card, diagnose, stimuli, design, options, record, revisit, guard, steps,
  questions: [
    ['card', 'stimulus'], ['card', 'measure'], ['card', 'quality'],
    ['diagnose', 'prediction'], ['diagnose', 'questions', 'blocker'],
    ['design', 'why'], ['decide', 'evidenceRun'], ['guard', 'brokenLine'],
  ],
  // The Studio opens on the Architecture view, where the pipeline's filters and pipes are drawn.
  studio: { startView: 'topology' },
  sampleWords: { style: 'pipeline', reader: 'matchHeat', skipped: 'heatInput', replayLines: 10 },
  // What Architecture Studio brings back in this exercise: the module rules, comparing two versions, and the count of
  // what a change touches, each just before the task that uses it. Data until the Studio's mission mode lands.
  console: {
    visibleAtStart: [],
    moments: ['task-open:rules', 'task-open:compare'],
    reveals: [
      {
        id: 'new-instrument-module-check', moment: 'task-open:rules', parts: ['module-check'], highlight: 'module-check', task: 'rules', style: 'highlight',
        kite: 'This is the module rules check: it reads which code module may use which, layer by layer, and lists every use that skips a layer. Run it on your design now.',
      },
      {
        id: 'new-instrument-compare-versions', moment: 'task-open:compare', parts: ['compare-versions'], highlight: 'compare-versions', task: 'compare', style: 'highlight',
        kite: 'Compare versions puts two saved versions side by side and lists every part that differs. Save your design as a version, then compare it with the design without the heat stream.',
      },
      {
        // The change count is the exercise's instrument, which Diagnose's run already uses, so it comes back there.
        id: 'new-instrument-change-count', moment: 'task-done:prediction', parts: ['change-count'], highlight: 'change-count', task: 'run-heat', style: 'highlight',
        kite: 'This is the change count: it lists what a change touches, module by module, from modules edited to public contracts changed. Run the heat stream on today’s pipeline and read its count.',
      },
    ],
  },
  table: {
    columns,
    notes: [
      'Each count starts from the same design without the heat stream. Moving today’s pipeline onto a store is a one-time cost this table leaves out.',
      'A module counts as edited when what it uses, its settings or its public contract changes; a module that reads a format whose shape changed counts too.',
      'A part failing mid-run is argued from each style, not run.',
    ],
    // Asked once the student's row shows, before the record (the plan's table question).
    question: {
      prompt: 'Both designs meet the card. Which change tells them apart?',
      choices: [
        { id: 'add-heat', label: 'Adding the heat stream', correct: true,
          feedback: 'Right. The pipeline has to change where the report’s input comes from; the store’s readers stay as they are.' },
        { id: 'widen-window', label: 'Widening the match window',
          feedback: 'That change costs one edit in both, to the matcher’s window. It is in the table on purpose: not every change tells designs apart.' },
        { id: 'replace-optical', label: 'Replacing the optical camera',
          feedback: 'That one costs one module in both. Whether it stays that way comes due later in the voyage.' },
      ],
    },
  },
  payoff: {
    shownWhen: products => products.design.meetsCard === true,
    speaker: 'Sophia Ko',
    text: 'They stay cold. The plates don’t soak up the light, they throw it back. They’re mirrors.',
    unrecorded: true,
  },
  handbook: {
    arrivals: {
      afterDiagnose: ['pipes-and-filters'],
      design: ['repository', 'layers', 'intermediary'],
      decide: ['modifiability'],
    },
    needed: ['pipes-and-filters', 'repository', 'layers', 'modifiability'],
    movedLessons: [],
    cards: [
      {
        id: 'pipes-and-filters', term: 'Pipes and filters', alsoCalled: 'Pipeline',
        definition: 'Each filter takes a stream of data in, does one step and passes its output down a pipe to the next filter. A filter knows nothing about the filters before or after it.',
        example: 'The galley’s water line: a sediment filter, a carbon filter, then a heater, joined by pipes. Adding a softener means cutting the pipe before the heater and joining it again.',
        promotes: 'Each filter can be written, tested and replaced on its own.',
        costs: 'The filters’ order is part of the design: a new step in the middle rewires the step after it, and a part that fails mid-run leaves half-processed data in the pipes.',
        usedBy: ['pipeline-heat'], book: 'SEBook/architectural_styles/pipes_and_filters.html#overview',
      },
      {
        id: 'repository', term: 'Shared repository', alsoCalled: 'Repository',
        definition: 'Components share data through one central store: writers put records in, readers take the records they need out, and no component calls another.',
        example: 'The ship’s cargo manifest: the loaders write each crate in, and the galley and the medic each read the crates they care about. A new reader adds no change to the loaders.',
        promotes: 'A new writer or reader joins without changing the others.',
        costs: 'Every reader depends on the store: when it is slow or fails, every reader waits, and a change to a record’s format reaches every reader of it.',
        usedBy: ['repository-heat', 'repository-raw-heat'], book: 'SEBook/architectural_styles/catalog.html#shared-repository',
      },
      {
        id: 'layers', term: 'Layers',
        definition: 'Modules are grouped into layers, and a module may use only modules on its own layer or the layer just below it.',
        example: 'The bridge display sits on the ship’s records, which sit on the sensors. A new sensor changes the records layer, and the display never notices.',
        promotes: 'A change to a lower layer stops at the layer above it.',
        costs: 'Every request passes each layer in between, and a use that reaches further down lets the next change reach further too.',
        usedBy: ['pipeline-heat', 'repository-heat'], book: 'SEBook/architectural_styles/layers.html#the-essence-of-layering',
      },
      {
        id: 'modifiability', term: 'Modifiability', alsoCalled: 'Changeability',
        definition: 'How easily a class of changes can be made to a system, often measured by which modules a change must touch, or must not touch.',
        example: 'A new menu format for the galley should change the module that reads menus and nothing else.',
        costs: 'A design that makes one kind of change cheap can make another dearer. Count the changes the crew expects, not every change.',
        usedBy: ['pipeline-heat', 'repository-heat'], book: 'SEBook/quality_attributes.html#categorizing-quality-attributes',
      },
      {
        id: 'intermediary', term: 'Use an intermediary', alsoCalled: 'Adapter',
        definition: 'A modifiability tactic: put a part between two others, so that a change on one side stops at the part in between. ' +
          'It comes from Software Architecture in Practice; the SE Book’s tactics chapter covers availability and performance only.',
        example: 'The heat input filter and the heat adapter are intermediaries: when a camera’s raw format changes, only they change.',
        costs: 'Every intermediary is one more part to build, run and keep in step.',
        usedBy: ['pipeline-heat', 'repository-heat'], book: 'SEBook/architectural_tactics.html#how-the-tactics-are-organized',
      },
    ],
  },
  // Asked by Mara before Listen, about the air repair (the check-in itself is not built yet).
  checkIns: {
    askedBy: 'engineer',
    framing: {
      air: 'Before we wire in Sophia’s camera, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer.',
      tactics: 'And one more, about the heartbeat watchdog that watches the air controllers.',
    },
  },
  // This exercise's own checks, asked before exercise 3: built from the board script's questions about it
  // (new-instrument-board-script.mjs, NEXT_EXERCISE_QUESTIONS). The order follows what a filter needs; a new camera
  // costs what read its raw format.
  // A check is the same for every student, so the camera question is asked of a chain where only Unpack reads a raw
  // format, and the answer for copies says why it does not fit that chain. Spoken at exercise 3's start, the same
  // question is asked of the student's own chain (x3-2-*, with Kite's minutes for it).
  checks: NEXT_EXERCISE_QUESTIONS.map(question => (question.id === 'gyro' ? {
    id: 'filter-order',
    prompt: question.ask.map(id => LINES[id].text).join(' '),
    choices: question.answers.map(answer => ({ label: LINES[answer.ask].text, correct: Boolean(answer.right), feedback: LINES[answer.reply].text })),
  } : {
    id: 'camera-change',
    prompt: 'The new optical camera writes a different raw format. In a chain where only Unpack reads a raw format, and Report reads the old one through Kite’s patch, what does Kite have to write?',
    choices: question.answers.map(answer => ({
      label: LINES[answer.ask].text,
      correct: answer.right === 'general',
      feedback: answer.right === 'general' ? 'Right. One filter knew the old format, and Report, through Kite’s patch.'
        : answer.right === 'copies' ? 'That is what a chain of copies needs. Here only Unpack reads the raw format: one new Unpack, and Report.' : LINES[answer.reply].text,
    })),
  })),
  checkInsOnFinish: [{ lesson: 'filter-order', due: 'exercise-3' }, { lesson: 'camera-change', due: 'exercise-3' }],
  // Last Light calls this decision in: rail B takes the optical camera with it, and Mara fits the pods' camera.
  calledIn: [{
    at: 4, stimulusId: 'replace-optical', label: 'The optical camera was replaced',
    referenceOptionId: 'pipeline-heat',
    referenceSentence: 'Only the input filter reads the old camera format. Replacing the camera changes one module.',
    // Called with (measurement, design, products): the student's design names which module the change touched.
    sentence: (measurement, design, products) => 'The probe’s optical camera wore out, as Mara said it would, and she swapped in the new model. ' +
      'In your design that touched one module, ' + (products?.design?.optionId === 'repository-heat' ? 'its adapter' : 'its input filter') + ', as your table said.',
    entry: () => ({ quality: 'Modifiability', scenario: 'Replacing the optical camera', value: '1 module', evidence: 'comes due' }),
  }],
  finished: { text: 'A New Instrument Before Dawn is done. Continue to the bridge.', where: 'Bridge' },
  // Played on one board (board-model.mjs; new-instrument-board.mjs): Understand, Requirements and Design, the pipeline
  // as the stage. The five steps' content above stays for the steps and tests that still read it.
  board: newInstrumentBoard,
};
