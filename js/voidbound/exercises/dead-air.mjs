/**
 * Exercise 1, Dead Air, as data: the scenario card, the questions with their
 * feedback, the coach's tasks, the named options' words, the quality impact
 * table's columns, the decision record's prompts, Guard's words and the steps.
 *
 * Predicates take `(products, view)`: `products` is the exercise's saved
 * products (voyage-save.mjs) and `view` is `{ pins: Set, measurements, recognition }`.
 * The design itself, the options as builders and the measurements live in
 * dead-air-design.mjs and measure.mjs.
 */
import { engineer, captain } from '../voyage.mjs';
import { lessons } from '../library-lessons.mjs';
import { deadAirBoard } from './dead-air-board.mjs';

const choice = (id, label, feedback, correct = false) => ({ id, label, feedback, correct });
const answeredRight = answer => answer?.correct === true;
const railId = rail => 'rail-' + rail.toLowerCase();

// ---------------------------------------------------------------- Listen

const coastTurn = {
  id: 'coast', kind: 'Probe', requires: ['outage'],
  label: 'How long do the fans keep the air moving without a command?',
  evidence: 'The fans coast for ten ticks after their last command. Then the air stops moving.',
  reply: 'The fans coast for ten ticks after their last command. Then the air stops moving. ' +
    'That’s how long a controller has to reach them after a rail fails.',
};

// Mara's reply about the jump, in the words she can say from engineering before anyone has pulled a breaker: what
// she saw, not why (decision D2). New: on screen as text until the story script is recorded.
const outageWords = 'The air stopped moving during the jump. Rail A had tripped. Rail B stayed live the whole time.';

/**
 * Dead Air's interview, as the places use it: on the bridge the captain answers what must still work and Mara, on
 * the intercom, what happened and how long the fans coast. Her answer about the jump says what she saw, not what both
 * controllers shared, which engineering's breakers show (D2). The turns the places do not ask (the deck, the drill,
 * the wiring and the budget) are left out. Returns a copy; the crew's dialogue file stays as recorded.
 */
export function listenScenario(crewScenario0) {
  const scenario = structuredClone(crewScenario0);
  const asked = { [engineer.portrait]: ['outage', 'coast'], [captain.portrait]: ['air-need'] };
  for (const person of scenario.stakeholders) {
    if (person.id === engineer.portrait) person.turns.push({ ...coastTurn });
    person.turns = person.turns.filter(turn => asked[person.id]?.includes(turn.id));
  }
  const turn = id => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
  Object.assign(turn('outage'), { reply: outageWords, evidence: outageWords, unrecorded: true });
  turn('air-need').requires = [];
  const requires = {
    [engineer.portrait]: [['outage'], ['coast']],
    [captain.portrait]: [['air-need']],
  };
  scenario.goals = scenario.goals.map(goal => ({ ...goal, requires: requires[goal.id] ?? goal.requires }));
  return scenario;
}

