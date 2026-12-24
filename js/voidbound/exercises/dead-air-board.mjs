/**
 * Dead Air on one board (design section 25; board-model.mjs has the shape). Phase 1, Understand: Kite reads the
 * system as it is with the student, in five beats, by voice and pointer inside Architecture Studio, which is
 * read-only throughout; the student runs the ship and points at what they expect to go dark. Phases 2 and 3 are
 * named on the strip; their beats are added here by the workers who build them.
 *
 * Every line is written for the ear, at most 40 words before the student acts, and walked by Dead Air's ledger
 * (dead-air-board-ledger.mjs) in beat order. Nothing in phase 1 says what the fix is, and nothing before the
 * Deployment view says that both controllers lost power or share a rail. Kite's lines are new: on-screen text,
 * registered as silent in scripts/tests/voidbound-recordings.test.js until they are recorded, except where a
 * recorded clip exists for the exact words.
 *
 * Light: no Studio engine. The as-found design, the drills and reading a run are the entry's
 * (dead-air-board-runs.mjs).
 */
import { deadAirGuide } from './dead-air-guide.mjs';
import { HEARTBEAT, PART_NAMES, SELECTION_NAMES, STARTUP_TICKS, STRUCTURE_GIVEN } from './dead-air-board-parts.mjs';
import { script } from './dead-air-board-script.mjs';
import { CONTROLS, PHASE_NAMES, WHERE } from './dead-air-board-words.mjs';

export { PART_NAMES };

const choice = (label, feedback, correct = false) => ({ label, feedback, correct });
const { concepts: guideConcepts, followUps: guideFollowUps } = deadAirGuide;

const said = id => PART_NAMES[id]?.said ?? id;
const isHost = id => /^(Reserve|Rail[AB])$/.test(id);

/** "a", "a and b", "a, b and c". */
function listed(items) {
  if (items.length < 2) return items.join('');
  return items.slice(0, -1).join(', ') + ' and ' + items.at(-1);
}
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/** The parts in the order the pointing task lists them (board-model.mjs pickableIds over the ship as found). */
export const POINTING_ORDER = Object.freeze(['Reserve', 'RailA', 'RailB', 'sensor', 'cabin', 'fans', 'monitor', 'primary', 'spare']);
const inOrder = ids => POINTING_ORDER.filter(id => ids.includes(id));
/** From three parts on that kept their power, Kite names none of them. */
const MANY_KEPT = 3;

/**
 * Kite's words after the replay, starting from what the student pointed at, as sentences: each list in the pointing
 * task's order, whatever order the student pressed. The rail A computer itself counts as right when pointed at, and
 * is not named as missed: that a rail's own computer goes dark is no surprise. `lost` is what lost power in the run;
 * `picked` what the student pointed at, or null when they skipped.
 */
export function expectationWords(picked, lost) {
  const parts = inOrder(lost.filter(id => !isHost(id)));
  if (picked === null) return [`Here is what lost power at tick 10: ${listed(parts.map(said))}.`, 'Everything on the rail A computer went dark with the rail.'];
  const right = inOrder(picked.filter(id => lost.includes(id) && !isHost(id)));
  const missed = parts.filter(id => !picked.includes(id));
  const extra = inOrder(picked.filter(id => !lost.includes(id)));
  if (!missed.length && !extra.length) return [`Exactly right: ${listed(parts.map(said))} went dark at tick 10, with the rail A computer.`];
  const sentences = [];
  if (right.length) sentences.push(`You expected ${listed(right.map(said))} to lose power, and ${right.length > 1 ? 'they' : 'it'} did.`);
  if (missed.length) {
    const many = missed.length > 1;
    sentences.push(`${capital(listed(missed.map(said)))} went dark${right.length ? ' too' : ''}: ${many ? 'they run' : 'it runs'} on the rail A computer.`);
  }
  if (extra.length >= MANY_KEPT) sentences.push(script.phase1.compared['kept-power-many'].text);
  else if (extra.length) sentences.push(`${capital(listed(extra.map(said)))} kept ${extra.length > 1 ? 'their' : 'its'} power.`);
  return sentences;
}

// ---------------------------------------------------------------- Backgrounds and follow-ups

