// Dead Air on one board: the drills that judge a design, and what Architecture Studio's simulator measures when one
// strikes. Every number is read from a Studio run; nothing here computes a fault's effect itself.
//
// One tick is one simulated millisecond. A drill strikes at tick 10 unless it is given another moment, and its fault
// lasts 20 ticks. A scenario (a condition with a fault) tries its fault at each of the moments in
// dead-air-board-moments.mjs and counts the longest wait (design section 40).
import { analyzeArchitecture } from '../../architecture-studio/analysis.mjs';
import { RAILS } from './dead-air-board-design.mjs';
import { MOMENTS } from './dead-air-board-moments.mjs';

/** When a drill strikes unless it is given a moment: phase 1's runs, which show what happened, strike here. */
export const FAULT_TICK = 10;
export const RECOVER_TICK = 30;
export const HORIZON_TICKS = 60;
/** The fans coast this many ticks after their last command before the air stops. */
export const COAST_TICKS = 16;
/** How long the late-heartbeats drill stalls the link, in ticks. */
export const STALL_TICKS = 4;
/** When the second fault of a two-fault drill strikes. */
export const SECOND_FAULT_TICK = 20;
/** How long a fault lasts: a rail's power or a program comes back this many ticks after it failed. */
const FAULT_TICKS = RECOVER_TICK - FAULT_TICK;

const outage = (atMs, forMs = FAULT_TICKS) => [{ atMs, forMs }];
const hostOf = (model, id) => model.hosts.find(host => host.id === id);
const linkOf = (model, id) => model.networkLinks.find(link => link.id === id);

/**
 * The drills, each a change to the model before the run. A drill takes its moment as options: `faultAt`, the tick its
 * fault strikes (FAULT_TICK unless given), and for a drill just after a jump `stallAt`, the tick the stall starts
 * (FAULT_TICK unless given; the fault then strikes at `faultAt`, by default as phase 1's two-fault drills strike).
 * - `program-stop`: the primary's program crashes while its computer stays up (yesterday's drill).
 * - `rail-a`, `rail-b`: the rail loses power, and every part on its computer goes down, for 20 ticks.
 * - `late-heartbeats`: the cable between the two rail computers stalls for a few ticks. Nothing is lost: what
 *   reaches it waits and crosses when it is back, so a heartbeat from one rail computer to a watchdog on the other
 *   arrives late. Physically, a congested or briefly interrupted data link between the two computers.
 * - `reserve-link-stall`: the same stall on the cable between the reserve computer and rail A, which also carries
 *   the readings and commands of a controller on rail A.
 * - `watchdog-stop`: the watchdog's program crashes while its computer stays up, as the primary's does in yesterday's
 *   drill. With a healthy primary nothing needs waking, so the fans should not notice.
 * - `after-jump-rail-a`, `after-jump-rail-b`: just after a jump, late heartbeats, then the rail loses power (by
 *   default from tick 20 to tick 40): what a wrong suspicion during the stall leaves behind for the next fault.
 * - `after-jump-program-stop`, `after-jump-watchdog-stop`: late heartbeats with the program crash in the same run (by
 *   default as the stall starts).
 */
const crash = (model, id, atMs) => { model.instances.find(item => item.id === id).crashes = outage(atMs); };
const stallOf = linkId => (model, { stallTicks = STALL_TICKS, stallAt = FAULT_TICK } = {}) => { linkOf(model, linkId).outages = outage(stallAt, stallTicks); };
const afterStall = (strike, faultAfter) => (model, options = {}) => {
  DRILLS['late-heartbeats'](model, options);
  strike(model, options.faultAt ?? (options.stallAt ?? FAULT_TICK) + faultAfter);
};
const railDown = rail => (model, atMs) => { hostOf(model, rail).outages = outage(atMs); };
const stopOf = id => (model, atMs) => crash(model, id, atMs);
const calm = strike => (model, { faultAt = FAULT_TICK } = {}) => strike(model, faultAt);
export const DRILLS = Object.freeze({
  'program-stop': calm(stopOf('primary')),
  'watchdog-stop': calm(stopOf('monitor')),
  'rail-a': calm(railDown('RailA')),
  'rail-b': calm(railDown('RailB')),
  'late-heartbeats': stallOf('railLink'),
  'reserve-link-stall': stallOf('reserveA'),
  'after-jump-rail-a': afterStall(railDown('RailA'), SECOND_FAULT_TICK - FAULT_TICK),
  'after-jump-rail-b': afterStall(railDown('RailB'), SECOND_FAULT_TICK - FAULT_TICK),
  'after-jump-program-stop': afterStall(stopOf('primary'), 0),
  'after-jump-watchdog-stop': afterStall(stopOf('monitor'), 0),
});

