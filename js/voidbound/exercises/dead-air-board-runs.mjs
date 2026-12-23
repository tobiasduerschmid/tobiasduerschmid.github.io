/**
 * Dead Air's board runs (board-model.mjs, `entry.board`): the design the Studio opens, a stimulus put into it as the
 * Studio runs it, and what a run measured, read from the Studio's own result. The design and the drills are
 * dead-air-board-design.mjs and dead-air-board-measure.mjs, one source for the whole board; nothing here computes a
 * fault's effect itself.
 *
 * A run's facts, which Kite's words and the air strip read:
 *   { stimulusId, horizonTicks, cycleTicks, faultTick, commands, lastCommandTick, resumeTick, longestSilenceTicks,
 *     airStopsAt, coastTicks, takeover: { component, tick } | null, lost: [id], down: [{ id, fromTick, toTick }],
 *     outages: [{ id, fromTick, toTick }],                  // the computers without power, a part of `down`
 *     cells: [{ tick, air: 'driven' | 'coasting' | 'stopped', commanded }],
 *     duty: [{ id, intervals: [{ fromTick, toTick }] }] }   // when each controller served (commanded the fans)
 * `lost` lists what lost power: each computer with an outage, then each part the Studio reports down with its host.
 */
import { asFound } from './dead-air-board-design.mjs';
import { COAST_TICKS, DRILLS, FAULT_TICK, HORIZON_TICKS, gapTicks, tickAt } from './dead-air-board-measure.mjs';

/** The design the board opens: the system as found after the jump. */
const design = () => asFound();

/** `design` with the stimulus `stimulusId` in it, run for the drills' horizon; `normal` causes nothing. */
function prepare(base, stimulusId) {
  const model = structuredClone(base);
  model.experiment = { ...model.experiment, horizonMs: HORIZON_TICKS };
  model.workloads[0].untilMs = HORIZON_TICKS;
  for (const host of model.hosts) delete host.outages;
  for (const instance of model.instances) delete instance.crashes;
  for (const link of model.networkLinks ?? []) delete link.outages;
  if (stimulusId !== 'normal') DRILLS[stimulusId](model);
  return model;
}

const airOf = age => (age <= 1 ? 'driven' : age <= COAST_TICKS ? 'coasting' : 'stopped');

/**
 * What the Studio's run of `model` measured. The fans' commands come every cycle except across the longest gap the
 * Studio reports between two of them; each reaches the fans in the tick the Studio completed it.
 */
function read(result, model, stimulusId) {
  const workload = model.workloads[0];
  const cycle = workload.intervalMs;
  const horizon = model.experiment.horizonMs;
  const observation = result.simulated.workloads[0].observations.find(item => item.id === 'commands');
  const gap = observation.longestGap;
  const offset = gap.fromMs - Math.floor(gap.fromMs / cycle) * cycle;
  // The gap in the strip's squares: no command between the tick of the last one before it and the tick of the first
  // one after it, which is drawn even when it completes a fraction of a tick off the cycle (gapTicks).
  const gapped = gap.ms > cycle;
  const [gapFrom, gapTo] = [tickAt(gap.fromMs), tickAt(gap.fromMs + gap.ms)];
  const commandTicks = gapped ? [gapTo] : [];
  for (let start = 0; start < workload.untilMs; start += cycle) {
    const tick = tickAt(start + offset);
    if (!gapped || tick <= gapFrom || tick > gapTo) commandTicks.push(tick);
  }
  let last = -1;
  const cells = Array.from({ length: horizon }, (_, tick) => {
    const commanded = commandTicks.includes(tick);
    if (commanded) last = tick;
    return { tick, air: airOf(tick - last), commanded };
  });
  const stopped = cells.find(cell => cell.air === 'stopped');
  const timeline = result.availabilityTimeline ?? { rows: [], marks: [] };
  const tickOf = ms => Math.round(ms * 100) / 100;
  const outages = (timeline.outages ?? []).map(item => ({ id: item.host, fromTick: tickOf(item.fromMs), toTick: tickOf(item.toMs) }));
  const partsDown = timeline.rows.flatMap(row => row.intervals.filter(interval => interval.state === 'host-down').slice(0, 1)
    .map(interval => ({ id: row.id, fromTick: tickOf(interval.fromMs), toTick: tickOf(interval.toMs) })));
  const down = [...outages, ...partsDown];
  const takeover = timeline.marks.find(mark => mark.kind === 'takeover');
  const faulted = stimulusId !== 'normal';
  const lastCommandTick = gap.ms > cycle ? tickAt(gap.fromMs) : null;
  return {
    stimulusId,
    horizonTicks: horizon,
    cycleTicks: cycle,
    faultTick: faulted ? FAULT_TICK : null,
    commands: observation.observed,
    lastCommandTick,
    resumeTick: gap.ms > cycle ? tickAt(gap.fromMs + gap.ms) : null,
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
 * A run of `model` under `drillId` in the page, without the Studio frame, read as the strip plays it: phase 3 runs the
 * student's own design under each drill of their criterion, and must not put a drill's outages into the design they
 * edit.
 */
async function runInPage(model, drillId) {
  const { analyzeArchitecture } = await import('../../architecture-studio/analysis.mjs');
  const prepared = prepare(model, drillId);
  return read(analyzeArchitecture({ ...prepared, styleClaims: [] }), prepared, drillId);
}

export const boardRuns = Object.freeze({ design, prepare, read, runInPage });
