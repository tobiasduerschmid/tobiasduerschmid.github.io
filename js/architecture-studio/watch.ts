// Watchdogs in the document: the two monitoring connector kinds, the rules their attachments follow, and the detection
// bounds a design implies. How a watchdog runs belongs to the simulator, not here.
import type { ArchitectureModel, ComponentType, Watch, WatchMethod } from './contracts.ts';
import type { ConnectorLeg, ResolvedConnector, ResolvedConnectorAttachment } from './named-connectors.ts';
import type { ConnectorElement } from './connector-elements.ts';
import { messageTransit } from './network.ts';
import { milliseconds, ticks } from './simulation-time.ts';

const monitoringKinds: readonly string[] = ['ping-echo', 'heartbeat'] satisfies WatchMethod[];

/** Whether a connector kind is one of the two monitoring kinds, whose connector belongs to a watchdog. */
export function isMonitoringKind(kind: string): kind is WatchMethod {
  return monitoringKinds.includes(kind);
}

export const watchRules = Object.freeze({
  oneWatchdog: 'A monitoring connector has one watchdog.',
  watchPorts: 'Attach the watchdog\'s Watch ports to the watchdog roles.',
  pingAndEcho: 'Attach both the ping and the echo port of each watched component.',
  notItself: 'A watchdog cannot watch itself.',
  heartbeatRoutine: 'Attach a heartbeat output that has a Heartbeat routine.',
  fixedElements: 'A monitoring connector\'s elements are fixed.',
  watchdogTimeout: 'A monitoring connector takes its timeout from its watchdog.',
});

type Attachment = Pick<ResolvedConnectorAttachment, 'direction' | 'phase' | 'endpoint'> & { authoredEndpoint?: string };
type Monitoring = { kind: string; attachments: readonly Attachment[] };

const memberOf = (endpoint: string) => endpoint.split('.')[0];
const portOf = (endpoint: string) => endpoint.split('.')[1];
const authored = (binding: Attachment) => binding.authoredEndpoint ?? binding.endpoint;
/** Attachments keyed by expanded endpoint, so that occurrences inside assemblies and generated copies stay apart. */
const byExpandedEndpoint = <T extends Attachment>(attachments: readonly T[]) => attachments.map(binding => ({ ...binding, authoredEndpoint: binding.endpoint }));

/**
 * Which attachments belong to the watchdog. Ping/echo: the watchdog sends the request and receives the reply.
 * Heartbeat: the watchdog receives what the connector delivers.
 */
function onWatchdogSide(kind: string, binding: Pick<Attachment, 'direction' | 'phase'>): boolean {
  if (kind === 'heartbeat') return binding.direction === 'output';
  return (binding.phase === 'request') === (binding.direction === 'input');
}

/**
 * Whether an attachment, or a role, of a connector of this kind is on a watched component's side of a monitoring
 * connector. These are the attachments every copy of a replicated watched component gets as well.
 */
export function isWatchedAttachment(kind: string, binding: Pick<Attachment, 'direction' | 'phase'>): boolean {
  return isMonitoringKind(kind) && !onWatchdogSide(kind, binding);
}

/** The watchdog's attachments, and the watched components' attachments grouped by member in attachment order. */
export function monitoringSides<T extends Attachment>(connector: { kind: string; attachments: readonly T[] }) {
  const watchdog = connector.attachments.filter(binding => onWatchdogSide(connector.kind, binding));
  const watched = new Map<string, T[]>();
  for (const binding of connector.attachments) {
    if (onWatchdogSide(connector.kind, binding)) continue;
    const member = memberOf(authored(binding));
    watched.set(member, [...watched.get(member) ?? [], binding]);
  }
  return { watchdog, watched };
}

/** `monitoringSides` of a resolved connector by expanded endpoint, the instance ids the simulator runs. */
export function expandedMonitoringSides(connector: ResolvedConnector) {
  return monitoringSides({ kind: connector.kind, attachments: byExpandedEndpoint(connector.attachments) });
}

/** The member the watchdog side attaches, when exactly one does. */
function soleWatchdog(watchdog: readonly Attachment[]): string | undefined {
  const members = new Set(watchdog.map(binding => memberOf(authored(binding))));
  return members.size === 1 ? [...members][0] : undefined;
}

/** The Watch port each watchdog-side attachment must use. */
function watchPortFor(kind: string, binding: Attachment, watch: Watch): string | undefined {
  return kind === 'ping-echo' && binding.phase === 'request' ? watch.output : watch.input;
}

function watchPortsMatch(kind: string, watchdog: readonly Attachment[], watch: Watch | undefined): boolean {
  if (!watch || watch.method !== kind || watchdog.length !== (kind === 'ping-echo' ? 2 : 1)) return false;
  return watchdog.every(binding => portOf(authored(binding)) === watchPortFor(kind, binding, watch));
}

function watchedPortsMatch(kind: string, bindings: readonly Attachment[], type: ComponentType | undefined): boolean {
  if (kind === 'heartbeat') {
    return bindings.every(binding => type?.heartbeats?.some(routine => routine.output === portOf(authored(binding))) === true);
  }
  return bindings.length === 2 && bindings.some(binding => binding.phase === 'request') && bindings.some(binding => binding.phase === 'reply');
}

/**
 * The sentences a monitoring connector's attachments break, each once. `typeOf` gives a member's component type, or
 * undefined for an assembly. A connector without a watchdog is reported only for a run.
 */
