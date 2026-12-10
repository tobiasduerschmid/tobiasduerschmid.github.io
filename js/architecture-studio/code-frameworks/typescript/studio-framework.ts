/**
 * The Studio framework for TypeScript: the classes a design's code builds on.
 *
 * It is written for reading. Each class shows its mechanism in as few lines as it allows, and leaves out shutdown,
 * errors outside a connector's contract, and performance. Items carry the two facts connectors read: `requestClass`,
 * which a subscriber's match compares, and `requestId`, by which Join groups the branches of one original request.
 *
 * The Code view of Architecture Studio cuts this file into classes at the lines `region studio:{concept} {Class}`;
 * a `studio:uses` mark names an element a connector composes, and a `studio:role` mark a role it offers.
 */

/** The facts of an item that connectors read. */
interface Request {
  readonly requestClass?: string;
  readonly requestId?: unknown;
}

const factsOf = (item: unknown): Request => (typeof item === "object" && item !== null ? item : {});

/** An event type of a design: a class, whose subclasses are its subtypes. */
type EventClass = abstract new (...args: never[]) => object;

/** The parents an event class names with `alsoIs`, beside the class it extends. */
const furtherParents = new Map<EventClass, EventClass[]>();

/** The direct parents of an event class: the class it extends, if any, and those it names with `alsoIs`. */
function parentsOf(type: EventClass): EventClass[] {
  const base = Object.getPrototypeOf(type) as EventClass;
  return [...(base === Function.prototype ? [] : [base]), ...furtherParents.get(type) ?? []];
}

/** Whether an event class is `general` or one of its subtypes. */
function isSubtype(type: EventClass, general: EventClass): boolean {
  return type === general || parentsOf(type).some(parent => isSubtype(parent, general));
}

/** `instanceof` for an event class that has subtypes by `alsoIs` as well as by `extends`. */
function hasEventInstance(this: EventClass, item: unknown): boolean {
  return typeof item === "object" && item !== null && isSubtype(item.constructor as EventClass, this);
}

/**
 * Declares further parents of an event type. A class extends one class, so an event type with several parents
 * extends the first and names the others here, after which `item instanceof Parent` holds for its events too.
 */
export function alsoIs(type: EventClass, ...parents: EventClass[]): void {
  furtherParents.set(type, [...furtherParents.get(type) ?? [], ...parents]);
  for (const parent of parents) {
    for (let each = parent; each !== Function.prototype; each = Object.getPrototypeOf(each) as EventClass) {
      if (!Object.hasOwn(each, Symbol.hasInstance)) Object.defineProperty(each, Symbol.hasInstance, { value: hasEventInstance });
    }
  }
}

/**
 * The join of the event types of `items`: the one most specific class that every item is an instance of, or null
 * when there is none or more than one.
 */
function joinedType(items: unknown[]): EventClass | null {
  const ancestors = (type: EventClass): Set<EventClass> => new Set([type, ...parentsOf(type).flatMap(parent => [...ancestors(parent)])]);
  const classes = items.map(item => (typeof item === "object" && item !== null ? item.constructor as EventClass : null));
  if (classes.some(type => type === null)) return null;
  const common = classes.map(type => ancestors(type!)).reduce((left, right) => new Set([...left].filter(type => right.has(type))));
  common.delete(Object);
  const minimal = [...common].filter(type => ![...common].some(other => other !== type && isSubtype(other, type)));
  return minimal.length === 1 ? minimal[0] : null;
}

/** Resolves after `ms` milliseconds, letting everything else that is ready run first. */
const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/** Run `work` on its own, so that the caller continues. A failure is reported, as an unawaited Python task's is. */
function spawn(work: Promise<unknown>): void {
  work.catch(error => console.error(error));
}

/**
 * Waiters on some state: `until(test)` resolves once `test()` holds, checked again at each `changed()`. A wait
 * that is no longer needed is called off with its `stop` signal, so that it leaves no waiter behind.
 */
class Condition {
  #waiters: Array<() => void> = [];

  async until(test: () => boolean, stop?: AbortSignal): Promise<void> {
    while (!test() && !stop?.aborted) {
      await new Promise<void>(resolve => {
        this.#waiters.push(resolve);
        stop?.addEventListener("abort", () => {
          this.#waiters = this.#waiters.filter(waiter => waiter !== resolve);
          resolve();
        }, { once: true });
      });
    }
  }

  changed(): void {
    const waiting = this.#waiters;
    this.#waiters = [];
    for (const wake of waiting) wake();
  }
}

// region studio:input-port Input
/** An input port is a handler, `async onPort(item)`. Its component binds it to itself, so the wiring passes it. */
export type Input<T = never> = (item: T) => Promise<void>;

const owners = new WeakMap<Input, Component>();

/** An input port of `owner` that takes in items without a handler: a watchdog's Watch takes them in itself. */
function watchInput(owner: Component): Input<unknown> {
  const port: Input<unknown> = async () => {};
  owners.set(port, owner);
  return port;
}

/** The component an input port belongs to. */
export function componentOf(port: Input): Component {
  const owner = owners.get(port);
  if (!owner) throw new TypeError("An input port is a handler method of a component.");
  return owner;
}
// endregion

// region studio:component Component
/** One item a component took: `done` settles when its handler has run. */
export interface Admitted {
  readonly done: Promise<void>;
}

/**
 * A component: an async handler method `on…` per input port and an `Output` per output port.
 *
 * It handles one item at a time. It admits an item while it has room: for the item it handles, and for the waiting
 * places its host gives it. The host that runs it gives it its `platform`, and the platform says when it begins
 * serving (`began`: once the system is built and wired, and after each restart) and when it stops (`stopped`).
 */
export class Component {
  waitingPlaces = 0;
  admitted = 0;
  platform: Platform | null = null;
  /** The current serving period, or null while the component does not serve. */
  serving: object | null = null;
  /** The call whose request the running handler is handling: a reply sent from here settles it. */
  calling: Call | null = null;
  #turn: Promise<void> = Promise.resolve();
  readonly #room = new Condition();

  constructor() {
    // In JavaScript a method read off an object, as the wiring reads `decoder.onDecode`, forgets its object. So each
    // handler `on…` is bound to this component here, and known as its own: it is an input port of this component.
    const self = this as unknown as Record<string, unknown>;
    for (let kind = Object.getPrototypeOf(this); kind !== Component.prototype; kind = Object.getPrototypeOf(kind)) {
      for (const name of Object.getOwnPropertyNames(kind)) {
        const handler = self[name];
        if (!/^on[A-Z0-9_]/.test(name) || Object.hasOwn(this, name) || typeof handler !== "function") continue;
        const port: Input = handler.bind(this);
        owners.set(port, this);
        self[name] = port;
      }
    }
  }

  canAdmit(): boolean {
    return this.admitted <= this.waitingPlaces;
  }

  /**
   * Whether an output of this component may be bound to `connector`. A plain component may send over any
   * connector; a component in a style role narrows this (`SendsOnlyOver`).
   */
  maySendOver(connector: Connector, phase: Phase = "request"): boolean {
    return true;
  }

  /**
   * Take an item. Its handler runs after those of the items admitted before it, with the call it brings, if any. A
   * handler's failure is reported, and `done` fails with it for whoever waits.
   */
  admit<T>(handler: Input<T>, item: T, call: Call | null = null): Admitted {
    this.admitted += 1;
    const done = this.#turn.then(() => this.#handle(handler, item, call));
    this.#turn = done.then(() => undefined, () => undefined);
    spawn(done);
    return { done };
  }

  /** Wait until the component can admit an item, or until `stop`. */
  room(stop?: AbortSignal): Promise<void> {
    return this.#room.until(() => this.canAdmit(), stop);
  }

  /**
   * The platform calls this when the component begins serving: once the system is wired, and after each restart. A
   * serving period begins, and what an earlier one scheduled no longer acts.
   */
  began(): void {
    this.serving = {};
  }

  /** The platform calls this when the component stops serving: it crashed, was restarted, or its host failed. */
  stopped(): void {
    this.serving = null;
  }

