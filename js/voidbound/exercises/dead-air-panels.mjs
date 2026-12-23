// Every text Dead Air's ship panels show, one table per panel (plan D9: one source for each text). The panel modules
// under js/voidbound/panels/ render from these tables and type no sentence of their own; a place beat's
// `shows(src)` reads the same table through the `*Shows` functions below, so the word count and the ledger see
// exactly what the panel draws. Wrong-path texts (refusals, who-knows lines) live in the same tables under their own
// keys. Everything here is on-screen text: no panel speaks.
//
// Words already defined elsewhere are not repeated: the loop schematic's labels and feedback are the Diagnose
// question's choices (dead-air.mjs), and the drill's check texts are Guard's (dead-air.mjs `guard`).

import { TIMEOUT_RANGE } from './dead-air-dial.mjs';

const ticks = n => n + (n === 1 ? ' tick' : ' ticks');

/** The life-support alarm on the bridge: what the test causes, what the alarm counts from, and after how many ticks. */
export const alarmPanel = Object.freeze({
  title: 'Alarm',
  // The fans coast ten ticks from their last command (Mara's `coast` reply).
  limitTicks: 10,
  rows: Object.freeze([
    {
      id: 'test', legend: 'Test against', product: 'stimulus', heardFrom: 'air-need',
      whoKnows: 'The captain knows what the crew must live through.',
      options: [
        { id: 'rail-a', choice: 'rail-a', label: 'Rail A fails',
          refused: 'Refused. Rail B can fail too, and a test of rail A alone would pass a design that loses the air when rail B goes.' },
        { id: 'any-rail', choice: 'any-rail', label: 'Either rail fails' },
        { id: 'program-stop', choice: 'program-stop', label: 'A controller’s program stops, as in yesterday’s drill',
          refused: 'Refused. That was yesterday’s drill, and it passed. Last night a power rail failed.' },
      ],
    },
    {
      id: 'count', legend: 'Count ticks', product: 'measure', heardFrom: 'coast',
      whoKnows: 'Mara knows how long the fans coast.',
      options: [
        { id: 'last-command', choice: 'from-last-command', label: 'Since the fans’ last command' },
        { id: 'failure', choice: 'from-failure', label: 'Since a rail failed',
          refused: 'Refused. The fans start coasting at their last command, which came before the rail failed. Counted from the failure, the air could stop before the alarm rings.' },
        { id: 'none', choice: 'air-moves', label: 'No count: ring when the air stops', counts: false,
          refused: 'Refused. “When the air stops” names nothing to count and no limit, so no test can fail it.' },
      ],
    },
  ].map(Object.freeze)),
  // The number of ticks belongs to the count row: it is shown and judged with it.
  ticks: Object.freeze({
    label: 'Ring after', unit: 'ticks', min: 1, max: 30, start: 1,
    value: ticks,
    tooLate: (n, limit) => `Refused. The fans coast ${limit} ticks. At ${n}, the air would stand still for ${ticks(n - limit)} before the alarm rings.`,
    tooEarly: n => `Too early. At ${n} ticks the fans still turn, so the alarm would ring while the air is moving, and a test would fail designs that keep the air moving.`,
  }),
  less: 'One tick less',
  more: 'One tick more',
  arm: 'Arm the alarm',
  armed: 'Armed: either rail, 10 ticks after the fans’ last command.',
  unset: legend => `Choose a setting for “${legend}” first.`,
  // Once armed, the panel asks which quality the alarm protects (the card's quality, read as the alarm).
  quality: Object.freeze({
    legend: 'This alarm protects',
    options: Object.freeze([
      { id: 'availability', label: 'Availability', correct: true,
        feedback: 'Right: the air must keep being commanded when a part fails. That is availability.' },
      { id: 'performance', label: 'Performance',
        feedback: 'Performance is how fast the ship responds under load. Nothing here is slow: the air stops when its power fails.' },
      { id: 'energy', label: 'Energy',
        feedback: 'Power matters to Mara, and you will weigh it later. The alarm asks whether the air keeps moving after a failure.' },
      { id: 'testability', label: 'Testability',
        feedback: 'Testability is how easily a fault can be made visible. The alarm asks for service after a failure.' },
    ].map(Object.freeze)),
  }),
});

