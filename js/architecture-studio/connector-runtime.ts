// How a connector's element pipeline runs. The simulator mounts each connector occurrence here and then talks to it only
// through the senders it returns (`depart`) and the services it provides (`ConnectorEnvironment`). Nothing here reads the
// connector's kind: behavior follows the elements, and the base kind's role structure only says how many receivers the
// connector may have.
import { ConnectorBuffer } from './connector-buffer.ts';
import type { BufferPolicy, Offer } from './connector-buffer.ts';
import { admitsSeveralReceivers, elementPipeline } from './connector-elements.ts';
import type { ConnectorElement, ElementPipeline } from './connector-elements.ts';
import { CorrelatedJoin } from './connector-join.ts';
import { connectorCall } from './named-connectors.ts';
import type { ResolvedConnector, ResolvedConnectorAttachment } from './named-connectors.ts';
import { milliseconds, ticks } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { Samples } from './statistics.ts';

type TerminalStatus = 'completed' | 'rejected' | 'aborted' | 'failed';

/** What a connector carries: the simulator's invocation, seen only through its identity, its event type and its open call. */
export interface ConnectorItem {
  readonly id: string;
  /** The message's event type. Every move through a connector keeps it, except a join's continuation. */
  readonly event: string;
  call?: CallTicket<ConnectorItem>;
}

/** The emitting job that made a call, as the connector needs it. */
export interface CallerHandle<Item> {
  readonly item: Item;
  /** Whether the caller's host is still up in the execution that made the call. */
  alive(): boolean;
  /** Stop a waiting caller's handler with status failed. */
  fail(reason: string): void;
}

/** An outstanding call, carried by its request and by everything the callee does for it. */
export interface CallTicket<Item> {
  readonly connector: string;
  readonly caller: CallerHandle<Item>;
  readonly response: string;
  readonly returning: ResolvedConnectorAttachment;
  readonly continueCaller: () => void;
  replyStarted: boolean;
  settled: boolean;
}

/** One emission into the connector by a sending attachment. */
export interface Departure<Item> {
  item: Item;
  /** Let the sender go on; called once, when the connector releases it. */
  resume(): void;
  /** False once the sender gave up (its host failed while it was held). */
  stillWaiting(): boolean;
  caller(): CallerHandle<Item>;
}

/** A sending attachment: where its job is held while the connector has it, and how it leaves. */
export interface ConnectorSender<Item> {
  holder: string;
  depart(departure: Departure<Item>): void;
}

/** The simulator's services a connector uses: time, network carriage, admission, accounting and the trace. */
export interface ConnectorEnvironment<Item extends ConnectorItem> {
  now(): Ticks;
  schedule(delay: Ticks, action: () => void, priority?: 'delivery' | 'timeout'): void;
  /** A fresh item on this connector, caused by `parent`, of `parent`'s event type. */
  derive(parent: Item, connector: string): Item;
  /** The same item carried as another event type. */
  retype(item: Item, event: string): Item;
  /** A join's continuation type: the most specific type every one of `events` is, else `roleEvent` when there is none or several. */
  joinedEvent(events: readonly string[], roleEvent: string): string;
  /** Carry an item over a delay and then the network, as live work, recording the hand-off for sampled requests. */
  transfer(source: string, target: string, item: Item, delayMs: number, arrive: () => void,
    options?: { messageKind?: 'call' | false; blocking?: boolean }): void;
  /** Carry an item, or a control frame about it, over the network only. */
  transmit(source: string, target: string, item: Item, arrive: () => void, control?: boolean): void;
  /** Record that an item arrived at a receiver, or that a reply returned, for sampled requests. */
  noteHandOff(kind: 'async' | 'return', source: string, target: string, item: Item): void;
  canAdmit(address: string): boolean;
  admit(address: string, item: Item, settle?: (status: TerminalStatus) => void, continuation?: boolean): boolean;
  /** Whether the component owning a port serves, and its epoch, which changes whenever it stops or starts serving. */
  executionOf(address: string): { up: boolean; epoch: number };
  /** The component instance owning a port. */
  memberAt(address: string): string;
  beginWork(item: Item): void;
  endWork(item: Item): void;
  asWork(item: Item, step: () => void): () => void;
  record(event: string, subject: string, detail: string, item: Item, status?: TerminalStatus): void;
  /** Count the request this item serves as rejected, when it arrived in the observation window. */
  countRejection(item: Item): void;
  inWindow(item: Item): boolean;
  /** The request class used for subscriptions, if any. */
  topicOf(item: Item): string | undefined;
  /** The original request, the key a join correlates branches by. */
  requestOf(item: Item): object;
  /** Call `wake` whenever the receiver at `address` may have gained room. */
  watchReceiver(address: string, wake: () => void): void;
  /** A buffer of the connector `reference` holds items: how many it can hold, how many it holds, how many it lost. */
  holdsItems?(reference: string, capacity: number, depth: () => number, losses: () => number): void;
}

