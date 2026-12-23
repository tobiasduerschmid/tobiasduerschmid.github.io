// Dead Air on one board: the drills that judge a design, and what Architecture Studio's simulator measures when one
// strikes. Every number is read from a Studio run; nothing here computes a fault's effect itself.
//
// One tick is one simulated millisecond. A drill strikes at tick 10 and, for the faults that end, ends at tick 30.
import { analyzeArchitecture } from '../../architecture-studio/analysis.mjs';
import { RAILS } from './dead-air-board-design.mjs';

export const FAULT_TICK = 10;
export const RECOVER_TICK = 30;
export const HORIZON_TICKS = 60;
/** The fans coast this many ticks after their last command before the air stops. */
export const COAST_TICKS = 10;
/** How long the late-heartbeats drill stalls the link, in ticks. */
export const STALL_TICKS = 4;
/** When the second fault of a two-fault drill strikes. */
export const SECOND_FAULT_TICK = 20;

const outage = forMs => [{ atMs: FAULT_TICK, forMs }];
const hostOf = (model, id) => model.hosts.find(host => host.id === id);
const linkOf = (model, id) => model.networkLinks.find(link => link.id === id);

/**
 * The drills, each a change to the model before the run.
 * - `program-stop`: the primary's program crashes while its computer stays up (yesterday's drill).
 * - `rail-a`, `rail-b`: the rail loses power, and every part on its computer goes down, until tick 30.
 * - `late-heartbeats`: the cable between the two rail computers stalls for a few ticks. Nothing is lost: what
 *   reaches it waits and crosses when it is back, so a heartbeat from one rail computer to a watchdog on the other
 *   arrives late. Physically, a congested or briefly interrupted data link between the two computers.
 * - `reserve-link-stall`: the same stall on the cable between the reserve computer and rail A, which also carries
 *   the readings and commands of a controller on rail A.
 * - `watchdog-stop`: the watchdog's program crashes while its computer stays up, as the primary's does in yesterday's
 *   drill. With a healthy primary nothing needs waking, so the fans should not notice.
 * - `after-jump-rail-a`, `after-jump-rail-b`: just after a jump, late heartbeats, then the rail loses power from
 *   tick 20 to tick 40: what a wrong suspicion during the stall leaves behind for the next fault.
 * - `after-jump-program-stop`, `after-jump-watchdog-stop`: late heartbeats with the program crash in the same run.
 *   Over all 168 designs the watchdog's stays at 2 ticks, as on a calm ship: a stopped watchdog cannot suspect the
 *   stalled primary. The primary's differs in 12 designs (both deciding, a timeout of 4 or less, the watchdog on a
 *   rail computer: 4 to 6 ticks instead of 2, still within the fans' coast).
 */
const crash = (model, id) => { model.instances.find(item => item.id === id).crashes = outage(RECOVER_TICK - FAULT_TICK); };
const railAfterStall = (rail) => (model, options) => {
  DRILLS['late-heartbeats'](model, options);
  hostOf(model, rail).outages = [{ atMs: SECOND_FAULT_TICK, forMs: RECOVER_TICK - FAULT_TICK }];
};
export const DRILLS = Object.freeze({
  'program-stop': model => crash(model, 'primary'),
  'watchdog-stop': model => crash(model, 'monitor'),
  'rail-a': model => { hostOf(model, 'RailA').outages = outage(RECOVER_TICK - FAULT_TICK); },
  'rail-b': model => { hostOf(model, 'RailB').outages = outage(RECOVER_TICK - FAULT_TICK); },
  'late-heartbeats': (model, { stallTicks = STALL_TICKS } = {}) => { linkOf(model, 'railLink').outages = outage(stallTicks); },
  'reserve-link-stall': (model, { stallTicks = STALL_TICKS } = {}) => { linkOf(model, 'reserveA').outages = outage(stallTicks); },
  'after-jump-rail-a': railAfterStall('RailA'),
  'after-jump-rail-b': railAfterStall('RailB'),
  'after-jump-program-stop': (model, options) => { DRILLS['late-heartbeats'](model, options); crash(model, 'primary'); },
  'after-jump-watchdog-stop': (model, options) => { DRILLS['late-heartbeats'](model, options); crash(model, 'monitor'); },
});