  /**
   * A Heartbeat routine, a periodic task: while the component serves, a heartbeat on `output` to each watchdog the
   * output is attached to, now and then every interval of that watchdog. Sending takes no processing time and passes no
   * queue. An output attached to no watchdog sends nothing.
   */
  sendHeartbeats<T>(output: Output<T>, heartbeat: () => T): void {
    const { platform, serving } = this;
    for (const connector of output.heartbeats) {
      const watchdog = connector.listening();
      if (!watchdog || !platform) continue;
      const beat = (): void => {
        if (this.serving !== serving) return; // it stopped serving: the routine falls silent
        spawn(connector.offer(heartbeat(), output));
        platform.clock.after(watchdog.intervalMs, beat);
      };
      beat();
    }
  }

  /** A timer: `handler` gets an item after `ms` milliseconds, within the call the running handler is handling. */
  after(ms: number, handler: Input): void {
    const call = this.calling;
    setTimeout(() => this.admit(handler, undefined as never, call), ms);
  }

  async #handle<T>(handler: Input<T>, item: T, call: Call | null): Promise<void> {
    this.calling = call;
    try {
      await handler(item);
    } finally {
      this.calling = null;
      this.admitted -= 1;
      this.#room.changed();
    }
  }
}
// endregion

// region studio:output-port Output
/**
 * An output port of its `owner`: a typed callback the component awaits to send, as in `await this.decoded(frame)`.
 * The component does not know who receives: the wiring binds receivers, over connectors the owner may send over.
 */
export interface Output<T> {
  /** Send an item. It resolves when every connector bound here lets the sender continue. */
  (item: T): Promise<void>;
  readonly owner: Component | null;
  readonly routing: RoutingPolicy | null;
  readonly sinks: Array<(item: T) => Promise<void>>;
  /** The Heartbeat connectors this output is attached to: its Heartbeat routine beats on each. */
  readonly heartbeats: Heartbeat[];
  /** Refuse a connector the owner may not send over. */
  bindOver(connector: Connector, phase?: Phase): void;
  /**
   * Bind a receiver over a line connector, with the connection's delay and, for a Dispatch, its weight. The
   * connections of one mode share one line of this output, so that a Dispatch chooses among all of them by the
   * output's routing policy.
   */
  connect(line: LineClass, receiver: Input<T>, options?: { delayMs?: number, weight?: number }): void;
}

/** Made without `new`: an output is a function the component awaits, with what the wiring needs attached to it. */
export function Output<T>(owner: Component | null = null,
  { routing = null }: { routing?: RoutingPolicy | null } = {}): Output<T> {
  const sinks: Array<(item: T) => Promise<void>> = [];
  const lines = new Map<LineClass, Line>();
  const send = async (item: T): Promise<void> => {
    for (const sink of sinks) await sink(item);
  };
  const bindOver = (connector: Connector, phase: Phase = "request"): void => {
    if (owner && !owner.maySendOver(connector, phase)) {
      throw new TypeError(`A ${owner.constructor.name} may not send over ${connector.constructor.name}.`);
    }
  };
  const connect = (line: LineClass, receiver: Input<T>, { delayMs = 0, weight = 1 } = {}): void => {
    if (line !== Queued && line !== BlockingCall && line !== Dispatch) {
      throw new TypeError(`${line.name} is no line: connect takes Queued, BlockingCall or Dispatch.`);
    }
    let created = lines.get(line);
    if (!created) {
      const made = line === Dispatch ? new Dispatch(routing) : new line();
      bindOver(made);
      lines.set(line, made);
      sinks.push(item => made.offer(item, output));
      created = made;
    }
    created.add(receiver, delayMs, weight);
  };
  const output: Output<T> = Object.assign(send, { owner, routing, sinks, bindOver, connect, heartbeats: [] as Heartbeat[] });
  return output;
}
// endregion

// region studio:element:join Join
/**
 * Releases one item per original request once every attached branch has arrived; the branches of one request share
 * its `requestId`. The item released is the one that completed the set; where the branches carry different event
 * types, it is a new event of their join, the one most specific type every branch is, for the same request (with no
 * such type, of the type of the role that delivers it, or else the item as it is). A branch that arrives twice counts once, and a set still incomplete after
 * `timeoutMs` is dropped.
 */
export class Join {
  readonly slot = "join";
  timeoutMs: number;
  readonly sets = new Map<unknown, Map<unknown, unknown>>();

  constructor({ timeoutMs = 1000 }: { timeoutMs?: number } = {}) {
    this.timeoutMs = timeoutMs;
  }

  /** Add what a branch sent to the set of its request: the item to release once every one of `branches` has arrived,
   * else null. The item released is the one that completed the set, as an event of the branches' joined type when
   * they have one other than its own (the one most specific type every branch is), else of `fallback`, the type of
   * the role that delivers it, when given. */
  arrive(branch: unknown, item: unknown, branches: unknown[], fallback: EventClass | null = null): unknown {
    const key = factsOf(item).requestId;
    if (key === undefined) throw new TypeError("An item that reaches a join carries the requestId of its request.");
    let parts = this.sets.get(key);
    if (!parts) {
      const started = new Map<unknown, unknown>();
      parts = started;
      this.sets.set(key, started);
      // The timer drops the set it was started for, not a later set of the same request id.
      setTimeout(() => {
        if (this.sets.get(key) === started) this.sets.delete(key);
      }, this.timeoutMs);
    }
    if (!parts.has(branch)) parts.set(branch, item);
    if (parts.size < branches.length) return null;
    this.sets.delete(key);
    const joined = joinedType([...parts.values()]) ?? fallback;
    if (joined === null || joined === (item as object).constructor) return item;
    const { requestClass, requestId } = factsOf(item);
    return Object.assign(new (joined as new () => object)(), { requestClass, requestId });
  }
}
// endregion

// region studio:element:buffer Buffer
/**
 * Holds items first in, first out, and counts an item until it is delivered: one buffer shared by all receivers, or
 * one per receiver. An item stays here until a receiver can take it. When full, the buffer blocks the sender, drops
 * the new item ("drop-newest"), or drops the oldest item it still holds ("drop-oldest").
 */
export class Buffer {
  scope: "shared" | "receiver";
  capacity: number;
  whenFull: "block" | "drop-newest" | "drop-oldest";
  readonly waiting: unknown[] = [];
  held = 0;
  readonly #changed = new Condition();

  constructor({ scope = "shared", capacity = 8, whenFull = "block" }: {
    scope?: Buffer["scope"], capacity?: number, whenFull?: Buffer["whenFull"] } = {}) {
    this.scope = scope;
    this.capacity = capacity;
    this.whenFull = whenFull;
  }

  get slot(): "shared" | "receiver" {
    return this.scope;
  }

  copy(): Buffer {
    return new Buffer(this);
  }

  /** Accept an item, or drop one; false when the item itself is dropped. */
  async put(item: unknown): Promise<boolean> {
    const full = this.held >= this.capacity;
    if (full && this.whenFull === "drop-oldest" && this.waiting.length) {
      this.waiting.shift();
      this.held -= 1;
    } else if (full && this.whenFull !== "block") {
      return false;
    }
    await this.room();
    this.waiting.push(item);
    this.held += 1;
    this.#changed.changed();
    return true;
  }

  /** Its oldest item each time it holds one. The item stays held, and counts, until it is taken. */
  async* heads(): AsyncGenerator<unknown> {
    while (true) {
      await this.#changed.until(() => this.waiting.length > 0);
      yield this.waiting[0];
    }
  }

  /** Hand on the oldest item. It still counts until `release`. */
  take(): unknown {
    return this.waiting.shift();
  }

  /** An item its receiver refused returns to the head. */
  putBack(item: unknown): void {
    this.waiting.unshift(item);
  }

  hasRoom(): boolean {
    return this.held < this.capacity;
  }

  /** Wait until it has room for one more item, or until `stop`. */
  room(stop?: AbortSignal): Promise<void> {
    return this.#changed.until(() => this.hasRoom(), stop);
  }

  /** An item it held was delivered or lost: its place is free. */
  release(): void {
    this.held -= 1;
    this.#changed.changed();
  }
}
// endregion

// region studio:element:distribute Distribute
/**
 * Chooses who receives an item: every receiver ("all"), every subscriber whose match is the item's request class or
 * who matches nothing ("matching"), one ready receiver in turn ("one-ready", nobody while none is ready), or, in a
 * Dispatch, the one its routing policy picks.
 */