const card = {
  // The student chooses the stimulus and the response measure from three each; later exercises fade this help.
  mode: 'choose-measure',
  // Listen asks for at least this many pinned quotes, not for one per part.
  quotesNeeded: 1,
  // The fans coast ten ticks from their last command, so the measure counts from the last command, not the failure.
  statement: 'When rail A or rail B fails after the jump, a controller keeps commanding the cabin fans, ' +
    'and the fans get their next command within 10 ticks of the last one.',
  given: [
    { id: 'source', label: 'Source', text: 'Power distribution' },
    { id: 'environment', label: 'Environment', text: 'After the jump, 24 people on reserve air, cabin doors shut' },
  ],
  parts: [
    {
      id: 'stimulus', label: 'Stimulus', quotes: 'outage', chosenBy: 'stimulus', text: null,
      smell: 'Without a stimulus this is a metric without a scenario: nobody can say which failure the design must survive.',
      ask: 'ask Mara what went dark during the jump',
    },
    {
      id: 'artifact', label: 'Artifact', quotes: 'wiring',
      text: 'The cabin air control loop: the oxygen controllers and the fans they command',
      smell: 'Without an artifact the card does not say which part must respond.',
      ask: 'ask the captain what he saw on the cabin deck, then ask Mara about the two controllers',
    },
    {
      id: 'response', label: 'Response', quotes: 'air-need',
      text: 'A controller keeps commanding the fans.',
      smell: 'Without a response the card names a failure but not what must still happen.',
      ask: 'ask the captain what must still work if the power fails again',
    },
    {
      id: 'measure', label: 'Response measure', quotes: 'coast', chosenBy: 'measure',
      text: 'The fans get their next command within 10 ticks of the last one.',
      smell: 'Without a response measure this is a scenario without a metric: no run can fail it.',
      ask: 'ask Mara how long the fans keep the air moving without a command',
    },
  ],
  stimulus: {
    prompt: 'Stimulus: which failure must the design survive?',
    source: 'air-need',
    whoKnows: 'The captain knows what the crew must live through. Ask him what must still work if the power fails again.',
    shownAfterPin: 'outage',
    choices: [
      choice('rail-a', 'Rail A fails.',
        'Rail A is the rail that failed last night, but rail B can fail too. A card that names only rail A lets a design pass that loses the air when rail B goes.'),
      choice('any-rail', 'Rail A or rail B fails.',
        'Right. Either rail can fail, and the crew needs air both times, so the test must cut each rail in turn.', true),
      choice('program-stop', 'The primary controller’s program stops.',
        'That is the stimulus of yesterday’s drill, and the drill passed. Last night the fault was a power rail, and the card must name the failure the crew lived through.'),
    ],
  },
  // The student builds the response measure: one candidate a run can check, one no run can fail, and one that
  // counts from the wrong moment. The number comes from Mara's answer about the fans.
  measure: {
    prompt: 'Response measure: what must a test count, and against which limit?',
    source: 'coast',
    whoKnows: 'The number in these measures comes from Mara. Ask her how long the fans keep the air moving without a command.',
    choices: [
      choice('from-last-command', 'The fans get their next command within 10 ticks of the last one.',
        'Right. The fans start coasting at their last command, so the count starts there, and they coast for 10 ticks. A test can count that.', true),
      choice('air-moves', 'The air keeps moving.',
        'That is what the crew wants, but no test can fail it: it names nothing to count and no limit. A response measure says what to count and how much is too much.'),
      choice('from-failure', 'A controller commands the fans within 10 ticks of the rail failing.',
        'The fans start coasting at their last command, and that command came before the rail failed. Counted from the failure, a test could pass this card while the fans run out of coast and the air stops.'),
    ],
  },
  quality: {
    prompt: 'Quality: which quality is this card about?',
    smell: 'Until the quality is named, this card cannot be weighed against other concerns, such as the power a design draws.',
    choices: [
      choice('availability', 'Availability',
        'Right. The card asks that the service keeps working when a part fails. That is availability.', true),
      choice('performance', 'Performance',
        'Performance is about how fast the system responds under load. Nothing here is slow: the service stops when its power fails.'),
      choice('energy', 'Energy',
        'Power matters to Mara, and you will weigh it when you decide. The card itself asks whether the air keeps moving after a failure.'),
      choice('testability', 'Testability',
        'Testability is about how easily a fault can be made visible. Yesterday’s drill is a testability question. The card asks for service after a failure.'),
    ],
  },
};

// ---------------------------------------------------------------- Diagnose

const diagnose = {
  prediction: {
    id: 'prediction',
    prompt: 'Rail A trips again with the design as it is. What happens to the cabin air?',
    choices: [
      choice('spare-saves', 'The spare takes over within a few ticks and the air keeps moving.',
        'The air does not keep moving: the instrument shows that no controller has power after the cut. Yesterday’s drill stopped only the primary’s program and left rail A on, so it never showed what a rail failure does to the spare.'),
      choice('coast-then-stop', 'The fans coast for ten ticks, then the air stops until rail A is back and a controller has started.',
        'Both controllers lose power together. No command reaches the fans, so they coast for ten ticks and stop.', true),
      choice('stops-at-once', 'The air stops at once.',
        'The fans keep turning for ten ticks without a command. The air slows only when they stop.'),
    ],
  },
  // The run of the design as found against the stimulus that broke it.
  run: { id: 'run-broken', label: 'Run the rail A failure', stimulusId: 'rail-a', optionId: 'as-found', regionLabel: 'Rail A failure, design as found' },
};