/** Deliveries and drops of one connector occurrence; transit (entry to delivery) when it has a buffer. */
export class ConnectorMeasurements {
  delivered = 0;
  dropped = 0;
  readonly transit?: Samples;

  constructor(elements: readonly ConnectorElement[]) {
    if (elements.some(element => element.element === 'buffer')) this.transit = new Samples({ quantiles: true });
  }

  summary(id: string) {
    return { id, delivered: this.delivered, dropped: this.dropped, ...(this.transit && { transit: this.transit.durations() }) };
  }
}

function subscriptionSelection(topic: string | undefined, matches: number, receivers: readonly ResolvedConnectorAttachment[]): string {
  const label = topic === undefined ? 'Unclassified request' : `Request class ${topic}`;
  const summary = `${label} matched ${matches} of ${receivers.length} subscriber attachments.`;
  if (matches === receivers.length) return summary;
  const skipped = receivers.filter(receiver => receiver.match !== undefined && receiver.match !== topic);
  const sample = skipped.slice(0, 3).map(receiver => `${receiver.authoredEndpoint} (matches ${receiver.match})`);
  const additional = skipped.length - sample.length;
  return `${summary} Filtered ${sample.join(', ')}${additional ? ` and ${additional} more` : ''}.`;
}

/** Where an item for one receiving attachment goes after Distribute: its receiver buffer, or straight to Transfer. */
interface Lane<Item> {
  receiver: ResolvedConnectorAttachment;
  /** Whether an item offered now goes on without blocking or dropping. */
  ready(): boolean;
  offer(offer: Offer<Item>): void;
}

/** One mounted connector occurrence. */
class MountedConnector<Item extends ConnectorItem> {
  private readonly pipeline: ElementPipeline;
  private readonly reference: string;
  private readonly senders: ResolvedConnectorAttachment[];
  private readonly receivers: ResolvedConnectorAttachment[];
  private rotation = -1;

  constructor(private readonly connector: ResolvedConnector, private readonly env: ConnectorEnvironment<Item>,
    private readonly counts: ConnectorMeasurements) {
    this.pipeline = elementPipeline(connector.elements);
    this.reference = connector.reference;
    this.senders = connector.attachments.filter(binding => binding.direction === 'input');
    this.receivers = connector.attachments.filter(binding => binding.direction === 'output');
  }

  mount(): Map<string, ConnectorSender<Item>> {
    const { join, shared, receiver, reply } = this.pipeline;
    if (reply) return this.mountCall();
    if (join) return this.forEachSender(this.joining());
    if (!shared && !receiver) return this.forEachSender(this.distributing(this.directLanes(this.pipeline.transfer.delayMs)));
    if (shared && !receiver && this.boundAtAcceptance()) return this.forEachSender(this.boundBuffer(shared));
    return this.forEachSender(this.sharedOrDistributing(shared));
  }

  private forEachSender(depart: (sender: ResolvedConnectorAttachment, departure: Departure<Item>) => void) {
    return new Map(this.senders.map(sender => [sender.endpoint,
      { holder: this.reference, depart: (departure: Departure<Item>) => depart(sender, departure) }]));
  }

