// What a pipeline stage draws at a moment of a run (js/architecture-studio/flow-timeline.mjs): the items crossing each
// pipe, the item crossing each card, the queue in front of it, the page's marks and holds, and the still summary.
const assert = require('node:assert/strict');
const test = require('node:test');

const timelineModule = import('../../js/architecture-studio/flow-timeline.mjs');

/** A source sending every 50 ms into `work`, which takes 80 ms an item: it falls behind. */
function overloaded() {
  const items = [];
  const services = [];
  let free = 0;
  for (let sent = 0; sent < 1000; sent += 50) {
    items.push({ connection: 'source--work', sentMs: sent });
    const startMs = Math.max(sent, free);
    services.push({ instance: 'work', admittedMs: sent, startMs, endMs: startMs + 80 });
    free = startMs + 80;
  }
  return { windowMs: 1000, items, services };
}

test('an item crosses its pipe in the drawing time, at the same speed on every pipe', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const frame = flowFrame(indexTimeline(overloaded()), 120, { pipeMs: 50 });
  // Sent at 100 ms, the item is two fifths across at 120 ms; the one sent at 50 has left the pipe.
  assert.deepEqual(frame.pipes.get('source--work').map(item => item.at), [0.4]);
});

test('a pipe twice as long holds twice the items, at the same speed', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const timeline = indexTimeline(overloaded());
  const short = flowFrame(timeline, 520, { pipeMs: 100 }).pipes.get('source--work');
  const long = flowFrame(timeline, 520, { pipeMs: 100, spans: new Map([['source--work', 2]]) }).pipes.get('source--work');
  assert.equal(long.length, 2 * short.length);
  // The item sent at 500 ms has gone a fifth of a short pipe, a tenth of a long one: the same distance.
  assert.deepEqual([short.at(-1).at, long.at(-1).at], [0.2, 0.1]);
});

test('an item takes its service time to cross its card', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const frame = flowFrame(indexTimeline(overloaded()), 40, { pipeMs: 50 });
  assert.deepEqual(frame.cards.get('work').serving.map(item => item.at), [0.5]);
});

test('the queue in front of a card is the run’s: admitted and not started', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const timeline = indexTimeline(overloaded());
  const queued = at => flowFrame(timeline, at, { pipeMs: 50 }).cards.get('work').queued;
  // By 390 ms eight items came (0 … 350) and five started (0, 80, 160, 240, 320): three wait.
  assert.equal(queued(390), 3);
  assert.ok(queued(900) > queued(400), 'it grows');
});

test('a page’s marks fall on the items of their pipe and time, and its holds on their port', async () => {
  const { indexTimeline, flowFrame, withAnnotations } = await timelineModule;
  const timeline = withAnnotations(indexTimeline(overloaded()), {
    marks: [{ connection: 'source--work', fromMs: 100, toMs: 150, mark: 'damaged' }],
    holds: [{ instance: 'work', port: 'in', fromMs: 0, toMs: 300 }],
    labels: { work: 'counts twice' },
  });
  const frame = flowFrame(timeline, 120, { pipeMs: 50 });
  assert.equal(frame.pipes.get('source--work')[0].mark, 'damaged');
  assert.deepEqual(frame.holds, [{ instance: 'work', port: 'in' }]);
  assert.equal(frame.labels.get('work'), 'counts twice');
  assert.equal(flowFrame(timeline, 400, { pipeMs: 50 }).holds.length, 0);
});

test('a stream too dense to draw is thinned by a stated factor, and drawn denser, not faster', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const items = Array.from({ length: 1000 }, (_, index) => ({ connection: 'laser--work', sentMs: index }));
  const frame = flowFrame(indexTimeline({ windowMs: 1000, items, services: [] }), 500, { pipeMs: 50, densest: 10 });
  assert.equal(frame.thinned.get('laser--work'), 5);
  assert.equal(frame.pipes.get('laser--work').length, 10);
});

test('the still picture: items a second on each pipe and each card’s longest queue', async () => {
  const { indexTimeline, flowSummary } = await timelineModule;
  const summary = flowSummary(indexTimeline(overloaded()));
  assert.equal(summary.pipes.get('source--work'), 20);
  assert.ok(summary.cards.get('work').longestQueue >= 7);
});

test('a page’s own timeline is checked', async () => {
  const { readTimeline } = await timelineModule;
  assert.throws(() => readTimeline({ items: [{ connection: 'a', sentMs: 'soon' }] }), /sentMs/);
  assert.throws(() => readTimeline({ marks: [{ connection: 'a', fromMs: 0, toMs: 1, mark: 'odd' }] }), /mark/);
  assert.deepEqual(readTimeline({ labels: { a: 'b' } }).labels, { a: 'b' });
});

