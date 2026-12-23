// What a watchdog does (design section 4): rounds of pings judged at their timeout, one heartbeat timer per watched
// component, the grace period after a restart, report only, and forgetting everything while the watchdog does not
// serve; and the Heartbeat routine of a watched component. The simulator runs it through `WatchdogEnvironment`, the way
// connector-runtime.ts runs a connector's elements, and the watch measurements of section 5 are kept here.
import type { AvailabilityTimeline, ComponentType, SimulatedWatch, SimulatedWatchdog, Watch, WatchMethod } from './contracts.ts';
import type { RestartOutcome } from './component-lifecycle.ts';
import { TIMELINE_MARK_BUDGET } from './component-lifecycle.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { milliseconds, ticks } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { Samples } from './statistics.ts';
import type { Sampling } from './statistics.ts';
import { expandedMonitoringSides, isMonitoringKind } from './watch.ts';
import type { WatchExpectation } from './watch.ts';

type Mark = AvailabilityTimeline['marks'][number];

/** What a watchdog's decision meets in a watched component. */
export type WatchedCondition =
  | { state: 'serving' }
  /** Failed on an up host since a crash at `since`: what a restart repairs. */
  | { state: 'crashed'; since: Ticks }
  /** Starting, or on a down host: a restart has no effect. */
  | { state: 'unavailable' }
  /** A warm spare off duty: it is not checked, and it is never suspected. */
  | { state: 'standing-by' };

/** A ping on its way. The simulator carries it with the work it causes in the watched component and returns it with the echo. */
export interface Ping {
  readonly sentAt: Ticks;
}

/** The simulator's services the watchdog protocol uses. */
export interface WatchdogEnvironment {
  now(): Ticks;
  /** Run `action` after `delay`: a round or a heartbeat is ordered with deliveries, a judgment or a timer's expiry with timeouts. */
  schedule(delay: Ticks, kind: 'round' | 'judgment', action: () => void): void;
  /** Whether an instant lies inside the observation window. */
  inWindow(time: Ticks): boolean;
  condition(instance: string): WatchedCondition;
  startupOf(instance: string): Ticks;
  restart(instance: string): RestartOutcome;
  /** `watchdog` suspects `instance`; called before any restart, so that a warm spare can take over. */
  suspected(instance: string, watchdog: string): void;
  /**
   * Carry one monitoring message from an output port to an input port: the connector's delay, then the network.
   * `onLink` hears the serialization time inside the window on each link direction it crosses. Returns its payload bytes.
   */
  carry(source: string, target: string, delayMs: number, arrive: () => void, onLink: (link: string, direction: string, busy: Ticks) => void): number;
  /** Offer a ping to a watched input as system work; a refusal reports nothing. */
  offerPing(address: string, ping: Ping): void;
}

/** One watched component of a watchdog, with the ports its messages use. */
interface WatchedLegs {
  component: string;
  /** Ping/echo: the watchdog's ping output, the component's ping input, its echo output and the watchdog's echo input. */
  ping?: { from: string; to: string; echo: string; back: string };
  /** Heartbeat: the component's heartbeat output and the watchdog's heartbeat input. */
  heartbeat?: { from: string; to: string };
}

/** A watchdog, its configuration and the monitoring connector's delays, from one monitoring connector. */
export interface WatchPlan {
  watchdog: string;
  watch: Watch;
  delayMs: number;
  replyDelayMs: number;
  watched: WatchedLegs[];
}

/** The plan of every monitoring connector of an executable model whose watchdog has a Watch element. */
export function watchPlans(connectors: readonly ResolvedConnector[], typeOf: (instance: string) => ComponentType | undefined): WatchPlan[] {
  return connectors.flatMap(connector => {
    if (!isMonitoringKind(connector.kind)) return [];
    const { watchdog: sides, watched } = expandedMonitoringSides(connector);
    const watchdog = sides[0]?.endpoint.split('.')[0];
    const watch = watchdog === undefined ? undefined : typeOf(watchdog)?.watch;
    if (!watch) return [];
    const port = (phase: 'request' | 'reply') => sides.find(binding => (binding.phase ?? 'request') === phase)!.endpoint;
    let [delayMs, replyDelayMs] = [0, 0];
    for (const element of connector.elements) {
      if (element.element === 'transfer') delayMs = element.delayMs;
      if (element.element === 'reply') replyDelayMs = element.replyDelayMs;
    }
    return [{
      watchdog, watch, delayMs, replyDelayMs,
      watched: [...watched].map(([component, bindings]): WatchedLegs => {
        if (connector.kind === 'heartbeat') return { component, heartbeat: { from: bindings[0].endpoint, to: port('request') } };
        const endpoint = (phase: 'request' | 'reply') => bindings.find(binding => binding.phase === phase)!.endpoint;
        return { component, ping: { from: port('request'), to: endpoint('request'), echo: endpoint('reply'), back: port('reply') } };
      }),
    }];
  });
}

