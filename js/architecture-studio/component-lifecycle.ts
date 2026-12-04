import type { AvailabilityTimeline, InstanceAvailability } from './contracts.ts';
import { milliseconds } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { probabilityBounds, Samples } from './statistics.ts';
import type { Sampling } from './statistics.ts';

/** Serving admits and processes inputs; failed waits for a restart or a host repair; starting serves after its startup time. */
export type Phase = 'serving' | 'failed' | 'starting';
/** What a restart did: started a failed component, aborted a serving one, or nothing (already starting, or host down). */
export type RestartOutcome = 'restarted' | 'unnecessary' | 'ignored';

type TimelineRow = AvailabilityTimeline['rows'][number];
type TimelineInterval = TimelineRow['intervals'][number];
/** A phase as the timeline shows it: any phase on a down host is `host-down`. */
type ShownState = TimelineInterval['state'];
type DownState = Exclude<ShownState, 'serving'>;

/** Intervals the first run keeps per timeline row; later ones are only counted. */
export const TIMELINE_INTERVAL_BUDGET = 400;
/** Watchdog decisions the first run keeps for the timeline; later ones are only counted. */
export const TIMELINE_MARK_BUDGET = 400;

/** The observation window as the life cycle reads it. */
export interface LifecycleWindow {
  readonly start: Ticks;
  readonly end: Ticks;
  contains(time: Ticks): boolean;
  overlap(from: Ticks, to: Ticks): Ticks;
}

/** One component occurrence's uptime and outages, over all runs. An outage counts when it begins inside the window. */
export class AvailabilityMeasurements {
  readonly uptime = new Samples();
  readonly repair = new Samples();
  readonly parts: Record<DownState, Samples> = { 'failed': new Samples(), 'host-down': new Samples(), 'starting': new Samples() };
  failures = 0;
  openOutages = 0;
  unnecessaryRestarts = 0;
  lostServing: Ticks = 0;

  summary(sampling: Sampling): InstanceAvailability {
    return {
      uptime: this.uptime.interval(sampling, probabilityBounds), failures: this.failures, repair: this.repair.durations(),
      detect: this.parts.failed.durations(), hostWait: this.parts['host-down'].durations(), startup: this.parts.starting.durations(),
      openOutages: this.openOutages, unnecessaryRestarts: this.unnecessaryRestarts, lostServingMs: milliseconds(this.lostServing),
    };
  }
}

/**
 * A replicated component and its copies in one run: the time in the window in which at least one member served, added
 * as one sample per run. Every member serves at time 0; each member's life cycle reports its changes.
 */
export class PoolServing {
  private servingMembers: number;
  private since: Ticks = 0;
  private servingInWindow: Ticks = 0;

  constructor(members: number, private readonly window: LifecycleWindow, private readonly anyServing: Samples) {
    this.servingMembers = members;
  }

  memberChanged(time: Ticks, serving: boolean): void {
    if (serving) {
      if (this.servingMembers === 0) this.since = time;
      this.servingMembers += 1;
      return;
    }
    this.servingMembers -= 1;
    if (this.servingMembers === 0) this.servingInWindow += this.window.overlap(this.since, time);
  }

  /** Close the run at the horizon; call after no member changes any more. */
  finish(horizon: Ticks): void {
    if (this.servingMembers > 0) this.servingInWindow += this.window.overlap(this.since, horizon);
    const { start, end } = this.window;
    this.anyServing.add(this.servingInWindow / (end - start));
  }
}

/** A failure that took the component down, until it serves again, with the time it spent in each down state. */
type Outage = { since: Ticks; counted: boolean; parts: Record<DownState, Ticks> };
/** Serving time lost to an unnecessary restart, until the component serves again or its host fails. */
type LostServing = { since: Ticks; counted: boolean };

/**
 * One component occurrence's phases in one run, and the bookkeeping they drive: outages and their parts, serving time
 * in the window, and the first run's timeline row. The simulator owns the side effects (aborting jobs, scheduling the
 * crash and the end of startup); this class owns what each phase change means for the measurements.
 */
export class ComponentLifecycle {
  phase: Phase = 'serving';
  /** Changes with every phase change, so an event scheduled for an earlier phase can tell that it is stale. */
  epoch = 0;
  private hostUp = true;
  private shown: ShownState = 'serving';
  private shownSince: Ticks = 0;
  private servingInWindow: Ticks = 0;
  private outage: Outage | null = null;
  private lostServing: LostServing | null = null;
  private readonly intervals: TimelineInterval[] | null;
  private lastState: ShownState | null = null;
  private omitted = 0;

  private readonly pool: PoolServing | undefined;

  /** `pool`: the pool of copies this component belongs to, when a tactic replicated it. */
  constructor(private readonly measured: AvailabilityMeasurements, private readonly window: LifecycleWindow,
    { timeline, pool }: { timeline: boolean; pool?: PoolServing }) {
    this.intervals = timeline ? [] : null;
    this.pool = pool;
  }

  get serving(): boolean {
    return this.phase === 'serving';
  }

  /** When the component crashed, while it is failed on an up host; otherwise null. */
  get crashedAt(): Ticks | null {
    return this.phase === 'failed' && this.hostUp && this.outage ? this.outage.since : null;
  }