  /** With one possible receiver, Distribute has nothing to choose: an item is bound to it when the buffer accepts it. */
  private boundAtAcceptance(): boolean {
    return !admitsSeveralReceivers(this.connector.kind);
  }

  // ---- Distribute ----

  private audience(item: Item): ResolvedConnectorAttachment[] {
    if (this.pipeline.distribute.to !== 'matching') return this.receivers;
    const topic = this.env.topicOf(item);
    return this.receivers.filter(receiver => receiver.match === undefined || receiver.match === topic);
  }

  private selection(item: Item, audience: readonly ResolvedConnectorAttachment[]): string {
    return this.pipeline.distribute.to === 'matching' ? subscriptionSelection(this.env.topicOf(item), audience.length, this.receivers)
      : `${audience.length} receiving attachment(s)`;
  }

  /** The next lane in turn from the last selection that is ready, or none. */
  private nextReady<L extends { ready(): boolean }>(lanes: readonly L[]): L | undefined {
    for (let offset = 1; offset <= lanes.length; offset += 1) {
      const index = (this.rotation + offset) % lanes.length;
      if (!lanes[index].ready()) continue;
      this.rotation = index;
      return lanes[index];
    }
    return undefined;
  }

  /** Offer copies to every selected lane, or the item to one ready lane; `accepted` once every offer is accepted. */
  private distributing(lanes: Lane<Item>[]) {
    const byReceiver = new Map(lanes.map(lane => [lane.receiver, lane]));
    return (sender: ResolvedConnectorAttachment, { item, resume, stillWaiting }: Departure<Item>) => {
      if (this.pipeline.distribute.to === 'one-ready') {
        const chosen = this.nextReady(lanes) ?? (this.pipeline.receiver ? this.nextInTurn(lanes) : undefined);
        const copy = this.env.derive(item, this.reference);
        if (!chosen) this.reject('Connector rejected', 'No receiver can admit the item', copy);
        else {
          this.env.record('Connector selects consumer', this.reference, `Selected ${chosen.receiver.endpoint}`, copy);
          chosen.offer({ source: sender.endpoint, envelope: copy, accepted: resume, stillWaiting });
          return;
        }
        resume();
        return;
      }
      const audience = this.audience(item);
      this.env.record('Connector selects', this.reference, this.selection(item, audience), this.env.derive(item, this.reference));
      const accepted = this.countDown(audience.length, resume);
      for (const receiver of audience) {
        byReceiver.get(receiver)!.offer({ source: sender.endpoint, envelope: this.env.derive(item, this.reference), accepted, stillWaiting });
      }
    };
  }

  private nextInTurn(lanes: readonly Lane<Item>[]): Lane<Item> {
    this.rotation = (this.rotation + 1) % lanes.length;
    return lanes[this.rotation];
  }

  private countDown(count: number, done: () => void): () => void {
    let remaining = count;
    if (remaining === 0) done();
    return () => {
      remaining -= 1;
      if (remaining === 0) done();
    };
  }

  // ---- Buffers ----

  private policy(buffer: Extract<ConnectorElement, { element: 'buffer' }>, waitsAtReceiver: boolean, place?: string): BufferPolicy {
    const { deliver } = this.pipeline;
    return { capacity: buffer.capacity, whenFull: buffer.whenFull, ...(waitsAtReceiver && deliver.whenBusy === 'poll' && { retryMs: deliver.retryMs }),
      ...(place !== undefined && { place }) };
  }

