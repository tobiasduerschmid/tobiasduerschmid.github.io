import type { ArchitectureModel, MeanEstimate, ModelIssue } from './contracts.ts';
import { probabilityBounds, ReplicationRatio, Samples } from './statistics.ts';
import type { Sampling } from './statistics.ts';
import { milliseconds, ticks } from './simulation-time.ts';
import { defaultProfile, defaultSizeClass, implicitSiteId, serializationMs } from './network-profiles.mjs';
import type { Ticks } from './simulation-time.ts';
import { EventTypeOrder, resolvedEventSizes } from './event-types.ts';

/** A link's outage at a set time: down from `atMs` for `forMs`, the same in every run. */
export interface LinkOutage {
  atMs: number;
  forMs: number;
}

export interface NetworkLink {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
  bandwidthMbps: number;
  bidirectional?: boolean;
  outages?: LinkOutage[];
}

/** A site groups devices; traffic leaving one of its devices takes that device's outgoing lane. */
export interface Site {
  id: string;
  latencyMs: number;
  bandwidthMbps: number;
}

/** A connection between two sites, usable in both directions with an independent lane per direction. */
export interface SiteLink {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
  bandwidthMbps: number;
  outages?: LinkOutage[];
}

/**
 * A link's outages at a set time: each starts at or after 0 and lasts a while; two may touch but not overlap.
 * Returns nothing; reports each problem.
 */