/** What one watchdog measured about one watched component, over all runs. Checks and suspicions count when they begin in the window. */
class WatchMeasurements {
  checksSent = 0;
  checksAnswered = 0;
  checksMissed = 0;
  detected = 0;
  readonly detection = new Samples();
  wrongSuspicions = 0;
  wrongSuspicion: Ticks = 0;
  unnecessaryRestarts = 0;
  undetectedAtEnd = 0;

  constructor(readonly watchdog: string, readonly component: string, readonly method: WatchMethod,
    readonly expected: { minMs: number; maxMs: number }) {}

  summary(): SimulatedWatch {
    return {
      watchdog: this.watchdog, component: this.component, method: this.method,
      checksSent: this.checksSent, checksAnswered: this.checksAnswered, checksMissed: this.checksMissed,
      detected: this.detected, detection: this.detection.durations(),
      wrongSuspicions: this.wrongSuspicions, wrongSuspicionMs: milliseconds(this.wrongSuspicion),
      unnecessaryRestarts: this.unnecessaryRestarts, undetectedAtEnd: this.undetectedAtEnd, expected: { ...this.expected },
    };
  }
}

/** A watchdog's cost and its watches, over all runs: one rate sample per run, and per link direction the summed share. */
export class WatchdogMeasurements {
  readonly messages = new Samples();
  readonly bytes = new Samples();
  /** Per link direction: the link id and the sum over runs of the share of the window its serialization took. */
  readonly links = new Map<string, { id: string; shares: number }>();
  readonly watches = new Map<string, WatchMeasurements>();
  runs = 0;

  constructor(readonly id: string) {}

  watchOf(plan: WatchPlan, component: string, expected: { minMs: number; maxMs: number }): WatchMeasurements {
    const watch = this.watches.get(component) ?? new WatchMeasurements(plan.watchdog, component, plan.watch.method, expected);
    this.watches.set(component, watch);
    return watch;
  }

  summary(sampling: Sampling): SimulatedWatchdog {
    let busiestLink: SimulatedWatchdog['busiestLink'] = null;
    for (const { id, shares } of this.links.values()) {
      const share = shares / this.runs;
      if (!busiestLink || share > busiestLink.share) busiestLink = { id, share };
    }
    return {
      id: this.id, messagesPerSecond: this.messages.interval(sampling, { minimum: 0 }), bytesPerSecond: this.bytes.interval(sampling, { minimum: 0 }),
      busiestLink, watches: Array.from(this.watches.values(), watch => watch.summary()),
    };
  }
}

/**
 * The measurement objects of every watchdog of a model, with each watched component's expected detection range.
 * A watch with no expectation (no route joins the two hosts) cannot run, so validation has refused it already.
 */
export function watchdogMeasurements(plans: readonly WatchPlan[], expectations: readonly WatchExpectation[]): Map<string, WatchdogMeasurements> {
  const measurements = new Map<string, WatchdogMeasurements>();
  for (const plan of plans) {
    const watchdog = measurements.get(plan.watchdog) ?? new WatchdogMeasurements(plan.watchdog);
    measurements.set(plan.watchdog, watchdog);
    for (const { component } of plan.watched) {
      const expectation = expectations.find(entry => entry.watchdog === plan.watchdog && entry.component === component);
      watchdog.watchOf(plan, component, { minMs: expectation?.minMs ?? 0, maxMs: expectation?.maxMs ?? 0 });
    }
  }
  return measurements;
}

/** The first run's watchdog decisions, up to the timeline's budget; later ones are only counted. */
export class MarkLog {
  readonly marks: Mark[] = [];
  omitted = 0;

  add(mark: Mark): void {
    if (this.marks.length < TIMELINE_MARK_BUDGET) this.marks.push(mark);
    else this.omitted += 1;
  }
}

/** One serving period of a watchdog: what it knows is valid only while this period is current. */
type Period = object;

/** A suspicion: from a missed check or an expired timer until the component passes a check, is suspected anew, or the watchdog stops. */
type Suspicion = { since: Ticks; wrong: boolean; counted: boolean };

/** A ping sent in a round, judged once at its timeout. */
class SentPing implements Ping {
  /** The component emitted the echo. */
  answered = false;
  /** The echo reached the watchdog. */
  echoed = false;
  judged = false;