  /** A buffer bound to one receiver: Transfer starts on acceptance, and Deliver hands the arrived head over. */
  private receiverBuffer(receiver: ResolvedConnectorAttachment, policy: BufferPolicy, released?: () => void): ConnectorBuffer<Item> {
    const { env } = this;
    const { delayMs } = this.pipeline.transfer;
    const buffer = new ConnectorBuffer<Item>(policy, {
      ...this.bufferAccounting(true, released),
      transfer: (source, item, arrived) => env.transfer(source, receiver.endpoint, item, delayMs, arrived),
      handOver: (_source, item, settled) => {
        if (this.pipeline.deliver.whenBusy !== 'reject' && !env.canAdmit(receiver.endpoint)) return false;
        this.deliver(receiver.endpoint, item);
        settled(true);
        return true;
      },
    });
    if (this.pipeline.deliver.whenBusy === 'wait') env.watchReceiver(receiver.endpoint, () => buffer.receiverChanged());
    env.holdsItems?.(this.reference, policy.capacity, () => buffer.depth, () => this.counts.dropped);
    return buffer;
  }

  private bufferAccounting(measured: boolean, released?: () => void) {
    const { env } = this;
    return {
      now: () => env.now(),
      accepted: (item: Item) => env.beginWork(item),
      schedule: (delay: Ticks, action: () => void) => env.schedule(delay, action),
      delivered: (item: Item, transit: Ticks) => {
        if (measured && env.inWindow(item)) this.counts.transit!.add(milliseconds(transit));
        env.endWork(item);
        released?.();
      },
      trace: (event: string, item: Item, detail: string) => env.record(event, this.reference, detail, item),
      reject: (item: Item) => this.reject('Connector rejected', 'The connector is full', item),
      displace: (item: Item) => {
        this.reject('Connector rejected', 'The connector dropped its oldest item to admit a newer one', item);
        env.endWork(item);
        released?.();
      },
    };
  }

  /** A shared buffer whose single possible receiver is bound on acceptance: the pipe and the message queue. */
  private boundBuffer(shared: Extract<ConnectorElement, { element: 'buffer' }>) {
    const [receiver] = this.receivers;
    const buffer = this.receiverBuffer(receiver, this.policy(shared, true));
    return (sender: ResolvedConnectorAttachment, { item, resume, stillWaiting }: Departure<Item>) => {
      if (!this.audience(item).length) {
        this.env.record('Connector selects', this.reference, this.selection(item, []), this.env.derive(item, this.reference));
        resume();
        return;
      }
      buffer.offer({ source: sender.endpoint, envelope: this.env.derive(item, this.reference), accepted: resume, stillWaiting });
    };
  }

  /** Lanes without a receiver buffer: Transfer over `delayMs`, then Deliver, which may only reject. */
  private directLanes(delayMs: number): Lane<Item>[] {
    return this.receivers.map(receiver => ({
      receiver,
      ready: () => this.env.canAdmit(receiver.endpoint),
      offer: ({ source, envelope, accepted }: Offer<Item>) => {
        this.env.transfer(source, receiver.endpoint, envelope, delayMs, () => this.deliver(receiver.endpoint, envelope));
        accepted();
      },
    }));
  }

  /** Lanes with their own receiver buffer, each with its own bound and its own Deliver. */
  private bufferedLanes(released: () => void): Lane<Item>[] {
    const receiverBuffer = this.pipeline.receiver!;
    return this.receivers.map(receiver => {
      // A receiver's own buffer (a subscriber's queue) in place of the type's.
      const own = receiver.buffer ? { ...receiverBuffer, ...receiver.buffer } : receiverBuffer;
      const buffer = this.receiverBuffer(receiver, this.policy(own, true, receiver.endpoint), released);
      return { receiver, ready: () => buffer.hasRoom(), offer: (offer: Offer<Item>) => buffer.offer(offer) };
    });
  }

