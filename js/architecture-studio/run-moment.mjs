/**
 * A run shown at a moment, for a page that replays it (a game's stage): what each element of the design was doing at
 * time `timeMs` of the first run, read from the run's availability timeline. Pure.
 *
 * States: `host-down` (no power: its device is down), `failed` (stopped: crashed, not restarted yet), `starting`,
 * `standby` (a warm spare standing by), and `duty` (serving, for a component that has a warm spare or is one, so a
 * takeover shows). An element that is serving otherwise has no state.
 */
import { elaborateArchitecture } from './analysis.mjs';

/** The words drawn on an element in each state, so the state never rests on colour alone. */
export const momentWords = {
  'host-down': 'No power', failed: 'Stopped', starting: 'Starting', standby: 'Standing by', duty: 'On duty',
};

const at = (intervals, timeMs) => intervals.find(interval => interval.fromMs <= timeMs && timeMs < interval.toMs)
  ?? (timeMs >= (intervals.at(-1)?.toMs ?? Infinity) ? intervals.at(-1) : undefined);

/**
 * `{ hosts, components }`: maps from a host's id and from a component occurrence's id (replicas a tactic adds included)
 * to its state at `timeMs`. Empty maps for a result without an availability timeline.
 */
export function runMoment(model, result, timeMs) {
  const hosts = new Map();
  const components = new Map();
  const timeline = result?.availabilityTimeline;
  if (!timeline) return { hosts, components };
  const { model: running, assemblySourceMap } = elaborateArchitecture(model);
  const sources = assemblySourceMap?.instances ?? {};
  const rows = new Map(timeline.rows.map(row => [row.id, row.intervals]));
  // A warm spare and the component it backs up: both show when they are on duty.
  const pairs = new Set();
  for (const instance of running.instances) {
    if (!instance.standby) continue;
    pairs.add(instance.id);
    let original = instance.id;
    while (sources[original]?.generated) original = sources[original].generated.sourceId;
    pairs.add(original);
  }
  for (const outage of timeline.outages ?? []) {
    if (outage.fromMs <= timeMs && timeMs < outage.toMs) hosts.set(outage.host, 'host-down');
  }
  for (const instance of running.instances) {
    const state = rows.has(instance.id) ? at(rows.get(instance.id), timeMs)?.state : undefined;
    if (state === 'host-down') hosts.set(instance.host, 'host-down');
  }
  for (const instance of running.instances) {
    const state = rows.has(instance.id) ? at(rows.get(instance.id), timeMs)?.state : (hosts.get(instance.host) ?? 'serving');
    if (state === 'serving') {
      if (pairs.has(instance.id)) components.set(instance.id, 'duty');
    } else if (state) {
      components.set(instance.id, state);
    }
  }
  return { hosts, components };
}