export function monitoringIssues(connector: Monitoring, typeOf: (member: string) => ComponentType | undefined, forRun: boolean): string[] {
  const { kind } = connector;
  const { watchdog, watched } = monitoringSides(connector);
  const issues = new Set<string>();
  const owner = soleWatchdog(watchdog);
  if (watchdog.length ? owner === undefined : forRun) issues.add(watchRules.oneWatchdog);
  if (owner !== undefined && !watchPortsMatch(kind, watchdog, typeOf(owner)?.watch)) issues.add(watchRules.watchPorts);
  for (const [member, bindings] of watched) {
    if (member === owner) issues.add(watchRules.notItself);
    if (!watchedPortsMatch(kind, bindings, typeOf(member))) {
      issues.add(kind === 'heartbeat' ? watchRules.heartbeatRoutine : watchRules.pingAndEcho);
    }
  }
  return [...issues];
}

/** Every leg a monitoring connector can carry: a ping to each watched component and its echo back, or each heartbeat. */
export function monitoringLegs<T extends ResolvedConnectorAttachment>(connector: { kind: string; attachments: readonly T[] }) {
  const { watchdog, watched } = monitoringSides(connector);
  const legs: { from: T; to: T }[] = [];
  for (const bindings of watched.values()) {
    for (const binding of bindings) {
      const partner = watchdog.find(candidate => candidate.phase === binding.phase);
      if (!partner) continue;
      legs.push(binding.direction === 'output' ? { from: partner, to: binding } : { from: binding, to: partner });
    }
  }
  return legs satisfies ConnectorLeg[];
}

/** A Ping/echo connector's Reply waits for the timeout of the watchdog it is attached to. */
export function withWatchdogTimeout(connector: ResolvedConnector, typeOf: (instance: string) => ComponentType | undefined): ResolvedConnector {
  if (connector.kind !== 'ping-echo') return connector;
  const owner = soleWatchdog(monitoringSides({ kind: connector.kind, attachments: byExpandedEndpoint(connector.attachments) }).watchdog);
  const timeoutMs = owner === undefined ? undefined : typeOf(owner)?.watch?.timeoutMs;
  if (timeoutMs === undefined) return connector;
  const elements = connector.elements.map((element): ConnectorElement => element.element === 'reply' ? { ...element, timeoutMs } : element);
  return { ...connector, elements };
}

/**
 * The time from a crash on an up host to the watchdog's decision, without congestion, in whole nanoseconds. `travelMs` is one message's
 * travel from sender to receiver; `answerMs` is how long the watched component takes to answer a ping.
 */
export function detectionBounds(watch: Pick<Watch, 'method' | 'intervalMs' | 'timeoutMs'>, travelMs: number, answerMs = 0) {
  const [interval, timeout, travel, answer] = [watch.intervalMs, watch.timeoutMs, travelMs, answerMs].map(ticks);
  const bounds = watch.method === 'ping-echo' ? [Math.max(0, timeout - travel - answer), interval + timeout]
    : [timeout + travel - interval, timeout + travel];
  return { minMs: milliseconds(bounds[0]), maxMs: milliseconds(bounds[1]) };
}

export interface WatchExpectation {
  watchdog: string;
  component: string;
  method: WatchMethod;
  /** The connector's transfer delay plus the uncongested network time of one monitoring message. */
  travelMs: number;
  /** The longest outcome of the watched component's ping handler; 0 for heartbeat. */
  answerMs: number;
  minMs: number;
  maxMs: number;
}

/**
 * The detection bounds of every watchdog and watched component of an executable model. A pair whose hosts no route
 * joins has no bound and is left out; validation for a run reports it.
 */
export function monitoringExpectations(model: ArchitectureModel, connectors: readonly ResolvedConnector[]): WatchExpectation[] {
  const types = new Map(model.types.map(type => [type.id, type]));
  const instances = new Map(model.instances.map(instance => [instance.id, instance]));
  const typeOf = (member: string) => types.get(instances.get(member)?.type ?? '');
  return connectors.flatMap(connector => {
    if (!isMonitoringKind(connector.kind)) return [];
    const method = connector.kind;
    const { watchdog: sides, watched } = monitoringSides({ kind: method, attachments: byExpandedEndpoint(connector.attachments) });
    const watchdog = soleWatchdog(sides);
    const watch = watchdog === undefined ? undefined : typeOf(watchdog)?.watch;
    if (watchdog === undefined || !watch) return [];
    const delay = connector.elements.find(element => element.element === 'transfer')?.delayMs ?? 0;
    return [...watched].flatMap(([component, bindings]) => {
      const request = bindings.find(binding => binding.phase !== 'reply')!;
      const [from, to] = method === 'ping-echo' ? [watchdog, component] : [component, watchdog];
      const transit = messageTransit(model, instances.get(from)!.host, instances.get(to)!.host, request.event);
      if (!transit) return [];
      const travelMs = milliseconds(ticks(delay) + ticks(transit.ms));
      const answerMs = method === 'ping-echo' ? longestAnswer(typeOf(component), portOf(request.endpoint)) : 0;
      return [{ watchdog, component, method, travelMs, answerMs, ...detectionBounds(watch, travelMs, answerMs) }];
    });
  });
}

function longestAnswer(type: ComponentType | undefined, input: string): number {
  const durations = (type?.handlers ?? []).filter(handler => handler.input === input)
    .flatMap(handler => handler.outcomes.map(outcome => outcome.durationMs));
  return Math.max(0, ...durations);
}