export class Distribute {
  readonly slot = "distribute";
  to: "all" | "matching" | "one-ready" | RoutingPolicy;
  turn = 0;

  constructor({ to = "all" }: { to?: Distribute["to"] } = {}) {
    this.to = to;
  }

  choose(receivers: Attachment[], item: unknown): Attachment[] {
    if (this.to === "all") return [...receivers];
    if (this.to === "matching") {
      const { requestClass } = factsOf(item);
      return receivers.filter(each => each.match == null || each.match === requestClass);
    }
    if (this.to === "one-ready") return this.#nextReady(receivers);
    const chosen = this.to.choose(receivers.map(each => each.port), item);
    return receivers.filter(each => each.port === chosen).slice(0, 1);
  }

  /** The next receiver in turn that can admit an item now; nobody when none can. */
  #nextReady(receivers: Attachment[]): Attachment[] {
    for (let step = 0; step < receivers.length; step += 1) {
      const index = (this.turn + step) % receivers.length;
      if (componentOf(receivers[index].port).canAdmit()) {
        this.turn = index + 1;
        return [receivers[index]];
      }
    }
    return [];
  }
}
// endregion

// region studio:element:transfer Transfer
/**
 * Adds latency. Transfers of different items overlap, since each item travels on its own; between two hosts, the
 * platform adds the network's time.
 */
export class Transfer {
  readonly slot = "transfer";
  delayMs: number;

  constructor({ delayMs = 0 }: { delayMs?: number } = {}) {
    this.delayMs = delayMs;
  }

  async carry<T>(item: T): Promise<T> {
    await sleep(this.delayMs);
    return item;
  }
}
// endregion

// region studio:element:deliver Deliver
/**
 * What happens when a receiver cannot admit an item: drop it ("reject"), wait until the receiver has room ("wait"),
 * or ask again every `retryMs` ("poll").
 */
export class Deliver {
  readonly slot = "deliver";
  whenBusy: "reject" | "wait" | "poll";
  retryMs: number | null;

  constructor({ whenBusy = "reject", retryMs = null }: { whenBusy?: Deliver["whenBusy"], retryMs?: number | null } = {}) {
    this.whenBusy = whenBusy;
    this.retryMs = retryMs;
  }

  /** Hand the item to the receiver: what it admitted, or null when the item is dropped. */
  async to<T>(receiver: Input<T>, item: T, call: Call | null = null): Promise<Admitted | null> {
    const component = componentOf(receiver);
    while (!component.canAdmit()) {
      if (this.whenBusy === "reject") return null;
      await this.untilRoom([receiver]);
    }
    return component.admit(receiver, item, call);
  }

  /** Wait before asking again: until one of the receivers has room ("wait"), or for `retryMs` ("poll"). */
  async untilRoom(receivers: Input[]): Promise<void> {
    if (this.whenBusy === "poll" || !receivers.length) {
      // With nobody to wait on, look again shortly.
      await sleep(this.retryMs ?? 1);
      return;
    }
    // The first receiver with room ends the wait; the others' waits are called off.
    const done = new AbortController();
    await Promise.race(receivers.map(each => componentOf(each).room(done.signal)));
    done.abort();
  }
}
// endregion

// region studio:element:reply Reply
/** A call the callee could not admit. */
export class CallFailed extends Error {}

/** A call not answered within its timeout. */
export class CallTimedOut extends Error {}

/**
 * One request: who called, when, and the reply it waits for. `within` is the call the caller itself was handling, if
 * any: the reply reaches the caller within it, so that the caller can still answer its own caller.
 */
export class Call {
  readonly opened = performance.now();
  readonly reply: Promise<unknown>;
  settled = false;
  #settle!: (reply: unknown) => void;
  #fail!: (error: Error) => void;

  constructor(readonly caller: Component | null, readonly within: Call | null = null) {
    this.reply = new Promise((resolve, reject) => {
      this.#settle = resolve;
      this.#fail = reject;
    });
  }

  answer(reply: unknown): void {
    if (!this.settled) this.#settle(reply);
    this.settled = true;
  }

  fail(error: Error): void {
    if (!this.settled) this.#fail(error);
    this.settled = true;
  }
}

/**
 * Correlates a reply with its request and returns it only to its caller, which waits for it or continues at once
 * (`callerWaits`). A call not answered within `timeoutMs` of its request times out.
 */
export class Reply {
  readonly slot = "reply";
  timeoutMs: number | null;
  replyDelayMs: number;
  callerWaits: boolean;

  constructor({ timeoutMs = 1000, replyDelayMs = 0, callerWaits = true }: {
    timeoutMs?: number | null, replyDelayMs?: number, callerWaits?: boolean } = {}) {
    this.timeoutMs = timeoutMs;
    this.replyDelayMs = replyDelayMs;
    this.callerWaits = callerWaits;
  }

  /** A call from the component that sent the request, within the call that component is handling. */
  open(caller: Component): Call {
    return new Call(caller, caller.calling);
  }

  /** A reply settles the call whose request the replying component is handling. */
  answer(reply: unknown, replier: Component | null): void {
    replier?.calling?.answer(reply);
  }

  /** Wait for a settlement until `timeoutMs` after `since` (from now, without one); it then returns over
   * `replyDelayMs`. */
  async wait<T>(settled: Promise<T>, since: number = performance.now()): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      if (this.timeoutMs === null) return;
      const left = Math.max(0, this.timeoutMs - (performance.now() - since));
      timer = setTimeout(() => reject(new CallTimedOut(`No reply within ${this.timeoutMs} ms.`)), left);
    });
    try {
      const result = await Promise.race([settled, timeout]);
      await sleep(this.replyDelayMs);
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * The reply goes to the caller's return port only. A waiting caller resumes once it has arrived; a caller that
   * continued gets it later, or nothing after a timeout.
   */
  async returned(call: Call, returns: Attachment[]): Promise<void> {
    if (this.callerWaits) await this.#return(call, returns);
    else spawn(this.#return(call, returns));
  }

  async #return(call: Call, returns: Attachment[]): Promise<void> {
    let reply: unknown;
    try {
      reply = await this.wait(call.reply, call.opened);
    } catch (error) {
      if (this.callerWaits) throw error;
      return;
    }
    for (const attachment of returns) {
      if (call.caller && componentOf(attachment.port) === call.caller) {
        call.caller.admit(attachment.port, reply as never, call.within);
      }
    }
  }
}
// endregion

// region studio:connector-role Role
export type Direction = "input" | "output";
export type Phase = "request" | "reply";

/**
 * An input port attached to a connector: the request class it matches, if it names one, its own receiver Buffer, if
 * the connector has them, and, on a line, its connection's own Transfer.
 */
export interface Attachment {
  readonly port: Input;
  readonly match?: string | null;
  readonly buffer?: Buffer | null;
  readonly transfer?: Transfer | null;
  /** The event type of the role it attaches to, where a Join needs it. */
  readonly event?: EventClass | null;
}

/**
 * A role of a connector. A sender attaches an output port to an input role, a receiver an input port to an output
 * role; the roles of the reply phase carry a call's replies.
 */
export class Role {
  constructor(readonly connector: Connector, readonly direction: Direction, readonly phase: Phase = "request") {}

  /** Attach a port. A receiver of a connector with a Join may name the role's event type (`event`), which the Join
   * releases where the branches' types have no one join. */
  attach(port: Input | Output<never>,
    { match = null, event = null }: { match?: string | null; event?: EventClass | null } = {}): void {
    if (this.direction === "input") this.connector.addSender(port as Output<never>, this.phase);
    else this.connector.addReceiver(port as Input, match, this.phase, event);
  }
}
// endregion

// region studio:connector Connector
/** An element of a connector's pipeline. */
export type Element = Join | Buffer | Distribute | Transfer | Deliver | Reply;

/** The settings a connector instance may give; each sets the element parameter it names. */
export interface ConnectorSettings {
  delayMs?: number;
  capacity?: number;
  overflow?: "drop" | "block";
  retryMs?: number;
  timeoutMs?: number | null;
  replyDelayMs?: number;
  blocking?: boolean;
}

/**
 * An item on its way through a connector, with the call it belongs to: the call its sender was handling, if any. A
 * reply sent anywhere down the line, after any number of hops and timers, still finds that call.
 */
export interface Parcel {
  readonly item: unknown;
  readonly call: Call | null;
}