const concepts = {
  'process-control': guideConcepts['process-control'],
  'warm-spare': {
    name: 'Warm spare and watchdog',
    text: 'A warm spare is a second copy of a part, kept powered and ready but doing no work. A watchdog listens for the working copy’s heartbeat and wakes the spare when it stops. Outside the ship, a hospital keeps a generator warmed up, and a switch starts it when the mains go quiet. A spare is a second copy to build, to place and to keep ready. Idle like this one, it draws next to nothing; one that works all the time draws more.',
    book: { href: '/SEBook/architectural_tactics.html#passive-redundancy', label: 'SE Book: Passive redundancy' },
    card: 'passive-redundancy',
    check: {
      prompt: 'A shop’s web server has a warm spare. The server’s program freezes and stops answering. What wakes the spare?',
      choices: [
        choice('The silence of its heartbeat', 'Right. The watchdog notices the heartbeats have stopped, as it did in yesterday’s drill.', true),
        choice('A customer’s complaint', 'Nobody has to complain: the watchdog hears the heartbeats stop and wakes the spare on its own.'),
      ],
    },
  },
  // The guide's background in the board's words (sections 16 and 18): a part where one fault stops the service, on
  // the card that is now "Single point of failure".
  'shared-cause': {
    ...guideConcepts['shared-cause'],
    text: 'A single point of failure is one part where a single fault stops the whole service. Two copies that both depend on one thing still have one: their shared cause. Outside the ship, two servers plugged into one power strip go dark together when someone pulls the plug. Finding a shared cause means listing what each copy depends on, which is easy to skip.',
    check: {
      prompt: 'Two web servers each have their own power supply, but both reach the internet through one network switch. What is their single point of failure?',
      choices: [
        choice('The switch', 'Right. If it fails, both servers are cut off at once, however healthy they are.', true),
        choice('Each power supply', 'Each supply stops only its own server, and the other keeps serving. Only the switch reaches both.'),
      ],
    },
  },
};

const followUps = {
  ...Object.fromEntries(['component', 'connection', 'host', 'run', 'tick', 'loop', 'heartbeat', 'view-system', 'stimulus']
    .map(id => [id, guideFollowUps[id]])),
  // Fault, error and failure as one chain (sections 15, 16 and 18): the only follow-up that says "error".
  failure: {
    question: 'What is the difference between a fault, an error and a failure?',
    answer: 'A fault is the cause, such as a rail losing power. The error is the wrong state inside the air loop that follows: no commands reach the fans. The failure is what the crew gets: the air stops.',
    keys: ['failure', 'fault', 'error', 'fail'],
  },
  // Offered in Design once Malik's stall is a condition of the student's scenarios (section 18): two lines.
  'late-message': {
    question: 'Is a late message a fault?',
    answer: ['Architects count it as one: a timing fault.', 'Here it sets the scene: your scenarios ask what the next fault does to a ship in that state.'],
    keys: ['late message', 'timing fault', 'late'],
    when: state => (state.design?.history?.events ?? []).some(event => event.kind === 'condition-added'),
  },
  'why-read': {
    question: 'Why not fix it straight away?',
    answer: 'A fix aimed at the wrong part costs a night and fixes nothing. Reading the system first tells us which part to change, and what the fix must survive.',
    keys: ['fix', 'straight away', 'why read'],
  },
  'which-view': {
    question: 'Why do we need three views?',
    answer: 'Each view leaves things out so that one kind of question is easy to answer. Who talks to whom, who watches whom and what runs where are three different questions.',
    keys: ['three views', 'why views', 'which view'],
  },
};

// ---------------------------------------------------------------- Where are we?

