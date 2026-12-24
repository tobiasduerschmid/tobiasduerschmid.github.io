/**
 * Dead Air's board runs (board-model.mjs, `entry.board`): the design the Studio opens, a stimulus put into it as the
 * Studio runs it, and what a run measured, read from the Studio's own result. The design and the drills are
 * dead-air-board-design.mjs and dead-air-board-measure.mjs, one source for the whole board; nothing here computes a
 * fault's effect itself.
 *
 * A run's facts, which Kite's words and the air strip read:
 *   { stimulusId, horizonTicks, cycleTicks, faultTick, faults, commands, lastCommandTick, resumeTick, longestSilenceTicks,
 *     airStopsAt, coastTicks, takeover: { component, tick } | null, lost: [id], down: [{ id, fromTick, toTick }],
 *     outages: [{ id, fromTick, toTick }],                  // the computers without power, a part of `down`
 *     cells: [{ tick, air: 'driven' | 'coasting' | 'stopped', commanded }],
 *     duty: [{ id, intervals: [{ fromTick, toTick }] }] }   // when each controller served (commanded the fans)
 * `faults` is what the drill put in, in the order it strikes: [{ kind: 'power' | 'stall' | 'stop', id, fromTick, toTick }],
 * and `faultTick` the first one's tick. `lost` lists what lost power: each computer with an outage, then each part the Studio reports down with its host.
 */
import { asFound } from './dead-air-board-design.mjs';
import { COAST_TICKS, DRILLS, HORIZON_TICKS, commandGap, gapTicks, tickAt } from './dead-air-board-measure.mjs';

/** The design the board opens: the system as found after the jump. */
const design = () => asFound();

/**
 * `design` with the stimulus `stimulusId` in it, run for the drills' horizon; `normal` causes nothing. `moment` is the
 * drill's options, when its fault strikes (dead-air-board-measure.mjs DRILLS): a scenario's replay passes the moment
 * of its longest wait; phase 1's runs strike at tick 10.
 */
function prepare(base, stimulusId, moment = {}) {
  const model = structuredClone(base);
  model.experiment = { ...model.experiment, horizonMs: HORIZON_TICKS };
  model.workloads[0].untilMs = HORIZON_TICKS;
  for (const host of model.hosts) delete host.outages;
  for (const instance of model.instances) delete instance.crashes;
  for (const link of model.networkLinks ?? []) delete link.outages;
  if (stimulusId !== 'normal') DRILLS[stimulusId](model, moment);
  return model;
}

/**
 * The air in a tick `age` ticks after the last command, when the next one comes `wait` ticks after it (Infinity when
 * none comes): driven while the commands keep their rhythm (`cycle`); in a longer wait the fans coast from the tick
 * after the command, so a run without commands draws exactly COAST_TICKS coasting squares before the air stops.
 */
const airOf = (age, wait, cycle) => (age === 0 || (age < cycle && wait <= cycle) ? 'driven' : age <= COAST_TICKS ? 'coasting' : 'stopped');

/**
 * What the Studio's run of `model` measured. The fans' commands come every cycle except across the longest gap the
 * Studio reports between two of them (or, when no controller serves at the end, after the last command: commandGap);
 * each reaches the fans in the tick the Studio completed it.
 */