/** Who sent an item, as far as a connector needs to know: the output, and through it its component. */
export type Sender = Pick<Output<never>, "owner">;

/** What `sender` sends: the item, within the call its component is handling. */
const parcelOf = (item: unknown, sender: Sender | null): Parcel => ({ item, call: sender?.owner?.calling ?? null });

/**
 * A connector: a pipeline of elements, Join, shared Buffer, Distribute, receiver Buffer, Transfer and Deliver, with
 * Reply around them, and the roles that ports attach to. A setting sets the element parameter it names; one that no
 * element here takes is ignored, as in the engine.
 */
export class Connector {
  readonly elements: {
    join?: Join, shared?: Buffer, distribute?: Distribute, receiver?: Buffer,
    transfer: Transfer, deliver: Deliver, reply?: Reply,
  };
  protected readonly receivers: Attachment[] = [];
  protected readonly senders: Array<Output<never>> = [];
  protected readonly returns: Attachment[] = [];
  readonly #forwarding = new Set<Buffer>();

  constructor(elements: Element[], settings: ConnectorSettings = {}) {
    const slot = <E extends Element>(name: string) => elements.find(element => element.slot === name) as E | undefined;
    this.elements = {
      join: slot<Join>("join"), shared: slot<Buffer>("shared"), distribute: slot<Distribute>("distribute"),
      receiver: slot<Buffer>("receiver"), transfer: slot<Transfer>("transfer")!, deliver: slot<Deliver>("deliver")!,
      reply: slot<Reply>("reply"),
    };
    for (const [name, value] of Object.entries(settings)) this.#set(name, value);
  }

  #set(name: string, value: unknown): void {
    const { join, shared, transfer, deliver, reply } = this.elements;
    if (name === "delayMs") transfer.delayMs = value as number;
    if (name === "capacity" && shared) shared.capacity = value as number;
    if (name === "overflow" && shared) shared.whenFull = value === "drop" ? "drop-newest" : "block";
    if (name === "retryMs" && deliver.whenBusy === "poll") deliver.retryMs = value as number;
    if (name === "timeoutMs" && (join ?? reply)) (join ?? reply)!.timeoutMs = value as number;
    if (name === "replyDelayMs" && reply) reply.replyDelayMs = value as number;
    if (name === "blocking" && reply) reply.callerWaits = value as boolean;
  }

  /** The connector with roles under the names the design gives them, as in renamed({ publisher: "publish" }). */
  renamed<N extends string>(names: Record<string, N>): this & Record<N, Role> {
    const roles = this as unknown as Record<string, Role>;
    for (const [role, name] of Object.entries(names)) roles[name] = roles[role];
    return this as this & Record<N, Role>;
  }

  addSender(output: Output<never>, phase: Phase = "request"): void {
    output.bindOver(this, phase);
    if (phase === "request" && this.elements.reply && !output.owner) {
      throw new TypeError("An output that calls must know its component, Output(this), for the reply to return to.");
    }
    if (phase === "reply") {
      output.sinks.push(async reply => this.settle(reply, output.owner));
      return;
    }
    this.senders.push(output);
    output.sinks.push(item => this.offer(item, output));
  }

  addReceiver(port: Input, match: string | null, phase: Phase = "request", event: EventClass | null = null): void {
    const own = this.elements.receiver?.copy() ?? null;
    (phase === "request" ? this.receivers : this.returns).push({ port, match, buffer: own, event });
  }

  /** What a sender's send does. It resolves when the sender may continue. */
  async offer(item: unknown, sender: Sender | null = null): Promise<void> {
    const { join, shared, reply } = this.elements;
    if (reply) {
      await this.#call(item, sender);
    } else if (join) {
      spawn(this.#branch(sender, parcelOf(item, sender)));
    } else if (shared) {
      if (await shared.put(parcelOf(item, sender))) this.#keepHandingOn(shared, () => this.#fromShared());
    } else {
      for (const receiver of this.chosen(item)) spawn(this.handOver(receiver, parcelOf(item, sender)));
    }
  }

  /** Whether a sender waits here for the reply to its call. */
  callerWaits(): boolean {
    return this.elements.reply?.callerWaits ?? false;
  }

  /** What a callee's reply does: it settles the call it answers. */
  settle(reply: unknown, replier: Component | null): void {
    this.elements.reply?.answer(reply, replier);
  }

  protected chosen(item: unknown): Attachment[] {
    const { distribute } = this.elements;
    return distribute ? distribute.choose(this.receivers, item) : this.receivers.slice(0, 1);
  }

  /**
   * One item's way to one receiver: into its own Buffer, if it has one, or else Transfer and Deliver. It resolves to
   * what the receiver admitted, or null.
   */
  protected async handOver(receiver: Attachment, parcel: Parcel): Promise<Admitted | null> {
    const own = receiver.buffer;
    if (!own) return this.#carry(receiver, parcel);
    if (await own.put(parcel)) {
      const ready = () => (componentOf(receiver.port).canAdmit() ? [receiver] : []);
      this.#keepHandingOn(own, () => this.#inTurn(own, ready, (each, held) => this.#bind(each, held),
        () => this.#roomIn([receiver])));
    }
    return null;
  }

  /** Transfer, then Deliver: what the receiver admitted, or null when the item is dropped. */
  async #carry(receiver: Attachment, { item, call }: Parcel): Promise<Admitted | null> {
    const carried = await (receiver.transfer ?? this.elements.transfer).carry(item);
    return this.elements.deliver.to(receiver.port, carried as never, call);
  }

  /** Keep one loop that hands on the items of `buffer`. */
  #keepHandingOn(buffer: Buffer, handOn: () => Promise<void>): void {
    if (this.#forwarding.has(buffer)) return;
    this.#forwarding.add(buffer);
    spawn(handOn());
  }

  /**
   * One ready receiver in turn takes each item of the shared buffer: a receiver that can admit it, or, when receivers
   * have buffers of their own, a receiver buffer with room. Any other Distribute hands each item to its whole
   * audience at once.
   */
  #fromShared(): Promise<void> {
    const shared = this.elements.shared!;
    if (this.elements.distribute?.to !== "one-ready") return this.#atOnce(shared);
    if (!this.elements.receiver) {
      return this.#inTurn(shared, item => this.chosen(item), (each, parcel) => this.#bind(each, parcel),
        () => this.#roomIn(this.receivers));
    }
    return this.#inTurn(shared, () => this.#nextLane(), (each, parcel) => this.#intoLane(each, parcel),
      () => this.#laneRoom());
  }

  /** What a held item waits for: room in one of the receivers ("wait", "poll"); nothing for "reject", which drops it. */
  #roomIn(receivers: Attachment[]): Promise<void> | null {
    const { deliver } = this.elements;
    return deliver.whenBusy === "reject" ? null : deliver.untilRoom(receivers.map(each => each.port));
  }

  /**
   * Items leave the buffer one at a time, oldest first. While no receiver is ready for the head, it stays held until
   * `wait` ends, or is dropped when there is nothing to wait for (Deliver "reject"). An item binds to a receiver only
   * when `bind` says the receiver took it; a refusal puts it back at the head.
   */
  async #inTurn(buffer: Buffer, choose: (item: unknown) => Attachment[],
    bind: (receiver: Attachment, parcel: Parcel) => Promise<boolean>,
    wait: () => Promise<void> | null): Promise<void> {
    for await (const head of buffer.heads()) {
      const parcel = head as Parcel;
      const [chosen] = choose(parcel.item);
      const waiting = chosen ? null : wait();
      if (waiting) {
        await waiting;
        continue;
      }
      buffer.take();
      if (chosen && !(await bind(chosen, parcel))) {
        buffer.putBack(parcel);
        continue;
      }
      buffer.release();
    }
  }

  /** The next receiver in turn, in Distribute's rotation, whose own buffer has room. */
  #nextLane(): Attachment[] {
    const distribute = this.elements.distribute!;
    const { receivers } = this;
    for (let step = 0; step < receivers.length; step += 1) {
      const index = (distribute.turn + step) % receivers.length;
      if (receivers[index].buffer!.hasRoom()) {
        distribute.turn = index + 1;
        return [receivers[index]];
      }
    }
    return [];
  }

  /** A receiver buffer with room takes the item at once. */
  async #intoLane(receiver: Attachment, parcel: Parcel): Promise<boolean> {
    await this.handOver(receiver, parcel);
    return true;
  }

  /** Wait until one of the receiver buffers has room; with no receiver yet, look again shortly. */
  async #laneRoom(): Promise<void> {
    if (!this.receivers.length) return sleep(1);
    const done = new AbortController();
    await Promise.race(this.receivers.map(each => each.buffer!.room(done.signal)));
    done.abort();
  }

  /**
   * Carry the item to the receiver; it binds there only if the receiver admits it on arrival (with "reject", Deliver
   * drops what it cannot admit). False when the receiver refused it.
   */
  async #bind(receiver: Attachment, { item, call }: Parcel): Promise<boolean> {
    const { transfer, deliver } = this.elements;
    const carried = await (receiver.transfer ?? transfer).carry(item);
    if (deliver.whenBusy !== "reject" && !componentOf(receiver.port).canAdmit()) return false;
    await deliver.to(receiver.port, carried as never, call);
    return true;
  }

  /**
   * Each item leaves the shared buffer for every receiver Distribute chooses; it counts until each copy is
   * delivered, and an item nobody is chosen for is settled at once.
   */
  async #atOnce(shared: Buffer): Promise<void> {
    for await (const head of shared.heads()) {
      const parcel = head as Parcel;
      shared.take();
      const copies = this.chosen(parcel.item).map(each => this.handOver(each, parcel));
      spawn(Promise.allSettled(copies).then(() => shared.release()));
    }
  }

  /** Each branch is carried to the join at the receiver; once every branch is there, the item that completed the set
   * goes on, with its own call. */
  async #branch(sender: Sender | null, { item, call }: Parcel): Promise<void> {
    const { join, transfer, deliver } = this.elements;
    const complete = join!.arrive(sender, await transfer.carry(item), this.senders, this.receivers[0]?.event ?? null);
    if (complete === null) return;
    for (const receiver of this.chosen(complete)) await deliver.to(receiver.port, complete as never, call);
  }

  /**
   * The request goes out with its call, which the callee's handler holds while it runs (`calling`) and passes on with
   * everything it sends and every timer it sets: that is how the callee's reply finds this call. The caller then
   * waits for the reply or continues.
   */
  async #call(request: unknown, sender: Sender | null): Promise<void> {
    const reply = this.elements.reply!;
    const call = reply.open(sender!.owner!);
    const handed = await Promise.all(this.chosen(request).map(each => this.handOver(each, { item: request, call })));
    if (!handed.some(Boolean)) call.fail(new CallFailed("The callee could not admit the request."));
    await reply.returned(call, this.returns);
  }
}
// endregion