/**
 * The drill a criterion runs for each condition and failure: every pair has one, so a criterion runs every condition
 * with every failure it holds. Just after a jump, the watchdog's program stopping measures as on a calm ship in every
 * design (docs/stargazer-dead-air-design-space.md); it is still run, so the criterion's needles show what it holds.
 */
export const CRITERION_DRILLS = Object.freeze({
  'calm/program-stop': 'program-stop', 'calm/watchdog-stop': 'watchdog-stop', 'calm/rail-a': 'rail-a', 'calm/rail-b': 'rail-b',
  'after-jump/program-stop': 'after-jump-program-stop', 'after-jump/watchdog-stop': 'after-jump-watchdog-stop',
  'after-jump/rail-a': 'after-jump-rail-a', 'after-jump/rail-b': 'after-jump-rail-b',
});

/** The four drills of section 25's criteria and phase 3. */
export const CORE_DRILLS = Object.freeze(['program-stop', 'rail-a', 'rail-b', 'late-heartbeats']);

/** One Studio run of `design` under `drillId` (or none), for `HORIZON_TICKS`. */
export function runDrill(design, drillId, options = {}) {
  const model = { ...structuredClone(design), styleClaims: [] };
  model.experiment = { ...model.experiment, horizonMs: HORIZON_TICKS };
  model.workloads[0].untilMs = HORIZON_TICKS;
  if (drillId) DRILLS[drillId](model, options);
  const result = analyzeArchitecture(model);
  if (!result.simulated) throw new Error(`The Studio did not run the design: ${JSON.stringify(result).slice(0, 400)}`);
  return result;
}

const round = value => Math.round(value * 100) / 100;

// A command completes a fraction of a tick into its tick (a message crosses a cable in part of one); sums of those
// fractions can land a hair under a whole tick.
const EPSILON = 1e-6;
/** The tick a moment of the run falls in, as the air strip draws it: one square per tick. */
export const tickAt = ms => Math.floor(ms + EPSILON);
/**
 * A gap between two commands in whole ticks, as the air strip shows it: from the tick the last command reached the
 * fans to the tick the next one did. This is the wait every number on the board says, and the one judged against
 * the limit.
 */
export const gapTicks = gap => tickAt(gap.fromMs + gap.ms) - tickAt(gap.fromMs);
const CONTROLLERS = ['primary', 'spare'];
const servingIntervals = (result, id) => (result.availabilityTimeline.rows.find(row => row.id === id)?.intervals ?? [])
  .filter(interval => interval.state === 'serving');

/** The first moment both controllers serve at once, or null. */
function bothServingFrom(result) {
  const [primary, spare] = CONTROLLERS.map(id => servingIntervals(result, id));
  const starts = primary.flatMap(left => spare.filter(right => left.fromMs < right.toMs && right.fromMs < left.toMs)
    .map(right => Math.max(left.fromMs, right.fromMs)));
  return starts.length ? Math.min(...starts) : null;
}

/**
 * The longest time the fans go without a command. The Studio's trace keeps only the first few hundred events, so the
 * gap comes from its longest gap between completions of the commands observation. That gap leaves out the end of
 * the run, which counts only if no controller serves there, so a run must end with one serving.
 */
function longestSilence(result) {
  const end = HORIZON_TICKS - 1;
  if (!CONTROLLERS.some(id => servingIntervals(result, id).some(interval => interval.fromMs <= end && end < interval.toMs))) {
    throw new Error('No controller serves at the end of the run, so the Studio\'s longest gap would leave out the end.');
  }
  return result.simulated.workloads[0].observations.find(item => item.id === 'commands').longestGap;
}

/**
 * The rail computers' power in whole watts over the run: the Studio's energy per host divided by the run's length,
 * rounded (both deciding on one rail computer measures 5.99 W: one computer idles).
 */
