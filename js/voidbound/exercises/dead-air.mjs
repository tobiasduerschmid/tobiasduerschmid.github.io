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

/**
 * Dead Air's interview: the crew's first conversation with one more question
 * for Mara, and goals that list the four quotes the scenario card's parts rest on.
 * The card needs only `card.quotesNeeded` of them; the others back their parts.
 * Returns a copy; the crew's dialogue file stays as recorded.
 */
export function listenScenario(crewScenario0) {
  const scenario = structuredClone(crewScenario0);
  scenario.stakeholders.find(person => person.id === engineer.portrait).turns.push({ ...coastTurn });
  const requires = {
    [engineer.portrait]: [['outage'], ['wiring'], ['coast']],
    [captain.portrait]: [['air-need']],
  };
  scenario.goals = scenario.goals.map(goal => ({ ...goal, requires: requires[goal.id] ?? goal.requires }));
  return scenario;
}

const card = {
  // Listen asks for at least this many pinned quotes, not for one per part.
  quotesNeeded: 1,
  statement: 'When any one power rail fails after the jump, a controller keeps commanding the cabin fans, ' +
    'and a command reaches them within 10 ticks of the failure.',
  given: [
    { id: 'source', label: 'Source', text: 'Power distribution' },
    { id: 'environment', label: 'Environment', text: 'After the jump, 24 people on reserve air, cabin doors shut' },
  ],
  parts: [
    {
      id: 'stimulus', label: 'Stimulus', quotes: 'outage', text: null,
      smell: 'Without a stimulus this is a metric without a scenario: nobody can say which failure the design must survive.',
      ask: 'ask Mara what stopped when rail A tripped',
    },
    {
      id: 'artifact', label: 'Artifact', quotes: 'wiring',
      text: 'The cabin air control loop: the oxygen controllers and the fans they command',
      smell: 'Without an artifact the card does not say which part must respond.',
      ask: 'ask the captain what he saw on the cabin deck, then ask Mara what the two controllers share',
    },
    {
      id: 'response', label: 'Response', quotes: 'air-need',
      text: 'A controller keeps commanding the fans.',
      smell: 'Without a response the card names a failure but not what must still happen.',
      ask: 'ask the captain what must still work if a rail fails',
    },
    {
      id: 'measure', label: 'Response measure', quotes: 'coast',
      text: 'A command reaches the fans within 10 ticks of the failure.',
      smell: 'Without a response measure this is a scenario without a metric: no run can fail it.',
      ask: 'ask Mara how long the fans keep the air moving without a command',
    },
  ],
  stimulus: {
    prompt: 'Stimulus: which failure must the design survive?',
    shownAfterPin: 'outage',
    choices: [
      choice('rail-a', 'Rail A fails.',
        'The captain asked for air when either rail fails. A card that names only rail A lets a design pass that loses the air when rail B goes.'),
      choice('any-rail', 'Any one power rail fails, A or B.',
        'Right. The captain’s words cover either rail, so the test must cut each rail in turn.', true),
      choice('program-stop', 'The primary controller’s program stops.',
        'That is the stimulus of yesterday’s drill, and the drill passed. Last night the fault was a power rail, which stops the spare too when the two share it.'),
    ],
  },
  quality: {
    prompt: 'Quality: which quality is this card about?',
    smell: 'Until the quality is named, this card cannot be weighed against the cards for other qualities.',
    choices: [
      choice('availability', 'Availability',
        'Right. The card asks that the service keeps working when a part fails. That is availability.', true),
      choice('performance', 'Performance',
        'Performance is about how fast the system responds under load. Nothing here is slow: the service stops when its power fails.'),
      choice('energy', 'Energy',
        'Power matters to Mara, and the table will show it. The card itself asks whether the air keeps moving after a failure.'),
      choice('testability', 'Testability',
        'Testability is about how easily a fault can be made visible. Yesterday’s drill is a testability question. The card asks for service after a failure.'),
    ],
  },
};

// ---------------------------------------------------------------- Diagnose