/** A line connector: the connections of one output in one mode. */
export interface Line extends Connector {
  add(receiver: Input<never>, delayMs: number, weight: number): void;
}

/** The class of a line connector, which `Output.connect` names. */
export type LineClass = new () => Line;

// region studio:line:queue Queued
/**
 * A queued connection: every connection on the output gets its own copy after its own delay, and a receiver that
 * cannot admit it drops it. The sender continues at once.
 */
export class Queued extends Connector implements Line {
  constructor() {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ]);
  }

  /** One link per connection, with the connection's own delay. */
  add(receiver: Input<never>, delayMs: number): void {
    this.receivers.push({ port: receiver, transfer: new Transfer({ delayMs }) });
  }
}
// endregion

// region studio:line:call BlockingCall
/**
 * A blocking call: the caller waits until the callee has handled the item, and the settlement returns over the same
 * delay. Only the output's first connection is called; a callee that cannot admit the call fails it.
 */
export class BlockingCall extends Connector implements Line {
  constructor() {
    super([
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
      new Reply({ timeoutMs: null }), // studio:uses element:reply
    ]);
  }

  add(receiver: Input<never>, delayMs: number): void {
    if (this.receivers.length) return;
    this.receivers.push({ port: receiver });
    this.elements.transfer.delayMs = delayMs;
    this.elements.reply!.replyDelayMs = delayMs;
  }

  override async offer(item: unknown, sender: Sender | null = null): Promise<void> {
    const handled = await this.handOver(this.receivers[0], parcelOf(item, sender));
    if (!handled) throw new CallFailed("The callee could not admit the call.");
    await this.elements.reply!.wait(handled.done);
  }
}
// endregion

// region studio:line:dispatch Dispatch
/**
 * A dispatch: the output's routing policy hands each item to one of the receivers, after that connection's delay;
 * one that cannot admit it rejects it. The sender continues at once, and the policy hears when the receiver is done.
 */
export class Dispatch extends Connector implements Line {
  readonly routing: RoutingPolicy;

  constructor(routing: RoutingPolicy | null = null) {
    const policy = routing ?? new CapacityAware();
    super([
      new Distribute({ to: policy }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ]);
    this.routing = policy;
  }

  /** One link per connection, with its delay; the routing policy hears its weight. */
  add(receiver: Input<never>, delayMs: number, weight: number): void {
    this.receivers.push({ port: receiver, transfer: new Transfer({ delayMs }) });
    this.routing.bound(receiver, weight);
  }

  protected override async handOver(receiver: Attachment, parcel: Parcel): Promise<Admitted | null> {
    const handled = await super.handOver(receiver, parcel);
    const settled = () => this.routing.settled(receiver.port);
    handled?.done.then(settled, settled);
    return handled;
  }
}
// endregion

// region studio:connector:pipe Pipe
/** Carries items from one writer to one reader in order, and the writer waits while the pipe is full. */
export class Pipe extends Connector {
  readonly writer = new Role(this, "input"); // studio:role writer
  readonly reader = new Role(this, "output"); // studio:role reader

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Buffer({ scope: "shared", capacity: 8, whenFull: "block" }), // studio:uses element:buffer
      new Distribute({ to: "one-ready" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "wait" }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:message-queue MessageQueue
/**
 * Holds items from any number of producers until its one consumer is ready, and drops new items while full.
 */
export class MessageQueue extends Connector {
  readonly producer = new Role(this, "input"); // studio:role producer
  readonly consumer = new Role(this, "output"); // studio:role consumer

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Buffer({ scope: "shared", capacity: 8, whenFull: "drop-newest" }), // studio:uses element:buffer
      new Distribute({ to: "one-ready" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "poll", retryMs: 1 }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:competing-queue CompetingQueue
/**
 * Holds items from producers and hands each one to the next ready consumer, so the consumers share the work.
 */
export class CompetingQueue extends Connector {
  readonly producer = new Role(this, "input"); // studio:role producer
  readonly consumer = new Role(this, "output"); // studio:role consumer

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Buffer({ scope: "shared", capacity: 8, whenFull: "drop-newest" }), // studio:uses element:buffer
      new Distribute({ to: "one-ready" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "poll", retryMs: 1 }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:publish-subscribe PublishSubscribe
/**
 * Delivers each published event to every subscriber whose match it is, and to every subscriber without a match. The
 * publisher does not wait.
 */
export class PublishSubscribe extends Connector {
  readonly publisher = new Role(this, "input"); // studio:role publisher
  readonly subscriber = new Role(this, "output"); // studio:role subscriber

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "matching" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:broadcast Broadcast
/** Delivers each event to every receiver at once, and a receiver that cannot take it loses it. */
export class Broadcast extends Connector {
  readonly sender = new Role(this, "input"); // studio:role sender
  readonly receiver = new Role(this, "output"); // studio:role receiver

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:call-return CallReturn
/** The caller waits for the matched reply, until it arrives or the call times out. */
export class CallReturn extends Connector {
  readonly caller = new Role(this, "input"); // studio:role caller
  readonly callee = new Role(this, "output"); // studio:role callee
  readonly response = new Role(this, "input", "reply"); // studio:role response
  readonly return_ = new Role(this, "output", "reply"); // studio:role return

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
      new Reply({ timeoutMs: 1000, callerWaits: true }), // studio:uses element:reply
    ], settings);
  }
}
// endregion

// region studio:connector:call-return-async AsyncCallReturn
/** The caller continues at once, and each matched reply arrives later at a continuation input on the caller. */
export class AsyncCallReturn extends Connector {
  readonly caller = new Role(this, "input"); // studio:role caller
  readonly callee = new Role(this, "output"); // studio:role callee
  readonly response = new Role(this, "input", "reply"); // studio:role response
  readonly return_ = new Role(this, "output", "reply"); // studio:role return

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
      new Reply({ timeoutMs: 1000, callerWaits: false }), // studio:uses element:reply
    ], settings);
  }
}
// endregion

// region studio:connector:correlated-join CorrelatedJoin
/** Waits until every branch has delivered its part of a request, then releases one item for it. */
export class CorrelatedJoin extends Connector {
  readonly branch = new Role(this, "input"); // studio:role branch
  readonly complete = new Role(this, "output"); // studio:role complete

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Join({ timeoutMs: 1000 }), // studio:uses element:join
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ], settings);
  }
}
// endregion

