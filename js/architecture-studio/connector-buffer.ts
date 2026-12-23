import type { WhenFull } from './connector-elements.ts';
import { ticks } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';

export interface Offer<T> {
  source: string;
  envelope: T;
  accepted: () => void;
  stillWaiting: () => boolean;
  /** When the item entered the connector, if earlier than this offer (a receiver buffer fed by a shared one). */
  offeredAt?: Ticks;
}

interface Held<T> {
  source: string;
  envelope: T;
  offeredAt: Ticks;
  arrived: boolean;
  /** Displaced by drop-oldest: its transfer, still under way, ends without a hand-over. */
  displaced: boolean;
}

export interface BufferPolicy {
  capacity: number;
  whenFull: WhenFull;
  /** Poll the receivers at this interval; without it the buffer waits for `receiverChanged`. */
  retryMs?: number;
  /** Names the receiver of a per-receiver buffer in the trace. */
  place?: string;
}

interface Waiting<T> extends Offer<T> {
  offeredAt: Ticks;
}

/** Times are simulation ticks. */
export interface BufferOperations<T> {
  now(): Ticks;
  /** An item entered the buffer. It stays held until `delivered` reports that it left. */
  accepted(envelope: T): void;
  /** Carry an accepted item over the connector's latency. Transfers of different items overlap. */
  transfer(source: string, envelope: T, arrived: () => void): void;
  /**
   * Offer the head item to a receiver. Returns false when no receiver can admit it now. Otherwise the item is
   * under way and `settled` reports later whether a receiver admitted it (true) or refused it on arrival (false).
   */
  handOver(source: string, envelope: T, settled: (admitted: boolean) => void, offeredAt: Ticks): boolean;
  schedule(delay: Ticks, action: () => void): void;
  delivered(envelope: T, transit: Ticks): void;
  trace(event: string, envelope: T, details: string): void;
  /** A full buffer refused a new offer. */
  reject(envelope: T): void;
  /** A full drop-oldest buffer displaced this held item to admit a newer one. */
  displace(envelope: T): void;
}

/**
 * A bounded FIFO connector (Arbab's FIFOn): it holds at most `capacity` items, counting items still in transfer,
 * and hands them to receivers strictly in acceptance order. A full buffer blocks its sender, drops the new offer, or
 * displaces its oldest item that is not already being handed over.
 */
export class ConnectorBuffer<T> {
  private readonly held: Held<T>[] = [];
  private readonly blocked: Waiting<T>[] = [];
  private handingOver = false;
  private waitingForReceiver = false;
  private pollScheduled = false;
  private announcedWait?: Held<T>;

  private readonly polling: boolean;

  constructor(private readonly policy: BufferPolicy, private readonly operations: BufferOperations<T>) {
    this.polling = policy.retryMs !== undefined;
  }

  offer(item: Offer<T>): void {
    this.consider({ ...item, offeredAt: item.offeredAt ?? this.operations.now() });
  }

  /** How many items it holds, those in transfer included. */
  get depth(): number {
    return this.held.length;
  }

  /** Whether an offer now would be accepted without blocking or dropping. */
  hasRoom(): boolean {
    return this.held.length < this.policy.capacity;
  }

  /** A waiting buffer wakes on an actual change of receiver capacity. A polling one waits for its next poll instead. */
  receiverChanged(): void {
    if (this.polling || !this.waitingForReceiver) return;
    this.waitingForReceiver = false;
    this.operations.schedule(0, () => this.handOverHead());
  }

  private consider(item: Waiting<T>): void {
    if (this.hasRoom() || (this.policy.whenFull === 'drop-oldest' && this.displaceOldest())) this.accept(item);
    else if (this.policy.whenFull === 'block') {
      this.blocked.push(item);
      this.operations.trace('Connector blocked', item.envelope, 'Waiting for space in the connector');
    } else {
      this.operations.reject(item.envelope);
      item.accepted();
    }
  }

  /** Drop the oldest held item that is not being handed over. Returns false when every held item is under way. */
  private displaceOldest(): boolean {
    const index = this.held.findIndex((entry, position) => !(position === 0 && this.handingOver));
    if (index < 0) return false;
    const [entry] = this.held.splice(index, 1);
    entry.displaced = true;
    this.operations.displace(entry.envelope);
    return true;
  }

  private accept(item: Waiting<T>): void {
    const entry: Held<T> = { source: item.source, envelope: item.envelope, offeredAt: item.offeredAt, arrived: false, displaced: false };
    this.held.push(entry);
    this.operations.accepted(entry.envelope);
    const place = this.policy.place === undefined ? '' : ` for ${this.policy.place}`;
    this.operations.trace('Connector buffered', item.envelope, `Holds ${this.held.length} of ${this.policy.capacity} items${place}`);
    item.accepted();
    this.operations.transfer(entry.source, entry.envelope, () => {
      if (entry.displaced) return;
      entry.arrived = true;
      this.handOverHead();
    });
  }

  private handOverHead(): void {
    const head = this.held[0];
    if (!head?.arrived || this.handingOver) return;
    this.handingOver = true;
    const underWay = this.operations.handOver(head.source, head.envelope, admitted => {
      this.handingOver = false;
      if (admitted) this.release(head);
      this.handOverHead();
    }, head.offeredAt);
    if (underWay) return;
    this.handingOver = false;
    this.awaitReceiver(head);
  }

  private awaitReceiver(head: Held<T>): void {
    if (this.waitingForReceiver || this.pollScheduled) return;
    if (this.announcedWait !== head) this.operations.trace('Connector waiting', head.envelope, 'No receiver can admit the head item');
    this.announcedWait = head;
    if (!this.polling) {
      this.waitingForReceiver = true;
      return;
    }
    this.pollScheduled = true;
    this.operations.schedule(ticks(this.policy.retryMs!), () => {
      this.pollScheduled = false;
      this.handOverHead();
    });
  }

  private release(head: Held<T>): void {
    this.held.shift();
    this.operations.delivered(head.envelope, this.operations.now() - head.offeredAt);
    while (this.hasRoom() && this.blocked.length) {
      const sender = this.blocked.shift()!;
      if (sender.stillWaiting()) this.accept(sender);
    }
  }
}
