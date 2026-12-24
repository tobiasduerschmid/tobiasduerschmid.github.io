/**
 * Kite's guide through Dead Air (guide.mjs has the shape), as the five places show it. His stops are the places'
 * beats (dead-air-places.mjs; place-model.mjs stopsFromPlaces builds them in dead-air.mjs), so his instructions have
 * one source. This file keeps what is his own beside the beats: the backgrounds with their pictures and closing
 * questions, the follow-ups, "Where are we?", the overview and what each place is for. Every line is walked by the
 * ledger (dead-air-ledger.mjs) at the moment it can appear, so none uses a word the student has not met.
 *
 * Kite's lines are new: on-screen text, registered as silent in scripts/tests/voidbound-recordings.test.js until
 * they are recorded.
 */
const right = answer => answer?.correct === true;
const heard = (view, id) => Boolean(view?.heard?.has?.(id) || view?.pins?.has?.(id));
const recordSaved = products => Boolean(products.decide.record && products.decide.sheetWritten);
// A concept's picture: the one the shared stage frame draws (plan section 5), by its id in
// _data/stargazer_concepts.yml, which also holds what it shows in words.
const picture = id => ({ id });

const choice = (label, feedback, correct = false) => ({ label, feedback, correct });

const concepts = {
  stakeholder: {
    name: 'Stakeholders and concerns',
    text: 'A stakeholder is anyone with a stake in the system, and a concern is what they need from it: the captain answers for the crew, Mara keeps the hardware running. Outside the ship, a hospital’s nurses and its billing office want different things from one records system. Asking each of them costs time, but a requirement nobody voiced is only a guess.',
    book: { href: '/SEBook/requirements.html#requirements-elicitation', label: 'SE Book: Requirements elicitation' },
    check: {
      prompt: 'Whose concern is the crew’s safety?',
      choices: [
        choice('The captain’s', 'Right. He answers for everyone aboard, so his concern is what must still work.', true),
        choice('Mara’s', 'Mara cares about it too, but her own concern is the hardware she keeps running.'),
      ],
    },
  },
  scenario: {
    picture: picture('scenario'),
    name: 'Quality attribute scenario',
    text: 'You just built a quality attribute scenario: a source, a stimulus, an environment, an artifact, a response and a response measure. The measure is what makes it testable, because a run can count against a number from a moment it names. Outside the ship, “95% of searches return within 200 ms at peak load” can fail a test, and “search is fast” cannot. Getting the number means asking people for one they may never have said out loud.',
    book: { href: '/SEBook/requirements.html#quality-attribute-scenarios', label: 'SE Book: Quality attribute scenarios' },
    card: 'scenario',
    check: {
      prompt: 'Which part of your alarm does a test compare its count against?',
      choices: [
        choice('The response measure', 'Right. It names what to count and the limit.', true),
        choice('The environment', 'The environment says under which conditions the test runs, not what it counts.'),
      ],
    },
  },
  'quality-attribute': {
    name: 'Quality attribute',
    text: 'A quality attribute is how well a system does something rather than what it does: availability is whether the service keeps working when a part fails. No single part has it; it comes from how the parts are arranged and where they run. Outside the ship, a shop’s website can have every feature and still lose its customers by being down every evening.',
    book: { href: '/SEBook/quality_attributes.html#the-architectural-foundation', label: 'SE Book: Quality attributes' },
    check: {
      prompt: 'Could you tell the ship’s availability by testing one controller on its own?',
      choices: [
        choice('No', 'Right. It depends on the whole arrangement, which is what we look at next.', true),
        choice('Yes', 'One controller can work perfectly on its own. Whether the air keeps moving depends on everything it relies on.'),
      ],
    },
  },
  'process-control': {
    picture: picture('process-control'),
    name: 'Process control',
    text: 'Process control is an architectural style: a sensor measures, a controller compares the measurement with a target and decides, an actuator acts, and the effect shows up in the next measurement. It promises that the process stays near its target despite disturbances; it does not promise that the loop survives losing one of its parts. Outside the ship, a thermostat, a heater and a room form the same loop. A loop that reacts too slowly is its cost.',
    book: { href: '/SEBook/architectural_styles/catalog.html#process-control', label: 'SE Book: Process control' },
    card: 'process-control',
    check: {
      prompt: 'In a home heating loop, which part plays the controller?',
      choices: [
        choice('The thermostat', 'Right. It compares the room’s temperature with the target and decides.', true),
        choice('The heater', 'The heater acts on the room: it is the actuator.'),
      ],
    },
  },
  'shared-cause': {
    picture: picture('shared-cause'),
    name: 'Single point of failure',
    text: 'A single point of failure is one thing whose failure stops the whole service. Two copies that both depend on one thing still have one: their shared cause. Outside the ship, two servers plugged into one power strip go dark together when someone pulls the plug. Finding a shared cause means listing what each copy depends on, which is easy to skip.',
    book: { href: '/SEBook/architectural_tactics.html#availability-tactics', label: 'SE Book: Availability, from detecting faults to recovering' },
    card: 'fault-isolation',
    check: {
      prompt: 'In the design as found, which one failure stops both controllers?',
      choices: [
        choice('Rail A', 'Right. Both draw their power from it.', true),
        choice('The fans', 'The fans run on reserve power and stop only because no command reaches them.'),
      ],
    },
  },
  architecture: {
    name: 'Software architecture',
    text: 'Software architecture is the set of structures needed to reason about a system: its parts, how they relate, and what both are like. It decides qualities no single part has: neither controller had a fault of its own, yet their arrangement lost the air. Outside the ship, two good locks opened by one key are no safer than one lock. Changing an arrangement late is costly, which is why we plan before building.',
    book: { href: '/SEBook/software_architecture.html#definitions-of-software-architecture', label: 'SE Book: Definitions of software architecture' },
    check: {
      prompt: 'Did either controller have a fault of its own last night?',
      choices: [
        choice('No', 'Right. The fault was in what they depended on.', true),
        choice('Yes', 'Both controllers would have kept working with power. They stopped because their power did.'),
      ],
    },
  },
  view: {
    picture: picture('views'),
    name: 'Views',
    text: 'A view shows one kind of structure, so each answers different questions. The Deployment view shows allocation: which software runs on which computer and power. The Architecture view shows components and connectors: what sends what to whom while the ship runs. Neither is the architecture by itself: “what loses power when a rail fails” needs the first, “who commands the fans” the second.',
    book: { href: '/SEBook/software_architecture.html#architectural-views', label: 'SE Book: Architectural views' },
    check: {
      prompt: 'Which view answers “what stops when rail B fails?”',
      choices: [
        choice('The Deployment view', 'Right. It shows what runs on each rail’s computer.', true),
        choice('The Architecture view', 'It shows who sends what to whom, but not which computer or rail each part runs on.'),
      ],
    },
  },
  redundancy: {
    name: 'Tactic: redundancy',
    text: 'A tactic is a design move aimed at one quality’s response, and redundancy is one: a second copy keeps the service when the first fails. It survives only the failures the copies do not share; one program that both run is still one way to fail. Outside the ship, a second engine on a plane survives an engine failing, not running out of the fuel both burn. The copy costs power and the work of keeping it ready.',
    book: { href: '/SEBook/architectural_tactics.html#redundancy', label: 'SE Book: Redundancy' },
    card: 'tactic',
    check: {
      prompt: 'Which failure would a second controller on its own rail still not survive?',
      choices: [
        choice('A bug in the controller program both run', 'Right. Both copies run the same program, so a bug in it is a cause they share.', true),
        choice('One rail failing', 'That is the failure the second rail is there for: one controller keeps power.'),
      ],
    },
  },
  readiness: {
    picture: picture('redundancy'),
    name: 'Active and passive redundancy',
    text: 'Passive redundancy keeps a warm spare that takes over when the primary’s heartbeat, an “I am alive” signal, stops arriving; active redundancy has both copies work all the time, so nothing has to take over. A heartbeat detects a copy that went silent, not one that keeps sending wrong commands. Here the controller keeps no state between readings, which is why a warm spare loses nothing when it takes over.',
    book: { href: '/SEBook/architectural_tactics.html#passive-redundancy', label: 'SE Book: Passive redundancy' },
    card: 'passive-redundancy',
    check: {
      prompt: 'Which would the heartbeat watchdog notice?',
      choices: [
        choice('The primary losing power', 'Right. Its heartbeats stop, and the watchdog wakes the spare.', true),
        choice('The primary sending wrong commands', 'It still sends heartbeats while it does, so the watchdog hears nothing wrong.'),
      ],
    },
  },
  heartbeat: {
    name: 'Heartbeat',
    picture: picture('heartbeat'),
    text: 'A heartbeat is a short “I am alive” signal the primary sends every tick, and a watchdog listens for it. When the heartbeats stop for as long as the timeout, the watchdog wakes the spare. A short timeout wakes it sooner, and also on a heartbeat that is merely late. Outside the ship, a phone call that drops after a few silent seconds works the same way.',
    book: { href: '/SEBook/architectural_tactics.html#heartbeat', label: 'SE Book: Heartbeat' },
    card: 'heartbeat',
    check: {
      prompt: 'What does a longer timeout do to the fans’ wait after a rail is cut?',
      choices: [
        choice('It grows', 'Right. The watchdog waits longer before it wakes the spare.', true),
        choice('It stays the same', 'The spare starts only once the watchdog gives up on the primary, so a longer timeout means a later command.'),
      ],
    },
  },
  'trade-off': {
    picture: picture('trade-off'),
    name: 'Trade-offs and sensitivity points',
    text: 'A trade-off is a decision that improves one quality at the price of another, such as a shorter wait for more power. A sensitivity point is a setting a quality depends on strongly; the heartbeat timeout is one, because it sets how long a warm spare waits before taking over. Outside the ship, a phone that checks mail more often gets news sooner and drains faster. Writing the price down lets someone else judge the decision later.',
    book: { href: '/SEBook/quality_attributes.html#trade-offs-and-synergies', label: 'SE Book: Trade-offs and synergies' },
    card: 'trade-off',
    check: {
      prompt: 'If the watchdog waited longer before suspecting the primary, what would happen to the fans’ wait with a warm spare?',
      choices: [
        choice('It would grow', 'Right. The spare starts later, so the fans wait longer for their next command.', true),
        choice('It would stay the same', 'The spare starts only once the watchdog suspects the primary, so a later suspicion means a later command.'),
      ],
    },
  },
  'decision-record': {
    picture: picture('decision-record'),
    name: 'Decision record',
    text: 'A decision record keeps one decision with its reason, the alternative turned down and the price accepted. The condition that would reverse it belongs in it because decisions outlive the facts they rest on: when that condition comes true, the record tells the next person to decide again. Outside the ship, a team that picks a cheap database writes down to revisit it if traffic grows tenfold.',
    book: { href: '/SEBook/software_architecture.html#definitions-of-software-architecture', label: 'SE Book: Decisions in software architecture' },
    check: {
      prompt: 'Which line of a record tells the next engineer when to decide again?',
      choices: [
        choice('The condition that would reverse it', 'Right. It names the change in the facts that ends the decision.', true),
        choice('The driver', 'The driver says why a decision was needed at all, not when it stops holding.'),
      ],
    },
  },
  'as-built': {
    picture: picture('as-built'),
    name: 'Design and software as built',
    text: 'The design you decided is not the software as built: every later change can drift from it, mine included. A check protects a decision only if it uses the scenario’s own stimulus; yesterday’s drill passed because it never cut a rail. Outside the ship, a fire inspector tests the exits, not only the lights. A check that passes shows the design survives that stimulus, not that it is safe.',
    book: { href: '/SEBook/software_architecture.html#the-dichotomy-of-architecture', label: 'SE Book: The dichotomy of architecture' },
    check: {
      prompt: 'Which stimulus must a check of your decision use?',
      choices: [
        choice('Cutting each rail in turn', 'Right. That is the failure your alarm names.', true),
        choice('Stopping the primary’s program', 'That is yesterday’s drill. It leaves every rail on, so it cannot see a shared rail.'),
      ],
    },
  },
};

