/**
 * The handbook's cards for exercise 1. Every term is the SE Book's. Where the
 * ship's library already teaches a term, its card keeps the lesson's words;
 * where Architecture Studio's tactic catalog states what a tactic promotes and
 * costs, its card reads them from there, so neither is copied and left to drift.
 * `book` is a site path, resolved in the page with `new URL('../../' + book, import.meta.url)`.
 */
import { lessons } from './library-lessons.mjs';
import { tacticCatalog } from '../architecture-studio/tactic-catalog.mjs';
import { deadAir } from './exercises/dead-air.mjs';

/** Lessons whose words now live on handbook cards, so the library index leaves them out. */
export const { movedLessons } = deadAir.handbook;

const passingOptions = ['passive-redundancy', 'active-redundancy'];

function fromLesson(lessonId) {
  const { answer, example, cost, hint } = lessons.find(lesson => lesson.id === lessonId);
  return { definition: answer, example, costs: cost, hint, lessonId };
}

function fromCatalog(tacticId) {
  const { promotes, inhibits } = tacticCatalog.find(tactic => tactic.id === tacticId);
  return { promotes, costs: inhibits };
}

const heartbeatExample = 'The spare hears the primary’s heartbeat every 2 ticks. After 4 silent ticks it takes over, which takes 2 more.';

export const cards = [
  {
    id: 'scenario', term: 'Quality attribute scenario', alsoCalled: 'Quality scenario',
    definition: 'A quality requirement stated so that a test can fail it: a source, a stimulus, the environment, ' +
      'the artifact it reaches, the response, and a response measure.',
    example: deadAir.card.statement,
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
  {
    id: 'fault-isolation', term: 'Fault isolation', alsoCalled: 'Failure domain', ...fromLesson('air'),
    usedBy: passingOptions, book: 'SEBook/architectural_tactics.html#redundancy',
  },
  {
    id: 'active-redundancy', term: 'Active redundancy', alsoCalled: 'Hot spare',
    definition: 'Several replicas receive and process the same inputs at the same time, so when one fails another already-running replica continues at once.',
    example: 'Both oxygen controllers decide every cycle, and the fans act on whichever command arrives.',
    ...fromCatalog('active-redundancy'),
    usedBy: ['active-redundancy'], book: 'SEBook/architectural_tactics.html#active-redundancy',
  },
  {
    id: 'passive-redundancy', term: 'Passive redundancy', alsoCalled: 'Warm spare',
    definition: 'Only the primary processes requests and sends its state to a backup, the warm spare. ' +
      'When the primary fails, the spare takes over from the last state it received.',
    example: heartbeatExample, ...fromCatalog('passive-redundancy'),
    usedBy: ['passive-redundancy'], book: 'SEBook/architectural_tactics.html#passive-redundancy',
  },
  {
    id: 'heartbeat', term: 'Heartbeat',
    definition: 'Each monitored component periodically sends a heartbeat to a watchdog. If none arrives before a timeout, the watchdog starts recovery.',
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

/** Where the student used a card: their own quality sheet entries for the options that apply it. */
export function cardUsage(card, sheet) {
  return sheet.filter(entry => card.usedBy.includes(entry.optionId))
    .map(entry => deadAir.title + ': ' + entry.scenario + ': ' + entry.value);
}
