// Contract tests of the style role classes of the TypeScript Studio framework: the same cases as the Python
// framework's test_styles.py. A role class derives directly from the shared base SendsOnlyOver. An output knows its owner,
// and the place where the wiring binds it (`Output.connect`, a connector's `addSender`) asks the owner whether it may
// send over that connector: only over the connectors its style's allow-routes rules permit the role, and, where a
// route says so, only where the caller waits for the reply. Replying to a call is always allowed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFramework } from './load-framework.mjs';

const {
  AsyncCallReturn, BlockingCall, CallReturn, Callee, Component, Connector, Deliver, Dispatch, Filter, Main, Output,
  Pipe, PublishSubscribe, Queued, SendsOnlyOver, Sink, Transfer, WeightedRandom,
} = await loadFramework();

class Stage extends Filter {
  done = Output(this);

  async onTake(item) {
    await this.done(item);
  }
}

class Archive extends Sink {
  written = Output(this);
}

class Lookup extends Callee {
  found = Output(this);
}

class Program extends Main {
  call = Output(this);
}

class Plain extends Component {
  out = Output(this);
  received = [];

  async onTake(item) {
    this.received.push(item);
  }
}

/** A connector class of a design: the Studio checks it by its elements, a role class refuses it. */
class OwnPipe extends Connector {
  constructor() {
    super([new Transfer(), new Deliver({ whenBusy: 'reject' })]);
  }
}

test('a role class derives directly from the shared base', () => {
  assert.equal(Object.getPrototypeOf(Filter), SendsOnlyOver);
  assert.equal(Object.getPrototypeOf(Sink), SendsOnlyOver);
});

test('a filter binds its outputs over a pipe or a queued line', () => {
  const stage = new Stage();
  new Pipe().writer.attach(stage.done);
  stage.done.connect(Queued, new Stage().onTake);
  assert.equal(stage.done.sinks.length, 2);
});

test('a filter refuses any other connector', () => {
  const stage = new Stage();
  assert.throws(() => new PublishSubscribe().publisher.attach(stage.done),
    { name: 'TypeError', message: 'A Stage may not send over PublishSubscribe.' });
  assert.throws(() => stage.done.connect(Dispatch, new Stage().onTake), TypeError);
  assert.throws(() => new OwnPipe().addSender(stage.done), TypeError);
  assert.deepEqual(stage.done.sinks, []);
});

test('a sink binds no output to a connector', () => {
  const archive = new Archive();
  assert.throws(() => archive.written.connect(Queued, new Plain().onTake), TypeError);
  assert.throws(() => new Pipe().writer.attach(archive.written), TypeError);
});

test('a callee that binds no output still replies to its call', () => {
  const lookup = new Lookup();
  new CallReturn().response.attach(lookup.found);
  assert.equal(lookup.found.sinks.length, 1);
  assert.throws(() => new CallReturn().caller.attach(lookup.found), TypeError);
});

test('a main program calls only where it waits for the reply', () => {
  const program = new Program();
  program.call.connect(BlockingCall, new Plain().onTake);
  new CallReturn().caller.attach(program.call);
  assert.throws(() => new AsyncCallReturn().caller.attach(program.call), TypeError);
  assert.throws(() => new CallReturn({ blocking: false }).caller.attach(program.call), TypeError);
});

test('a plain component and an output without owner are not restricted', () => {
  const plain = new Plain();
  plain.out.connect(Dispatch, new Plain().onTake);
  Output().connect(Dispatch, new Plain().onTake);
  assert.equal(plain.out.sinks.length, 1);
});

test('a weighted dispatch reads each weight from its binding', async () => {
  const sender = Output(null, { routing: new WeightedRandom() });
  const [never, always] = [new Plain(), new Plain()];
  never.waitingPlaces = 100;
  always.waitingPlaces = 100;
  sender.connect(Dispatch, never.onTake, { weight: 0 });
  sender.connect(Dispatch, always.onTake, { weight: 2 });
  for (let index = 0; index < 20; index += 1) await sender(String(index));
  const deadline = Date.now() + 5000;
  while (always.received.length < 20 && Date.now() < deadline) await new Promise(resolve => setImmediate(resolve));
  assert.equal(always.received.length, 20);
  assert.deepEqual(never.received, []);
});