// region studio:connector:ping-echo PingEcho
/**
 * The connector of a ping/echo watchdog. Each ping goes to one watched component as a call of its own, and the watchdog
 * continues at once; the component's echo returns to the watchdog only, whose Watch takes it in itself. An echo later
 * than Reply's timeout, the watchdog's, is lost.
 */
export class PingEcho extends Connector {
  readonly watchdog = new Role(this, "input"); // studio:role watchdog
  readonly monitored = new Role(this, "output"); // studio:role monitored
  readonly answer = new Role(this, "input", "reply"); // studio:role answer
  readonly report = new Role(this, "output", "reply"); // studio:role report
  #watching: PingEchoWatchdog | null = null;

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
      new Reply({ timeoutMs: 200, callerWaits: false }), // studio:uses element:reply
    ], settings);
  }

  /**
   * The watchdog's ping output makes it this connector's watchdog: it watches every component attached to receive
   * pings, and its timeout is Reply's.
   */
  override addSender(output: Output<never>, phase: Phase = "request"): void {
    super.addSender(output, phase);
    const watchdog = output.owner;
    if (phase !== "request" || !(watchdog instanceof PingEchoWatchdog)) return;
    this.#watching = watchdog;
    watchdog.uses(this);
    this.elements.reply!.timeoutMs = watchdog.timeoutMs;
    for (const receiver of this.receivers) watchdog.watch(componentOf(receiver.port));
  }

  override addReceiver(port: Input, match: string | null, phase: Phase = "request", event: EventClass | null = null): void {
    super.addReceiver(port, match, phase, event);
    if (phase === "request") this.#watching?.watch(componentOf(port));
  }

  /** Send one ping to one watched component; the watchdog continues at once. */
  ping(check: Check): void {
    spawn(this.#ping(check));
  }

  async #ping(check: Check): Promise<void> {
    const watchdog = this.#watching!;
    const call = new Call(watchdog); // the component's echo settles this call
    const receivers = this.chosen(check.ping).filter(each => componentOf(each.port) === check.component);
    const handed = await Promise.all(receivers.map(each => this.handOver(each, { item: check.ping, call })));
    if (!handed.some(Boolean)) return; // refused: nothing returns, and the Watch judges the ping at its timeout
    try {
      await this.elements.reply!.wait(call.reply, call.opened);
    } catch {
      return; // later than the timeout: the Watch has judged it already
    }
    if (this.returns.some(each => componentOf(each.port) === watchdog)) watchdog.echoed(check);
  }
}
// endregion

// region studio:connector:heartbeat Heartbeat
/**
 * The connector of a heartbeat watchdog. Each watched component sends on its own; a heartbeat goes to the watchdog
 * only, whose Watch takes it in itself, without a queue, and does not answer.
 */
export class Heartbeat extends Connector {
  readonly monitored = new Role(this, "input"); // studio:role monitored
  readonly watchdog = new Role(this, "output"); // studio:role watchdog

  constructor(settings: ConnectorSettings = {}) {
    super([
      new Distribute({ to: "all" }), // studio:uses element:distribute
      new Transfer(), // studio:uses element:transfer
      new Deliver({ whenBusy: "reject" }), // studio:uses element:deliver
    ], settings);
  }

  /**
   * A watched component's heartbeat output: its Heartbeat routine beats here, at the watchdog's interval, and the
   * watchdog watches its component.
   */
  override addSender(output: Output<never>, phase: Phase = "request"): void {
    super.addSender(output, phase);
    output.heartbeats.push(this);
    if (output.owner) this.listening()?.watch(output.owner);
  }

  /** The watchdog's input: it watches every component attached to send heartbeats. */
  override addReceiver(port: Input, match: string | null, phase: Phase = "request", event: EventClass | null = null): void {
    super.addReceiver(port, match, phase, event);
    const watchdog = this.listening();
    for (const sender of this.senders) if (watchdog && sender.owner) watchdog.watch(sender.owner);
  }

  /** The watchdog whose Watch takes in this connector's heartbeats, once it is attached. */
  listening(): HeartbeatWatchdog | null {
    return this.receivers.map(each => watchdogAt(each.port)).find(Boolean) ?? null;
  }

  /** A heartbeat travels to the watchdog, which hears it from the sender's component. */
  override async offer(item: unknown, sender: Sender | null = null): Promise<void> {
    for (const receiver of this.chosen(item)) spawn(this.#beat(receiver, item, sender));
  }

  async #beat(receiver: Attachment, item: unknown, sender: Sender | null): Promise<void> {
    await this.elements.transfer.carry(item);
    const watchdog = watchdogAt(receiver.port);
    if (watchdog && sender?.owner) watchdog.heard(sender.owner);
  }
}

/** The heartbeat watchdog an input port belongs to, if it is one. */
function watchdogAt(port: Input): HeartbeatWatchdog | null {
  const owner = componentOf(port);
  return owner instanceof HeartbeatWatchdog ? owner : null;
}
// endregion

// region studio:policy-interface RoutingPolicy
/**
 * How a Dispatch chooses the one receiver of an item; an inline policy of a design fills this in. Every receiver
 * counts as eligible here: failures are what the simulator assumes.
 */
export abstract class RoutingPolicy {
  abstract choose(receivers: Input[], item: unknown): Input | null;

  /** Hears that the wiring bound `receiver` with the weight of its connection. Only a policy that weighs its
   * receivers uses it. */
  bound(receiver: Input, weight: number): void {}

  /** Hears that `receiver` finished an item it was given. Only a policy that asks for feedback uses it. */
  settled(receiver: Input): void {}
}

/** The receiver with the least `measure`, the first of equals; null when there is none. */
function least(receivers: Input[], measure: (receiver: Input) => number): Input | null {
  return receivers.reduce<Input | null>((best, each) => (best === null || measure(each) < measure(best) ? each : best), null);
}
// endregion

// region studio:policy:round-robin RoundRobin
/** Each receiver in turn, starting after the last one chosen. */
export class RoundRobin extends RoutingPolicy {
  last = -1;

  choose(receivers: Input[]): Input | null {
    if (!receivers.length) return null;
    this.last = (this.last + 1) % receivers.length;
    return receivers[this.last];
  }
}
// endregion

// region studio:policy:uniform-random UniformRandom
/** Any receiver, each as likely as the others. */
export class UniformRandom extends RoutingPolicy {
  choose(receivers: Input[]): Input | null {
    return receivers.length ? receivers[Math.floor(Math.random() * receivers.length)] : null;
  }
}
// endregion

// region studio:policy:weighted-random WeightedRandom
/**
 * Any receiver with a positive weight, as likely as its share of the weights. Each weight is its connection's, which
 * the wiring binds (`weight`).
 */
export class WeightedRandom extends RoutingPolicy {
  readonly weights = new Map<Input, number>();

  override bound(receiver: Input, weight: number): void {
    this.weights.set(receiver, weight);
  }

  choose(receivers: Input[]): Input | null {
    const weighted = receivers.filter(each => (this.weights.get(each) ?? 1) > 0);
    let left = Math.random() * weighted.reduce((sum, each) => sum + (this.weights.get(each) ?? 1), 0);
    for (const each of weighted) {
      left -= this.weights.get(each) ?? 1;
      if (left < 0) return each;
    }
    return weighted.at(-1) ?? null;
  }
}
// endregion

// region studio:policy:least-outstanding LeastOutstanding
/** The receiver with the fewest items it was given and has not finished; it hears when one is finished. */
export class LeastOutstanding extends RoutingPolicy {
  readonly outstanding = new Map<Input, number>();