// Asked in order once the run has been shown; the last names the blocker.
diagnose.questions = [
  {
    id: 'loop-part',
    // The question's lead-in, a sentence whose term opens its handbook card.
    intro: ['Cabin air is a ', { card: 'process-control', text: 'process-control loop' },
      ': a sensor measures the air, a controller decides, an actuator acts, and the cabin air changes.'],
    prompt: 'In the process-control loop, which part did rail A take out?',
    choices: [
      choice('sensor', 'Sensor: the air sensor', 'The air sensor runs on reserve power and kept measuring.'),
      choice('controller', 'Controller: the oxygen controllers',
        'Right. Rail A took out the part that decides. Without a decision no command reaches the fans, and the loop is open.', true),
      choice('actuator', 'Actuator: the fans',
        'The fans run on reserve power. They slow because no command arrives, not because they lost power.'),
      choice('plant', 'Plant: the cabin air', 'The cabin air is what the loop controls. It changes because the loop opened.'),
    ],
  },
  {
    id: 'blocker',
    prompt: 'What blocks the response measure?',
    choices: [
      choice('shared-rail', 'The two controllers share rail A, so one fault stops both.',
        'Right. Redundancy depends on what the copies share, not on how many there are.', true),
      choice('slow-spare', 'The spare starts too slowly.',
        'The spare never starts. It lost power at the same moment as the primary, and a faster takeover cannot help a copy without power.'),
      choice('short-coast', 'The fans coast for too short a time.',
        'Ten ticks is a property of the fans, which the crew cannot change. The card asks the software to send a command within that time.'),
      choice('one-copy', 'There is only one controller.',
        'There are two. Counting copies is not enough when one fault reaches both.'),
    ],
  },
];
const diagnoseAnswer = (products, id) => products.diagnose.questions?.[id];

// ---------------------------------------------------------------- Options and Design

const options = [
  { id: 'as-found', label: 'Both controllers on rail A, warm spare (as found)', readiness: 'passive', separateRails: false },
  { id: 'both-on-b', label: 'Both controllers on rail B, warm spare', readiness: 'passive', separateRails: false },
  {
    id: 'passive-redundancy', label: 'Passive redundancy on two rails', readiness: 'passive', separateRails: true,
    decision: 'Run the controllers on different rails, with the second as a warm spare that takes over when the primary’s heartbeat stops.',
  },
  {
    id: 'active-redundancy', label: 'Active redundancy on two rails', readiness: 'active', separateRails: true,
    decision: 'Run the controllers on different rails, and let both decide every cycle.',
  },
];
const onSeparateRails = optionId => options.some(option => option.id === optionId && option.separateRails);

// The plan the student commits before anything in Design reacts: where the second controller runs, and why.
// A wrong plan may be committed; the run shows it fail, and a revised plan is added after the first.
const rails2 = [{ id: 'RailA', label: 'rail A' }, { id: 'RailB', label: 'rail B' }];
const planReasons = [
  { id: 'no-shared-rail', label: 'the two controllers would no longer share a power rail', right: true },
  { id: 'more-capacity', label: 'that computer has more free capacity' },
  { id: 'faster-takeover', label: 'a spare there would take over faster' },
  { id: 'two-copies', label: 'two controllers are safer than one' },
];
const plan = {
  // Two blanks, each filled from a short list; the committed plan is `{ rail, reason }`.
  kind: 'blanks',
  title: 'Your plan',
  intro: 'The second controller is the spare you met in Diagnose. Before you change anything, commit a plan for it: the Studio and the air instrument stay still until you do.',
  blanks: [
    { id: 'rail', legend: 'The second controller runs on', choices: rails2 },
    { id: 'reason', legend: 'because', choices: planReasons },
  ],
  commitLabel: 'Commit my plan',
  reviseLabel: 'Revise my plan',
  missing: 'Choose a rail and a reason, then commit.',
  committed: 'Plan committed. You can change the design now, and the air instrument runs every change you make.',
  /** The plan as one line, as the coach, Decide and the ship log show it. */
  sentence: ({ rail, reason }) => 'The second controller runs on ' + rails2.find(item => item.id === rail).label +
    ', because ' + planReasons.find(item => item.id === reason).label + '.',
  // A plan that gives the right reason has already said why the design survives, so Design skips its why question.
  saysWhy: plan => planReasons.some(item => item.id === plan?.reason && item.right),
};
const latestPlan = products => products.design.plans?.at(-1) ?? null;

