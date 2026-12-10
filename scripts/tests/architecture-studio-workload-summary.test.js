const assert = require('node:assert/strict');
const test = require('node:test');

const summary = import('../../js/architecture-studio/workload-summary.mjs')
  .catch(error => ({ loadError: error.message }));

async function load() {
  const api = await summary;
  assert.equal(api.loadError, undefined, 'Load the workload summary');
  return api;
}

const contact = {
  id: 'contact', target: 'receiver.receive', completion: 'archive.written',
  schedule: 'periodic', startMs: 0, intervalMs: 250, untilMs: null, deadlineMs: 1200,
};
const events = { 'receiver.receive': 'Frame', 'archive.written': 'Frame' };
const eventOf = address => events[address];

test('a rate in requests per second and an interval in milliseconds describe the same arrivals', async () => {
  const { ratePerSecond, intervalFromRate } = await load();
  assert.equal(ratePerSecond(250), 4);
  assert.equal(intervalFromRate(4), 250);
  assert.ok(Math.abs(ratePerSecond(intervalFromRate(3)) - 3) < 1e-9);
  for (const missing of [0, -5, null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(ratePerSecond(missing), null, `no rate for an interval of ${missing}`);
    assert.equal(intervalFromRate(missing), null, `no interval for a rate of ${missing}`);
  }
});

test('the card line states when requests arrive and at what rate', async () => {
  const { arrivalLine } = await load();
  assert.equal(arrivalLine({ ...contact, schedule: 'once', intervalMs: null }), 'one request at 0 ms');
  assert.equal(arrivalLine({ ...contact, schedule: 'once', startMs: 1500, intervalMs: null }), 'one request at 1,500 ms');
  assert.equal(arrivalLine(contact), 'every 250 ms (4 requests/s)');
  assert.equal(arrivalLine({ ...contact, schedule: 'poisson' }), 'at random, about every 250 ms (4 requests/s)');
  assert.equal(arrivalLine({ ...contact, intervalMs: 1000 }), 'every 1,000 ms (1 request/s)', 'one request, singular');
});

test('the scenario sentence restates stimulus, artifact, response and response measure', async () => {
  const { workloadSentence } = await load();
  assert.equal(workloadSentence({ ...contact, schedule: 'once', intervalMs: null }, eventOf),
    'One Frame arrives at receiver.receive at 0 ms. It must reach archive.written within 1,200 ms.');
  assert.equal(workloadSentence(contact, eventOf),
    'One Frame arrives at receiver.receive every 250 ms (4 per second). Each must reach archive.written within 1,200 ms.');
  assert.equal(workloadSentence({ ...contact, schedule: 'poisson' }, eventOf),
    'Frames arrive at receiver.receive at random, on average every 250 ms (4 per second). Each must reach archive.written within 1,200 ms.');
});

test('an arrival window and a request class extend the scenario sentence', async () => {
  const { workloadSentence } = await load();
  const windowed = workloadSentence({ ...contact, startMs: 100, untilMs: 900 }, eventOf);
  assert.equal(windowed, 'One Frame arrives at receiver.receive every 250 ms (4 per second). '
    + 'Each must reach archive.written within 1,200 ms. Arrivals start at 100 ms and stop before 900 ms.');
  assert.match(workloadSentence({ ...contact, requestClass: 'stage' }, eventOf), /within 1,200 ms\. Requests carry the class stage\.$/);
});

test('a target whose event type is unknown is described as a request', async () => {
  const { workloadSentence } = await load();
  assert.equal(workloadSentence({ ...contact, schedule: 'poisson' }, () => undefined),
    'Requests arrive at receiver.receive at random, on average every 250 ms (4 per second). Each must reach archive.written within 1,200 ms.');
});

test('a share below 100% is stated in the scenario sentence and on the card', async () => {
  const { responseMeasureLine, workloadSentence } = await load();
  const share = { ...contact, onTimeTarget: 0.95 };
  assert.equal(workloadSentence(share, eventOf),
    'One Frame arrives at receiver.receive every 250 ms (4 per second). At least 95% must reach archive.written within 1,200 ms.');
  assert.equal(responseMeasureLine(share), '95% within 1,200 ms');
  assert.equal(responseMeasureLine(contact), 'within 1,200 ms', 'an omitted share means every request');
  assert.equal(responseMeasureLine({ ...contact, onTimeTarget: 0.995 }), '99.5% within 1,200 ms');
});

test('a repeating workload with no interval yet says its rate is not set, never a rate of 0', async () => {
  const { arrivalLine, workloadSentence } = await load();
  for (const intervalMs of [null, 0]) {
    assert.equal(arrivalLine({ ...contact, intervalMs }), 'at a rate that is not set yet');
    assert.equal(arrivalLine({ ...contact, schedule: 'poisson', intervalMs }), 'at random, at a rate that is not set yet');
    assert.equal(workloadSentence({ ...contact, intervalMs }, eventOf),
      'One Frame arrives at receiver.receive at a rate that is not set yet. Each must reach archive.written within 1,200 ms.');
    assert.equal(workloadSentence({ ...contact, schedule: 'poisson', intervalMs }, eventOf),
      'Frames arrive at receiver.receive at random, at a rate that is not set yet. Each must reach archive.written within 1,200 ms.');
  }
});

test('the scenario sentence names the arrival mix and the completion type', async () => {
  const { workloadSentence } = await load();
  const uploads = { ...contact, schedule: 'poisson', mix: [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }] };
  assert.equal(workloadSentence(uploads, eventOf),
    'Frames arrive at receiver.receive at random, on average every 250 ms (4 per second), 80% SmallUpload and 20% LargeUpload. '
    + 'Each must reach archive.written within 1,200 ms.');
  assert.equal(workloadSentence({ ...uploads, mix: [...uploads.mix.slice(0, 1), { event: 'LargeUpload', share: 0.15 }, { event: 'Frame', share: 0.05 }] }, eventOf),
    'Frames arrive at receiver.receive at random, on average every 250 ms (4 per second), 80% SmallUpload, 15% LargeUpload and 5% Frame. '
    + 'Each must reach archive.written within 1,200 ms.');
  assert.equal(workloadSentence({ ...contact, completionEvent: 'Stored' }, eventOf),
    'One Frame arrives at receiver.receive every 250 ms (4 per second). Each must reach archive.written as a Stored within 1,200 ms.');
  assert.equal(workloadSentence({ ...contact, schedule: 'once', intervalMs: null, completionEvent: 'Archived' }, eventOf),
    'One Frame arrives at receiver.receive at 0 ms. It must reach archive.written as an Archived within 1,200 ms.');
});

test('a mix of one event type names that type as the arriving event', async () => {
  const { workloadSentence } = await load();
  assert.equal(workloadSentence({ ...contact, mix: [{ event: 'LargeFrame', share: 1 }] }, eventOf),
    'One LargeFrame arrives at receiver.receive every 250 ms (4 per second). Each must reach archive.written within 1,200 ms.');
});