const doneStop = (state, key) => state.done.includes(key);
/** The phase on screen (board-navigation.mjs `place`), or, for a student who only went forward, the one in progress. */
const phaseOf = state => state.place?.phase ?? (doneStop(state, 'criterion/try') ? 'design' : doneStop(state, 'where/named') ? 'criteria' : 'understand');
const problem = [
  { id: 'broke', variants: [
    { text: 'The cabin air stopped moving after the jump, and the crew is breathing reserve air.' },
  ] },
  { id: 'job', variants: [
    { text: 'Your job, as the ship’s architect, is to decide how its software is arranged so the air keeps moving, and to show why.' },
  ] },
  { id: 'known', variants: [
    { text: 'First we read how the air system works now, in Architecture Studio, before anyone changes it.' },
    { text: 'Known: when the primary’s program stopped, the warm spare took over. Still unknown: why it did not during the jump.', when: state => doneStop(state, 'survive/drill-seen') },
    { text: 'Known: one fault during the jump took out both oxygen controllers. Next: what the crew needs from a fix.', when: state => doneStop(state, 'where/compared') },
    { text: 'Known: what a fix must pass, as a test the captain signed off. Next: change the design until it passes.', when: state => doneStop(state, 'criterion/try') },
    // A student who moved ahead by themself.
    { text: WHERE.jumpStillOpen, when: state => phaseOf(state) === 'criteria' && !doneStop(state, 'where/named') },
    { text: WHERE.crewScenariosKnown, when: state => phaseOf(state) === 'design' && !doneStop(state, 'criterion/try') },
  ] },
  { id: 'phase', variants: [
    { text: WHERE.understand },
    { text: WHERE.requirements, when: state => phaseOf(state) === 'criteria' && doneStop(state, 'where/named') },
    { text: WHERE.design, when: state => phaseOf(state) === 'design' },
    { text: WHERE.requirementsFirst, when: state => phaseOf(state) === 'criteria' && !doneStop(state, 'where/named') },
  ] },
];

// ---------------------------------------------------------------- The beats of phase 1