// Questions a student may have at a stop, from their side. An answer whose `card` is set is the handbook card's own
// definition and example, so the handbook and Kite say the same thing.
const followUps = {
  requirement: { question: 'What is a requirement?', card: 'requirement', keys: ['requirement', 'requirements'] },
  component: { question: 'What is a component?', card: 'component', keys: ['component', 'components', 'part'] },
  connection: { question: 'What is a connector?', card: 'connection', keys: ['connector', 'connectors', 'connection', 'connections', 'arrow'] },
  host: { question: 'What is a host?', card: 'host', keys: ['host', 'hosts', 'computer'] },
  run: { question: 'What is a run?', card: 'run', keys: ['run', 'runs', 'simulation'] },
  tick: { question: 'What is a tick?', card: 'tick', keys: ['tick', 'ticks'] },
  'why-crew': {
    question: 'Why ask the crew instead of guessing?',
    answer: 'The crew lived through the failure, and they know what they need from the ship. A requirement we guess can be wrong in ways nobody notices until it matters.',
    keys: ['crew', 'interview', 'ask'],
  },
  failure: {
    question: 'What counts as a failure?',
    answer: 'A failure is a moment when the system stops giving the service it should. A fault is its cause, such as a rail losing power; the failure is the air stopping.',
    keys: ['failure', 'fault', 'fail'], next: 'stimulus',
  },
  stimulus: {
    question: 'What is a stimulus?',
    answer: 'A stimulus is the event the system has to respond to, written so a test can cause it. Outside the ship, “the payment service stops answering” is a stimulus for a shop.',
    keys: ['stimulus'],
  },
  measure: {
    question: 'What does “measure” mean here?',
    answer: 'The response measure says what a test counts and how much is too much. It turns “the air should keep moving” into something a run can pass or fail.',
    keys: ['measure', 'response measure'],
  },
  quality: {
    question: 'What is a quality?',
    answer: 'A quality is how well the system does its job, rather than which job it does. Speed, staying up after a failure and the power it draws are all qualities.',
    keys: ['quality', 'qualities'],
  },
  predict: {
    question: 'Why predict before running?',
    answer: 'A prediction made first shows you what you believed. If the run surprises you, the surprise is the thing worth understanding.',
    keys: ['predict', 'prediction', 'guess'],
  },
  instrument: {
    question: 'What does the instrument show?',
    answer: 'It replays a run tick by tick: when each controller had power, when the fans got a command, and whether the air moved. Its numbers are measured by the run, not argued.',
    keys: ['instrument', 'reading', 'graph'],
  },
  loop: {
    question: 'What is a loop here?',
    answer: 'A loop is a chain that comes back to where it started: the sensor measures the air, the controller decides, the fans act, and the air the sensor measures next has changed. Break one link and nothing corrects the air.',
    keys: ['loop', 'feedback'],
  },
  'view-system': {
    question: 'What is the difference between a view and the system?',
    answer: 'The system is the ship’s software as it runs. A view is one drawing of it that shows one kind of structure and leaves the rest out, the way a wiring plan leaves out the furniture.',
    keys: ['view', 'diagram', 'system'],
  },
  'why-rail': {
    question: 'Why does it matter which rail?',
    answer: 'A rail is a power supply, and everything on it loses power when it fails. So which rail a part runs on decides which failures can reach it. Where your second controller runs is your plan’s question.',
    keys: ['which rail', 'rail matter'],
  },
  heartbeat: {
    question: 'What is a heartbeat?',
    answer: 'A heartbeat is a short “I am alive” signal one part sends another on a schedule. When the signals stop, the listener, a watchdog, assumes the sender is down.',
    keys: ['heartbeat', 'watchdog'],
  },
  watt: {
    question: 'What is a watt?',
    answer: 'A watt measures power, how fast energy is used. A computer drawing 4 W uses twice the energy of one drawing 2 W in the same time.',
    keys: ['watt', 'watts', 'power'],
  },
  record: {
    question: 'Who reads a decision record?',
    answer: 'The next engineer who wants to change the design, often months later. The record tells them what was decided, why, and when to decide again.',
    keys: ['record', 'decision record'],
  },
  patch: {
    question: 'What is a patch?',
    answer: 'A patch is a change to the software as built. A patch can work in every test it was given and still undo a decision it never knew about.',
    keys: ['patch', 'code change'],
  },
  check: {
    question: 'What makes a check good?',
    answer: 'A good check can fail when the thing it protects is broken. A check that never causes the failure your requirement names passes whatever the design does.',
    keys: ['check', 'test'],
  },
};