const design = {
  plan,
  tasks: [
    {
      id: 'move-spare',
      now: 'put your plan into the design: change which rail a controller runs on',
      // The task says how to move a controller, never where to: choosing the rail is the student's design decision.
      text: 'Change which rail a controller runs on. For the spare, choose “tactic warmSpare” in the primary’s box, change Replica host under Replica 1, then choose Preview tactic and Apply tactic. For the primary, change Assigned host in its Properties.',
      // The Studio draws a replica that a tactic adds as a row on the component it copies, not as a box of its own.
      aside: 'The spare has no box of its own: the tactic Replicate and distribute adds it as a copy of the primary, so the diagram shows the tactic’s row in the primary’s box.',
      done: products => onSeparateRails(products.design.optionId),
    },
    {
      id: 'readiness',
      now: 'choose how ready the spare is',
      text: 'Choose how ready the spare is. Passive redundancy keeps a warm spare that takes over when the primary’s heartbeat stops. Active redundancy has both controllers decide every cycle.',
      done: products => products.design.controlsChosen.includes('readiness'),
    },
    {
      id: 'both-cuts', now: 'read the air instrument for each rail cut', text: 'Read the air instrument for each rail cut. In both, the fans must get their next command within 10 ticks of the last one.',
      done: products => products.design.meetsCard === true,
    },
  ],
  // Coach controls for what the student decides beside the Studio. The design itself holds the value
  // (dead-air-entry.mjs controlValues and applyControl); `cards` are the handbook cards the control names.
  controls: [{
    id: 'readiness',
    prompt: 'How ready is the spare?',
    choices: [
      { id: 'passive', label: 'Passive redundancy: warm spare with heartbeat' },
      { id: 'active', label: 'Active redundancy: both decide every cycle' },
    ],
    cards: [{ card: 'passive-redundancy', text: 'passive redundancy' }, { card: 'active-redundancy', text: 'active redundancy' }],
  }],
  stuck: {
    hint: lessons.find(lesson => lesson.id === 'air').hint,
    card: 'fault-isolation',
    showMeLabel: 'Show me',
    // What Show me does for the open task: apply a named option to the frame, or focus a coach control.
    showMe: { 'move-spare': { applyOption: 'passive-redundancy' }, readiness: { focusControl: 'readiness' } },
  },
  // Simple controls are the same decisions as the Studio's, not named solutions: a rail for each controller.
  // How ready the spare is stays the coach's readiness control.
  // Each is a radio group; dead-air-entry.mjs simpleValues reads its value from the design and applySimple applies it.
  simpleControls: [
    { id: 'primary', legend: 'The primary controller runs on', choices: [{ id: 'RailA', label: 'Rail A' }, { id: 'RailB', label: 'Rail B' }] },
    { id: 'spare', legend: 'The spare runs on', choices: [{ id: 'RailA', label: 'Rail A' }, { id: 'RailB', label: 'Rail B' }] },
  ],
  // Asked only when the committed plan gave another reason: a plan with the right reason has already said it.
  why: {
    prompt: 'Your design passes. Why does it survive a failure of either rail?',
    choices: [
      choice('different-rails', 'The controllers draw power from different rails, so one rail failure leaves one of them running.',
        'Right. One fault can no longer reach both copies.', true),
      choice('two-copies', 'There are two controllers.',
        'There were two in the design as found, and one rail stopped both. What matters is what the copies share.'),
      choice('fast-takeover', 'The spare takes over quickly.',
        'A takeover helps only a controller that still has power. Yours survives because it is on the other rail.'),
    ],
  },
};

// ---------------------------------------------------------------- Decide

const rails = ['A', 'B'];

const COAST_TICKS = 10;
const watts = power => (Math.round(power * 10) / 10) + ' W';