function linkOutageIssues(outages: unknown, path: string, report: (path: string, message: string) => void): void {
  if (outages === undefined) return;
  if (!Array.isArray(outages) || outages.length > 16) {
    report(path, 'Enter up to 16 outages at a set time.');
    return;
  }
  const valid: { atMs: number; forMs: number; index: number }[] = [];
  for (const [index, outage] of outages.entries()) {
    const at = outage?.atMs;
    const length = outage?.forMs;
    if (!amount(at, 0, 1e12)) report(`${path}[${index}].atMs`, 'Enter a start of 0 ms or more.');
    if (!amount(length, Number.MIN_VALUE, 1e12)) report(`${path}[${index}].forMs`, 'Enter a duration above 0 ms.');
    if (amount(at, 0, 1e12) && amount(length, Number.MIN_VALUE, 1e12)) valid.push({ atMs: at, forMs: length, index });
  }
  valid.sort((first, second) => first.atMs - second.atMs);
  for (let position = 1; position < valid.length; position += 1) {
    const before = valid[position - 1];
    if (valid[position].atMs < before.atMs + before.forMs) report(`${path}[${valid[position].index}]`, 'Outages of one link must not overlap.');
  }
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

/** Transport times are simulation ticks; summaries convert them to milliseconds. */
type NetworkWindow = { start: Ticks; end: Ticks };
/**
 * One FIFO lane. Frames wait while `device` (the sending host) is down. An explicit link also names its `receiver`
 * host; a site lane ends at a site, and a lane between sites has no device at all.
 */
type Direction = Omit<NetworkLink, 'bidirectional' | 'outages'> & { device?: string; receiver?: string; link?: string };
export type NetworkHop = Readonly<Direction>;

/** The hosts that must be up for a frame to cross this hop. */
export const hopHosts = (hop: NetworkHop): string[] => [hop.device, hop.receiver].filter((host): host is string => host !== undefined);
type Schedule = (time: Ticks, callback: () => void) => void;
interface Transit {
  fromHost: string;
  toHost: string;
  /** Null denotes protocol control with no application payload. */
  event: string | null;
  time: Ticks;
}
interface Hop {
  id: string;
  from: string;
  to: string;
  enqueued: Ticks;
  starts: Ticks;
  /** When serialization ends and the lane is free again. */
  finishes: Ticks;
  arrives: Ticks;
  bytes: number;
}
interface DirectionSample {
  /** Frames that entered this lane at any time, so unused site lanes can be left out of the results. */
  enqueuedFrames: number;
  deliveredFrames: number;
  deliveredBytes: number;
  totalLatency: Ticks;
  busy: Ticks;
}
export type NetworkSamples = ReadonlyMap<Direction, Readonly<DirectionSample>>;

const pairKey = (from: string, to: string) => `${from}>${to}`;
const defaultBytes = defaultSizeClass.bytes;
const idPattern = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const amount = (value: unknown, minimum: number, maximum: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
const duration = serializationMs;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Explicit host-to-host links apply when the document has a networkLinks key, even an empty one. */
export const usesSites = (model: Pick<ArchitectureModel, 'networkLinks'>) => model.networkLinks === undefined;

/** The declared sites plus the implicit site Local, which has the LAN profile unless the document declares it. */
export function siteTable(model: Pick<ArchitectureModel, 'sites'>): Map<string, Site> {
  const table = new Map<string, Site>([[implicitSiteId, { id: implicitSiteId, latencyMs: defaultProfile.latencyMs, bandwidthMbps: defaultProfile.bandwidthMbps }]]);
  for (const site of Array.isArray(model.sites) ? model.sites : []) if (isRecord(site)) table.set(site.id, site);
  return table;
}

export const siteOf = (host: { site?: string }) => host.site ?? implicitSiteId;

function siteIssues({ hosts, sites, siteLinks }: ArchitectureModel, report: (path: string, message: string) => void): void {
  const declared = new Set<string>();
  if (sites !== undefined) {
    if (!Array.isArray(sites) || sites.length > 64) report('sites', 'Enter up to 64 sites.');
    else for (const [index, site] of sites.entries()) {
      const path = `sites[${index}]`;
      if (!isRecord(site)) {
        report(path, 'Enter a site.');
        continue;
      }
      if (typeof site.id !== 'string' || !idPattern.test(site.id) || declared.has(site.id)) report(`${path}.id`, 'Enter a unique site identifier.');
      declared.add(site.id);
      if (!amount(site.latencyMs, 0, 1e12)) report(`${path}.latencyMs`, 'Use a delay from zero to one trillion milliseconds.');
      if (!amount(site.bandwidthMbps, 0.001, 1e9)) report(`${path}.bandwidthMbps`, 'Use a bandwidth from 0.001 to one billion megabits per second.');
    }
  }
  const known = (id: unknown) => id === implicitSiteId || (typeof id === 'string' && declared.has(id));
  for (const [index, host] of hosts.entries()) {
    if (host.site !== undefined && !known(host.site)) report(`hosts[${index}].site`, 'Choose a declared site.');
  }
  if (siteLinks === undefined) return;
  if (!Array.isArray(siteLinks) || siteLinks.length > 192) {
    report('siteLinks', 'Enter up to 192 site links.');
    return;
  }
  const ids = new Set<string>();
  const joined = new Set<string>();
  for (const [index, link] of siteLinks.entries()) {
    const path = `siteLinks[${index}]`;
    if (!isRecord(link)) {
      report(path, 'Enter a site link.');
      continue;
    }
    if (typeof link.id !== 'string' || !idPattern.test(link.id) || ids.has(link.id)) report(`${path}.id`, 'Enter a unique site link identifier.');
    ids.add(link.id);
    if (!amount(link.latencyMs, 0, 1e12)) report(`${path}.latencyMs`, 'Use a delay from zero to one trillion milliseconds.');
    if (!amount(link.bandwidthMbps, 0.001, 1e9)) report(`${path}.bandwidthMbps`, 'Use a bandwidth from 0.001 to one billion megabits per second.');
    linkOutageIssues(link.outages, `${path}.outages`, report);
    if (!known(link.from)) report(`${path}.from`, 'Choose a site.');
    if (!known(link.to) || link.to === link.from) report(`${path}.to`, 'Choose a different site.');
    else if (known(link.from)) {
      const pair = [link.from, link.to].sort().join('>');
      if (joined.has(pair)) report(path, `A site link already joins ${link.from} and ${link.to}.`);
      joined.add(pair);
    }
  }
}

/** Check authored link and payload declarations. An omitted link table has zero links. */
export function networkIssues(model: ArchitectureModel): ModelIssue[] {
  const { hosts, networkLinks, eventSizes } = model;
  const faults: ModelIssue[] = [];
  const report = (path: string, message: string) => faults.push({ path, message });
  siteIssues(model, report);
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
    linkOutageIssues(link.outages, `${path}.outages`, report);
    if (!hostIds.has(link.from)) report(`${path}.from`, 'Choose a source device.');
    if (!hostIds.has(link.to) || link.to === link.from) report(`${path}.to`, 'Choose a different destination device.');
    if (hostIds.has(link.from) && hostIds.has(link.to) && link.from !== link.to) {
      addDirection(link.from, link.to, path);
      if (link.bidirectional) addDirection(link.to, link.from, path);
    }
  }
  return faults;
}

/**
 * Resolve a fixed shortest unloaded route for each payload size. Links are immutable during a run.
 * With explicit links a route is a chain of host-to-host directions. With sites it is the sender's outgoing lane, then the
 * chain of site-link directions with the fewest milliseconds for that payload.
 */
export class PhysicalNetwork {
  readonly directions: readonly Direction[];
  #outgoing = new Map<string, Direction[]>();
  #paths = new Map<string, readonly Direction[] | null>();
  #sites?: { of: ReadonlyMap<string, string>; egress: ReadonlyMap<string, Direction> };

  /** A network whose payload sizes are resolved through the event type order: a subtype without a size takes its parents'. */
  static forModel(model: ArchitectureModel): PhysicalNetwork {
    const { sizes } = resolvedEventSizes(model, EventTypeOrder.of(model));
    return usesSites(model) ? PhysicalNetwork.#siteNetwork(model, sizes) : new PhysicalNetwork(model.networkLinks, sizes);
  }

  static #siteNetwork(model: ArchitectureModel, sizes: Record<string, number>): PhysicalNetwork {
    const table = siteTable(model);
    const of = new Map(model.hosts.map(host => [host.id, siteOf(host)]));
    const egress = new Map(model.hosts.map(host => {
      const site = table.get(siteOf(host))!;
      return [host.id, { id: `egress:${host.id}`, from: host.id, to: site.id, latencyMs: site.latencyMs,
        bandwidthMbps: site.bandwidthMbps, device: host.id }];
    }));
    const connections = (model.siteLinks ?? []).flatMap(({ id, from, to, latencyMs, bandwidthMbps }) => [
      { id: `${id}:${from}>${to}`, from, to, latencyMs, bandwidthMbps, link: id },
      { id: `${id}:${to}>${from}`, from: to, to: from, latencyMs, bandwidthMbps, link: id },
    ]);
    return new PhysicalNetwork([], sizes, { connections, of, egress });
  }

  /** Site ids and host ids may coincide, so only connections between sites enter the routing graph in site mode. */
  constructor(links: readonly NetworkLink[] = [], private readonly sizes: Record<string, number> = {},
    sites?: { connections: readonly Direction[]; of: ReadonlyMap<string, string>; egress: ReadonlyMap<string, Direction> }) {
    const graph = sites?.connections ?? links.flatMap(({ bidirectional, outages: _outages, ...link }) => bidirectional
      ? [{ ...link, device: link.from, receiver: link.to, link: link.id },
        { ...link, from: link.to, to: link.from, device: link.to, receiver: link.from, link: link.id }]
      : [{ ...link, device: link.from, receiver: link.to, link: link.id }]);
    this.directions = sites ? [...sites.egress.values(), ...graph] : graph;
    if (sites) this.#sites = { of: sites.of, egress: sites.egress };
    for (const direction of graph) {
      const edges = this.#outgoing.get(direction.from) ?? [];
      edges.push(direction);
      this.#outgoing.set(direction.from, edges);
    }
    for (const edges of this.#outgoing.values()) edges.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  }

  /** Every explicit direction is reported; a site lane is reported once a frame used it. */
  get reportsUnusedDirections(): boolean {
    return !this.#sites;
  }

  bytes(event: string | null): number {
    if (event === null) return 0;
    return Object.hasOwn(this.sizes, event) ? this.sizes[event] : defaultBytes;
  }

  route(from: string, to: string, event: string | null): readonly Direction[] | null {
    if (from === to) return [];
    const bytes = this.bytes(event);
    const key = `${from}>${to}:${bytes}`;
    if (!this.#paths.has(key)) this.#paths.set(key, this.#resolve(from, to, bytes));
    return this.#paths.get(key)!;
  }

  /** The two sites no chain of site links joins, for a pair of hosts that cannot exchange a frame; otherwise undefined. */
  unjoinedSites(fromHost: string, toHost: string): { from: string; to: string } | undefined {
    if (!this.#sites || this.route(fromHost, toHost, null)) return undefined;
    return { from: this.#sites.of.get(fromHost)!, to: this.#sites.of.get(toHost)! };
  }

  #resolve(from: string, to: string, bytes: number): Direction[] | null {
    if (!this.#sites) return this.#shortest(from, to, bytes);
    const chain = this.#shortest(this.#sites.of.get(from)!, this.#sites.of.get(to)!, bytes);
    return chain && [this.#sites.egress.get(from)!, ...chain];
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
        sample: { enqueuedFrames: 0, deliveredFrames: 0, deliveredBytes: 0, totalLatency: 0, busy: 0 } });
    }
  }

  /** Links inside an outage at a set time. */
  #downLinks = new Set<string>();

  /**
   * Frames wait in the link FIFO while their sending device is down or the link is inside an outage at a set time; an
   * in-flight frame finishes its hop.
   */
  #startWaiting(direction: Direction, now: Ticks): void {
    const lane = this.#lanes.get(direction)!;
    if (lane.wakeScheduled || (direction.device !== undefined && !this.isHostUp(direction.device))) return;
    if (direction.link !== undefined && this.#downLinks.has(direction.link)) return;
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

  /** A link's outage at a set time begins or ends; at its end the frames waiting on it start crossing. */
  setLinkUp(link: string, up: boolean, now: Ticks): void {
    if (!up) {
      this.#downLinks.add(link);
      return;
    }
    this.#downLinks.delete(link);
    for (const direction of this.network.directions) {
      if (direction.link === link) this.#startWaiting(direction, now);
    }
  }

  deviceRepaired(host: string, now: Ticks): void {
    for (const direction of this.network.directions) {
      if (direction.device === host) this.#startWaiting(direction, now);
    }
  }

  send({ fromHost, toHost, event, time }: Transit, deliver: () => void, observe?: (hop: Hop) => void): boolean {
    const path = this.network.route(fromHost, toHost, event);
    if (!path) return false;
    const bytes = this.network.bytes(event);
    const { start: windowStart, end: windowEnd } = this.window;
    const advance = (index: number, arrival: Ticks): void => {
      const direction = path[index];
      if (!direction) return deliver();
      const lane = this.#lanes.get(direction)!;
      lane.sample.enqueuedFrames += 1;
      lane.waiting.push(begins => {
        const finishes = begins + ticks(duration(bytes, direction.bandwidthMbps));
        const reaches = finishes + ticks(direction.latencyMs);
        lane.sample.busy += Math.max(0, Math.min(finishes, windowEnd) - Math.max(begins, windowStart));
        const { id, from, to } = direction;
        observe?.({ id, from, to, enqueued: arrival, starts: begins, finishes, arrives: reaches, bytes });
        this.schedule(reaches, () => {
          if (reaches >= windowStart && reaches < windowEnd) {
            lane.sample.deliveredFrames += 1;
            lane.sample.deliveredBytes += bytes;
            lane.sample.totalLatency += reaches - arrival;
          }
          advance(index + 1, reaches);
        });
        return finishes;
      });
      this.#startWaiting(direction, arrival);
    };
    advance(0, time);
    return true;
  }

  samples(): NetworkSamples {
    return new Map([...this.#lanes].map(([direction, lane]) => [direction, lane.sample]));
  }
}

/** Estimate per-direction rates across runs and average hop latency across delivered frames. The window is in milliseconds. */
export function summarizeNetwork(network: PhysicalNetwork, window: { start: number; end: number }, runs: readonly NetworkSamples[],
  sampling: Sampling): SimulatedNetwork {
  const width = window.end - window.start;
  return {
    observationStartMs: window.start, observationEndMs: window.end,
    links: network.directions.filter(direction => network.reportsUnusedDirections
      || runs.some(run => run.get(direction)!.enqueuedFrames > 0)).map(direction => {
      const rate = new Samples();
      const busy = new Samples();
      const latency = new ReplicationRatio();
      let deliveredFrames = 0;
      let deliveredBytes = 0;
      for (const run of runs) {
        const sample = run.get(direction)!;
        rate.add(sample.deliveredBytes * 8 / (width * 1000));
        busy.add(milliseconds(sample.busy) / width);
        latency.add(milliseconds(sample.totalLatency), sample.deliveredFrames);
        deliveredFrames += sample.deliveredFrames;
        deliveredBytes += sample.deliveredBytes;
      }
      const { id, from, to, latencyMs, bandwidthMbps } = direction;
      return { id, from, to, propagationMs: latencyMs, bandwidthMbps, deliveredFrames, deliveredBytes,
        throughputMbps: rate.interval(sampling, { minimum: 0 }), utilization: busy.interval(sampling, probabilityBounds),
        latencyMs: latency.interval(sampling, { minimum: 0 }) };
    }),
  };
}

/**
 * The unloaded time of one message between two hosts: each hop's serialization and delay, with no waiting.
 * Null when no route joins the hosts; zero hops for the same host.
 */
export function messageTransit(model: ArchitectureModel, fromHost: string, toHost: string, event: string) {
  const network = PhysicalNetwork.forModel(model);
  const path = network.route(fromHost, toHost, event);
  if (!path) return null;
  const bytes = network.bytes(event);
  const time = path.reduce((sum, hop) => sum + ticks(duration(bytes, hop.bandwidthMbps)) + ticks(hop.latencyMs), 0);
  return { bytes, ms: milliseconds(time), hops: path.map(({ id, from, to }) => ({ id, from, to })) };
}
