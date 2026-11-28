import type { ArchitectureModel, MeanEstimate, ModelIssue } from './contracts.ts';
import { probabilityBounds, ReplicationRatio, Samples } from './statistics.ts';

export interface NetworkLink {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
  bandwidthMbps: number;
  bidirectional?: boolean;
}

export interface NetworkDirectionResult {
  id: string;
  from: string;
  to: string;
  propagationMs: number;
  bandwidthMbps: number;
  deliveredFrames: number;
  deliveredBytes: number;
  latencyMs: MeanEstimate;
  throughputMbps: MeanEstimate;
  utilization: MeanEstimate;
}

export interface SimulatedNetwork {
  observationStartMs: number;
  observationEndMs: number;
  links: NetworkDirectionResult[];
}

type NetworkWindow = { start: number; end: number };
type Direction = Omit<NetworkLink, 'bidirectional'>;
type Schedule = (time: number, callback: () => void) => void;
interface Transit {
  fromHost: string;
  toHost: string;
  /** Null denotes protocol control with no application payload. */
  event: string | null;
  timeMs: number;
}
interface Hop {
  id: string;
  from: string;
  to: string;
  enqueuedMs: number;
  startsMs: number;
  arrivesMs: number;
  bytes: number;
}
interface DirectionSample {
  deliveredFrames: number;
  deliveredBytes: number;
  totalLatencyMs: number;
  busyMs: number;
}
export type NetworkSamples = ReadonlyMap<Direction, Readonly<DirectionSample>>;