const diagnose = {
  prediction: {
    prompt: 'Rail A trips again with the design as it is. What happens to the cabin air?',
    choices: [
      choice('spare-saves', 'The spare takes over within a few ticks and the air keeps moving.',
        'The air does not keep moving. That is what yesterday’s drill showed, but the drill stopped the primary’s program and left rail A on. The spare runs on rail A too, so a rail failure stops it at the same instant.'),
      choice('coast-then-stop', 'The fans coast for ten ticks, then the air stops until rail A returns.',
        'Both controllers lose power together. No command reaches the fans, so they coast for ten ticks and stop.', true),
      choice('stops-at-once', 'The air stops at once.',
        'The fans keep turning for ten ticks without a command. The loop is open, but the air slows only when they stop.'),
    ],
  },
  runLabel: 'Run the rail A failure',
  loopPart: {
    prompt: 'In the process-control loop, which part did rail A take out?',
    choices: [
      choice('sensor', 'Sensor: the air sensor', 'The air sensor runs on reserve power and kept measuring.'),
      choice('controller', 'Controller: the oxygen controllers',
        'Both oxygen controllers run on rail A, so the loop lost the part that decides. Without a decision no command reaches the fans, and the loop is open.', true),
      choice('actuator', 'Actuator: the fans',
        'The fans run on reserve power. They slow because no command arrives, not because they lost power.'),
      choice('plant', 'Plant: the cabin air', 'The cabin air is what the loop controls. It changes because the loop opened.'),
    ],
  },
  blocker: {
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
};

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

const wrongHost = 'Look at the box the spare sits in on the Deployment diagram, or select it and read Assigned host in Properties.';

const design = {
  tasks: [
    {
      id: 'find-spare', text: 'In Studio, open Deployment. Which host runs the spare?',
      question: {
        prompt: 'Which host runs the spare?',
        choices: [
          choice('RailA', 'RailA', 'Right. The spare runs on RailA, the same host as the primary.', true),
          choice('RailB', 'RailB', wrongHost),
          choice('Reserve', 'Reserve', wrongHost),
        ],
      },
      done: products => answeredRight(products.design.spareHostAnswer),
    },
    {
      id: 'move-spare',
      text: 'Select the spare in the diagram, open Properties, set Assigned host to RailB and choose Save properties. Moving the primary to RailB works too.',
      done: products => onSeparateRails(products.design.optionId),
    },
    {
      id: 'readiness',
      text: 'Choose how ready the spare is. Passive redundancy keeps a warm spare that takes over when the primary’s heartbeat stops. Active redundancy has both controllers decide every cycle.',
      done: products => products.design.readinessChosen === true,
    },
    {
      id: 'both-cuts', text: 'Read the air instrument for each rail cut. Both must bring a command within 10 ticks.',
      done: products => products.design.meetsCard === true,
    },
  ],
  readiness: {
    prompt: 'How ready is the spare?',
    choices: [
      { id: 'passive', label: 'Passive redundancy: warm spare with heartbeat' },
      { id: 'active', label: 'Active redundancy: both decide every cycle' },
    ],
  },
  stuck: {
    hint: lessons.find(lesson => lesson.id === 'air').hint,
    card: 'fault-isolation',
    showMeLabel: 'Show me',
    showMe: { 'move-spare': { applyOption: 'passive-redundancy' }, readiness: { focus: 'readiness' } },
  },
  simpleControls: [
    { optionId: 'as-found', label: 'Both on rail A (as found)' },
    { optionId: 'both-on-b', label: 'Both on rail B' },
    { optionId: 'passive-redundancy', label: 'Different rails, warm spare' },
    { optionId: 'active-redundancy', label: 'Different rails, both deciding' },
  ],
  why: {
    prompt: 'Why does your design survive a failure of either rail?',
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

// Power comes in thirds of a unit: a deciding controller is 1, a warm spare 1/3.
function powerText(units) {
  const thirds = Math.round(units * 3);
  if (thirds % 3 === 0) return thirds === 3 ? '1 unit' : thirds / 3 + ' units';
  const whole = Math.floor(thirds / 3);
  return 'About ' + (whole || '') + ['', '⅓', '⅔'][thirds % 3] + ' units';
}

const columns = [
  {
    id: 'gap', quality: 'Availability', scenario: 'Air gap after a rail fails', evidence: 'measured',
    cell(all) {
      const failing = rails.find(rail => all[railId(rail)].commandDelayTicks === null);
      if (failing) return { value: 'Air stops when rail ' + failing + ' fails', rank: Infinity };
      const worst = Math.max(...rails.map(rail => all[railId(rail)].commandDelayTicks));
      return { value: worst === 0 ? 'None' : worst + ' ticks', rank: worst };
    },
  },
  {
    id: 'power', quality: 'Energy', scenario: 'Power for life support with both rails up', evidence: 'measured',
    cell(all) {
      const units = all['rail-a'].powerUnits;
      return { value: powerText(units), rank: units };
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

const costsOf = {
  'passive-redundancy': 'A 6-tick gap after a rail fails, and a takeover that runs only in a failure',
  'active-redundancy': 'Twice the power of a single controller: 2 units against about 1⅓',
};

/** The table question for the student's passing option: their own costs, the other row's, or none. */
function tableQuestion(optionId) {
  const other = Object.keys(costsOf).find(id => id !== optionId);
  return {
    prompt: 'Your design and one other meet the card. What does yours give up compared with it?',
    choices: [
      choice('own-costs', costsOf[optionId], 'Right. Those are the cells where your row is worse than the other design that meets the card.', true),
      choice('other-costs', costsOf[other], 'That is the cost of the other row. Read your own row.'),
      choice('nothing', 'Nothing; it meets the card',
        'Both rows meet the card. A design can meet the card and still cost something the other does not. The table shows what.'),
    ],
  };
}

const record = {
  sentence: {
    label: 'Your reason, in your own words',
    placeholder: 'Why this design meets the card, and why its cost is acceptable',
    starters: [
      'We chose … because the card needs a command within 10 ticks of any rail failing.',
      'We accept … because …',
      'We would choose differently if …',
    ],
  },
};

const revisit = [
  { id: 'both-rails', label: 'Both rails fail together', evidence: 'measured', survives: () => false },
  { id: 'shared-defect', label: 'A defect in the controller software stops every copy', evidence: 'argued', survives: () => false },
  { id: 'tighter-card', label: 'The crew needs a command within 5 ticks', evidence: 'measured', survives: optionId => optionId === 'active-redundancy' },
];

// ---------------------------------------------------------------- Guard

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
      decision: 'Your decision put the copies on different rails so that one fault cannot stop both. The patch puts them back on one rail.',
      scenario: 'The card still says what the crew needs. The patch changes the design underneath it.',
      costs: 'The costs you accepted are unchanged. What the patch breaks is the decision itself.',
      revisit: 'Revisit-if names a change in what the crew needs. Nothing about the crew changed.',
      reason: 'Your reason is still true of your design. Kite’s patch is no longer that design.',
    },
  },
  checks: ({ otherRail }) => [
    { id: 'drill', label: 'Stop the primary controller’s program, as yesterday’s drill did', stimulusId: 'program-stop', right: false },
    { id: 'other-rail', label: 'Cut rail ' + otherRail, stimulusId: railId(otherRail), right: false },
    { id: 'each-rail', label: 'Cut each rail in turn', stimulusIds: ['rail-a', 'rail-b'], right: true },
  ],
  weakPassed: ({ sharedRail }) => 'Passed. This check never cuts rail ' + sharedRail +
    ', the rail both controllers now share. Here is the stimulus it missed.',
  missedStimulus: ({ sharedRail }) => railId(sharedRail),
  chooseAnother: 'Choose another check.',
  rightFailed: ({ sharedRail }) => 'Failed on rail ' + sharedRail + ': no controller has power until the rail returns.',
  repairLabel: 'Ask Kite to repair',
  correction: ({ otherRail, gap, readiness }) => 'You caught a shared power rail. I put the ' +
    (readiness === 'active' ? 'second controller' : 'spare') + ' back on rail ' + otherRail +
    ' and cut each rail in turn. A command reached the fans ' + (gap ? 'within ' + gap + ' ticks' : 'without a gap') + ' both times.',
};

// ---------------------------------------------------------------- Steps

const enoughQuotes = view => card.parts.filter(part => view.pins.has(part.quotes)).length >= card.quotesNeeded;
const diagnoseWhere = 'Diagnose';

const steps = [
  {
    id: 'listen', label: 'Listen',
    done: (products, view) => enoughQuotes(view) && answeredRight(products.card.stimulus) && answeredRight(products.card.quality),
    next(products, view) {
      if (!enoughQuotes(view)) return { text: card.parts.find(part => !view.pins.has(part.quotes)).ask, where: 'Crew interviews' };
      if (!answeredRight(products.card.stimulus)) return { text: 'choose the stimulus the card must survive', where: 'Scenario card' };
      if (!answeredRight(products.card.quality)) return { text: 'name the quality this card is about', where: 'Scenario card' };
      return null;
    },
  },
  {
    id: 'diagnose', label: 'Diagnose',
    done: ({ diagnose: d }) => d.prediction !== null && d.ranBroken === true && answeredRight(d.loopPart) && answeredRight(d.blocker),
    next({ diagnose: d }) {
      if (d.prediction === null) return { text: 'predict what the air does when rail A fails', where: diagnoseWhere };
      if (!d.ranBroken) return { text: 'run the rail A failure on the air instrument', where: diagnoseWhere };
      if (!answeredRight(d.loopPart)) return { text: 'name the part of the loop rail A took out', where: diagnoseWhere };
      if (!answeredRight(d.blocker)) return { text: 'choose what blocks the response measure', where: diagnoseWhere };
      return null;
    },
  },
  {
    id: 'design', label: 'Design',
    done: (products, view) => products.design.optionId !== null && design.tasks.every(task => task.done(products, view)) &&
      answeredRight(products.design.why),
    next(products, view) {
      const open = design.tasks.find(task => !task.done(products, view));
      // The task reads as a sentence in the coach panel and continues "Next: …" in the Now line.
      if (open) return { text: open.text[0].toLowerCase() + open.text.slice(1), where: 'Coach panel' };
      if (!answeredRight(products.design.why)) return { text: 'say why your design survives a failure of either rail', where: 'Coach panel' };
      return null;
    },
  },
  {
    id: 'decide', label: 'Decide',
    // Decide writes the sheet only once the record has no problems (decision-record.mjs
    // recordProblems), so a written sheet for this option's record means the record is complete.
    done: ({ design: chosen, decide }) => answeredRight(decide.tableAnswer) && decide.record !== null &&
      decide.record.optionId === chosen.optionId && decide.sheetWritten === true,
    next({ decide }) {
      if (!answeredRight(decide.tableAnswer)) {
        return { text: 'compare your row of the quality impact table with the other design that passes', where: 'Decide' };
      }
      return { text: 'complete your decision record', where: 'Decide' };
    },
  },
  {
    id: 'guard', label: 'Guard',
    done: ({ guard: g }) => answeredRight(g.brokenLine) && g.checks.some(check => check.checkId === 'each-rail' && check.passed),
    next({ guard: g }) {
      if (!answeredRight(g.brokenLine)) return { text: 'read Kite’s patch and name the line of your record it breaks', where: 'Guard' };
      if (g.checks.some(check => check.checkId === 'each-rail' && !check.passed)) return { text: 'ask Kite to repair the patch', where: 'Guard' };
      return { text: 'choose the check that catches Kite’s patch', where: 'Guard' };
    },
  },
];

export const deadAir = {
  id: 'dead-air', number: 1, title: 'Dead Air', objective: 'Restore life support', style: 'process-control',
  card, diagnose, design, options, tableQuestion, record, revisit, guard, steps,
  table: { columns },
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
  },
  checkInsOnFinish: [
    { lesson: 'air', due: 'exercise-2' },
    { lesson: 'tactics', due: 'exercise-2' },
    { lesson: 'tradeoffs', due: 'debrief' },
  ],
  finished: { text: 'Dead Air is done. Continue to the bridge.', where: 'Bridge' },
};