  constructor(readonly sentAt: Ticks, readonly watch: WatchRun, readonly period: Period, readonly counted: boolean) {}
}

/** One watched component as its watchdog sees it in one run. */
class WatchRun {
  suspicion: Suspicion | null = null;
  /** Ping/echo: no ping before this instant, the end of the grace period after a restart. */
  graceUntil: Ticks = 0;
  /** Heartbeat: when the timer runs out, and the token of the one alarm that may expire it. */
  deadline: Ticks = 0;
  alarm = 0;
  alarmAt: Ticks | null = null;
  /** The crash this watch already detected, so that a crash counts once however often it is suspected. */
  detectedCrash: Ticks | null = null;

  constructor(readonly watchdog: WatchdogRun, readonly legs: WatchedLegs, readonly measured: WatchMeasurements) {}
}

/** One watchdog in one run. */
class WatchdogRun {
  period: Period | null = null;
  messages = 0;
  bytes = 0;
  readonly busy = new Map<string, { id: string; busy: Ticks }>();
  readonly watches: WatchRun[];

  constructor(readonly plan: WatchPlan, readonly measured: WatchdogMeasurements) {
    this.watches = plan.watched.map(legs => new WatchRun(this, legs, measured.watches.get(legs.component)!));
  }
}

/** A watched component's Heartbeat routine toward one watchdog: sends while the component serves. */
type Routine = { watch: WatchRun; period: Period | null };

/** Every watchdog and Heartbeat routine of one run. */
export class WatchdogRuntime {
  private readonly watchdogs: WatchdogRun[];
  /** By instance id; one watchdog with several monitoring connectors has a run for each. */
  private readonly byWatchdog = new Map<string, WatchdogRun[]>();
  private readonly routines = new Map<string, Routine[]>();
  private readonly echoes = new Map<string, WatchRun>();

  constructor(plans: readonly WatchPlan[], measurements: ReadonlyMap<string, WatchdogMeasurements>,
    private readonly env: WatchdogEnvironment, private readonly marks: MarkLog | null) {
    this.watchdogs = plans.map(plan => new WatchdogRun(plan, measurements.get(plan.watchdog)!));
    for (const watchdog of this.watchdogs) {
      this.byWatchdog.set(watchdog.plan.watchdog, [...this.byWatchdog.get(watchdog.plan.watchdog) ?? [], watchdog]);
      for (const watch of watchdog.watches) {
        const { component, ping } = watch.legs;
        if (ping) this.echoes.set(ping.echo, watch);
        else this.routines.set(component, [...this.routines.get(component) ?? [], { watch, period: null }]);
      }
    }
  }

  /** The watched outputs that emit echoes, with their watchdog and component; the simulator hands each echo to `echoed`. */
  echoOutputs(): Map<string, { watchdog: string; component: string }> {
    return new Map(Array.from(this.echoes, ([output, watch]) => [output, { watchdog: watch.watchdog.plan.watchdog, component: watch.legs.component }]));
  }

  /** A component began serving: a watchdog starts trusting everything, and a Heartbeat routine sends at once. */
  began(instance: string): void {
    for (const watchdog of this.byWatchdog.get(instance) ?? []) this.watchdogBegan(watchdog);
    for (const routine of this.routines.get(instance) ?? []) {
      const period: Period = {};
      routine.period = period;
      this.env.schedule(0, 'round', () => this.beat(routine, period));
    }
  }

  /**
   * A warm spare took over: every watchdog that watches it waits its startup time and one timeout before a missed
   * check counts, as after a restart.
   */
  tookOver(instance: string): void {
    const now = this.env.now();
    const startup = this.env.startupOf(instance);
    for (const watchdog of this.watchdogs) {
      if (!watchdog.period) continue;
      for (const watch of watchdog.watches.filter(entry => entry.legs.component === instance)) {
        if (watch.legs.ping) watch.graceUntil = now + startup;
        else this.setTimer(watchdog, watch, now + startup + ticks(watchdog.plan.watch.timeoutMs));
      }
    }
  }

  /** A component stopped serving: a watchdog forgets what it knew, and a Heartbeat routine falls silent. */
  stopped(instance: string): void {
    for (const watchdog of this.byWatchdog.get(instance) ?? []) {
      watchdog.period = null;
      for (const watch of watchdog.watches) this.endSuspicion(watch, this.env.now());
    }
    for (const routine of this.routines.get(instance) ?? []) routine.period = null;
  }

