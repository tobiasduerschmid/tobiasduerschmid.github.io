// Contract tests of the TypeScript Studio framework: the same cases as the Python framework's test_connectors.py.
// Each connector class must keep the contract that docs/architecture-studio.md states under "Connector semantics",
// the contracts the engine's tests check for the simulator. Run with `npm run check:architecture-studio-code`.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFramework } from './load-framework.mjs';

const {
  AsyncCallReturn, BlockingCall, Broadcast, Buffer, CallReturn, CallTimedOut, CompetingQueue, Component, Connector,
  CorrelatedJoin, Deliver, Dispatch, Distribute, MessageQueue, Output, Pipe, PublishSubscribe, Queued, Reply, Role,
  RoundRobin, Transfer,
} = await loadFramework();

const notice = (text, facts = {}) => ({ text, requestId: 0, ...facts });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Let every task that can run do so. */
const settle = (ms = 30) => sleep(ms);

/** Wait until `condition()` holds, letting other tasks run in between. */
async function until(condition, ms = 5000) {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Still not true after ${ms} ms: ${condition}`);
    await new Promise(resolve => setImmediate(resolve));
  }
}

/** A promise that resolves once `open()` is called. */
function gate() {
  let open;
  const opened = new Promise(resolve => { open = resolve; });
  return { opened, open };
}

/** Records what it receives. `hold` keeps it busy with one item, so it cannot admit another, until `free`. */
class Sink extends Component {
  received = [];
  #free = gate();

  async onItem(item) {
    this.received.push(item);
  }

  async onHold() {
    await this.#free.opened;
  }

  hold() {
    this.#free = gate();
    this.admit(this.onHold, null);
  }

  free() {
    this.#free.open();
  }

  texts() {
    return this.received.map(item => item.text);
  }
}

/** Takes `workMs` per item, and records what it took. */
class Worker extends Component {
  taken = [];

  constructor(workMs) {
    super();
    this.workMs = workMs;
  }

  async onItem(item) {
    this.taken.push(item.text);
    await sleep(this.workMs);
  }
}

class Caller extends Component {
  request = Output(this);
  replies = [];
  sent = false;

  async onStart(item) {
    await this.request(item);
    this.sent = true;
  }

  async onReply(reply) {
    this.replies.push(reply);
  }
}

/** Replies to each request once its gate is open, after `workMs`; or never, when it does not answer. */
class Callee extends Component {
  reply = Output(this);
  go = gate();

  constructor({ answers = true, workMs = 10 } = {}) {
    super();
    this.answers = answers;
    this.workMs = workMs;
    this.go.open();
  }

  async onRequest(request) {
    await this.go.opened;
    if (!this.answers) return;
    await sleep(this.workMs);
    await this.reply(notice(`re: ${request.text}`));
  }
}

/** A callee that hands each request to a helper and replies when the helper sends it back. */
class Relaying extends Component {
  reply = Output(this);
  forward = Output(this);
  backs = 0;

  async onRequest(request) {
    await this.forward(request);
  }

  async onBack(request) {
    await this.reply(notice(`re: ${request.text}`));
    this.backs += 1;
  }
}

/** Sends back what it receives, except an item whose text is `ignored`. */
class Echo extends Component {
  back = Output(this);

  constructor(ignored = null) {
    super();
    this.ignored = ignored;
  }

  async onItem(item) {
    if (item.text !== this.ignored) await this.back(item);
  }
}

/** A callee that sets a timer for each request and replies when it fires. */
class Later extends Component {
  reply = Output(this);

  async onRequest() {
    this.after(5, this.onLater);
  }

  async onLater() {
    await this.reply(notice('re: later'));
  }
}

function wiredCall(call, callers, callee) {
  for (const caller of callers) {
    call.caller.attach(caller.request);
    call.return_.attach(caller.onReply);
  }
  call.callee.attach(callee.onRequest);
  call.response.attach(callee.reply);
}

/** Whether `promise` has settled by now. */
function tracked(promise) {
  const state = { done: false };
  promise.then(() => { state.done = true; });
  return state;
}

test('a full pipe blocks its writer until its reader takes an item', async () => {
  const pipe = new Pipe({ capacity: 1 });
  const writer = Output();
  const reader = new Sink();
  pipe.writer.attach(writer);
  pipe.reader.attach(reader.onItem);
  reader.hold();
  await writer(notice('a'));
  const second = writer(notice('b'));
  const state = tracked(second);
  await settle();
  assert.equal(state.done, false, 'the pipe holds a until its reader takes it, so the writer of b waits');
  reader.free();
  await second;
  await until(() => reader.received.length === 2);
  assert.deepEqual(reader.texts(), ['a', 'b']);
});

test('an item waits for a reader that is not attached yet', async () => {
  const pipe = new Pipe();
  const writer = Output();
  const reader = new Sink();
  pipe.writer.attach(writer);
  await writer(notice('early'));
  await settle();
  assert.equal(pipe.elements.shared.held, 1, 'the pipe holds the item while it has no reader');
  pipe.reader.attach(reader.onItem);
  await until(() => reader.received.length > 0);
  assert.deepEqual(reader.texts(), ['early']);
});

test('a full queue that drops loses the item offered while full', async () => {
  const queue = new MessageQueue({ capacity: 1 });
  const producer = Output();
  const consumer = new Sink();
  queue.producer.attach(producer);
  queue.consumer.attach(consumer.onItem);
  consumer.hold();
  await producer(notice('kept'));
  await producer(notice('dropped'));
  consumer.free();
  await until(() => consumer.received.length > 0);
  await settle();
  assert.deepEqual(consumer.texts(), ['kept']);
});

test('a polling queue asks again without being told of room', async () => {
  const queue = new MessageQueue(); // Deliver polls every millisecond
  const producer = Output();
  const consumer = new Sink();
  queue.producer.attach(producer);
  queue.consumer.attach(consumer.onItem);
  consumer.hold();
  await producer(notice('job'));
  await settle(20);
  assert.equal(consumer.admitted, 1, 'a busy consumer admits nothing');
  consumer.waitingPlaces = 1; // room appears, and nothing signals it
  await until(() => consumer.admitted === 2);
  consumer.free();
});

test('each item goes to exactly one consumer, and the consumers share the work', async () => {
  const queue = new CompetingQueue({ capacity: 8 });
  const producer = Output();
  const consumers = [new Sink(), new Sink(), new Sink()];
  queue.producer.attach(producer);
  for (const consumer of consumers) queue.consumer.attach(consumer.onItem);
  for (let index = 0; index < 6; index += 1) await producer(notice(String(index)));
  await until(() => consumers.reduce((sum, consumer) => sum + consumer.received.length, 0) === 6);
  await settle();
  assert.deepEqual(consumers.flatMap(consumer => consumer.texts()).sort(), ['0', '1', '2', '3', '4', '5']);
  assert.ok(consumers.every(consumer => consumer.received.length > 0));
});

test('an item binds only to a consumer that admits it', async () => {
  const queue = new CompetingQueue();
  const producer = Output();
  const [first, second] = [new Sink(), new Sink()];
  queue.producer.attach(producer);
  queue.consumer.attach(first.onItem);
  queue.consumer.attach(second.onItem);
  first.hold();
  second.hold();
  await producer(notice('job'));
  await settle();
  second.free();
  await until(() => second.received.length > 0);
  assert.deepEqual(second.texts(), ['job'], 'the first consumer to have room takes the item');
  assert.deepEqual(first.texts(), []);
});

test('in a burst a busy slow consumer takes no second item while a fast one is free', async () => {
  const queue = new CompetingQueue();
  const producer = Output();
  const [slow, fast] = [new Worker(300), new Worker(5)];
  queue.producer.attach(producer);
  queue.consumer.attach(slow.onItem);
  queue.consumer.attach(fast.onItem);
  for (const text of 'abcd') await producer(notice(text));
  await until(() => slow.taken.length + fast.taken.length === 4);
  assert.deepEqual(slow.taken, ['a'], 'an item binds only when its consumer admits it');
  assert.deepEqual(fast.taken, ['b', 'c', 'd']);
});

test('a consumer that cannot admit on arrival returns the item, and the next ready one gets it', async () => {
  const queue = new CompetingQueue({ delayMs: 20 });
  const producer = Output();
  const [first, second] = [new Sink(), new Sink()];
  queue.producer.attach(producer);
  queue.consumer.attach(first.onItem);
  queue.consumer.attach(second.onItem);
  await producer(notice('job'));
  await sleep(5);
  first.hold(); // the first consumer was chosen, and is busy by the time the item arrives
  try {
    await until(() => second.received.length > 0, 1000);
  } finally {
    first.free(); // so that a held item cannot keep the test running
  }
  assert.deepEqual(second.texts(), ['job']);
  assert.deepEqual(first.texts(), []);
});

test('a full buffer that drops the oldest keeps the newest items', async () => {
  const latest = new Connector([new Buffer({ scope: 'shared', capacity: 2, whenFull: 'drop-oldest' }),
    new Distribute({ to: 'one-ready' }), new Transfer(), new Deliver({ whenBusy: 'poll', retryMs: 1 })]);
  const writer = Output();
  const reader = new Sink();
  new Role(latest, 'input').attach(writer);
  new Role(latest, 'output').attach(reader.onItem);
  reader.hold();
  for (const text of 'abc') {
    await writer(notice(text));
    await settle(5);
  }
  reader.free();
  await until(() => reader.received.length === 2);
  await settle();
  assert.deepEqual(reader.texts(), ['b', 'c']);
});

test('an item no subscriber matches settles at once and blocks none behind it', async () => {
  const channel = new Connector([new Buffer({ scope: 'shared', capacity: 4 }), new Distribute({ to: 'matching' }),
    new Buffer({ scope: 'receiver', capacity: 2 }), new Transfer(), new Deliver({ whenBusy: 'wait' })]);
  const publisher = Output();
  const urgent = new Sink();
  new Role(channel, 'input').attach(publisher);
  new Role(channel, 'output').attach(urgent.onItem, { match: 'urgent' });
  await publisher(notice('routine', { requestClass: 'daily' }));
  await publisher(notice('fire', { requestClass: 'urgent' }));
  await until(() => urgent.received.length > 0);
  assert.deepEqual(urgent.texts(), ['fire']);
  await until(() => channel.elements.shared.held === 0);
});

test('one-ready counts a receiver buffer with room as ready', async () => {
  const lanes = new Connector([new Buffer({ scope: 'shared', capacity: 4 }), new Distribute({ to: 'one-ready' }),
    new Buffer({ scope: 'receiver', capacity: 2 }), new Transfer(), new Deliver({ whenBusy: 'wait' })]);
  const writer = Output();
  const readers = [new Sink(), new Sink()];
  new Role(lanes, 'input').attach(writer);
  for (const reader of readers) {
    new Role(lanes, 'output').attach(reader.onItem);
    reader.hold();
  }
  await writer(notice('job'));
  await settle();
  assert.equal(lanes.elements.shared.held, 0, 'a receiver buffer with room took the item');
  for (const reader of readers) reader.free();
  await until(() => readers.some(reader => reader.received.length > 0));
  await settle();
  assert.deepEqual(readers.flatMap(reader => reader.texts()), ['job']);
});

test('with every receiver buffer full the head waits in the shared buffer', async () => {
  const lanes = new Connector([new Buffer({ scope: 'shared', capacity: 4 }), new Distribute({ to: 'one-ready' }),
    new Buffer({ scope: 'receiver', capacity: 1 }), new Transfer(), new Deliver({ whenBusy: 'wait' })]);
  const writer = Output();
  const reader = new Sink();
  new Role(lanes, 'input').attach(writer);
  new Role(lanes, 'output').attach(reader.onItem);
  reader.hold();
  await writer(notice('a'));
  await writer(notice('b'));
  await settle();
  assert.equal(lanes.elements.shared.held, 1, 'b waits for room in the receiver buffer');
  reader.free();
  await until(() => reader.received.length === 2);
  assert.deepEqual(reader.texts(), ['a', 'b']);
});

test('a setting no element takes is ignored, as the engine ignores it', () => {
  assert.equal(new PublishSubscribe({ capacity: 3, timeoutMs: 5 }).elements.shared, undefined);
  assert.equal(new Broadcast({ retryMs: 5 }).elements.deliver.retryMs, null);
  assert.equal(new Pipe({ timeoutMs: 5, capacity: 2 }).elements.shared.capacity, 2);
});

test('matching subscribers and subscribers without a match get a copy', async () => {
  const channel = new PublishSubscribe();
  const publisher = Output();
  const [urgent, daily, everything] = [new Sink(), new Sink(), new Sink()];
  channel.publisher.attach(publisher);
  channel.subscriber.attach(urgent.onItem, { match: 'urgent' });
  channel.subscriber.attach(daily.onItem, { match: 'daily' });
  channel.subscriber.attach(everything.onItem);
  await publisher(notice('fire', { requestClass: 'urgent' }));
  await until(() => urgent.received.length > 0 && everything.received.length > 0);
  await settle();
  assert.deepEqual(urgent.texts(), ['fire']);
  assert.deepEqual(daily.texts(), []);
  assert.deepEqual(everything.texts(), ['fire']);
});

test('every receiver gets a copy, and a busy one loses only its own', async () => {
  const channel = new Broadcast({ delayMs: 1 });
  const sender = Output();
  const busy = new Sink();
  const receivers = [new Sink(), new Sink()];
  channel.sender.attach(sender);
  for (const receiver of [busy, ...receivers]) channel.receiver.attach(receiver.onItem);
  busy.hold();
  await sender(notice('news'));
  await until(() => receivers.every(receiver => receiver.received.length > 0));
  assert.deepEqual(receivers.map(receiver => receiver.texts()), [['news'], ['news']]);
  assert.deepEqual(busy.texts(), []);
});

test('the reply returns only to its caller, which waits for it', async () => {
  const call = new CallReturn({ timeoutMs: 500 });
  const [first, second] = [new Caller(), new Caller()];
  wiredCall(call, [first, second], new Callee());
  await first.admit(first.onStart, notice('ping')).done;
  await until(() => first.replies.length > 0);
  await settle();
  assert.deepEqual(first.replies.map(reply => reply.text), ['re: ping']);
  assert.deepEqual(second.replies, []);
});

test('a call not answered in time raises', async () => {
  const call = new CallReturn({ timeoutMs: 20 });
  const caller = new Caller();
  wiredCall(call, [caller], new Callee({ answers: false }));
  await assert.rejects(caller.request(notice('ping')), CallTimedOut);
});

test('the timeout counts from the request, including its transfer', async () => {
  const call = new CallReturn({ timeoutMs: 30, delayMs: 25 });
  const caller = new Caller();
  wiredCall(call, [caller], new Callee({ workMs: 15 }));
  await assert.rejects(caller.request(notice('ping')), CallTimedOut);
});

test('an asynchronous caller continues and gets the reply later at its return port', async () => {
  const call = new AsyncCallReturn();
  const caller = new Caller();
  const callee = new Callee();
  callee.go = gate();
  wiredCall(call, [caller], callee);
  caller.admit(caller.onStart, notice('ping'));
  await until(() => caller.sent);
  assert.deepEqual(caller.replies, []);
  callee.go.open();
  await until(() => caller.replies.length > 0);
  assert.deepEqual(caller.replies.map(reply => reply.text), ['re: ping']);
});

test('a callee that replies after a round trip through a helper still answers its caller', async () => {
  const call = new CallReturn({ timeoutMs: 1000 });
  const [caller, callee, helper] = [new Caller(), new Relaying(), new Echo()];
  wiredCall(call, [caller], callee);
  callee.forward.connect(Queued, helper.onItem);
  helper.back.connect(Queued, callee.onBack);
  await caller.admit(caller.onStart, notice('ping')).done;
  await until(() => caller.replies.length > 0);
  assert.deepEqual(caller.replies.map(reply => reply.text), ['re: ping']);
});

test('a callee that replies from a timer still answers its caller', async () => {
  const call = new CallReturn({ timeoutMs: 1000 });
  const [caller, callee] = [new Caller(), new Later()];
  wiredCall(call, [caller], callee);
  await caller.admit(caller.onStart, notice('ping')).done;
  await until(() => caller.replies.length > 0);
  assert.deepEqual(caller.replies.map(reply => reply.text), ['re: later']);
});

test('three calls one after another through a helper are each answered', async () => {
  const call = new CallReturn({ timeoutMs: 1000 });
  const [caller, callee, helper] = [new Caller(), new Relaying(), new Echo()];
  wiredCall(call, [caller], callee);
  callee.forward.connect(Queued, helper.onItem);
  helper.back.connect(Queued, callee.onBack);
  for (const text of ['ping0', 'ping1', 'ping2']) await caller.admit(caller.onStart, notice(text)).done;
  await until(() => caller.replies.length === 3);
  assert.deepEqual(caller.replies.map(reply => reply.text), ['re: ping0', 're: ping1', 're: ping2']);
});

test('a request reaches several callees at once', async () => {
  const call = new Connector([new Distribute({ to: 'all' }), new Transfer({ delayMs: 150 }), new Deliver({ whenBusy: 'reject' }),
    new Reply({ timeoutMs: 1000, callerWaits: false })]);
  const asker = Output(new Sink());
  const callees = [new Sink(), new Sink()];
  new Role(call, 'input').attach(asker);
  for (const callee of callees) new Role(call, 'output').attach(callee.onItem);
  const sent = Date.now();
  await asker(notice('ask'));
  const continued = Date.now() - sent;
  await until(() => callees.every(callee => callee.received.length === 1));
  assert.ok(continued < 250, `the two transfers of 150 ms overlap, so the caller continues after one of them, not ${continued} ms`);
});

test('a reply whose way passes through a pipe still answers each call', async () => {
  const [call, pipe] = [new CallReturn({ timeoutMs: 1000 }), new Pipe()];
  const [caller, callee, helper] = [new Caller(), new Relaying(), new Echo()];
  wiredCall(call, [caller], callee);
  pipe.writer.attach(callee.forward);
  pipe.reader.attach(helper.onItem);
  helper.back.connect(Queued, callee.onBack);
  for (const text of ['ping0', 'ping1', 'ping2']) await caller.admit(caller.onStart, notice(text)).done;
  await until(() => caller.replies.length === 3);
  assert.deepEqual(caller.replies.map(reply => reply.text), ['re: ping0', 're: ping1', 're: ping2']);
});

test('an unrelated item on the way through a pipe does not settle a pending call', async () => {
  const [call, pipe] = [new AsyncCallReturn({ timeoutMs: 2000 }), new Pipe()];
  const [caller, callee, helper] = [new Caller(), new Relaying(), new Echo('ping')]; // the call stays pending
  wiredCall(call, [caller], callee);
  pipe.writer.attach(callee.forward);
  pipe.reader.attach(helper.onItem);
  helper.back.connect(Queued, callee.onBack);
  caller.admit(caller.onStart, notice('ping'));
  await until(() => caller.sent);
  await callee.forward(notice('noise')); // part of no call, on the way the request took
  await until(() => callee.backs === 1);
  await settle(100);
  assert.deepEqual(caller.replies, [], "the callee's reply to the noise settles no call");
});

test('an output without its owner cannot call', () => {
  Output().connect(BlockingCall, new Sink().onItem); // a blocking call settles at the sender, and needs no owner
  assert.throws(() => new CallReturn().caller.attach(Output()), { name: 'TypeError', message: /Output\(this\)/ });
});

test('a handler that fails is reported, not lost', async () => {
  class Faulty extends Component {
    async onItem() {
      throw new Error('this handler fails');
    }
  }
  const reported = [];
  const { error } = console;
  console.error = failure => reported.push(String(failure?.message ?? failure));
  try {
    const faulty = new Faulty();
    faulty.admit(faulty.onItem, notice('x'));
    await until(() => reported.length > 0);
  } finally {
    console.error = error;
  }
  assert.deepEqual(reported, ['this handler fails']);
});

test('a line is only one of the three line modes', () => {
  assert.throws(() => Output().connect(Pipe, new Sink().onItem), { name: 'TypeError', message: /Pipe is no line/ });
});

/** A join with two branches and one receiver. */
function joined(timeoutMs) {
  const join = new CorrelatedJoin({ timeoutMs });
  const [left, right] = [Output(), Output()];
  const receiver = new Sink();
  join.branch.attach(left);
  join.branch.attach(right);
  join.complete.attach(receiver.onItem);
  return { left, right, receiver };
}

test('one release per request once every branch arrived', async () => {
  const { left, right, receiver } = joined(50);
  await left(notice('left', { requestId: 1 }));
  await settle();
  assert.deepEqual(receiver.received, []);
  await right(notice('right', { requestId: 1 }));
  await until(() => receiver.received.length > 0);
  // The document gives the complete role the branches' event type: the join releases one item of it, the one that
  // completed the set.
  assert.deepEqual(receiver.texts(), ['right']);

  await left(notice('late', { requestId: 2 }));
  await sleep(80);
  await right(notice('late', { requestId: 2 }));
  await settle();
  assert.equal(receiver.received.length, 1, 'a set still incomplete at the timeout is dropped');
});

/** Replies of a design whose event types form a hierarchy: Stored and Failed are Replies, TimedOut is a Failed. */
class ReplyEvent { constructor(facts = {}) { Object.assign(this, facts); } }
class Stored extends ReplyEvent {}
class Failed extends ReplyEvent {}
class TimedOut extends Failed {}

test('branches of different event types release one event of their join', async () => {
  const { left, right, receiver } = joined(200);
  await left(new Stored({ requestId: 3, requestClass: 'photo' }));
  await right(new TimedOut({ requestId: 3, requestClass: 'photo' }));
  await until(() => receiver.received.length > 0);
  const [released] = receiver.received;
  assert.equal(released.constructor, ReplyEvent, 'Stored and TimedOut are both Replies, and nothing more specific');
  assert.deepEqual([released.requestId, released.requestClass], [3, 'photo']);

  await left(new Failed({ requestId: 4 }));
  await right(new TimedOut({ requestId: 4 }));
  await until(() => receiver.received.length > 1);
  assert.equal(receiver.received[1].constructor, Failed, 'a TimedOut is a Failed, so the join is Failed');
});

test('branches with no one join release an event of the role that delivers', async () => {
  const { alsoIs } = await loadFramework();
  class Large extends ReplyEvent {}
  class LargeFailure extends Large {}
  class LargeAlarm extends Large {}
  class Odd extends LargeFailure {}
  class Even extends LargeFailure {}
  alsoIs(Odd, LargeAlarm);
  alsoIs(Even, LargeAlarm);
  // Odd and Even are both a LargeFailure and a LargeAlarm, neither of which is the other: no one join.
  const join = new CorrelatedJoin({ timeoutMs: 200 });
  const [left, right] = [Output(), Output()];
  const receiver = new Sink();
  join.branch.attach(left);
  join.branch.attach(right);
  join.complete.attach(receiver.onItem, { event: Large });
  await left(new Odd({ requestId: 5, requestClass: 'photo' }));
  await right(new Even({ requestId: 5, requestClass: 'photo' }));
  await until(() => receiver.received.length > 0);
  const [released] = receiver.received;
  assert.equal(released.constructor, Large, 'the complete role carries Large');
  assert.deepEqual([released.requestId, released.requestClass], [5, 'photo']);
});

test('alsoIs gives an event type a further parent that instanceof sees', async () => {
  const { alsoIs } = await loadFramework();
  class Large {}
  class Alert {}
  class LargeAlert extends Large {}
  class Urgent extends LargeAlert {}
  alsoIs(LargeAlert, Alert);
  assert.ok(new LargeAlert() instanceof Alert && new Urgent() instanceof Alert, 'a further parent, also for subtypes');
  assert.ok(new LargeAlert() instanceof Large, 'the class it extends still holds');
  assert.ok(!(new Large() instanceof Alert), 'the parent does not make its other subtypes an Alert');
});

test('a set is complete when every branch arrived, not when enough items did', async () => {
  const { left, receiver } = joined(200);
  await left(notice('left', { requestId: 7 }));
  await left(notice('left again', { requestId: 7 }));
  await settle();
  assert.deepEqual(receiver.received, [], 'one branch twice is not every branch');
});

test('an item without a request id is refused at a join', async () => {
  const { Join } = await loadFramework();
  assert.throws(() => new Join().arrive('left', { text: 'loose' }, ['left', 'right']), TypeError);
});

test('a request id used again starts a set of its own with its own timeout', async () => {
  const { left, right, receiver } = joined(200);
  await left(notice('first', { requestId: 1 }));
  await right(notice('first', { requestId: 1 }));
  await sleep(150);
  await left(notice('second', { requestId: 1 }));
  await sleep(100); // the first set's timer has fired by now; the second set is still open
  await right(notice('second', { requestId: 1 }));
  await until(() => receiver.received.length === 2);
});

test('a queued connection gives every receiver its copy, and the sender continues', async () => {
  const output = Output();
  const [first, second] = [new Sink(), new Sink()];
  output.connect(Queued, first.onItem);
  output.connect(Queued, second.onItem, { delayMs: 5 });
  await output(notice('copy'));
  assert.deepEqual(second.texts(), [], 'the sender continues before the delayed copy arrives');
  await until(() => first.received.length > 0 && second.received.length > 0);
  assert.deepEqual([first.texts(), second.texts()], [['copy'], ['copy']]);
});

test('a dispatch hands each item to one receiver by its routing policy', async () => {
  const output = Output(null, { routing: new RoundRobin() });
  const workers = [new Sink(), new Sink()];
  for (const worker of workers) {
    worker.waitingPlaces = 4; // as a host running it with { queue: 4 }
    output.connect(Dispatch, worker.onItem);
  }
  for (let index = 0; index < 4; index += 1) await output(notice(String(index)));
  await until(() => workers.every(worker => worker.received.length === 2));
  assert.deepEqual(workers.map(worker => worker.texts()), [['0', '2'], ['1', '3']]);
});

test('a blocking call waits until the callee has handled the item', async () => {
  const output = Output();
  const callee = new Sink();
  output.connect(BlockingCall, callee.onHold);
  const call = output(notice('work'));
  const state = tracked(call);
  await settle();
  assert.equal(state.done, false);
  callee.free();
  await call;
});