  choose(receivers: Input[]): Input | null {
    const chosen = least(receivers, receiver => this.outstanding.get(receiver) ?? 0);
    if (chosen) this.outstanding.set(chosen, (this.outstanding.get(chosen) ?? 0) + 1);
    return chosen;
  }

  override settled(receiver: Input): void {
    this.outstanding.set(receiver, (this.outstanding.get(receiver) ?? 0) - 1);
  }
}
// endregion

// region studio:policy:least-reported-queue LeastReportedQueue
/** The receiver that reports the shortest queue. */
export class LeastReportedQueue extends RoutingPolicy {
  choose(receivers: Input[]): Input | null {
    return least(receivers, receiver => componentOf(receiver).admitted);
  }
}
// endregion

// region studio:policy:capacity-aware CapacityAware
/** The least loaded of the receivers that can admit the item now. */
export class CapacityAware extends RoutingPolicy {
  choose(receivers: Input[]): Input | null {
    const admissible = receivers.filter(receiver => componentOf(receiver).canAdmit());
    return least(admissible, receiver => {
      const component = componentOf(receiver);
      return component.admitted / (1 + component.waitingPlaces);
    });
  }
}
// endregion

// region studio:platform Platform
/**
 * The platform a design runs on. It is named here and not written out: it gives each host by its name, restarts a
 * component (`restart`), and keeps the time (`clock`).
 */
export interface Platform {
  readonly restart: Restart;
  readonly clock: Clock;
  host(name: string): Host;
}
// endregion

// region studio:host Host
/** A host of the platform: it runs a component with `queue` waiting places, and gives it the platform. Named, not written out. */
export interface Host {
  run<C extends Component>(component: C, options?: { queue?: number }): C;
}
// endregion

// region studio:platform:remote Remote
/** The end of a connector on another host, which the platform reaches over the network. Named, not written out. */
export interface Remote {
  (item: unknown): Promise<void>;
}
// endregion

// region studio:platform:restart Restart
/**
 * Starting a component again: a service of the platform, named and not written out. It returns the component's startup
 * time in milliseconds, after which it serves again.
 */
export interface Restart {
  (component: Component): number;
}
// endregion

// region studio:platform:clock Clock
/**
 * The platform's time, in milliseconds: named, not written out. `after` runs an action later; `timeout` runs one after
 * everything else due at the same instant, so that what arrives exactly at a timeout is in time.
 */
export interface Clock {
  now(): number;
  after(ms: number, action: () => void): void;
  timeout(ms: number, action: () => void): void;
}
// endregion

// region studio:restriction SendsOnlyOver
/** The class of any connector, as a role class lists it. */
export type ConnectorClass = abstract new (...args: never[]) => Connector;

/**
 * The base of every style role class: a component whose outputs may be bound only over the connector classes its role
 * class lists (`sendsOver`; none: it binds no output to a connector), and, where the role's routes say so, only where
 * the caller waits for the reply (`waits`). The check is made where the wiring binds an output; an output bound to
 * nothing may still be declared and sent on. Replying to a call that reached it is always allowed.
 */
export class SendsOnlyOver extends Component {
  protected readonly sendsOver: readonly ConnectorClass[] = [];
  protected readonly waits: boolean | null = null;

  override maySendOver(connector: Connector, phase: Phase = "request"): boolean {
    if (phase === "reply") return true;
    if (!this.sendsOver.some(kind => connector instanceof kind)) return false;
    return this.waits === null || connector.callerWaits() === this.waits;
  }
}
// endregion

// region studio:role:pipes-and-filters/source PipesAndFiltersSource
/** The source role of Pipes and filters: binds its outputs only over Queued or Pipe. */
export class PipesAndFiltersSource extends SendsOnlyOver {
  protected override readonly sendsOver = [Queued, Pipe];
}
// endregion

// region studio:role:pipes-and-filters/filter Filter
/** The filter role of Pipes and filters: binds its outputs only over Queued or Pipe. */
export class Filter extends SendsOnlyOver {
  protected override readonly sendsOver = [Queued, Pipe];
}
// endregion

// region studio:role:pipes-and-filters/sink Sink
/** The sink role of Pipes and filters, Workflow and Fork and join: binds no output to a connector. */
export class Sink extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:brokered-worker/producer BrokeredWorkerProducer
/** The producer role of Brokered worker: binds its outputs only over Queued, BlockingCall, MessageQueue, CallReturn or
 * AsyncCallReturn. */
export class BrokeredWorkerProducer extends SendsOnlyOver {
  protected override readonly sendsOver = [Queued, BlockingCall, MessageQueue, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:brokered-worker/broker Broker
/** The broker role of Brokered worker: binds its outputs only over Queued, Dispatch, BlockingCall, MessageQueue,
 * CompetingQueue, CallReturn or AsyncCallReturn. */
export class Broker extends SendsOnlyOver {
  protected override readonly sendsOver = [
    Queued, Dispatch, BlockingCall, MessageQueue, CompetingQueue, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:brokered-worker/worker Worker
/** The worker role of Brokered worker: binds no output to a connector. */
export class Worker extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:publish-subscribe/publisher Publisher
/** The publisher role of Publish–subscribe: binds its outputs only over Queued or PublishSubscribe. */
export class Publisher extends SendsOnlyOver {
  protected override readonly sendsOver = [Queued, PublishSubscribe];
}
// endregion

// region studio:role:publish-subscribe/subscriber Subscriber
/** The subscriber role of Publish–subscribe: binds no output to a connector. */
export class Subscriber extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:batch-sequential/producer BatchSequentialProducer
/** The producer role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
export class BatchSequentialProducer extends SendsOnlyOver {
  protected override readonly sendsOver = [
    Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin];
}
// endregion

// region studio:role:batch-sequential/gate Gate
/** The gate role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
export class Gate extends SendsOnlyOver {
  protected override readonly sendsOver = [
    Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin];
}
// endregion

// region studio:role:batch-sequential/consumer Consumer
/** The consumer role of Batch sequential and Asynchronous messaging: binds no output to a connector. */
export class Consumer extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:workflow/source WorkflowSource
/** The source role of Workflow: binds its outputs only over Queued, MessageQueue, CompetingQueue, PublishSubscribe,
 * Broadcast, Dispatch, Pipe or CorrelatedJoin. */
export class WorkflowSource extends SendsOnlyOver {
  protected override readonly sendsOver = [
    Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin];
}
// endregion

// region studio:role:fork-join/fork Fork
/** The fork role of Fork and join: binds its outputs only over Broadcast or Queued. */
export class Fork extends SendsOnlyOver {
  protected override readonly sendsOver = [Broadcast, Queued];
}
// endregion

// region studio:role:fork-join/branch Branch
/** The branch role of Fork and join: binds its outputs only over CorrelatedJoin. */
export class Branch extends SendsOnlyOver {
  protected override readonly sendsOver = [CorrelatedJoin];
}
// endregion

// region studio:role:asynchronous-messaging/producer AsynchronousMessagingProducer
/** The producer role of Asynchronous messaging: binds its outputs only over Queued, MessageQueue or CompetingQueue. */
export class AsynchronousMessagingProducer extends SendsOnlyOver {
  protected override readonly sendsOver = [Queued, MessageQueue, CompetingQueue];
}
// endregion

// region studio:role:implicit-invocation/announcer Announcer
/** The announcer role of Implicit invocation: binds its outputs only over PublishSubscribe or Broadcast. */
export class Announcer extends SendsOnlyOver {
  protected override readonly sendsOver = [PublishSubscribe, Broadcast];
}
// endregion

// region studio:role:implicit-invocation/handler Handler
/** The handler role of Implicit invocation: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
export class Handler extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:data-triggered/store DataTriggeredStore
/** The store role of Data-triggered: binds its outputs only over PublishSubscribe or Broadcast. */
export class DataTriggeredStore extends SendsOnlyOver {
  protected override readonly sendsOver = [PublishSubscribe, Broadcast];
}
// endregion

// region studio:role:call-return/caller Caller
/** The caller role of Call–return: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
export class Caller extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:call-return/callee Callee
/** The callee role of Call–return: binds no output to a connector. */
export class Callee extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:client-server/client Client
/** The client role of Client–server, Object / abstract data type and Service-oriented: binds its outputs only over
 * BlockingCall, CallReturn or AsyncCallReturn. */
export class Client extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:client-server/server Server
/** The server role of Client–server: binds no output to a connector. */
export class Server extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:main-subroutine/main Main
/** The main role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where the
 * caller waits for the reply. */
export class Main extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn];
  protected override readonly waits = true;
}
// endregion

// region studio:role:main-subroutine/subroutine Subroutine
/** The subroutine role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where
 * the caller waits for the reply. */
export class Subroutine extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn];
  protected override readonly waits = true;
}
// endregion

