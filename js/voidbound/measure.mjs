// The measuring adapter: what the crew would feel when a fault strikes a Dead Air design. Architecture Studio
// simulates it: the rail fails as an outage at a set time on its host, and a warm spare takes over when the heartbeat
// watchdog stops hearing the primary. Only yesterday's drill, a stopped program on a running host, is computed here,
// because the Studio has no crash of a component at a set time. A measurement says nothing about how it was obtained.
import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import { HEARTBEAT, normalize, readinessOf, timeoutOf } from './exercises/dead-air-design.mjs';

// One tick is one simulated millisecond.
const CYCLE_TICKS = 2;
const PERIOD_TICKS = 40;
const HORIZON_TICKS = 120;
const FAULT_TICK = 10;
const RECOVER_TICK = 30;
const COAST_TICKS = 10;
const CARD_LIMIT_TICKS = 10;

/** The rails each stimulus takes down from the fault until the recovery. */
const railCuts = { 'rail-a': ['RailA'], 'rail-b': ['RailB'], 'both-rails': ['RailA', 'RailB'] };

const cycleTicks = (from, to, step) => {
  const ticks = [];
  for (let tick = from; tick < to; tick += step) ticks.push(tick);
  return ticks;
};

/**
 * The power the oxygen controllers' rails draw with both rails up, from the Studio's energy per host. A deciding
 * controller's computer works on every reading; a warm spare standing by leaves its computer idle.
 */
export function controllerPowerW(design) {
  const result = runWithOutages(design, []);
  const seconds = PERIOD_TICKS / 1000;
  return ['RailA', 'RailB'].reduce((sum, id) => sum + result.simulated.hosts.find(host => host.id === id).energyJ.mean / seconds, 0);
}

/** One period of the design in the Studio with `rails` down from the fault to the recovery. */
function runWithOutages(design, rails) {
  // The style check plays no part in a measurement, so the run leaves it out.
  const model = { ...structuredClone(normalize(design)), styleClaims: [] };
  model.experiment.horizonMs = PERIOD_TICKS;
  model.workloads[0].untilMs = PERIOD_TICKS;
  for (const host of model.hosts) {
    host.outages = rails.includes(host.id) ? [{ atMs: FAULT_TICK, forMs: RECOVER_TICK - FAULT_TICK }] : [];
  }
  return analyzeArchitecture(model);
}

/**
 * The cycles that sent the fans no command. A rail cut loses the cycles from the fault until a controller serves
 * again, so the Studio's count of cycles without a command marks where the commands resume.
 */
function commandsResumeAt(result) {
  const workload = result.simulated.workloads[0];
  const lost = workload.arrivals - workload.observations.find(item => item.id === 'commands').observed;
  return FAULT_TICK + lost * CYCLE_TICKS;
}

/** Which controllers serve at `ms` in the Studio's run. */
function servingAt(result, ms) {
  const serving = id => result.availabilityTimeline.rows.find(row => row.id === id)?.intervals
    .some(interval => interval.state === 'serving' && interval.fromMs <= ms && ms < interval.toMs) ?? false;
  const [primary, spare] = ['primary', 'spare'].map(serving);
  if (primary && spare) return 'both';
  if (primary) return 'primary';
  return spare ? 'spare' : null;
}

/**
 * Yesterday's drill, computed here because the Studio has no crash of a component at a set time: the primary's
 * program stops at the fault while its rail stays up. A second deciding controller carries on at once; a warm spare
 * hears no heartbeat after the last one before the fault and serves its startup time after the design's own timeout.
 */
export function yesterdaysDrill(design) {
  if (readinessOf(design) === 'active') return { resumeTick: FAULT_TICK, servingAfterFault: 'spare' };
  const sparesAt = FAULT_TICK - HEARTBEAT.intervalMs + timeoutOf(design) + HEARTBEAT.startupMs;
  return { resumeTick: Math.ceil(sparesAt / CYCLE_TICKS) * CYCLE_TICKS, servingAfterFault: 'spare' };
}

function airState(ageTicks) {
  if (ageTicks <= 1) return 'driven';
  return ageTicks <= COAST_TICKS ? 'coasting' : 'stopped';
}

function timelineOf(resumeTick, downRails) {
  let lastCommand = -Infinity;
  return cycleTicks(0, PERIOD_TICKS, 1).map(tick => {
    const commanded = tick % CYCLE_TICKS === 0 && (tick < FAULT_TICK || tick >= resumeTick);
    if (commanded) lastCommand = tick;
    const down = rail => downRails.includes(rail) && tick >= FAULT_TICK && tick < RECOVER_TICK;
    return { tick, railA: !down('RailA'), railB: !down('RailB'), commanded, air: airState(tick - lastCommand) };
  });
}

/** The longest time the fans go without a command in one period; the next period opens with one at its start. */
function longestSilence(timeline) {
  const ticks = [...timeline.filter(entry => entry.commanded).map(entry => entry.tick), PERIOD_TICKS];
  return Math.max(...ticks.slice(1).map((tick, index) => tick - ticks[index]));
}

/**
 * One stimulus against one recognised Dead Air design: `rail-a`, `rail-b`, `both-rails` or `program-stop`.
 * `longestSilenceTicks` is the card's measure: the fans coast ten ticks from their last command. `commandDelayTicks`
 * counts from the cut instead, and is null when no command reaches the fans before the fault ends.
 */
export function measure(design, { stimulusId }, powerW = controllerPowerW(design)) {
  const downRails = railCuts[stimulusId] ?? [];
  let resumeTick;
  let servingAfterFault;
  if (stimulusId === 'program-stop') ({ resumeTick, servingAfterFault } = yesterdaysDrill(design));
  else {
    const result = runWithOutages(design, downRails);
    resumeTick = commandsResumeAt(result);
    servingAfterFault = resumeTick < RECOVER_TICK ? servingAt(result, resumeTick + 1) : null;
  }
  const timeline = timelineOf(resumeTick, downRails);
  const stoppedTicks = timeline.filter(entry => entry.air === 'stopped').length;
  const periods = HORIZON_TICKS / PERIOD_TICKS;
  return {
    stimulusId,
    faultTick: FAULT_TICK,
    recoverTick: RECOVER_TICK,
    resumeTick,
    commandDelayTicks: resumeTick < RECOVER_TICK ? resumeTick - FAULT_TICK : null,
    longestSilenceTicks: longestSilence(timeline),
    stoppedTicks,
    airShare: Math.round(1000 * (HORIZON_TICKS - periods * stoppedTicks) / HORIZON_TICKS) / 1000,
    controllerPowerW: powerW,
    servingAfterFault,
    timeline,
  };
}

/** The card's two stimuli: each rail cut in turn. */
export function measureAll(design) {
  const powerW = controllerPowerW(design);
  return Object.fromEntries(['rail-a', 'rail-b'].map(stimulusId => [stimulusId, measure(design, { stimulusId }, powerW)]));
}

/** Whether one measurement meets the card: the fans get their next command within 10 ticks of the last one. */
export function meetsMeasure({ longestSilenceTicks }) {
  return longestSilenceTicks <= CARD_LIMIT_TICKS;
}

/** The card is met when the fans never wait more than 10 ticks for a command, whichever rail fails. */
export function meetsCard(all) {
  return Object.values(all).every(meetsMeasure);
}