  /**
   * A shared buffer in front of Distribute, or receiver buffers behind it. Items leave a shared buffer in first-in,
   * first-out order and are bound to a receiver only when they leave it.
   */
  private sharedOrDistributing(shared?: Extract<ConnectorElement, { element: 'buffer' }>) {
    let front: ConnectorBuffer<Item> | undefined;
    const lanes = this.pipeline.receiver ? this.bufferedLanes(() => front?.receiverChanged()) : undefined;
    if (!shared) return this.distributing(lanes!);
    const direct = !lanes;
    const { env } = this;
    const delayMs = direct ? this.pipeline.transfer.delayMs : 0;
    front = new ConnectorBuffer<Item>(this.policy(shared, direct), {
      ...this.bufferAccounting(direct),
      transfer: (_source, item, arrived) => env.schedule(ticks(delayMs), env.asWork(item, arrived)),
      handOver: this.pipeline.distribute.to === 'one-ready'
        ? (direct ? this.readyReceiver() : this.readyLane(lanes!))
        : this.everyLane(lanes),
    });
    const buffer = front;
    env.holdsItems?.(this.reference, shared.capacity, () => buffer.depth, () => this.counts.dropped);
    if (direct && this.pipeline.deliver.whenBusy === 'wait') {
      for (const receiver of this.receivers) env.watchReceiver(receiver.endpoint, () => buffer.receiverChanged());
    }
    return (sender: ResolvedConnectorAttachment, { item, resume, stillWaiting }: Departure<Item>) => buffer.offer({
      source: sender.endpoint, envelope: env.derive(item, this.reference), accepted: resume, stillWaiting });
  }

  /**
   * Competing consumers: offer the head to the next receiver, in order from the last selection, that can admit it now.
   * The item is bound to that receiver only when it admits it on arrival; a refusal returns the item to the head.
   */
  private readyReceiver() {
    const { env } = this;
    const consumers = this.directLanes(0);
    const rejects = this.pipeline.deliver.whenBusy === 'reject';
    return (source: string, item: Item, settled: (admitted: boolean) => void): boolean => {
      const consumer = this.nextReady(consumers);
      if (!consumer) {
        if (!rejects) return false;
        this.reject('Connector rejected', 'No receiver can admit the item', item);
        settled(true);
        return true;
      }
      const { endpoint } = consumer.receiver;
      env.record('Connector selects consumer', this.reference, `Selected ${endpoint}`, item);
      env.transmit(source, endpoint, item, () => {
        if (!rejects && !env.canAdmit(endpoint)) {
          env.record('Consumer refused', this.reference, `${endpoint} cannot admit the item, which returns to the head`, item);
          settled(false);
          return;
        }
        env.noteHandOff('async', source, endpoint, item);
        this.deliver(endpoint, item);
        settled(true);
      });
      return true;
    };
  }

  /** One ready receiver buffer takes the head; with none ready the head waits until one releases an item. */
  private readyLane(lanes: Lane<Item>[]) {
    return (source: string, item: Item, settled: (admitted: boolean) => void, offeredAt: Ticks): boolean => {
      const lane = this.nextReady(lanes);
      if (!lane) return false;
      this.env.record('Connector forwards', this.reference, `To the receiver buffer of ${lane.receiver.endpoint}`, item);
      lane.offer({ source, envelope: item, accepted: () => settled(true), stillWaiting: () => true, offeredAt });
      return true;
    };
  }

  /** Every selected receiver gets a copy of the head: over the network, or into its receiver buffer. */
  private everyLane(lanes?: Lane<Item>[]) {
    const { env } = this;
    const byReceiver = new Map(lanes?.map(lane => [lane.receiver, lane]));
    return (source: string, item: Item, settled: (admitted: boolean) => void, offeredAt: Ticks): boolean => {
      const audience = this.audience(item);
      env.record('Connector forwards', this.reference, this.selection(item, audience), item);
      const accepted = this.countDown(audience.length, () => settled(true));
      for (const receiver of audience) {
        const copy = env.derive(item, this.reference);
        const lane = byReceiver.get(receiver);
        if (lane) {
          lane.offer({ source, envelope: copy, accepted, stillWaiting: () => true, offeredAt });
          continue;
        }
        env.transmit(source, receiver.endpoint, copy, env.asWork(copy, () => {
          env.noteHandOff('async', source, receiver.endpoint, copy);
          this.deliver(receiver.endpoint, copy);
        }));
        accepted();
      }
      return true;
    };
  }

  // ---- Deliver ----