// region studio:role:object-oriented/object ObjectOrientedObject
/** The object role of Object / abstract data type: binds its outputs only over BlockingCall, CallReturn or
 * AsyncCallReturn. */
export class ObjectOrientedObject extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:service-oriented/registry Registry
/** The registry role of Service-oriented: binds no output to a connector. */
export class Registry extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:service-oriented/provider Provider
/** The provider role of Service-oriented: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
export class Provider extends SendsOnlyOver {
  protected override readonly sendsOver = [BlockingCall, CallReturn, AsyncCallReturn];
}
// endregion

// region studio:role:blackboard/board Board
/** The board role of Blackboard: binds its outputs only over PublishSubscribe or Broadcast. */
export class Board extends SendsOnlyOver {
  protected override readonly sendsOver = [PublishSubscribe, Broadcast];
}
// endregion

// region studio:role:model-view-controller/model Model
/** The model role of Model–View–Controller: binds its outputs only over PublishSubscribe or Broadcast. */
export class Model extends SendsOnlyOver {
  protected override readonly sendsOver = [PublishSubscribe, Broadcast];
}
// endregion

// region studio:role:microservice/store MicroserviceStore
/** The store role of Microservices: binds no output to a connector. */
export class MicroserviceStore extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:broker/service Service
/** The service role of Broker: binds no output to a connector. */
export class Service extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

// region studio:role:industrial-edge/cloud Cloud
/** The cloud role of Industrial edge: binds no output to a connector. */
export class Cloud extends SendsOnlyOver {
  protected override readonly sendsOver = [];
}
// endregion

/** What a watchdog does on a missed check: restart the component, or only report it. */
export type OnFailure = "restart" | "report";

/** One ping a ping/echo watchdog sent to one component, in one of its serving periods. */
export interface Check {
  readonly component: Component;
  readonly ping: unknown;
  readonly serving: object | null;
  echoed: boolean;
  judged: boolean;
}

// region studio:watchdog:ping-echo PingEchoWatchdog
/**
 * A ping/echo watchdog: its Watch pings each watched component every `intervalMs` over its PingEcho connector, and
 * judges each ping once, `timeoutMs` after sending it. An echo that has arrived by then, even exactly then, passes the
 * check; otherwise the check is missed and the component is suspected. With onFailure "restart" the Watch restarts it
 * through the platform and sends it no ping for its startup time, its grace period, so that no restart loop follows;
 * with "report" it only reports, keeps pinging every round, and trusts the component again after its next echo in
 * time. The Watch sends and takes in its messages itself: its input has no handler.
 */
export class PingEchoWatchdog extends Component {
  readonly intervalMs: number;
  readonly timeoutMs: number;
  readonly onFailure: OnFailure;
  readonly suspected = new Set<Component>();
  /** The Watch's input. Its connector hands it each echo with the ping it answers (`echoed`). */
  readonly takeIn: Input<unknown> = watchInput(this);
  readonly #ping: () => unknown;
  readonly #watched: Component[] = [];
  readonly #grace = new Map<Component, number>();
  #connector: PingEcho | null = null;

  constructor({ ping, intervalMs, timeoutMs, onFailure = "restart" }:
    { ping: () => unknown, intervalMs: number, timeoutMs: number, onFailure?: OnFailure }) {
    super();
    this.#ping = ping;
    this.intervalMs = intervalMs;
    this.timeoutMs = timeoutMs;
    this.onFailure = onFailure;
  }

  uses(connector: PingEcho): void {
    this.#connector = connector;
  }

  watch(component: Component): void {
    if (!this.#watched.includes(component)) this.#watched.push(component);
  }

  /** When it begins serving, it trusts everyone and starts a round. */
  override began(): void {
    super.began();
    this.suspected.clear();
    this.#grace.clear();
    this.#round(this.serving);
  }

  /** While it does not serve, it does nothing and forgets what it knew. */
  override stopped(): void {
    super.stopped();
    this.suspected.clear();
  }

  #round(serving: object | null): void {
    if (this.serving !== serving) return;
    const { clock } = this.platform!;
    for (const component of this.#watched) {
      if (clock.now() < (this.#grace.get(component) ?? 0)) continue; // in its grace period after a restart
      const check: Check = { component, ping: this.#ping(), serving, echoed: false, judged: false };
      this.sendPing(check);
      clock.timeout(this.timeoutMs, () => this.#judge(check));
    }
    clock.after(this.intervalMs, () => this.#round(serving));
  }

  /** One ping to one watched component, over the watchdog's PingEcho connector. */
  sendPing(check: Check): void {
    this.#connector?.ping(check);
  }

  /** An echo reached the Watch. One for an earlier serving period, or after the judgment, is ignored. */
  echoed(check: Check): void {
    if (check.serving === this.serving && !check.judged) check.echoed = true;
  }

  #judge(check: Check): void {
    if (check.serving !== this.serving) return;
    check.judged = true;
    if (check.echoed) {
      this.suspected.delete(check.component);
      return;
    }
    this.suspected.add(check.component);
    if (this.onFailure === "restart") {
      const startupMs = this.platform!.restart(check.component);
      this.#grace.set(check.component, this.platform!.clock.now() + startupMs);
    }
  }
}
// endregion

// region studio:watchdog:heartbeat HeartbeatWatchdog
/**
 * A heartbeat watchdog: its Watch keeps one timer per watched component. Each heartbeat that arrives sets that
 * component's timer to `timeoutMs` and trusts it; when the Watch begins serving, every timer is set to `timeoutMs`.
 * When a timer runs out, the component is suspected. With onFailure "restart" the Watch restarts it through the
 * platform and sets its timer to the component's startup time plus the timeout; with "report" it sets the timer to the
 * timeout again and trusts the component after its next heartbeat. The interval is the one its watched components'
 * Heartbeat routines send at.
 */
export class HeartbeatWatchdog extends Component {
  readonly intervalMs: number;
  readonly timeoutMs: number;
  readonly onFailure: OnFailure;
  readonly suspected = new Set<Component>();
  /** The Watch's input. Its connector hands it each heartbeat with its sender (`heard`). */
  readonly takeIn: Input<unknown> = watchInput(this);
  readonly #watched: Component[] = [];
  readonly #deadline = new Map<Component, number>();

  constructor({ intervalMs, timeoutMs, onFailure = "restart" }: { intervalMs: number, timeoutMs: number, onFailure?: OnFailure }) {
    super();
    this.intervalMs = intervalMs;
    this.timeoutMs = timeoutMs;
    this.onFailure = onFailure;
  }

  watch(component: Component): void {
    if (!this.#watched.includes(component)) this.#watched.push(component);
  }

  /** When it begins serving, it trusts everyone and sets every timer to the timeout. */
  override began(): void {
    super.began();
    this.suspected.clear();
    for (const component of this.#watched) this.#setTimer(component, this.timeoutMs);
  }

  /** While it does not serve, it does nothing and forgets what it knew. */
  override stopped(): void {
    super.stopped();
    this.suspected.clear();
  }

  /** A heartbeat reached the Watch: the component is trusted, and its timer is set anew. */
  heard(component: Component): void {
    if (!this.serving) return;
    this.watch(component);
    this.suspected.delete(component);
    this.#setTimer(component, this.timeoutMs);
  }

  #setTimer(component: Component, ms: number): void {
    const { clock } = this.platform!;
    const { serving } = this;
    this.#deadline.set(component, clock.now() + ms);
    clock.timeout(ms, () => this.#expire(component, serving));
  }

  #expire(component: Component, serving: object | null): void {
    if (this.serving !== serving || this.platform!.clock.now() < this.#deadline.get(component)!) return; // a later heartbeat moved the timer
    this.suspected.add(component);
    const startupMs = this.onFailure === "restart" ? this.platform!.restart(component) : 0;
    this.#setTimer(component, startupMs + this.timeoutMs);
  }
}
// endregion
