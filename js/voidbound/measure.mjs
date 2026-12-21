// The measuring adapter: what the crew would feel when a fault strikes a Dead Air design. The Studio simulates
// the loop; two behaviours it cannot express yet are computed here, each in a function named after the Studio
// feature that will replace it. A measurement says nothing about how it was obtained, so those features can
// replace the functions without touching the exercise.
import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import { normalize } from './exercises/dead-air-design.mjs';

// One tick is one simulated millisecond.
const CYCLE_TICKS = 2;
const PERIOD_TICKS = 40;
const HORIZON_TICKS = 120;
const FAULT_TICK = 10;
const RECOVER_TICK = 30;
const COAST_TICKS = 10;
const HEARTBEAT_TIMEOUT_TICKS = 4;
const TAKEOVER_TICKS = 2;
const CARD_LIMIT_TICKS = 10;
const WARM_SPARE_POWER = 1 / 3;

const CONTROLLERS = ['primary', 'spare'];

/** What each stimulus takes down between the fault and the recovery. */
const stimuli = {
  'rail-a': { downRails: ['RailA'], stopped: [] },
  'rail-b': { downRails: ['RailB'], stopped: [] },
  'both-rails': { downRails: ['RailA', 'RailB'], stopped: [] },
  // Yesterday's drill: the primary's program stops while its rail stays up.
  'program-stop': { downRails: [], stopped: ['primary'] },
};

const cycleTicks = (from, to, step) => {
  const ticks = [];
  for (let tick = from; tick < to; tick += step) ticks.push(tick);
  return ticks;
};

/** Studio feature "fault at a set time": the command ticks of one period, joined at the fault and the recovery. */
export function faultAtSetTime({ cycleTicks: step, periodTicks, faultTick, recoverTick, firstCommandAfterFault }) {
  return [
    ...cycleTicks(0, faultTick, step),
    ...(firstCommandAfterFault === null ? [] : cycleTicks(firstCommandAfterFault, recoverTick, step)),
    ...cycleTicks(recoverTick, periodTicks, step),
  ];
}

/** Studio feature "warm spare": the first command tick after the fault, or null when no controller can send one. */
export function warmSpare({ faultTick, primaryUp, spareUp, readiness }) {
  if (readiness === 'active') return primaryUp || spareUp ? faultTick : null;
  if (primaryUp) return faultTick;
  return spareUp ? faultTick + HEARTBEAT_TIMEOUT_TICKS + TAKEOVER_TICKS : null;
}

// The style check plays no part in a measurement, so the runs leave it out.
const commandsObserved = model => analyzeArchitecture({ ...normalize(model), styleClaims: [] }).simulated.workloads[0]
  .observations.find(observation => observation.id === 'commands').observed > 0;

const belongsTo = (endpoint, ids) => ids.includes(endpoint.split('.')[0]);

function withoutControllers(design, failed) {
  return {
    ...design,
    instances: design.instances.filter(item => !failed.includes(item.id)),
    connections: design.connections.filter(link => !belongsTo(link.from, failed) && !belongsTo(link.to, failed)),
  };
}

function airState(ageTicks) {
  if (ageTicks <= 1) return 'driven';
  return ageTicks <= COAST_TICKS ? 'coasting' : 'stopped';
}

function timelineOf(commandTicks, downRails) {
  const commanded = new Set(commandTicks);
  let lastCommand = -Infinity;
  return cycleTicks(0, PERIOD_TICKS, 1).map(tick => {
    if (commanded.has(tick)) lastCommand = tick;
    const down = rail => downRails.includes(rail) && tick >= FAULT_TICK && tick < RECOVER_TICK;
    return { tick, railA: !down('RailA'), railB: !down('RailB'), commanded: commanded.has(tick), air: airState(tick - lastCommand) };
  });
}

function serving({ primaryUp, spareUp, readiness }) {
  if (primaryUp && spareUp && readiness === 'active') return 'both';
  if (primaryUp) return 'primary';
  return spareUp ? 'spare' : null;
}

/**
 * One stimulus against one design: `rail-a`, `rail-b`, `both-rails` or `program-stop`. `readiness` is `passive`
 * (a warm spare) or `active` (both decide every cycle). The design must be a recognised Dead Air option.
 */
export function measure(design, { stimulusId, readiness }) {
  return measureAgainst(design, { stimulusId, readiness }, commandsObserved(design));
}

// The run with both rails up is the same for every stimulus, so measureAll makes it once.
function measureAgainst(design, { stimulusId, readiness }, runsWithBothRails) {
  const { downRails, stopped } = stimuli[stimulusId];
  const hostOf = id => design.instances.find(item => item.id === id).host;
  const failed = CONTROLLERS.filter(id => stopped.includes(id) || downRails.includes(hostOf(id)));
  let survivorsRun = runsWithBothRails;
  if (failed.length === CONTROLLERS.length) survivorsRun = false;
  else if (failed.length) survivorsRun = commandsObserved(withoutControllers(design, failed));
  const up = id => !failed.includes(id) && survivorsRun;
  const controls = { primaryUp: up('primary'), spareUp: up('spare'), readiness };
  const firstCommandAfterFault = warmSpare({ faultTick: FAULT_TICK, ...controls });
  const timeline = timelineOf(faultAtSetTime({
    cycleTicks: CYCLE_TICKS, periodTicks: PERIOD_TICKS, faultTick: FAULT_TICK, recoverTick: RECOVER_TICK, firstCommandAfterFault,
  }), downRails);
  const stoppedTicks = timeline.filter(entry => entry.air === 'stopped').length;
  const periods = HORIZON_TICKS / PERIOD_TICKS;
  const deciding = readiness === 'active' ? CONTROLLERS.length : 1;
  const spares = CONTROLLERS.length - deciding;
  return {
    stimulusId,
    faultTick: FAULT_TICK,
    recoverTick: RECOVER_TICK,
    commandDelayTicks: firstCommandAfterFault === null ? null : firstCommandAfterFault - FAULT_TICK,
    stoppedTicks,
    airShare: Math.round(1000 * (HORIZON_TICKS - periods * stoppedTicks) / HORIZON_TICKS) / 1000,
    powerUnits: runsWithBothRails ? deciding + spares * WARM_SPARE_POWER : 0,
    servingAfterFault: serving(controls),
    timeline,
  };
}

/** The card's two stimuli: each rail cut in turn. */
export function measureAll(design, { readiness }) {
  const runsWithBothRails = commandsObserved(design);
  return Object.fromEntries(['rail-a', 'rail-b'].map(stimulusId =>
    [stimulusId, measureAgainst(design, { stimulusId, readiness }, runsWithBothRails)]));
}

/** The card is met when a command reaches the fans within 10 ticks of either rail failing. */
export function meetsCard(all) {
  return Object.values(all).every(({ commandDelayTicks }) => commandDelayTicks !== null && commandDelayTicks <= CARD_LIMIT_TICKS);
}
