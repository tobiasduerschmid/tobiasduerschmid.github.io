import type { ConnectorSettings } from './named-connectors.ts';

interface Offer<T> {
  source: string;
  envelope: T;
  accepted: () => void;
  stillWaiting: () => boolean;
}

interface BufferOperations<T> {
  transfer(source: string, envelope: T, after: () => void): void;
  schedule(delayMs: number, action: () => void): void;
  receiverReady(): boolean;
  deliver(envelope: T): void;
  trace(event: string, envelope: T, details: string): void;
  reject(envelope: T): void;
}

/** One transfer lane and a finite number of waiting places, shared by all attached producers. */
export class ConnectorBuffer<T> {
  private readonly waiting: Offer<T>[] = [];
  private readonly blocked: Offer<T>[] = [];
  private transferring?: Offer<T>;
  private ready = false;
  private wakeScheduled = false;

  constructor(private readonly settings: ConnectorSettings, private readonly operations: BufferOperations<T>, private readonly polling: boolean) {}

  offer(item: Offer<T>): void {
    if (!this.transferring) {
      this.begin(item);
      item.accepted();
    } else if (this.waiting.length < this.settings.capacity!) {
      this.store(item);
    } else if (this.settings.overflow === 'block') {
      this.blocked.push(item);
      this.operations.trace('Connector blocked', item.envelope, 'Waiting for space in the connector');
    } else {
      this.operations.reject(item.envelope);
      item.accepted();
    }
  }

  /** A blocked pipe wakes on an actual change of receiver capacity. A message queue wakes only on its next poll. */
  receiverChanged(): void {
    if (this.polling || !this.ready || this.wakeScheduled || !this.operations.receiverReady()) return;
    this.wakeScheduled = true;
    this.operations.schedule(0, () => {
      this.wakeScheduled = false;
      if (this.ready) this.finishTransfer();
    });
  }

  private store(item: Offer<T>): void {
    this.waiting.push(item);
    this.operations.trace('Connector buffered', item.envelope, 'Admitted to the waiting queue');
    item.accepted();
  }

  private begin(item: Offer<T>): void {
    this.transferring = item;
    this.operations.trace('Connector transfer', item.envelope, 'The first offer occupies the transfer lane');
    this.operations.transfer(item.source, item.envelope, () => {
      this.ready = true;
      this.finishTransfer();
    });
  }

  private waitingSender(): Offer<T> | undefined {
    while (this.blocked.length) {
      const item = this.blocked.shift()!;
      if (item.stillWaiting()) return item;
    }
    return undefined;
  }

  private finishTransfer(): void {
    const { receiverReady, schedule, deliver } = this.operations;
    if (!receiverReady()) {
      this.operations.trace('Connector waiting', this.transferring!.envelope, 'The receiver cannot admit the head offer');
      if (this.polling) schedule(this.settings.retryMs!, () => this.finishTransfer());
      return;
    }
    const item = this.transferring!;
    this.ready = false;
    deliver(item.envelope);
    this.transferring = undefined;
    const next = this.waiting.shift();
    if (next) this.begin(next);
    const sender = this.waitingSender();
    if (sender) this.offer(sender);
  }
}