  /** Offer an item to a receiving attachment; a refused admission is a drop by this connector. */
  private deliver(address: string, item: Item): void {
    this.env.record('Connector delivery', address, 'Receiving attachment offered the event', item);
    this.count(item, this.env.admit(address, item));
  }

  /** Count a delivery or drop when the request arrived inside the observation window, as the workload counters do. */
  private count(item: Item, admitted: boolean): void {
    if (!this.env.inWindow(item)) return;
    if (admitted) this.counts.delivered += 1;
    else this.counts.dropped += 1;
  }

  private reject(event: string, reason: string, item: Item): void {
    this.count(item, false);
    this.env.countRejection(item);
    this.env.record(event, this.reference, reason, item, 'rejected');
  }

  // ---- Join ----

  /**
   * An aggregator: each branch crosses Transfer to the join at its one receiver; one release per original request once
   * every branch arrived, or a drop when the timeout closes the set first.
   */
  private joining() {
    const { env } = this;
    const { join, transfer, distribute } = this.pipeline;
    const [receiver] = this.receivers;
    const gate = new CorrelatedJoin<object>(this.senders.map(sender => sender.endpoint));
    const notes = { waiting: 'Join waiting', duplicate: 'Duplicate branch', late: 'Late branch' } as const;
    // Branches the join holds for each request, as live work, until the set is released, expires, or is discarded.
    const held = new Map<object, { epoch: number; branches: number; item: Item }>();
    const releaseHeld = (request: object, epoch: number) => {
      const entry = held.get(request);
      if (entry?.epoch !== epoch) return;
      held.delete(request);
      for (let branch = 0; branch < entry.branches; branch += 1) env.endWork(entry.item);
    };
    return (sender: ResolvedConnectorAttachment, { item, resume }: Departure<Item>) => {
      const branch = env.derive(item, this.reference);
      env.transfer(sender.endpoint, receiver.endpoint, branch, transfer.delayMs, () => {
        const execution = env.executionOf(receiver.endpoint);
        if (!execution.up) {
          this.reject('Join unavailable', 'The join receiver is down', branch);
          return;
        }
        const { epoch } = execution;
        const request = env.requestOf(branch);
        const earlier = held.get(request);
        if (earlier && earlier.epoch !== epoch) releaseHeld(request, earlier.epoch);
        const receipt = gate.receive(request, epoch, sender.endpoint, branch.id, branch.event);
        if (receipt.kind === 'complete') {
          // The last branch carries the continuation, as the join of every branch's type, else as the delivering role's type.
          const continuation = env.retype(branch, env.joinedEvent(receipt.events, receiver.event));
          env.record('Join released', this.reference, `Received all branches: ${receipt.witnesses.join(', ')}`, continuation);
          if (distribute.to === 'matching' && !this.audience(continuation).length) {
            env.record('Connector selects', this.reference, this.selection(continuation, []), continuation);
          } else this.deliver(receiver.endpoint, continuation);
          releaseHeld(request, epoch);
          return;
        }
        env.record(notes[receipt.kind], this.reference, sender.endpoint, branch);
        if (receipt.kind !== 'waiting') return;
        env.beginWork(branch);
        held.set(request, { epoch, branches: (held.get(request)?.branches ?? 0) + 1, item: branch });
        if (!receipt.opened) return;
        env.schedule(ticks(join!.timeoutMs), () => {
          const missing = gate.expire(request, epoch);
          if (missing) this.reject('Join timed out', `Missing branches: ${missing.join(', ')}`, branch);
          releaseHeld(request, epoch);
        }, 'timeout');
      });
      resume();
    };
  }

  // ---- Reply ----

  private mountCall(): Map<string, ConnectorSender<Item>> {
    const call = connectorCall(this.connector)!;
    const senders = new Map<string, ConnectorSender<Item>>();
    const holder = this.env.memberAt(call.callee.endpoint);
    for (const { request, returning } of call.callers) {
      senders.set(request.endpoint, { holder, depart: departure => this.sendCall(call.callee, request.endpoint, returning, call.response.endpoint, departure) });
    }
    senders.set(call.response.endpoint, { holder: this.reference, depart: ({ item, resume }) => {
      this.matchCallReply(call.response.endpoint, item);
      resume();
    } });
    return senders;
  }