export const deadAirGuide = {
  setting: 'full',
  overview: {
    lead: 'I’m Kite, the ship’s coding agent. Here is what this repair asks of you, one question for each place.',
    steps: {
      listen: 'Bridge: what exactly must still work, and how would we know?',
      diagnose: 'Engineering: why did the air stop?',
      design: 'Software bay: what change keeps the air moving?',
      decide: 'Bridge again: what does that change cost, and is it worth it?',
      guard: 'The drill: how do we keep a later change from undoing it?',
    },
  },
  // "Where are we?", four short sentences, each the last variant that holds. No variant says more than the student
  // has found out by then (dead-air-ledger.mjs walks each at the moment it can show): that both controllers lost power
  // waits for engineering's breakers (D2).
  problem: [
    { id: 'broke', variants: [
      { text: 'The cabin air stopped moving during the jump, and the crew is on reserve air.' },
      { text: 'Rail A tripped during the jump and the air stopped moving; the crew is on reserve air.', when: (products, view) => heard(view, 'outage') },
      { text: 'Rail A tripped and both oxygen controllers lost power; the crew is on reserve air.', when: products => products.diagnose.ranBroken === true },
    ] },
    { id: 'job', variants: [
      { text: 'Your job, as the ship’s architect, is to decide how its software is arranged so the air keeps moving, and to show why.' },
    ] },
    { id: 'known', variants: [
      { text: 'Nobody has said yet what must still work, or how long the crew can wait.' },
      { text: 'Known: the fans coast for ten ticks after their last command. Still unknown: why the spare did not take over.', when: products => right(products.card.measure) },
      { text: 'Known: both controllers share rail A, so one fault stops both. Still unknown: which change fixes it, and at what cost.', when: products => right(products.diagnose.questions?.blocker) },
      { text: 'Known: your design keeps the air moving on either cut. Still open: what it costs against the other design that holds.', when: products => products.design.meetsCard === true },
      { text: 'Known: your decision, its cost and when to revisit it. Still open: whether a later change could undo it.', when: products => recordSaved(products) },
    ] },
    { id: 'step', variants: [
      { text: 'We are on the bridge, setting an alarm a test can check; four places follow.' },
      { text: 'We are in engineering, finding out why the air stopped; the software bay, the bridge and the drill follow.', when: products => right(products.card.quality) },
      { text: 'We are in the software bay, changing the design so the air holds; the bridge and the drill follow.', when: products => right(products.diagnose.questions?.blocker) },
      { text: 'We are back on the bridge, putting your decision and its cost on record; the drill follows.', when: products => products.design.meetsCard === true },
      { text: 'We are at the drill, the last place, keeping a later change from undoing your decision.', when: products => recordSaved(products) },
    ] },
  ],
  steps: {
    listen: { for: 'On the bridge we turn what the crew says into an alarm a test can check.', gave: 'The bridge gave us an alarm a test can check.' },
    diagnose: { for: 'Engineering finds out why the design as found loses the air.', gave: 'Engineering found why the design as found fails.' },
    design: { for: 'In the software bay you plan a change and try it on the ship.', gave: 'The software bay gave us a design that holds on either rail.' },
    decide: { for: 'Back on the bridge you weigh what your design costs and put the decision on record.', gave: 'The bridge has your decision, its cost and its limits on record.' },
    guard: { for: 'The drill checks that a later change keeps your decision.', gave: 'The drill caught a change that would have undone your decision.' },
  },
  // Each screen's orientation the first time it appears, one part at a time, dismissed by acting on it or by Next.
  screens: {
    instrument: [
      { id: 'instrument-reading', target: 'instrument', text: 'Each cell of the instrument’s strip is one tick of the run. Its numbers are measured by the run, not argued.' },
    ],
    studio: [
      { id: 'studio-frame', target: 'studio', text: 'This is Architecture Studio, open on the Deployment view: a box inside another runs on it. It shows where things run, not how they talk.' },
    ],
    // Once the plan is told to Kite the console takes input, and the student can look for themselves.
    'studio-open': [
      { id: 'studio-hosts', target: 'studio', text: 'The console takes your changes now. Find where each oxygen controller runs: select one in the diagram, or press Next.', studio: { target: { host: 'RailA' } }, advanceOn: 'select' },
    ],
  },
  // The stops are the places' beats, added by dead-air.mjs once the places exist.
  stops: [],
  concepts, followUps,
};