  /**
   * A watched component emitted an echo for `ping`; it returns over the connector's reply delay. Returns whether this
   * was the first echo of a ping to this output, which is a ping answered.
   */
  echoed(output: string, ping: Ping | undefined): boolean {
    const watch = this.echoes.get(output);
    if (!watch || !(ping instanceof SentPing) || ping.watch !== watch || ping.answered) return false;
    ping.answered = true;
    const { watchdog } = watch;
    const { echo, back } = watch.legs.ping!;
    this.send(watchdog, echo, back, watchdog.plan.replyDelayMs, () => {
      // An echo for an earlier serving period, or after the judgment, is ignored.
      if (watchdog.period === ping.period && !ping.judged) ping.echoed = true;
    });
    return true;
  }

  /** Close the run at the horizon: open suspicions, crashes no watch detected, and the watchdogs' rates. */
  finish(horizon: Ticks, windowLength: Ticks): void {
    const seconds = milliseconds(windowLength) / 1000;
    for (const watchdog of this.watchdogs) {
      const { measured } = watchdog;
      for (const watch of watchdog.watches) {
        this.endSuspicion(watch, horizon);
        const condition = this.env.condition(watch.legs.component);
        if (condition.state === 'crashed' && condition.since !== watch.detectedCrash && this.env.inWindow(condition.since)) {
          watch.measured.undetectedAtEnd += 1;
        }
      }
      measured.runs += 1;
      measured.messages.add(watchdog.messages / seconds);
      measured.bytes.add(watchdog.bytes / seconds);
      for (const [direction, { id, busy }] of watchdog.busy) {
        const link = measured.links.get(direction) ?? { id, shares: 0 };
        link.shares += busy / windowLength;
        measured.links.set(direction, link);
      }
    }
  }

  private watchdogBegan(watchdog: WatchdogRun): void {
    const period: Period = {};
    watchdog.period = period;
    const { method, timeoutMs } = watchdog.plan.watch;
    for (const watch of watchdog.watches) {
      watch.graceUntil = 0;
      // An alarm of the earlier period can no longer fire, so the new period arms its own.
      watch.alarmAt = null;
      if (method === 'heartbeat') this.setTimer(watchdog, watch, this.env.now() + ticks(timeoutMs));
    }
    if (method === 'ping-echo') this.env.schedule(0, 'round', () => this.round(watchdog, period));
  }

  /** A monitoring message on the watchdog's connector, counted toward its cost when sent inside the window. */
  private send(watchdog: WatchdogRun, source: string, target: string, delayMs: number, arrive: () => void): void {
    const counted = this.env.inWindow(this.env.now());
    const bytes = this.env.carry(source, target, delayMs, arrive, (id, direction, busy) => {
      const link = watchdog.busy.get(direction) ?? { id, busy: 0 };
      link.busy += busy;
      watchdog.busy.set(direction, link);
    });
    if (!counted) return;
    watchdog.messages += 1;
    watchdog.bytes += bytes;
  }

  // ---- Ping/echo ----

  /** A round pings every watched component outside its grace period; the next round follows one interval later. */
  private round(watchdog: WatchdogRun, period: Period): void {
    if (watchdog.period !== period) return;
    const now = this.env.now();
    const { intervalMs, timeoutMs } = watchdog.plan.watch;
    for (const watch of watchdog.watches) {
      if (now < watch.graceUntil || this.env.condition(watch.legs.component).state === 'standing-by') continue;
      const counted = this.env.inWindow(now);
      const ping = new SentPing(now, watch, period, counted);
      if (counted) watch.measured.checksSent += 1;
      const { from, to } = watch.legs.ping!;
      this.send(watchdog, from, to, watchdog.plan.delayMs, () => this.env.offerPing(to, ping));
      this.env.schedule(ticks(timeoutMs), 'judgment', () => this.judge(watchdog, ping));
    }
    this.env.schedule(ticks(intervalMs), 'round', () => this.round(watchdog, period));
  }

  /** Each ping is judged once, at its timeout: an echo that arrived by now passes the check, else the check is missed. */
  private judge(watchdog: WatchdogRun, ping: SentPing): void {
    if (watchdog.period !== ping.period) return;
    ping.judged = true;
    const { watch } = ping;
    if (ping.echoed) {
      if (ping.counted) watch.measured.checksAnswered += 1;
      this.endSuspicion(watch, this.env.now());
      return;
    }
    if (ping.counted) watch.measured.checksMissed += 1;
    const restarted = this.suspect(watchdog, watch);
    if (restarted) watch.graceUntil = this.env.now() + this.env.startupOf(watch.legs.component);
  }

  // ---- Heartbeat ----