const columns = [
  {
    id: 'gap', quality: 'Availability', scenario: 'Longest wait for a fan command', evidence: 'measured',
    cell(all) {
      // Past the fans' ten ticks of coasting the air stops, whatever the number.
      const failing = rails.find(rail => all[railId(rail)].longestSilenceTicks > COAST_TICKS);
      if (failing) return { value: 'Air stops when rail ' + failing + ' fails', rank: Infinity };
      const worst = Math.max(...rails.map(rail => all[railId(rail)].longestSilenceTicks));
      return { value: worst + ' ticks', rank: worst };
    },
  },
  {
    id: 'power', quality: 'Energy', scenario: 'Power for the oxygen controllers with both rails up', evidence: 'measured',
    cell(all) {
      const power = all['rail-a'].controllerPowerW;
      return { value: watts(power), rank: Math.round(power * 10) / 10 };
    },
  },
  {
    id: 'testability', quality: 'Testability', scenario: 'Exercising the recovery path', evidence: 'argued',
    cell(all, option) {
      return option.readiness === 'active'
        ? { value: 'Both paths run all the time', rank: 0 }
        : { value: 'The takeover runs only in a failure and needs its own drill', rank: 1 };
    },
  },
];

// The record: the student writes the cost and chooses the run that could have proved the decision wrong. The
// driver comes from the card, the alternative from the table's other passing row, the mechanism from the blocker.
const record = {
  title: 'Decision record',
  mechanism: 'What blocked the measure: the two controllers shared rail A, so one fault stopped both. Your design removes that.',
  cost: {
    label: 'The cost you accept, with a number from your row of the table',
    placeholder: 'What your design gives up against the other design that meets the card',
    // Asked once when the cost cites no number from the student's row; saving again keeps their words.
    askForNumber: 'Which number in your row of the table shows this cost? Add it, or save again to keep your words.',
  },
  evidence: {
    id: 'evidence-run',
    prompt: 'Which of your runs could have proved this decision wrong?',
    right: 'Right. That run cut a rail under your own design, and it could have shown the fans waiting too long. It did not.',
    wrong: label => 'That run tested ' + label + ', not your design, so nothing it showed could prove your decision wrong.',
  },
  revisitLegend: 'Reverse this decision if',
};

const revisit = [
  { id: 'both-rails', label: 'Both rails fail together', evidence: 'measured', survives: () => false },
  { id: 'shared-defect', label: 'A defect in the controller software stops every copy', evidence: 'argued', survives: () => false },
  { id: 'tighter-card', label: 'The fans need a command at least every 5 ticks', evidence: 'measured', survives: optionId => optionId === 'active-redundancy' },
];

// ---------------------------------------------------------------- Guard