/**
 * The drill a scenario runs for each condition and failure: every pair has one, so the student's table runs every
 * condition with every failure it holds. Just after a jump, the watchdog's program stopping waits as on a calm ship in
 * every design (docs/stargazer-dead-air-design-space.md); it is still run, so the table's needles show what it holds.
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
 * The longest time the fans go without a command, `{ fromMs, ms, open, before }`. The Studio's trace keeps only the
 * first few hundred events, so the gap comes from its longest gap between completions of the commands observation,
 * which leaves out the end of the run. That end counts when no controller serves there: the fans then had no command
 * from the last one to the end of the run (`open`), as when a watchdog with a short timeout keeps restarting both
 * controllers on a rail computer that came back. The last command is read as the air strip draws the commands: on the
 * cycle, except across the Studio's longest gap, which an open gap keeps as `before`.
 */
export function commandGap(result, cycleMs) {
  const observation = result.simulated.workloads[0].observations.find(item => item.id === 'commands');
  const gap = observation.longestGap;
  const end = HORIZON_TICKS - 1;
  if (CONTROLLERS.some(id => servingIntervals(result, id).some(interval => interval.fromMs <= end && end < interval.toMs))) return gap;
  const offset = gap.fromMs - Math.floor(gap.fromMs / cycleMs + EPSILON) * cycleMs;
  const gapped = gap.ms > cycleMs + EPSILON;
  // The commands up to the gap's start, then those from its end on.
  const upToGap = Math.round((gap.fromMs - offset) / cycleMs) + 1;
  const lastMs = gapped ? gap.fromMs + gap.ms + cycleMs * (observation.observed - upToGap - 1) : offset + cycleMs * (observation.observed - 1);
  const open = { fromMs: lastMs, ms: HORIZON_TICKS - lastMs, open: true, ...(gapped && { before: gap }) };
  return open.ms > gap.ms ? open : gap;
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
    longestSilenceTicks: gapTicks(commandGap(result, design.workloads[0].intervalMs)),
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

/** The moments a scenario under `condition` ('calm' or 'after-jump') tries its fault at, as a drill's options. */
export const momentsOf = condition => (condition === 'after-jump' ? MOMENTS.afterJump : MOMENTS.calm.map(faultAt => ({ faultAt })));

/**
 * A scenario, `${condition}/${failure}` (a key of CRITERION_DRILLS), on `design`: its drill run at every moment of
 * momentsOf(condition), judged by the longest wait. The measurement is the run with the longest wait (the first of
 * equals), with `moment`, the drill's options that replay it, and `moments`, how many moments were tried; a wrong
 * suspicion, a takeover or a missed takeover counts if it happened at any moment (the most of any one run).
 */
export function measureScenario(design, key) {
  const [condition] = key.split('/');
  const runs = momentsOf(condition).map(moment => ({ moment, measured: measureDrill(design, CRITERION_DRILLS[key], moment) }));
  const worst = runs.reduce((longest, run) => (run.measured.longestSilenceTicks > longest.measured.longestSilenceTicks ? run : longest));
  const most = field => Math.max(...runs.map(run => run.measured[field]));
  return { ...worst.measured, moment: worst.moment, moments: runs.length,
    wrongSuspicions: most('wrongSuspicions'), unnecessaryRestarts: most('unnecessaryRestarts'), takeovers: most('takeovers'), missedTakeovers: most('missedTakeovers') };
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