/** The right-path texts the alarm panel shows once both rows are heard and the alarm is armed. */
export function alarmShows(panel = alarmPanel) {
  return [
    panel.title,
    ...panel.rows.flatMap(row => [row.legend, ...row.options.map(option => option.label)]),
    panel.ticks.label, panel.ticks.value(panel.limitTicks),
    panel.arm, panel.armed,
  ];
}

/** The right-path texts of the alarm's quality row, once armed: its legend, its choices and the right feedback. */
export function alarmQualityShows(panel = alarmPanel) {
  const { quality } = panel;
  return [quality.legend, ...quality.options.map(option => option.label), quality.options.find(option => option.correct).feedback];
}

/** The breaker panel in engineering and in the drill. Loads are lamps; no wiring is drawn or named. */
export const breakerPanel = Object.freeze({
  title: 'Breakers',
  rails: Object.freeze([{ id: 'RailA', name: 'Rail A' }, { id: 'RailB', name: 'Rail B' }].map(Object.freeze)),
  lockedOut: 'Locked out',
  closed: 'Closed',
  open: 'Pulled',
  loadsLegend: 'Loads',
  loads: Object.freeze([
    { id: 'primary', label: 'Primary controller' },
    { id: 'spare', label: 'Spare controller' },
    { id: 'sensor', label: 'Air sensor' },
    { id: 'fans', label: 'Fans' },
  ].map(Object.freeze)),
  on: 'on',
  off: 'off',
  // Engineering: rail B is locked out; the student pulls rail A on the design as found.
  diagnose: Object.freeze({
    pull: 'Pull rail A', rail: 'RailA', lockedRail: 'RailB',
    pulled: offLoads => `Rail A pulled. Off: ${offLoads.join(', ')}.`,
    nothingOff: 'Rail A pulled. Every load stays on.',
  }),
  // The drill: Mara's drill first, then the three pulls of D4. Each pull runs the Guard check with the same stimuli.
  guard: Object.freeze({
    drill: 'Watch Mara’s drill',
    drillPassed: 'Passed. The spare took over.',
    pulls: Object.freeze([
      { label: 'Pull rail A', stimulusIds: ['rail-a'] },
      { label: 'Pull rail B', stimulusIds: ['rail-b'] },
      { label: 'Pull each rail in turn', stimulusIds: ['rail-a', 'rail-b'] },
    ].map(Object.freeze)),
    // A pull narrower than the alarm that still catches the patch (D4).
    narrowFound: 'This pull found Kite’s patch. The alarm says either rail, so the repair is checked on each.',
    kite: 'Kite',
    voice: 'Play voice',
  }),
});

/**
 * The right-path texts of the breaker panel in engineering, given the loads the pull turned off and the feedback on
 * the bet the student took.
 */
export function breakerDiagnoseShows(offLoads, betFeedback, panel = breakerPanel) {
  const { diagnose } = panel;
  return [panel.title, ...panel.rails.map(rail => rail.name), panel.closed, panel.open, panel.lockedOut, panel.loadsLegend,
    ...panel.loads.map(load => load.label), diagnose.pull, panel.on, panel.off,
    offLoads.length ? diagnose.pulled(offLoads) : diagnose.nothingOff, ...(betFeedback ? [betFeedback] : [])];
}

/** The right-path texts of the breaker panel in the drill: Mara's drill and the pull that checks each rail. */
export function breakerGuardShows(words, guardTexts, panel = breakerPanel) {
  const { guard } = panel;
  return [panel.title, ...panel.rails.map(rail => rail.name), panel.closed, panel.open, panel.loadsLegend, ...panel.loads.map(load => load.label),
    panel.on, panel.off, guard.drill, guard.drillPassed, ...guard.pulls.map(pull => pull.label),
    guardTexts.rightFailed(words), guardTexts.repairLabel, guardTexts.repairPassed(words), guard.kite, guard.voice,
    { speaker: 'kite', text: guardTexts.correction(words), recorded: true }];
}