// Every text of Guard is built from one `words` object, dead-air-entry.mjs guardWords(design, controls):
// `{ sharedRail, otherRail, readiness, gap, longest }` for the student's design and Kite's patch of it.
const guard = {
  // Kite names the controllers as the student's design has them: a warm spare, or two that both decide.
  patchText: ({ sharedRail, readiness }) => (readiness === 'active'
    ? 'I started the second controller on rail ' + sharedRail + ', next to the first, because that computer has more free capacity. ' +
      'I ran yesterday’s drill and the air kept moving.'
    : 'I started the spare on rail ' + sharedRail + ', because that computer has more free capacity. ' +
      'I ran yesterday’s drill and the spare took over.'),
  // Kite asks this directly above the checks, once the student has named the line his patch breaks.
  checkQuestion: 'Which check should I run before we go live?',
  brokenLine: {
    prompt: 'Which line of your decision record does Kite’s patch break?',
    correct: 'decision',
    feedback: {
      scenario: 'The driver still says what the crew needs. The patch changes the design underneath it.',
      decision: 'Your decision put the copies on different rails so that one fault cannot stop both. The patch puts them back on one rail.',
      mechanism: 'That line is what you found in Diagnose about the design as found, and it is still true. The patch brings the shared rail back by undoing your decision.',
      alternatives: 'The alternative is still the other design that meets the card. The patch changes your own design.',
      costs: 'The cost you accepted is unchanged. What the patch breaks is the decision itself.',
      evidence: 'Your run still shows your design meeting the card. Kite’s patch is a different design, and nobody has cut its rails yet.',
      revisit: 'That line names what would make you reverse the decision, and none of it happened. Kite changed the design, not the ship.',
    },
  },
  checks: ({ otherRail, sharedRail }) => [
    { id: 'drill', label: 'Stop the primary controller’s program, as yesterday’s drill did', stimulusId: 'program-stop', right: false },
    { id: 'other-rail', label: 'Cut rail ' + otherRail, stimulusId: railId(otherRail), right: false },
    // D4: the single pull of the rail Kite's patch shares. It catches the patch, but is narrower than the card's
    // stimulus, so the repair is checked on each rail.
    { id: 'shared-rail', label: 'Cut rail ' + sharedRail, stimulusId: railId(sharedRail), right: false, narrow: true },
    { id: 'each-rail', label: 'Cut each rail in turn', stimulusIds: ['rail-a', 'rail-b'], right: true },
  ],
  weakPassed: ({ sharedRail }) => 'Passed. This check never cuts rail ' + sharedRail +
    ', the rail both controllers now share. Here is the stimulus it missed.',
  missedStimulus: ({ sharedRail }) => railId(sharedRail),
  chooseAnother: 'Choose another check.',
  rightFailed: ({ sharedRail }) => 'Failed on rail ' + sharedRail + ': no controller has power until the rail returns.',
  repairLabel: 'Ask Kite to repair',
  // Kite counts from the cut; the card counts from the fans' last command.
  repairPassed: ({ longest }) => `Kite’s repair passed: with each rail cut in turn, the fans got their next command within ${longest} ticks of the last one. Kite counts his ticks from the cut.`,
  diffUnavailable: 'The Python preview is unavailable. Compare the spare’s Assigned host in Studio’s Deployment view.',
  correction: ({ otherRail, gap, readiness }) => 'You caught a shared power rail. I put the ' +
    (readiness === 'active' ? 'second controller' : 'spare') + ' back on rail ' + otherRail +
    ' and cut each rail in turn. A command reached the fans ' + (gap ? 'within ' + gap + ' ticks' : 'without a gap') + ' both times.',
};

// ---------------------------------------------------------------- Steps