function read(result, model, stimulusId) {
  const workload = model.workloads[0];
  const cycle = workload.intervalMs;
  const horizon = model.experiment.horizonMs;
  const observation = result.simulated.workloads[0].observations.find(item => item.id === 'commands');
  const gap = commandGap(result, cycle);
  const offset = gap.fromMs - Math.floor(gap.fromMs / cycle) * cycle;
  // The gap in the strip's squares: no command between the tick of the last one before it and the tick of the first
  // one after it, which is drawn even when it completes a fraction of a tick off the cycle (gapTicks).
  const gapped = gap.ms > cycle;
  const [gapFrom, gapTo] = [tickAt(gap.fromMs), tickAt(gap.fromMs + gap.ms)];
  // An open gap runs to the end of the run; the Studio's longest gap before it is drawn too (`before`).
  const skipped = [gap, ...(gap.before ? [gap.before] : [])].map(item => [tickAt(item.fromMs), tickAt(item.fromMs + item.ms)]);
  const commandTicks = [...(gapped && !gap.open ? [gapTo] : []), ...(gap.before ? [tickAt(gap.before.fromMs + gap.before.ms)] : [])];
  for (let start = 0; start < workload.untilMs; start += cycle) {
    const tick = tickAt(start + offset);
    if (!gapped || skipped.every(([from, to]) => tick <= from || tick > to)) commandTicks.push(tick);
  }
  let last = -1;
  const sorted = [...commandTicks].sort((left, right) => left - right);
  const cells = Array.from({ length: horizon }, (_, tick) => {
    const commanded = commandTicks.includes(tick);
    if (commanded) last = tick;
    const next = sorted.find(item => item > last) ?? Infinity;
    return { tick, air: airOf(tick - last, next - last, cycle), commanded };
  });
  const stopped = cells.find(cell => cell.air === 'stopped');
  const timeline = result.availabilityTimeline ?? { rows: [], marks: [] };
  const tickOf = ms => Math.round(ms * 100) / 100;
  // A fault is drawn in the tick it struck, and what it took down comes back in the tick it returned (tickAt).
  const outages = (timeline.outages ?? []).map(item => ({ id: item.host, fromTick: tickAt(item.fromMs), toTick: tickAt(item.toMs) }));
  const partsDown = timeline.rows.flatMap(row => row.intervals.filter(interval => interval.state === 'host-down').slice(0, 1)
    .map(interval => ({ id: row.id, fromTick: tickAt(interval.fromMs), toTick: tickAt(interval.toMs) })));
  const down = [...outages, ...partsDown];
  const takeover = timeline.marks.find(mark => mark.kind === 'takeover');
  const faults = faultsOf(model);
  const lastCommandTick = gap.ms > cycle ? tickAt(gap.fromMs) : null;
  return {
    stimulusId,
    horizonTicks: horizon,
    cycleTicks: cycle,
    faultTick: faults[0]?.fromTick ?? null,
    faults,
    commands: observation.observed,
    lastCommandTick,
    resumeTick: gapped && !gap.open ? gapTo : null,
    longestSilenceTicks: gapTicks(gap),
    airStopsAt: stopped?.tick ?? null,
    coastTicks: stopped && lastCommandTick !== null ? stopped.tick - lastCommandTick - 1 : null,
    takeover: takeover ? { component: takeover.component, tick: tickOf(takeover.timeMs) } : null,
    lost: [...new Set(down.map(item => item.id))],
    down,
    outages,
    cells,
    duty: ['primary', 'spare'].map(id => ({ id, intervals: (timeline.rows.find(row => row.id === id)?.intervals ?? [])
      .filter(interval => interval.state === 'serving').map(interval => ({ fromTick: tickOf(interval.fromMs), toTick: tickOf(interval.toMs) })) }))
      .filter(row => row.intervals.length),
  };
}

/**
 * What the drill put into `model`, in the order it strikes: a computer's power, a data cable's stall, a part's program.
 * A cable is keyed as the Studio selects it (`network-link:{id}`), so the board names it as a sentence does.
 */
function faultsOf(model) {
  const each = (kind, key, windows) => (windows ?? []).map(item => ({ kind, id: key, fromTick: tickAt(item.atMs), toTick: tickAt(item.atMs + item.forMs) }));
  return [
    ...model.hosts.flatMap(host => each('power', host.id, host.outages)),
    ...(model.networkLinks ?? []).flatMap(link => each('stall', 'network-link:' + link.id, link.outages)),
    ...model.instances.flatMap(instance => each('stop', instance.id, instance.crashes)),
  ].sort((left, right) => left.fromTick - right.fromTick);
}

/**
 * A run of `model` under `drillId` in the page, without the Studio frame, read as the strip plays it: phase 3 runs the
 * student's own design under each drill of their criterion, and must not put a drill's outages into the design they
 * edit.
 */
async function runInPage(model, drillId, moment = {}) {
  const { analyzeArchitecture } = await import('../../architecture-studio/analysis.mjs');
  const prepared = prepare(model, drillId, moment);
  return read(analyzeArchitecture({ ...prepared, styleClaims: [] }), prepared, drillId);
}

export const boardRuns = Object.freeze({ design, prepare, read, runInPage });
