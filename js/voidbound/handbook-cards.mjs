/**
 * The handbook's cards: exercise 1's, written here, and each registered exercise's own `handbook.cards`. Every
 * term is the SE Book's. Where the
 * ship's library already teaches a term, its card keeps the lesson's words;
 * where Architecture Studio's tactic catalog states what a tactic promotes and
 * costs, its card reads them from there, so neither is copied and left to drift.
 * `book` is a site path, resolved in the page with `new URL('../../' + book, import.meta.url)`.
 */
import { lessons } from './library-lessons.mjs';
import { tacticCatalog } from '../architecture-studio/tactic-catalog.mjs';
import { exercises } from './exercise-registry.mjs';

// The library reads the moved lessons from the registry, which loads no Studio module.
export { movedLessons } from './exercise-registry.mjs';

const passingOptions = ['passive-redundancy', 'active-redundancy'];

function fromLesson(lessonId) {
  const { answer, example, cost, hint } = lessons.find(lesson => lesson.id === lessonId);
  return { definition: answer, example, costs: cost, hint, lessonId };
}

function fromCatalog(tacticId) {
  const { promotes, inhibits } = tacticCatalog.find(tactic => tactic.id === tacticId);
  return { promotes, costs: inhibits };
}

// The timeout is a dial the student may turn in Dead Air's software bay, so the example names it as the starting value.
const heartbeatExample = 'The primary sends the watchdog a heartbeat every tick. At the starting timeout of four ticks, the spare starts after four silent ticks and serves two ticks later. The timer runs from the last heartbeat, not from the fault.';

const exerciseOneCards = [
  {
    id: 'scenario', term: 'Quality attribute scenario', alsoCalled: 'Concrete scenario',
    definition: 'A quality attribute requirement stated so that a run can fail it: a source, a stimulus, the environment, ' +
      'the artifact it reaches, the response, and a response measure.',
    // An example from another ship system, so the card does not answer the questions that build Dead Air's own card.
    example: 'When the galley’s cooling computer loses power during a meal, the backup takes over and the freezers never warm by more than 2 °C.',
    costs: 'Writing the measure down early forces a conversation about what counts as success.',
    usedBy: [], book: 'SEBook/quality_attributes.html#specifying-quality-requirements',
  },
  {
    id: 'process-control', term: 'Process control',
    definition: 'A sensor measures a process, a controller compares the measurement with a set point and decides, ' +
      'and an actuator acts on the process. The parts form a feedback loop through the physical world.',
    example: 'Cabin air: the sensor measures the air, an oxygen controller decides, the fan and scrubber drive acts, ' +
      'and the cabin air changes. With no controller running, the loop is open.',
    promotes: 'The process stays near its set point despite disturbances.',
    costs: 'The loop’s timing decides how well it works: a slow loop reacts late.',
    usedBy: [], book: 'SEBook/architectural_styles/catalog.html#process-control',
  },
  // The card behind Dead Air's background on the single point of failure, under the books' name (wording file, section
  // 18). Its example, cost and hint stay the library lesson `air`'s, which other exercises' check-ins use; its
  // definition is its own, because the lesson defines a failure domain. The id stays, as the five places name it.
  {
    id: 'fault-isolation', term: 'Single point of failure', alsoCalled: 'Shared cause', ...fromLesson('air'),
    definition: 'A single point of failure is one part where a single fault stops the whole service. Two copies that both depend on it fail together: it is their shared cause.',
    usedBy: passingOptions, book: 'SEBook/architectural_tactics.html#redundancy',
  },
  {
    id: 'active-redundancy', term: 'Active redundancy', alsoCalled: 'Hot spare',
    definition: 'Several replicas receive and process the same inputs at the same time, so when one fails another already-running replica continues at once.',
    example: 'Both oxygen controllers decide every cycle, and the fans act on whichever command arrives.',
    assumedIn: 'Dead Air',
    assumes: [
      'A failed controller sends nothing, and the fan drive takes the first command of a cycle, so two controllers that both decide do not fight.',
      'Each controller gets its own copy of every reading through the Studio’s queued connection, not through a message queue.',
    ],
    ...fromCatalog('active-redundancy'),
    usedBy: ['active-redundancy'], book: 'SEBook/architectural_tactics.html#active-redundancy',
  },
  {
    id: 'passive-redundancy', term: 'Passive redundancy', alsoCalled: 'Warm spare',
    definition: 'Only the primary processes requests and sends its state to a backup, the warm spare. ' +
      'When the primary fails, the spare takes over from the last state it received.',
    example: heartbeatExample, ...fromCatalog('passive-redundancy'),
    assumedIn: 'Dead Air',
    assumes: ['The oxygen controller keeps no state, so a warm spare needs none: it can take over from any reading.'],
    usedBy: ['passive-redundancy'], book: 'SEBook/architectural_tactics.html#passive-redundancy',
  },
  {
    id: 'heartbeat', term: 'Heartbeat',
    definition: 'Each monitored component periodically sends a heartbeat to a watchdog: a monitor with a timer. Each heartbeat resets it; when it runs out, the watchdog suspects the primary and wakes the spare.',
    example: heartbeatExample, ...fromCatalog('heartbeat'),
    usedBy: ['passive-redundancy'], book: 'SEBook/architectural_tactics.html#heartbeat',
  },
  {
    id: 'tactic', term: 'Architectural tactic', ...fromLesson('tactics'),
    usedBy: passingOptions, book: 'SEBook/architectural_tactics.html#choosing-a-tactic',
  },
  {
    id: 'trade-off', term: 'Trade-off', ...fromLesson('tradeoffs'),
    usedBy: passingOptions, book: 'SEBook/quality_attributes.html#trade-offs-and-synergies',
  },
];