function railPowerW(result) {
  const joules = RAILS.reduce((sum, id) => sum + result.simulated.hosts.find(host => host.id === id).energyJ.mean, 0);
  return Math.round(joules / (HORIZON_TICKS / 1000));
}

/**
 * What a drill does to a design, as the Studio measures it.
 * - `longestSilenceTicks`: the longest time the fans go without a command, in whole ticks (gapTicks).
 * - `secondCommandsAt`: the first tick at which both controllers serve, so that a second controller commands the
 *   fans while the first still runs, or null. `doubleCommands` is the Studio's count of fan commands beyond the
 *   first for one cycle.
 * - `wrongSuspicions`: the watchdog's suspicions of a controller that was serving; `takeovers` and
 *   `missedTakeovers` from the warm spares table.
 * - `powerW`: the rail computers' steady power with no drill; `drillPowerW` over the run of this drill.
 */
export function measureDrill(design, drillId, options = {}) {
  const result = runDrill(design, drillId, options);
  const secondCommandsAt = bothServingFrom(result);
  const watches = result.simulated.watchdogs.flatMap(watchdog => watchdog.watches);
  const spares = result.simulated.pools?.[0]?.spares;
  const observation = result.simulated.workloads[0].observations.find(item => item.id === 'commands');
  return {
    drillId,
    longestSilenceTicks: gapTicks(longestSilence(result)),
    secondCommandsAt: secondCommandsAt === null ? null : round(secondCommandsAt),
    doubleCommands: observation.duplicates,
    wrongSuspicions: watches.reduce((sum, watch) => sum + watch.wrongSuspicions, 0),
    unnecessaryRestarts: watches.reduce((sum, watch) => sum + watch.unnecessaryRestarts, 0),
    takeovers: spares?.takeovers ?? 0,
    missedTakeovers: spares?.missed ?? 0,
    powerW: steadyPowerW(design),
    drillPowerW: railPowerW(result),
  };
}

const powerCache = new WeakMap();
/** The rail computers' power with no drill, in watts. */
export function steadyPowerW(design) {
  if (!powerCache.has(design)) powerCache.set(design, railPowerW(runDrill(design, null)));
  return powerCache.get(design);
}

/** Whether a measurement keeps the fans commanded within `limitTicks` of their last command. */
export const withinWait = (measurement, limitTicks = COAST_TICKS) => measurement.longestSilenceTicks <= limitTicks;

/** Where the watchdog may run: either rail computer, or the reserve computer beside the sensor and fans. */
export const DETECTOR_HOSTS = Object.freeze(['RailA', 'RailB', 'Reserve']);
export const READINESS = Object.freeze(['passive', 'active']);
/** The heartbeat timeouts the Studio accepts at a 1-tick interval, up to the fans' coast and a little past it. */
export const TIMEOUTS = Object.freeze([2, 3, 4, 5, 6, 7, 8]);

/** Every design of the space as its choices: primary's rail, spare's rail, watchdog's host, readiness, timeout. */
export function designChoices() {
  return RAILS.flatMap(primary => RAILS.flatMap(spare => DETECTOR_HOSTS.flatMap(detector => READINESS.flatMap(readiness =>
    TIMEOUTS.map(timeoutTicks => ({ primary, spare, detector, readiness, timeoutTicks }))))));
}

/** One design measured under each of `drills`: `{ powerW, drills: { [drillId]: measurement } }`. */
export function measureDesign(design, drills = CORE_DRILLS, options = {}) {
  return { powerW: steadyPowerW(design), drills: Object.fromEntries(drills.map(id => [id, measureDrill(design, id, options)])) };
}

/** Whether a measured design keeps every drill within `limitTicks` and draws at most `limitW`. */
export function meetsCriteria(measured, { limitTicks = COAST_TICKS, limitW = 5 } = {}) {
  return measured.powerW <= limitW && Object.values(measured.drills).every(item => withinWait(item, limitTicks));
}