  private sendCall(callee: ResolvedConnectorAttachment, source: string, returning: ResolvedConnectorAttachment, response: string,
    { item, resume, caller }: Departure<Item>): void {
    const { env } = this;
    const reply = this.pipeline.reply!;
    const request = env.derive(item, this.reference);
    const ticket: CallTicket<Item> = {
      connector: this.reference, caller: caller(), returning, response,
      continueCaller: reply.callerWaits ? resume : () => {}, replyStarted: false, settled: false,
    };
    request.call = ticket;
    env.record('Connector request', callee.endpoint, `Called from ${source}`, request);
    env.schedule(ticks(reply.timeoutMs), () =>
      this.failCall(ticket, 'Connector timeout', 'No matching reply reached the caller before the deadline', request), 'timeout');
    env.transfer(source, callee.endpoint, request, this.pipeline.transfer.delayMs, () => {
      if (ticket.settled) return;
      this.count(request, env.admit(callee.endpoint, request, status => {
        if (status !== 'completed' && !ticket.replyStarted) {
          env.transmit(callee.endpoint, source, request, () =>
            this.failCall(ticket, 'Connector call failed', `The callee invocation was ${status}`, request, status), true);
        }
      }));
    }, { messageKind: 'call', blocking: reply.callerWaits });
    if (!reply.callerWaits) resume();
  }

  /** The call ends in failure: a waiting caller stops; a continuing caller simply never gets a continuation. */
  private failCall(ticket: CallTicket<Item>, event: string, reason: string, item: Item, calleeStatus?: TerminalStatus): void {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!ticket.caller.alive()) return;
    if (calleeStatus) this.env.record(event, this.reference, reason, item, calleeStatus);
    else this.reject(event, reason, item);
    if (this.pipeline.reply!.callerWaits) ticket.caller.fail(`${event} on ${this.reference}: ${reason}`);
  }

  private matchCallReply(source: string, item: Item): void {
    const ticket = item.call as unknown as CallTicket<Item> | undefined;
    if (!ticket || ticket.connector !== this.reference || ticket.response !== source || ticket.settled || ticket.replyStarted) {
      this.env.record('Connector reply ignored', this.reference, 'This event has no outstanding matching invocation', this.env.derive(item, this.reference));
      return;
    }
    ticket.replyStarted = true;
    const target = ticket.returning.endpoint;
    const reply = this.env.derive(item, this.reference);
    reply.call = ticket.caller.item.call;
    this.env.transfer(source, target, reply, this.pipeline.reply!.replyDelayMs, () => this.returnCall(ticket, source, target, reply),
      { messageKind: false });
  }

  /** The matched reply is a continuation of its caller: no waiting-capacity check, ahead of the caller's queued arrivals. */
  private returnCall(ticket: CallTicket<Item>, source: string, address: string, item: Item): void {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!ticket.caller.alive()) {
      this.env.record('Connector reply lost', address, 'The originating caller is no longer available', item, 'aborted');
      return;
    }
    this.env.record('Connector return', address, 'Reply matched the originating call', item);
    this.env.noteHandOff('return', source, address, item);
    this.count(item, true);
    this.env.admit(address, item, undefined, true);
    ticket.continueCaller();
  }
}

/**
 * Mount one connector occurrence. Returns its sending attachments by endpoint; the simulator sends every emission on
 * those endpoints to `depart` and holds the emitting job at `holder` until the connector resumes it.
 */
export function mountConnector<Item extends ConnectorItem>(connector: ResolvedConnector, env: ConnectorEnvironment<Item>,
  counts: ConnectorMeasurements): Map<string, ConnectorSender<Item>> {
  return new MountedConnector(connector, env, counts).mount();
}