  /** The routine sends one heartbeat now and the next one interval later, while its component serves. */
  private beat(routine: Routine, period: Period): void {
    if (routine.period !== period) return;
    const { watch } = routine;
    const { watchdog } = watch;
    const sentAt = this.env.now();
    const counted = this.env.inWindow(sentAt);
    if (counted) watch.measured.checksSent += 1;
    const { from, to } = watch.legs.heartbeat!;
    this.send(watchdog, from, to, watchdog.plan.delayMs, () => this.heartbeatArrived(watchdog, watch, counted));
    this.env.schedule(ticks(watchdog.plan.watch.intervalMs), 'round', () => this.beat(routine, period));
  }

  /** A heartbeat taken in by a serving watchdog sets the component's timer to the timeout and trusts it. */
  private heartbeatArrived(watchdog: WatchdogRun, watch: WatchRun, counted: boolean): void {
    if (!watchdog.period) return;
    if (counted) watch.measured.checksAnswered += 1;
    this.endSuspicion(watch, this.env.now());
    this.setTimer(watchdog, watch, this.env.now() + ticks(watchdog.plan.watch.timeoutMs));
  }

  /** Move the timer. One alarm is pending at a time; it re-arms itself when the deadline moved past it. */
  private setTimer(watchdog: WatchdogRun, watch: WatchRun, deadline: Ticks): void {
    watch.deadline = deadline;
    if (watch.alarmAt !== null && watch.alarmAt <= deadline) return;
    this.arm(watchdog, watch, deadline);
  }

  private arm(watchdog: WatchdogRun, watch: WatchRun, at: Ticks): void {
    const token = ++watch.alarm;
    const period = watchdog.period;
    watch.alarmAt = at;
    this.env.schedule(at - this.env.now(), 'judgment', () => {
      if (watch.alarm !== token || watchdog.period !== period) return;
      watch.alarmAt = null;
      if (watch.deadline > this.env.now()) this.arm(watchdog, watch, watch.deadline);
      else this.expire(watchdog, watch);
    });
  }

  /** The timer ran out: a missed check. A restart allows the startup time before the timeout counts again. */
  private expire(watchdog: WatchdogRun, watch: WatchRun): void {
    // A spare standing by sends no heartbeat and is not expected to: its timer starts over.
    if (this.env.condition(watch.legs.component).state === 'standing-by') {
      this.setTimer(watchdog, watch, this.env.now() + ticks(watchdog.plan.watch.timeoutMs));
      return;
    }
    if (this.env.inWindow(this.env.now())) watch.measured.checksMissed += 1;
    const restarted = this.suspect(watchdog, watch);
    const startup = restarted ? this.env.startupOf(watch.legs.component) : 0;
    this.setTimer(watchdog, watch, this.env.now() + startup + ticks(watchdog.plan.watch.timeoutMs));
  }

  // ---- Suspicion ----

  /**
   * A missed check: a new suspicion, a detection when it meets a crash not yet detected, and a restart unless the
   * watchdog reports only. Returns whether the watchdog restarted (or tried to restart) the component.
   */
  private suspect(watchdog: WatchdogRun, watch: WatchRun): boolean {
    const now = this.env.now();
    const { component } = watch.legs;
    const condition = this.env.condition(component);
    const counted = this.env.inWindow(now);
    this.endSuspicion(watch, now);
    watch.suspicion = { since: now, wrong: condition.state === 'serving', counted };
    if (condition.state === 'serving' && counted) watch.measured.wrongSuspicions += 1;
    if (condition.state === 'crashed' && condition.since !== watch.detectedCrash) {
      watch.detectedCrash = condition.since;
      if (this.env.inWindow(condition.since)) {
        watch.measured.detected += 1;
        watch.measured.detection.add(milliseconds(now - condition.since));
      }
    }
    this.env.suspected(component, watchdog.plan.watchdog);
    const restart = watchdog.plan.watch.onFailure === 'restart';
    const outcome = restart ? this.env.restart(component) : 'ignored';
    if (outcome === 'unnecessary' && counted) watch.measured.unnecessaryRestarts += 1;
    const kinds = { restarted: 'restart', unnecessary: 'unnecessary-restart', ignored: 'suspect' } as const;
    this.marks?.add({ timeMs: milliseconds(now), watchdog: watchdog.plan.watchdog, component, kind: kinds[outcome] });
    return restart;
  }

  /** The suspicion ends at `time`: a wrong one adds its duration. */
  private endSuspicion(watch: WatchRun, time: Ticks): void {
    const { suspicion } = watch;
    if (!suspicion) return;
    watch.suspicion = null;
    if (suspicion.wrong && suspicion.counted) watch.measured.wrongSuspicion += time - suspicion.since;
  }
}