/** The controller rack in the software bay: a plug per controller, how ready the second is kept, and the dial. */
export const rackPanel = Object.freeze({
  title: 'Rack',
  // The breaker panel's names for the two controllers, so engineering and the software bay name them alike.
  units: Object.freeze([
    { id: 'primary', label: 'Primary controller' },
    { id: 'spare', label: 'Spare controller' },
  ].map(Object.freeze)),
  sockets: Object.freeze([{ id: 'RailA', label: 'Rail A', short: 'A' }, { id: 'RailB', label: 'Rail B', short: 'B' }].map(Object.freeze)),
  socketLegend: unit => `${unit} plugged into`,
  moved: (unit, socket) => `${unit} moved to rail ${socket.short}.`,
  readiness: Object.freeze({
    legend: 'Spare kept as',
    options: Object.freeze([
      { id: 'passive', label: 'Warm spare', phrase: 'warm spare' },
      { id: 'active', label: 'Both decide', phrase: 'both decide' },
    ].map(Object.freeze)),
    // The wait is the longest over both cuts, which the instrument below shows one cut at a time.
    kept: (option, wait, watts) => `${option.label}: longest wait over both cuts ${ticks(wait)}, power ${watts} W.`,
  }),
  timeout: Object.freeze({
    label: 'Heartbeat timeout',
    range: TIMEOUT_RANGE,
    value: ticks,
    less: 'One tick shorter',
    more: 'One tick longer',
    set: (n, wait, watts) => `Heartbeat timeout ${ticks(n)}: longest wait over both cuts ${ticks(wait)}, power ${watts} W.`,
    overLimit: (wait, limit) => `The fans would wait ${ticks(wait)}, past their ${limit}.`,
  }),
  limitTicks: 10,
});

/**
 * The right-path texts of the rack: its labels, the move of the second controller to `socket`, the readiness the
 * student keeps, and the dial at `timeout` with what the Studio measured there (`{ wait, watts }`).
 */
export function rackShows({ moved, kept, timeout }, panel = rackPanel) {
  const lines = [panel.title, ...panel.units.flatMap(unit => [unit.label, panel.socketLegend(unit.label)]),
    ...panel.sockets.map(socket => socket.label), panel.readiness.legend, ...panel.readiness.options.map(option => option.label)];
  if (moved) lines.push(panel.moved(panel.units.find(unit => unit.id === moved.unit).label, panel.sockets.find(s => s.id === moved.socket)));
  if (kept) lines.push(panel.readiness.kept(panel.readiness.options.find(option => option.id === kept.readiness), kept.wait, kept.watts));
  if (timeout) lines.push(panel.timeout.label, panel.timeout.value(timeout.ticks), panel.timeout.set(timeout.ticks, timeout.wait, timeout.watts));
  return lines;
}

/** The loop schematic: the Diagnose question `loop-part` drawn as the loop it asks about. */
export const loopPanel = Object.freeze({
  title: 'Cabin air loop',
  questionId: 'loop-part',
  // The loop's order, which the arrows follow: each part feeds the next, and the plant feeds the sensor.
  order: Object.freeze(['sensor', 'controller', 'actuator', 'plant']),
});

/** The right-path texts of the schematic: its title, each part's label and the right part's feedback. */
export function loopShows(question, panel = loopPanel) {
  return [panel.title, ...panel.order.map(id => question.choices.find(choice => choice.id === id).label),
    question.choices.find(choice => choice.correct).feedback];
}

/** Kite's patch beside the decision record in the drill. Its sentences are Guard's own (dead-air.mjs `guard`). */
export const patchPanel = Object.freeze({ title: 'Kite’s patch', kite: 'Kite', voice: 'Play voice' });

/**
 * The right-path texts of the patch panel: Kite's patch (his recorded line), the prompt, a mark key per record line by
 * its label, and the right feedback. Beside each key the panel shows that line of the student's own record, which, as
 * the notebook's pages, holds the student's own words and is not counted.
 */
export function patchShows(guardTexts, words, lines, panel = patchPanel) {
  const { brokenLine } = guardTexts;
  return [panel.title, panel.kite, { speaker: 'kite', text: guardTexts.patchText(words), recorded: true }, panel.voice, brokenLine.prompt,
    ...lines.map(line => line.label), brokenLine.feedback[brokenLine.correct]];
}