  /** A serving component crashes. */
  crash(time: Ticks): void {
    this.leaveShown(time);
    this.beginOutage(time);
    this.enter('failed', time);
  }

  hostFailed(time: Ticks): void {
    this.leaveShown(time);
    // A component already down stays in its outage; one serving, or starting after an unnecessary restart, begins one.
    if (this.lostServing) this.endLostServing(time);
    if (!this.outage) this.beginOutage(time);
    this.hostUp = false;
    this.enter('failed', time);
  }

  /** Every component of a repaired host starts; with startup time 0 it serves at once. */
  hostRepaired(time: Ticks, startup: Ticks): void {
    this.leaveShown(time);
    this.hostUp = true;
    this.enter(startup === 0 ? 'serving' : 'starting', time);
  }

  /** A restart starts a failed component, and aborts and starts a serving one. With startup time 0 it serves at once. */
  restart(time: Ticks, startup: Ticks): RestartOutcome {
    if (!this.hostUp || this.phase === 'starting') return 'ignored';
    const outcome = this.serving ? 'unnecessary' : 'restarted';
    this.leaveShown(time);
    if (outcome === 'unnecessary') {
      const counted = this.window.contains(time);
      if (counted) this.measured.unnecessaryRestarts += 1;
      this.lostServing = { since: time, counted };
    }
    this.enter(startup === 0 ? 'serving' : 'starting', time);
    return outcome;
  }

  /** A starting component has finished its startup. */
  started(time: Ticks): void {
    this.leaveShown(time);
    this.enter('serving', time);
  }

  /** Close the run at the horizon: the uptime sample, open outages, and the last timeline interval. */
  finish(horizon: Ticks): void {
    this.leaveShown(horizon);
    const { start, end } = this.window;
    this.measured.uptime.add(this.servingInWindow / (end - start));
    if (this.outage?.counted) this.measured.openOutages += 1;
    if (this.lostServing) this.endLostServing(horizon);
  }

  /** The first run's intervals, contiguous from 0 to the horizon once `finish` ran; null in later runs. */
  timeline(): { intervals: TimelineInterval[]; omitted: number } | null {
    return this.intervals && { intervals: this.intervals, omitted: this.omitted };
  }

  /** Account for the time spent in the state shown since the last change. */
  private leaveShown(time: Ticks): void {
    const { shown, shownSince } = this;
    if (shown === 'serving') this.servingInWindow += this.window.overlap(shownSince, time);
    else if (this.outage) this.outage.parts[shown] += time - shownSince;
    this.appendInterval(shown, shownSince, time);
    this.shownSince = time;
  }

  private enter(phase: Phase, time: Ticks): void {
    const wasServing = this.shown === 'serving';
    this.phase = phase;
    this.epoch += 1;
    this.shown = this.hostUp ? phase : 'host-down';
    if (wasServing !== (this.shown === 'serving')) this.pool?.memberChanged(time, !wasServing);
    if (phase !== 'serving') return;
    if (this.outage) this.endOutage(time);
    if (this.lostServing) this.endLostServing(time);
  }

  private beginOutage(time: Ticks): void {
    const counted = this.window.contains(time);
    if (counted) this.measured.failures += 1;
    this.outage = { since: time, counted, parts: { 'failed': 0, 'host-down': 0, 'starting': 0 } };
  }

  private endOutage(time: Ticks): void {
    const { since, counted, parts } = this.outage!;
    this.outage = null;
    if (!counted) return;
    this.measured.repair.add(milliseconds(time - since));
    for (const state of Object.keys(parts) as DownState[]) this.measured.parts[state].add(milliseconds(parts[state]));
  }

  private endLostServing(time: Ticks): void {
    const { since, counted } = this.lostServing!;
    this.lostServing = null;
    if (counted) this.measured.lostServing += time - since;
  }

  /** Keep the first intervals of the run within the budget, merging an interval into an equal predecessor. */
  private appendInterval(state: ShownState, from: Ticks, to: Ticks): void {
    if (!this.intervals || from === to) return;
    if (state === this.lastState) {
      if (this.omitted === 0) this.intervals.at(-1)!.toMs = milliseconds(to);
      return;
    }
    this.lastState = state;
    if (this.intervals.length < TIMELINE_INTERVAL_BUDGET) this.intervals.push({ state, fromMs: milliseconds(from), toMs: milliseconds(to) });
    else this.omitted += 1;
  }
}

/** The first run's timeline from its rows, each closed at the horizon, and the watchdogs' decisions within their budget. */
export function availabilityTimeline(horizonMs: number,
  rows: (Pick<TimelineRow, 'id' | 'role'> & { intervals: TimelineInterval[]; omitted: number })[],
  decisions: { marks: AvailabilityTimeline['marks']; omitted: number } = { marks: [], omitted: 0 }): AvailabilityTimeline {
  return {
    horizonMs, rows: rows.map(({ id, role, intervals }) => ({ id, role, intervals })), marks: decisions.marks,
    omitted: rows.reduce((sum, row) => sum + row.omitted, decisions.omitted),
  };
}