const beats = [
  {
    id: 'loop', phase: 'understand', view: 'topology', followUps: ['why-read'],
    why: 'A fix aimed at the wrong part changes nothing, so we read the system as it is first.',
    stops: [
      { id: 'hello', say: 'I’m Kite, the ship’s coding agent. Before anyone changes the air system, let’s read it as it is, and find out what went wrong during the jump.' },
      { id: 'sensor', point: { component: 'sensor' }, say: 'This is the Architecture view. Each box is a running part, named in bold.' },
      { id: 'edges', point: { component: 'sensor' },
        say: 'The words at a box’s edges name what goes in, on the left, and what comes out, on the right. This one, highlighted, is the air sensor: it measures the cabin’s oxygen.' },
      { id: 'reading', point: { connector: 'primaryReading' },
        say: 'Each line is a message path. Along this one, every reading travels to the oxygen controller.' },
      { id: 'controller', point: { component: 'primary' }, followUps: ['component', 'connection'],
        say: 'The controller decides. It compares each reading with what the crew needs, and sends the fan drive a command.' },
      { id: 'fans', point: { component: 'fans' }, followUps: ['loop'],
        say: 'The fans obey and push the cabin’s air around, and the sensor measures it again: a loop. This view shows who talks to whom, not which computer runs each part.' },
    ],
  },
  {
    id: 'watch', phase: 'understand', followUps: ['loop'],
    why: 'Seeing the loop work first tells us what normal looks like on the air strip.',
    stops: [
      { id: 'run-normal', deck: 'air', say: 'Let’s watch it run. Under the diagram is the air strip: one square per tick of ship time.',
        todo: 'Press Run normal operation.', act: { kind: 'run', stimulus: 'normal', label: 'Run normal operation' } },
      { id: 'normal-seen',
        say: facts => `A command reached the fans every ${facts.normal.cycleTicks} ticks, and the air never stopped moving. That’s the loop doing its job.` },
    ],
  },
  {
    id: 'survive', phase: 'understand', view: 'availability', followUps: [],
    why: 'The ship was built to survive a failed controller, so we check that it does before asking why the air stopped.',
    stops: [
      { id: 'spares', point: { component: 'primary' },
        say: 'This is the Availability view: who watches whom. The controller is the primary. Its note says it has a warm spare: a second copy, ready but idle.' },
      { id: 'watchdog', point: { component: 'monitor' }, followUps: ['heartbeat'],
        say: 'This is a watchdog. The primary sends it a heartbeat, a short “I’m alive” signal, every tick. When the heartbeats stop, the watchdog wakes the spare. The oval between them only carries the heartbeats.' },
      // The watchdog's own stop would pass 40 words with this sentence, so it is the next stop, at the same box.
      { id: 'times', point: { component: 'monitor' }, say: 'The times on the boxes are in milliseconds: one tick is one millisecond.' },
      // From this drill on, the strip has a row per controller for who is on duty (`duty`).
      { id: 'drill', deck: 'air', say: 'Yesterday the crew stopped the primary’s program on purpose. Run their drill: the row under the air shows who is on duty.',
        todo: 'Press Run yesterday’s drill.', act: { kind: 'run', stimulus: 'program-stop', label: 'Run yesterday’s drill', duty: true } },
      { id: 'drill-seen', point: { component: 'primary' },
        say: facts => `The primary stopped at tick ${facts['program-stop'].faultTick}, and the watchdog woke the spare. The fans coasted, turning on without orders, so the air kept moving.` },
      // Its numbers are the design's, so the line cannot drift from the boxes' timeout and start-up time.
      { id: 'drill-why', point: { component: 'monitor' }, concept: 'warm-spare',
        say: facts => `Why ${facts['program-stop'].longestSilenceTicks} ticks? The watchdog waits ${HEARTBEAT.timeoutMs} silent ticks, its timeout. The spare needs ${STARTUP_TICKS} to start. Then the next reading must arrive.` },
    ],
  },
  {
    id: 'jump', phase: 'understand', followUps: ['failure', 'run'],
    why: 'The air stopped after the jump. The crew lived through that failure, so it is the one we have to understand.',
    stops: [
      { id: 'run-jump', say: 'During the jump, one of the ship’s two power rails, rail A, failed. Run that here, in the same view, and watch the spare.',
        todo: 'Press Run the jump.', act: { kind: 'run', stimulus: 'rail-a', label: 'Run the jump: rail A fails', duty: true } },
      { id: 'jump-seen', point: { component: 'primary' }, followUps: ['tick'], concept: 'process-control',
        say: facts => `The last command reached the fans at tick ${facts['rail-a'].lastCommandTick}. They coasted for ${facts['rail-a'].coastTicks} ticks, and then the air stopped. Nothing in this view explains it: the warm spare was ready.` },
    ],
  },
  {
    id: 'where', phase: 'understand', view: 'deployment-diagram', followUps: ['host', 'view-system', 'which-view'],
    why: 'Where each part runs decides which faults can reach it, and only this view shows it.',
    stops: [
      { id: 'computers', point: { host: 'RailA' },
        say: 'This is the Deployment view. Each large box is a computer, and every part drawn inside one runs on it. This computer is fed by rail A. The view shows where things run, not who talks to whom.' },
      { id: 'others', point: { host: 'Reserve' },
        say: 'This computer runs on the reserve battery, and the third is fed by rail B. The lines between computers are data cables; today only the power matters.' },
      { id: 'pick', say: 'Before we replay the jump: which parts do you expect to lose power when rail A fails? Press their names in the diagram, or their keys in the list.',
        todo: 'Then commit your guess.', act: { kind: 'pick', stimulus: 'rail-a', label: 'Commit my answer', skip: 'Skip and replay', again: CONTROLS.replayJump, duty: true } },
      { id: 'compared', say: facts => expectationWords(facts.picked, facts['rail-a'].lost) },
      { id: 'named', concept: 'shared-cause',
        say: 'Both copies run on rail A’s computer. That makes rail A a single point of failure: one fault stops both. Only this view shows it.' },
    ],
  },
];

// ---------------------------------------------------------------- The beats of phases 2 and 3
// Their lines are the script's (dead-air-board-script.mjs); the acts that run them are dead-air-board-play.mjs.

/**
 * A stop's words from the script's lines `ids` of `list`, one sentence each, with the instrument the first line names
 * (its `deck`), if any.
 */