// A plan that gave the right reason has already said why the design survives.
const whySaid = products => answeredRight(products.design.why) || plan.saysWhy(latestPlan(products));
const enoughQuotes = view => card.parts.filter(part => view.pins.has(part.quotes)).length >= card.quotesNeeded;
const diagnoseWhere = 'Diagnose';

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: (products, view) => enoughQuotes(view) && answeredRight(products.card.stimulus) &&
      answeredRight(products.card.measure) && answeredRight(products.card.quality),
    next(products, view) {
      if (!enoughQuotes(view)) return { text: card.parts.find(part => !view.pins.has(part.quotes)).ask, where: 'Crew interviews' };
      if (!answeredRight(products.card.stimulus)) return { text: 'choose the stimulus the card must survive', where: 'Scenario card' };
      if (!answeredRight(products.card.measure)) return { text: 'choose the response measure a test can check', where: 'Scenario card' };
      if (!answeredRight(products.card.quality)) return { text: 'name the quality this card is about', where: 'Scenario card' };
      return null;
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: products => products.diagnose.prediction !== null && products.diagnose.ranBroken === true &&
      answeredRight(diagnoseAnswer(products, 'loop-part')) && answeredRight(diagnoseAnswer(products, 'blocker')),
    next(products) {
      const d = products.diagnose;
      if (d.prediction === null) return { text: 'predict what the air does when rail A fails', where: diagnoseWhere };
      if (!d.ranBroken) return { text: 'run the rail A failure', where: diagnoseWhere };
      if (!answeredRight(diagnoseAnswer(products, 'loop-part'))) return { text: 'name the part of the loop rail A took out', where: diagnoseWhere };
      if (!answeredRight(diagnoseAnswer(products, 'blocker'))) return { text: 'choose what blocks the response measure', where: diagnoseWhere };
      return null;
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => latestPlan(products) !== null && products.design.optionId !== null &&
      design.tasks.every(task => task.done(products, view)) && whySaid(products),
    next(products, view) {
      if (!latestPlan(products)) return { text: 'commit a plan: where the second controller runs, and why', where: 'Coach panel' };
      const open = design.tasks.find(task => !task.done(products, view));
      if (open) return { text: open.now, where: 'Coach panel' };
      if (!whySaid(products)) return { text: 'say why your design survives a failure of either rail', where: 'Coach panel' };
      return null;
    },
  },
  {
    id: 'decide', label: 'Decide',
    // Decide writes the sheet only once the record has no problems (decision-record.mjs
    // recordProblems), so a written sheet for this option's record means the record is complete.
    done: ({ design: chosen, decide }) => decide.record !== null && decide.record.optionId === chosen.optionId &&
      typeof decide.record.cost === 'string' && decide.sheetWritten === true,
    next() {
      return { text: 'write the cost you accept and complete your decision record', where: 'Decide' };
    },
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'each-rail' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      // A pull that failed caught the patch: the right check, or the narrower pull of the shared rail (D4).
      if (g.checks.some(check => check.checkId !== 'drill' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

// The steps' own sentences, so that every line the student reads in Dead Air is reviewed here and walked by the
// ledger test (dead-air-ledger.mjs).
const words = {
  diagnoseIntro: 'Before anything is changed, find out what blocks the card. Predict what rail A does to the air this time, then run it.',
  listenIntro: 'Build the scenario card from the crew’s own words. Pin at least one quote in the crew interviews to fill the card. Each quote you pin backs the part it supports.',
  designIntro: 'Plan a design that meets the card whichever rail fails, then build it in Architecture Studio or with simple controls. The coach beside the Studio lists what to do.',
  railBNote: 'Rail B is below rail A: scroll the diagram down.',
  // The accessible name of the instrument's stimulus buttons in Design.
  stimulusGroupLabel: 'Rail to cut',
  decideIntro: 'Your design and the others, measured against the card. Read your own row, then write what your decision costs.',
};

// What Dead Air calls in at exercise 4 (design section 11): rail B fails for real before docking, a stimulus the
// card's check ran but the student never lived through. The value is the same measure as the table's first column,
// the longest wait for a fan command, so the student meets the cost they accepted in the units they accepted it.
// On-screen teaching text, not spoken.
const railBWait = measurement => measurement.longestSilenceTicks + ' ticks';
const calledIn = [{
  at: 4, stimulusId: 'rail-b', label: 'Rail B failed for real',
    referenceOptionId: 'passive-redundancy',
    referenceSentence: 'Rail B took the warm spare down. The primary on rail A kept sending fan commands.',
  sentence(measurement, model, products) {
    const wait = measurement.longestSilenceTicks;
    if (products.design.optionId === 'active-redundancy') {
      return 'Rail B failed for real before docking. The controller on rail A kept commanding the fans with no extra wait, which is what the ' +
        watts(measurement.controllerPowerW) + ' you accepted in Dead Air paid for.';
    }
    if (measurement.servingAfterFault === 'spare') {
      return `Rail B failed for real before docking. Your warm spare on rail A took over, and the fans waited ${wait} ticks for their next command, the wait you accepted in Dead Air. The air never stopped.`;
    }
    return 'Rail B failed for real before docking. It took your warm spare with it; the primary on rail A kept the fans commanded, and life support now runs with no spare.';
  },
  entry: (measurement, model, products) => ({
    quality: 'Availability', scenario: 'Longest wait for a fan command when rail B failed for real', value: railBWait(measurement),
    evidence: 'comes due', exercise: 'Dead Air',
    decision: options.find(option => option.id === products.design.optionId)?.label ?? '', optionId: products.design.optionId,
  }),
}];

// The stimuli the card's check runs, in the order of the instrument's buttons in Design.
const stimuli = [{ id: 'rail-a', label: 'Cut rail A' }, { id: 'rail-b', label: 'Cut rail B' }];

// The Design step's notes beside the coach's tasks, each shown while `shown(products)` holds and the student has
// not yet acted in the Studio frame.
design.notes = [{ text: words.railBNote, shown: products => products.design.optionId === 'as-found' }];

export const deadAir = {
  id: 'dead-air', number: 1, title: 'Dead Air', objective: 'Restore life support', style: 'process-control', missionIndex: 0, words,
  card, diagnose, stimuli, design, options, record, revisit, guard, steps,
  // Every question the student answers, as a path into the products, for the debrief's count of first tries.
  questions: [
    ['card', 'stimulus'], ['card', 'measure'], ['card', 'quality'],
    ['diagnose', 'prediction'], ['diagnose', 'questions', 'loop-part'], ['diagnose', 'questions', 'blocker'],
    ['design', 'why'], ['decide', 'evidenceRun'], ['guard', 'brokenLine'],
  ],
  // The view the Studio frame opens on in Design.
  studio: { startView: 'deployment-diagram' },
  // Words that fill the text-building functions when a test reads every text of the exercise (Guard's, the plan's).
  sampleWords: { sharedRail: 'A', otherRail: 'B', readiness: 'passive', gap: 6, longest: 8 },
  // What Architecture Studio shows, the design console of the software bay: the Deployment view alone at the start;
  // Run with one result card once the plan is told; the warm spare's row after the first run in the Studio; and the
  // Architecture view once the second controller runs on its own rail, where switching how ready it is kept changes
  // who commands the fans. Engineering has no console, so nothing comes back there. Kite's lines are silent text, in
  // the console's panel.
  console: {
    visibleAtStart: ['deployment-view'],
    moments: ['plan-committed', 'studio-run'],
    reveals: [
      {
        id: 'dead-air-run', moment: 'plan-committed', parts: ['run', 'result-card'], highlight: 'run', task: 'both-cuts', style: 'highlight',
        kite: 'Run cuts each rail in turn. The result card says whether the air holds.',
      },
      {
        id: 'dead-air-warm-spare-row', moment: 'studio-run', parts: ['warm-spare-row'], highlight: 'warm-spare-row', task: 'move-spare', style: 'highlight',
        kite: 'This row is the warm spare. Its host is the rail it runs on.',
      },
      {
        id: 'dead-air-architecture-view', moment: 'task-done:move-spare', parts: ['architecture-view'],
        highlight: 'architecture-view', task: 'readiness', style: 'highlight',
        kite: 'This is the Architecture view: the same parts, drawn by who sends commands to whom. It changes when you choose how ready the second controller is kept.',
      },
    ],
  },
  table: {
    columns,
    // What the measured cells assume, shown under the table.
    notes: [
      'The oxygen controller keeps no state, so a warm spare needs none: it can take over from any reading.',
      'A failed controller sends nothing, and the fan drive takes the first command of a cycle, so two controllers that both decide do not fight.',
      'Each controller gets its own copy of every reading through the Studio’s queued connection, not through a message queue.',
      'A rail feeds one controller computer, which idles at 1 W and draws 4 W more while it works on a reading. A warm spare standing by leaves its computer idle.',
    ],
  },
  handbook: {
    arrivals: {
      listen: ['scenario'],
      diagnoseLoop: ['process-control'],
      afterDiagnose: ['fault-isolation'],
      design: ['active-redundancy', 'passive-redundancy', 'heartbeat', 'tactic'],
      decide: ['trade-off'],
    },
    needed: ['process-control', 'fault-isolation', 'active-redundancy', 'passive-redundancy'],
    // Library lessons whose words now live on this exercise's handbook cards.
    movedLessons: ['air', 'tactics', 'tradeoffs'],
    // The exercise page's "Try a variation": a drill of the old missions with its options.
    variation: { text: 'Try a variation: the same outage drill with the primary controller on rail B.', drill: 0, options: { primaryRail: 'B' } },
  },
  calledIn,
  checkInsOnFinish: [
    { lesson: 'air', due: 'exercise-2' },
    { lesson: 'tactics', due: 'exercise-2' },
    { lesson: 'tradeoffs', due: 'debrief' },
  ],
  finished: { text: 'Dead Air is done. Continue to the bridge.', where: 'Bridge' },
  // Dead Air plays on one board (design section 25; dead-air-board.mjs): the Studio as the stage, Kite's column and the
  // phases Understand, Criteria and Design. Kite's guide lives in the board. The five places (dead-air-places.mjs,
  // dead-air-panels.mjs, dead-air-guide.mjs's stops) stay in the repository, unused while the board replaces them; the
  // content above is what the places and the steps read, kept until phases 2 and 3 say which of it they reuse.
  board: deadAirBoard,
};