test('a page’s traces are lasting words per box, read and laid over the run', async () => {
  const { indexTimeline, readTimeline, withAnnotations } = await timelineModule;
  const read = readTimeline({ traces: { drop: ['3 damaged passed'] } });
  assert.deepEqual(read.traces, { drop: ['3 damaged passed'] });
  assert.throws(() => readTimeline({ traces: { drop: '3' } }), /traces/);
  assert.deepEqual([...withAnnotations(indexTimeline(overloaded()), read).traces], [['drop', ['3 damaged passed']]]);
});

/** A source sending every `period` ms over `windowMs` into one pipe. */
function steady(period, windowMs = 2000) {
  const items = [];
  for (let sent = 0; sent < windowMs; sent += period) items.push({ connection: 'source--work', sentMs: sent });
  return { windowMs, items, services: [] };
}

test('a steady stream never empties its pipe: the crossing time holds at least two items of the usual rate', async () => {
  const { indexTimeline, flowFrame, steadyCrossing } = await timelineModule;
  const timeline = indexTimeline(steady(50));
  const pipeMs = steadyCrossing(timeline, 50);
  assert.ok(pipeMs >= 100, `crossing ${pipeMs} ms`);
  for (let clock = 0; clock < 2000; clock += 7) {
    const shown = flowFrame(timeline, clock, { pipeMs }).pipes.get('source--work');
    assert.ok(shown.length >= 2, `at ${clock} ms ${shown.length} items`);
    assert.ok(shown.every(item => item.at >= 0 && item.at < 1));
  }
  // A page's slower drawing time is kept.
  assert.equal(steadyCrossing(timeline, 400), 400);
  // A quiet run keeps the page's time.
  assert.equal(steadyCrossing(indexTimeline({ windowMs: 1000, items: [], services: [] }), 50), 50);
});

test('the run loops without a cut: just after the start, the items sent just before the end are still crossing', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  const timeline = indexTimeline(steady(50, 1000));
  // 30 ms into the loop: the items sent 100 and 50 ms before its end, and the one sent at its start.
  const ats = flowFrame(timeline, 30, { pipeMs: 150 }).pipes.get('source--work').map(item => item.at);
  assert.deepEqual(ats.map(at => Math.round(at * 150)), [130, 80, 30]);
});

test('a busy pipe is thinned by one step for the whole run, so its legend does not change while bursts pass', async () => {
  const { indexTimeline, flowFrame } = await timelineModule;
  // 100 items a second, in bursts: ten items 1 ms apart every 100 ms.
  const items = [];
  for (let burst = 0; burst < 2000; burst += 100) for (let k = 0; k < 10; k += 1) items.push({ connection: 'source--work', sentMs: burst + k });
  const timeline = indexTimeline({ windowMs: 2000, items, services: [] });
  const steps = new Set();
  for (let clock = 0; clock < 2000; clock += 3) steps.add(flowFrame(timeline, clock, { pipeMs: 500, densest: 12 }).thinned.get('source--work') ?? 1);
  assert.deepEqual([...steps], [5]);
});

test('a connector stage’s state at a moment: who waits, what each queue holds and lost so far, what the bus carries', async () => {
  const { readTimeline, indexTimeline, withAnnotations, runStateAt } = await timelineModule;
  const run = readTimeline({
    durationMs: 60000,
    queues: [{ connector: 'toArchive', atMs: 30000, held: [30, 31] }, { connector: 'toArchive', atMs: 32900, held: [38, 39, 40] },
      { connector: 'bus', receiver: 'view', atMs: 32000, held: [37] }],
    states: [{ instance: 'feed', atMs: 32100, tone: 'waiting', words: 'waits for an answer', waitsFor: 'toArchive' },
      { instance: 'feed', atMs: 40000, tone: 'works' }],
    onBus: [{ connector: 'bus', fromMs: 32100, toMs: 32700, item: 37 }],
    lost: [{ connector: 'toArchive', atMs: 52900, item: 63 }, { connector: 'toArchive', atMs: 53700, item: 64 }],
  });
  const indexed = withAnnotations(indexTimeline({ windowMs: 60000 }), run);
  const at = runStateAt(indexed, 33000);
  assert.deepEqual(at.queues.get('toArchive'), [38, 39, 40]);
  assert.deepEqual(at.queues.get('bus:view'), [37]);
  assert.equal(at.states.get('feed').tone, 'waiting');
  assert.equal(at.states.get('feed').waitsFor, 'toArchive');
  assert.equal(at.onBus.size, 0);
  assert.deepEqual(runStateAt(indexed, 32500).onBus.get('bus'), [37]);
  assert.equal(runStateAt(indexed, 41000).states.get('feed').tone, 'works');
  assert.equal(runStateAt(indexed, 54000).lost.get('toArchive'), 2);
  assert.throws(() => readTimeline({ states: [{ instance: 'feed', atMs: 0, tone: 'sleeping' }] }), /tone/);
});