const pairKey = (from: string, to: string) => `${from}>${to}`;
const defaultBytes = 1024;
const idPattern = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const amount = (value: unknown, minimum: number, maximum: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
const duration = (bytes: number, bandwidthMbps: number) => bytes * 8 / (1000 * bandwidthMbps);

/** Check authored link and payload declarations. An omitted link table has zero links. */
export function networkIssues({ hosts, networkLinks, eventSizes }: ArchitectureModel): ModelIssue[] {
  const faults: ModelIssue[] = [];
  const report = (path: string, message: string) => faults.push({ path, message });
  if (eventSizes !== undefined) {
    if (!eventSizes || typeof eventSizes !== 'object' || Array.isArray(eventSizes)) {
      report('eventSizes', 'Enter event names and their payload sizes in bytes.');
    } else {
      for (const [event, bytes] of Object.entries(eventSizes)) {
        if (!idPattern.test(event) || !Number.isInteger(bytes) || !amount(bytes, 0, 1e9)) {
          report(`eventSizes.${event}`, 'Use an event type and a whole size from zero to one billion bytes.');
        }
      }
    }
  }
  if (networkLinks === undefined) return faults;
  if (!Array.isArray(networkLinks) || networkLinks.length > 192) {
    report('networkLinks', 'Enter up to 192 physical links.');
    return faults;
  }

  const hostIds = new Set(hosts.map(host => host.id));
  const ids = new Set<string>();
  const connected = new Set<string>();
  function addDirection(from: string, to: string, path: string) {
    const key = pairKey(from, to);
    if (connected.has(key)) report(path, `A link already supplies the direction ${from} to ${to}.`);
    connected.add(key);
  }

  for (const [index, link] of networkLinks.entries()) {
    const path = `networkLinks[${index}]`;
    if (!link || typeof link !== 'object' || Array.isArray(link)) {
      report(path, 'Enter a physical link.');
      continue;
    }
    if (typeof link.id !== 'string' || !idPattern.test(link.id) || ids.has(link.id)) {
      report(`${path}.id`, 'Enter a unique link identifier.');
    }
    ids.add(link.id);
    if (!amount(link.latencyMs, 0, 1e12)) report(`${path}.latencyMs`, 'Use a propagation delay from zero to one trillion milliseconds.');
    if (!amount(link.bandwidthMbps, 0.001, 1e9)) report(`${path}.bandwidthMbps`, 'Use a bandwidth from 0.001 to one billion megabits per second.');
    if (link.bidirectional !== undefined && typeof link.bidirectional !== 'boolean') {
      report(`${path}.bidirectional`, 'Choose one-way or bidirectional delivery.');
    }
    if (!hostIds.has(link.from)) report(`${path}.from`, 'Choose a source device.');
    if (!hostIds.has(link.to) || link.to === link.from) report(`${path}.to`, 'Choose a different destination device.');
    if (hostIds.has(link.from) && hostIds.has(link.to) && link.from !== link.to) {
      addDirection(link.from, link.to, path);
      if (link.bidirectional) addDirection(link.to, link.from, path);
    }
  }
  return faults;
}

/** Resolve a fixed shortest unloaded route for each payload size. Links are immutable during a run. */
export class PhysicalNetwork {
  readonly directions: readonly Direction[];
  #outgoing = new Map<string, Direction[]>();
  #paths = new Map<string, readonly Direction[] | null>();

  constructor(links: readonly NetworkLink[] = [], private readonly sizes: Record<string, number> = {}) {
    this.directions = links.flatMap(({ bidirectional, ...link }) => bidirectional
      ? [link, { ...link, from: link.to, to: link.from }] : [link]);
    for (const direction of this.directions) {
      const edges = this.#outgoing.get(direction.from) ?? [];
      edges.push(direction);
      this.#outgoing.set(direction.from, edges);
    }
    for (const edges of this.#outgoing.values()) edges.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  }

  bytes(event: string | null): number {
    if (event === null) return 0;
    return Object.hasOwn(this.sizes, event) ? this.sizes[event] : defaultBytes;
  }

  route(from: string, to: string, event: string | null): readonly Direction[] | null {
    if (from === to) return [];
    const bytes = this.bytes(event);
    const key = `${from}>${to}:${bytes}`;
    if (!this.#paths.has(key)) this.#paths.set(key, this.#shortest(from, to, bytes));
    return this.#paths.get(key)!;
  }

  #shortest(from: string, to: string, bytes: number): Direction[] | null {
    const pending = new Map([[from, 0]]);
    const settled = new Set<string>();
    const previous = new Map<string, Direction>();
    while (pending.size) {
      const [node, cost] = [...pending].reduce((best, next) => next[1] < best[1] ? next : best);
      if (node === to) {
        const path: Direction[] = [];
        for (let hop = previous.get(to); hop; hop = previous.get(hop.from)) path.push(hop);
        return path.reverse();
      }
      pending.delete(node);
      settled.add(node);
      for (const direction of this.#outgoing.get(node) ?? []) {
        if (settled.has(direction.to)) continue;
        const next = cost + direction.latencyMs + duration(bytes, direction.bandwidthMbps);
        if (next >= (pending.get(direction.to) ?? Infinity)) continue;
        pending.set(direction.to, next);
        previous.set(direction.to, direction);
      }
    }
    return null;
  }
}

/** Allocate independent FIFO serialization lanes per replication and accumulate observation-window measurements. */
export class NetworkTransport {
  #lanes = new Map<Direction, {
    nextFree: number; waiting: ((start: number) => number)[]; head: number; wakeScheduled: boolean; sample: DirectionSample;
  }>();

  constructor(private readonly network: PhysicalNetwork, private readonly window: NetworkWindow,
    private readonly schedule: Schedule, private readonly isHostUp: (id: string) => boolean) {
    for (const direction of network.directions) {
      this.#lanes.set(direction, { nextFree: 0, waiting: [], head: 0, wakeScheduled: false,
        sample: { deliveredFrames: 0, deliveredBytes: 0, totalLatencyMs: 0, busyMs: 0 } });
    }
  }

  /** Frames wait in the link FIFO while their sending device is down; an in-flight frame finishes its hop. */
  #startWaiting(direction: Direction, now: number): void {
    const lane = this.#lanes.get(direction)!;
    if (lane.wakeScheduled || !this.isHostUp(direction.from)) return;
    while (lane.head < lane.waiting.length) {
      if (lane.nextFree > now) {
        const freeAt = lane.nextFree;
        lane.wakeScheduled = true;
        this.schedule(freeAt, () => {
          lane.wakeScheduled = false;
          this.#startWaiting(direction, freeAt);
        });
        return;
      }
      lane.nextFree = lane.waiting[lane.head++](now);
      if (lane.head >= 256 && lane.head * 2 >= lane.waiting.length) {
        lane.waiting = lane.waiting.slice(lane.head);
        lane.head = 0;
      }
    }
    lane.waiting.length = 0;
    lane.head = 0;
  }

  deviceRepaired(host: string, now: number): void {
    for (const direction of this.network.directions) {
      if (direction.from === host) this.#startWaiting(direction, now);
    }
  }

  send({ fromHost, toHost, event, timeMs }: Transit, deliver: () => void, observe?: (hop: Hop) => void): boolean {
    const path = this.network.route(fromHost, toHost, event);
    if (!path) return false;
    const bytes = this.network.bytes(event);
    const { start: windowStart, end: windowEnd } = this.window;
    const advance = (index: number, arrival: number): void => {
      const direction = path[index];
      if (!direction) return deliver();
      const lane = this.#lanes.get(direction)!;
      lane.waiting.push(begins => {
        const finishes = begins + duration(bytes, direction.bandwidthMbps);
        const reaches = finishes + direction.latencyMs;
        lane.sample.busyMs += Math.max(0, Math.min(finishes, windowEnd) - Math.max(begins, windowStart));
        const { id, from, to } = direction;
        observe?.({ id, from, to, enqueuedMs: arrival, startsMs: begins, arrivesMs: reaches, bytes });
        this.schedule(reaches, () => {
          if (reaches >= windowStart && reaches < windowEnd) {
            lane.sample.deliveredFrames += 1;
            lane.sample.deliveredBytes += bytes;
            lane.sample.totalLatencyMs += reaches - arrival;
          }
          advance(index + 1, reaches);
        });
        return finishes;
      });
      this.#startWaiting(direction, arrival);
    };
    advance(0, timeMs);
    return true;
  }

  samples(): NetworkSamples {
    return new Map([...this.#lanes].map(([direction, lane]) => [direction, lane.sample]));
  }
}

/** Estimate per-direction rates across runs and average hop latency across delivered frames. */
export function summarizeNetwork(network: PhysicalNetwork, window: NetworkWindow, runs: readonly NetworkSamples[]): SimulatedNetwork {
  const width = window.end - window.start;
  return {
    observationStartMs: window.start, observationEndMs: window.end,
    links: network.directions.map(direction => {
      const rate = new Samples();
      const busy = new Samples();
      const latency = new ReplicationRatio();
      let deliveredFrames = 0;
      let deliveredBytes = 0;
      for (const run of runs) {
        const sample = run.get(direction)!;
        rate.add(sample.deliveredBytes * 8 / (width * 1000));
        busy.add(sample.busyMs / width);
        latency.add(sample.totalLatencyMs, sample.deliveredFrames);
        deliveredFrames += sample.deliveredFrames;
        deliveredBytes += sample.deliveredBytes;
      }
      const { id, from, to, latencyMs, bandwidthMbps } = direction;
      return { id, from, to, propagationMs: latencyMs, bandwidthMbps, deliveredFrames, deliveredBytes,
        throughputMbps: rate.interval({ minimum: 0 }), utilization: busy.interval(probabilityBounds), latencyMs: latency.interval({ minimum: 0 }) };
    }),
  };
}