function fromLine(list, ...ids) {
  const lines = ids.map(id => list.find(item => item.id === id));
  const { deck } = lines[0];
  return { say: lines.length > 1 ? lines.map(item => item.text) : lines[0].text, ...(deck && { deck }) };
}
const crit = script.phase2.criterion;
beats.push(
  {
    id: 'talk', phase: 'criteria', view: 'deployment-diagram', followUps: ['why-read'],
    why: 'A fix is judged by what the crew needs from it, so we ask them before anyone changes the ship.',
    stops: [
      { id: 'crew', say: script.phase2.opening[0].text, todo: 'Talk to the captain and to Mara, in any order.', act: { kind: 'crew-talks' } },
      // After both talks, before the scenarios: what the crew said, sorted into need, technical constraint and idea, then
      // what a requirement is (sortAct in dead-air-board-play.mjs).
      { id: 'sort', say: script.phase2.sort.intro.text, act: { kind: 'sort' } },
    ],
  },
  {
    id: 'criterion', phase: 'criteria', view: 'deployment-diagram', followUps: ['failure', 'stimulus'],
    why: 'Tests that the ship as it was would pass cannot tell a fixed ship from the broken one, so ours must fail it.',
    stops: [
      { id: 'intro', ...fromLine(crit, 'crit-intro') },
      { id: 'failures', ...fromLine(crit, 'crit-failures'), todo: 'Press what could break, then press Done.', act: { kind: 'failures', label: 'Done' } },
      { id: 'conditions', ...fromLine(crit, 'crit-conditions') },
      { id: 'measure', ...fromLine(crit, 'crit-measure'), todo: 'Press a square inside the gap on the air strip.', act: { kind: 'bracket' } },
      { id: 'limit', ...fromLine(crit, 'crit-limit'), todo: 'Press the square where the limit runs out.', act: { kind: 'mark' } },
      { id: 'try', ...fromLine(crit, 'crit-try', 'crit-try-2'), act: { kind: 'try-criterion', label: 'Try them on the ship as it was' } },
    ],
  },
  {
    id: 'design', phase: 'design', view: 'deployment-diagram', followUps: ['host', 'heartbeat', 'late-message'],
    why: 'Every change is judged by your own scenarios and the crew’s technical constraints, run on the ship, not by a key.',
    stops: [
      { id: 'work', ...fromLine(script.phase3.steps['either-rail'].opening, 's1-open'), act: { kind: 'design' } },
    ],
  },
);

// ---------------------------------------------------------------- The board

export const deadAirBoard = {
  phases: [
    { id: 'understand', label: PHASE_NAMES.understand, now: 'read how the air system works, with Kite' },
    { id: 'criteria', label: PHASE_NAMES.criteria, now: 'find out from the crew what a fix must achieve' },
    { id: 'design', label: PHASE_NAMES.design, now: 'change the design until it passes your scenarios', holding: 'Dead Air is done. The air keeps moving.' },
  ],
  // What a run can cause. `normal` causes nothing.
  stimuli: {
    normal: { label: 'Normal operation' },
    'program-stop': { label: 'The primary’s program stops' },
    'rail-a': { label: 'Rail A fails' },
  },
  // The Studio as the board opens it: the Architecture view alone, read-only. Every view of the beats is a step of the
  // mission, taken when its beat opens it. Nothing that edits is shown, and every part of the design is given, so a
  // drag that would move a part to another computer is refused with the Studio's own sentence.
  studio: {
    mission: {
      given: [
        { path: 'instances.*.host', name: '{id}' },
        { path: 'instances.*.type', name: '{id}' },
        { path: 'connections', name: 'the lines' },
        { path: 'connectorInstances', name: 'this line' },
        { path: 'tacticApplications', name: 'this part' },
        ...STRUCTURE_GIVEN,
      ],
      show: {
        views: ['topology'], results: [], menu: false, run: false, palette: false, properties: false, notation: false,
        guide: false, assistant: false, canvas: true, zoom: 'fit',
        // A stage, read at the size of a small frame: no editing parts, the canvas filling the frame, compact cards,
        // and the links between computers without their speed labels.
        banner: false, history: false, overlays: false, more: false, help: false, toasts: false, ports: false,
        fill: true, cards: 'compact', linkLabels: false,
        // The two fields of given parts the board's controls change: a warm spare's computer, so the Studio moves the
        // spare by a drag as one edit, and the watchdog's timeout, which belongs to its given type.
        fields: { replica: ['host'], instance: ['timeoutMs'] },
      },
      steps: {
        availability: { show: { views: ['availability'] } },
        'deployment-diagram': { show: { views: ['deployment-diagram'] } },
      },
    },
  },
  parts: PART_NAMES,
  // How a sentence names the rest of what a run can strike: a data cable that stalls.
  selections: SELECTION_NAMES,
  kite: { setting: 'full', concepts, followUps, problem },
  beats,
};