// The basics the exercises otherwise assume, in the SE Book's terms. Kite's follow-up answers read these cards
// (exercises/dead-air-guide.mjs), so the handbook and Kite say the same thing from one source. Each arrives in the
// handbook the first time the student asks about it.
const basicCards = [
  {
    id: 'requirement', term: 'Requirement',
    definition: 'A requirement says what the system shall do, or how well, for the people who rely on it. Those two kinds leave the design open. A third kind, a constraint, is a design decision already made.',
    example: 'A shop’s “customers can pay by card” is a requirement; “use a payment service” is a design choice.',
    costs: 'Each requirement has to be found by asking the people who rely on it, and checked again when their needs change.',
    usedBy: [], book: 'SEBook/requirements.html#requirements-vs-design',
  },
  {
    id: 'component', term: 'Component',
    definition: 'A component is a part of the software that runs on its own for a long time, takes input and produces output, such as a process or a service. The words at its edges are its ports: where input comes in and output goes out.',
    example: 'A web shop’s checkout service and its database are two components; here each oxygen controller is one.',
    costs: 'Every component is one more thing to run, watch and keep working.',
    usedBy: [], book: 'SEBook/software_architecture.html#architectural-views',
  },
  {
    id: 'connection', term: 'Connector', alsoCalled: 'Connection; message path',
    definition: 'A connector carries what one component sends to another while the system runs. It decides whether the sender waits and what happens when the receiver is busy or down.',
    example: 'The air sensor’s readings travel to the controller over one connection, and the controller’s commands to the fans over another.',
    costs: 'A connector whose sender waits ties the sender to the receiver’s speed and faults.',
    usedBy: [], book: 'SEBook/architecture/connectors.html#what-a-connector-is',
  },
  {
    id: 'host', term: 'Host',
    definition: 'A host is a computer that software runs on. Everything on one host stops when the host loses power.',
    example: 'On this ship each power rail feeds one computer, so a part’s host decides which rail it depends on.',
    costs: 'Everything on one host shares its power and its faults.',
    usedBy: [], book: 'SEBook/software_architecture.html#architectural-views',
  },
  {
    id: 'run', term: 'Run',
    definition: 'A run plays a design forward in a simulation: the events it is given arrive, every part responds, and the run records what happened and when.',
    example: 'A run of the cabin air loop cuts a rail at one tick and records when each fan command was sent.',
    costs: 'A run shows only what its model includes; what the model leaves out, no run can show.',
    usedBy: [], book: 'SEBook/requirements.html#what-makes-a-scenario-testable',
  },
  {
    id: 'tick', term: 'Tick',
    definition: 'A tick is the ship’s unit of time in a run. Every wait and every limit in Dead Air is counted in ticks.',
    example: 'The fans coast for sixteen ticks after their last command, so a gap of seventeen ticks lets the air stop.',
    costs: 'A limit in ticks means nothing until it says from which moment the count starts.',
    usedBy: [], book: 'SEBook/requirements.html#what-makes-a-scenario-testable',
  },
];

export const cards = [...exerciseOneCards, ...basicCards, ...exercises.flatMap(exercise => exercise.content.handbook.cards ?? [])];

/** Where the student used a card: their own quality sheet entries for the options that apply it, by exercise. */
export function cardUsage(card, sheet) {
  return sheet.filter(entry => card.usedBy.includes(entry.optionId))
    .map(entry => entry.exercise + ': ' + entry.scenario + ': ' + entry.value);
}
