const assert = require('node:assert/strict');
const test = require('node:test');

const bandwidthEdit = { designId: 'baseline', edits: [{ find: 'Bandwidth 1 Mbps', replace: 'Bandwidth 2 Mbps' }] };
const simulateCandidate = { designId: 'candidate-1' };

function call(provider, id, name, args) {
  return provider === 'openai'
    ? { type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) }
    : { type: 'tool_use', id, name, input: args };
}

function reply(provider, content) {
  if (typeof content === 'string') {
    content = provider === 'openai' ? [{ type: 'message', content: [{ type: 'output_text', text: content }] }]
      : [{ type: 'text', text: content }];
  }
  return Response.json(provider === 'openai' ? { output: content } : { content });
}

async function fixture() {
  const { optimizeArchitecture } = await import('../../js/architecture-studio/assistant-session.mjs');
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  return { optimizeArchitecture, analyzeArchitecture, design: studioExamples.find(example => example.id === 'network').model };
}

for (const provider of ['openai', 'anthropic']) {
  test(provider + ' continues the existing experiment with a fresh key and signal only after an explicit request', async () => {
    const { optimizeArchitecture, analyzeArchitecture, design } = await fixture();
    const initial = new AbortController();
    const resumed = new AbortController();
    const simulationSignals = [];
    const requests = [];
    const steps = [
      [call(provider, 'edit', 'edit_design', bandwidthEdit)],
      [call(provider, 'measure-candidate', 'simulate_design', simulateCandidate)],
      [call(provider, 'repeated', 'simulate_design', simulateCandidate)],
      'The two-Mbps candidate is ready for a baseline comparison.',
      [call(provider, 'reuse-candidate', 'simulate_design', simulateCandidate),
        call(provider, 'measure-baseline', 'simulate_design', { designId: 'baseline' })],
      [call(provider, 'propose', 'propose_design', { ...simulateCandidate, reason: 'Reduce uplink transfer time.' })],
      'Mean latency fell from 20.5 ms to 14.5 ms.',
    ];
    const first = await optimizeArchitecture({
      design, provider, prompt: 'Test a faster uplink.', apiKey: 'first-temporary-key', signal: initial.signal,
    }, {
      simulate(model, signal) { simulationSignals.push(signal); return analyzeArchitecture(model); },
      async fetchRequest(_url, { headers, body, signal }) {
        requests.push({ headers, body, signal });
        return reply(provider, steps[requests.length - 1]);
      },
    });
    assert.match(first.text, /baseline comparison/);
    assert.equal(first.proposal, null);
    assert.equal(requests.length, 4, 'a pause must not start a further provider request');
    initial.abort();
    const final = await first.continueAnalysis({ apiKey: 'second-temporary-key', signal: resumed.signal });
    assert.equal(final.continueAnalysis, undefined);
    assert.match(final.text, /14.5 ms/);
    assert.equal(final.proposal.design.networkLinks[0].bandwidthMbps, 2);
    assert.equal(final.proposal.baseline.outcomes[0].latency.typicalMs, 20.5);
    assert.equal(final.proposal.candidate.outcomes[0].latency.typicalMs, 14.5);
    assert.deepEqual(simulationSignals, [initial.signal, resumed.signal], 'the candidate run is reused and the new baseline run uses the active signal');
    const resumedRequests = requests.slice(4);
    for (const { headers, body, signal } of resumedRequests) {
      assert.equal(signal, resumed.signal);
      assert.ok(Object.values(headers).some(value => value.includes('second-temporary-key')));
      assert.ok(!JSON.stringify(headers).includes('first-temporary-key'));
      assert.doesNotMatch(body, /temporary-key/);
    }
    const transcript = JSON.parse(resumedRequests[0].body);
    const messages = transcript.input ?? transcript.messages;
    assert.ok(messages.some(message => message.role === 'assistant' && message.content === first.text));
    assert.match(JSON.stringify(messages), /measure-candidate/);
    assert.match(JSON.stringify(messages), /14\.5/);
    await assert.rejects(first.continueAnalysis({ apiKey: 'second-temporary-key' }), /complete/);
  });
}

for (const provider of ['openai', 'anthropic']) {
  test(provider + ' keeps the original goal and recent dialogue when older turns become a reusable brief', async () => {
    const { optimizeArchitecture, design } = await fixture();
    const firstRequest = 'Keep the 30 ms deadline and the existing device count.';
    const history = Array.from({ length: 13 }, (_, index) => [
      { role: 'user', content: index ? 'Check experiment ' + index : firstRequest },
      { role: 'assistant', content: 'Result from experiment ' + index + (index < 12 ? ' measured'.repeat(1300) : '') },
    ]).flat();
    const original = structuredClone(history);
    const memory = {};
    const bodies = [];
    const brief = 'The latency limit is 30 ms under the original arrival rate. Experiment 1 reused all three devices.';
    const mock = async (_url, { body }) => {
      const request = JSON.parse(body);
      bodies.push(request);
      return reply(provider, request.tools ? 'The design is ready to compare.' : brief);
    };
    for (const prompt of ['Can we change uplink bandwidth?', 'Which workload crosses the uplink?']) {
      await optimizeArchitecture({ design, provider, history, memory, prompt, apiKey: 'test-key' }, { fetchRequest: mock });
    }
    assert.deepEqual(history, original);
    const [summary, ...analysis] = bodies;
    assert.equal(summary.tools, undefined);
    assert.equal(analysis.length, 2);
    for (const request of analysis) {
      const messages = request.input ?? request.messages;
      assert.equal(messages.at(-2).content, 'Result from experiment 12');
      const notes = messages.find(item => typeof item.content === 'string' && item.content.includes('historical evidence'));
      assert.ok(notes.content.includes(firstRequest) && notes.content.includes(brief));
      assert.ok(!messages.some(message => message.content === history[3].content));
    }
  });
}

test('a compaction failure keeps user constraints and the latest raw turn available to the assistant', async () => {
  const { optimizeArchitecture, design } = await fixture();
  const firstRequest = 'Keep the device budget at three.';
  const history = [
    { role: 'user', content: firstRequest },
    { role: 'assistant', content: 'The baseline uses all three devices. '.repeat(3000) },
    { role: 'user', content: 'Could the uplink be faster?' },
    { role: 'assistant', content: 'Measure the current uplink first.' },
  ];
  const bodies = [];
  await optimizeArchitecture({ design, provider: 'openai', history, apiKey: 'test-key', prompt: 'What capacity did we assume?' }, {
    async fetchRequest(_url, { body }) {
      const request = JSON.parse(body);
      bodies.push(request);
      return request.tools ? reply('openai', 'Keep three devices.') : new Response('', { status: 503 });
    },
  });
  assert.equal(bodies.length, 2);
  const { input } = bodies[1];
  assert.equal(input.at(-2).content, 'Measure the current uplink first.');
  const notes = input.find(item => item.content.includes(firstRequest));
  assert.match(notes.content, /baseline uses all three devices/);
});

test('an interrupted parallel experiment and a provider outage can be retried with the same continuation', async () => {
  const { optimizeArchitecture, analyzeArchitecture, design } = await fixture();
  const provider = 'openai';
  const cancelled = new AbortController();
  const requests = [];
  const steps = [
    [call(provider, 'lookup', 'read_studio', { source: 'dsl' })],
    [call(provider, 'again', 'read_studio', { source: 'dsl' })],
    'A higher bandwidth is a candidate to measure.',
    [call(provider, 'edit', 'edit_design', bandwidthEdit), call(provider, 'interrupted-run', 'simulate_design', simulateCandidate)],
    new Response('', { status: 503 }),
    [call(provider, 'retry-run', 'simulate_design', simulateCandidate)],
    [call(provider, 'duplicate-retry', 'simulate_design', simulateCandidate)],
    'The candidate was measured.',
    [call(provider, 'select', 'propose_design', { ...simulateCandidate, reason: 'Reduce transfer time.' })],
    'The new candidate completed.',
  ];
  const first = await optimizeArchitecture({ design, provider, prompt: 'Test bandwidth.', apiKey: 'session-key' }, {
    simulate(model, signal) {
      if (signal === cancelled.signal) { cancelled.abort(); signal.throwIfAborted(); }
      return analyzeArchitecture(model);
    },
    async fetchRequest(_url, { body }) {
      requests.push(JSON.parse(body));
      const step = steps[requests.length - 1];
      return step instanceof Response ? step : reply(provider, step);
    },
  });
  const resume = first.continueAnalysis;
  await assert.rejects(resume({ apiKey: 'session-key', signal: cancelled.signal }), { name: 'AbortError' });
  await assert.rejects(resume({ apiKey: 'session-key' }), /503/);
  const second = await resume({ apiKey: 'session-key', signal: new AbortController().signal });
  assert.match(second.text, /measured/);
  const final = await second.continueAnalysis({ apiKey: 'session-key', signal: new AbortController().signal });
  assert.match(final.text, /completed/);
  assert.equal(final.proposal.candidate.outcomes[0].latency.typicalMs, 14.5);
  const receipts = requests[5].input.filter(item => item.type === 'function_call_output');
  assert.deepEqual(JSON.parse(receipts.find(item => item.call_id === 'edit').output), simulateCandidate);
  assert.match(receipts.find(item => item.call_id === 'interrupted-run').output, /interrupted/i);
});

for (const provider of ['openai', 'anthropic']) {
  test(provider + ' compacts oversized tool exchanges before the next request and can reread their evidence', async () => {
    const { optimizeArchitecture, analyzeArchitecture, design } = await fixture();
    const detail = { source: 'result', designId: 'candidate-1', path: ['simulated', 'workloads', '0', 'latency', 'meanMs'] };
    const bulk = Array.from({ length: 40 }, (_, offset) => call(provider, 'bulk-' + offset, 'read_studio', {
      source: 'result', designId: 'candidate-1', offset,
    }));
    const steps = [
      [call(provider, 'edit', 'edit_design', bandwidthEdit)],
      [call(provider, 'simulate', 'simulate_design', simulateCandidate)], bulk,
      [call(provider, 'detail', 'read_studio', detail)], [call(provider, 'duplicate', 'read_studio', detail)],
      'The candidate finished in 14.5 ms.',
      [call(provider, 'reread', 'read_studio', detail)], 'The recorded mean is still 14.5 ms.',
    ];
    const requests = [];
    const prompt = 'Compare uplink bandwidth.';
    const first = await optimizeArchitecture({ design, prompt, provider, apiKey: 'key' }, {
      simulate: candidate => analyzeArchitecture(candidate),
      async fetchRequest(_url, { body }) { requests.push(body); return reply(provider, steps[requests.length - 1]); },
    });
    const last = await first.continueAnalysis({ apiKey: 'key' });
    assert.match(last.text, /14\.5/);
    const next = requests[6];
    assert.ok(requests.every(body => Buffer.byteLength(body) < 200 * 1024));
    assert.match(requests[3], /Earlier tool exchanges were compacted/);
    assert.ok(next.includes(prompt) && next.includes('candidate-1') && next.includes(first.text));
    assert.ok(!next.includes('bulk-0'));
    const body = JSON.parse(next);
    const items = body.input ?? body.messages.flatMap(message => Array.isArray(message.content) ? message.content : []);
    const ids = items.filter(item => ['function_call', 'tool_use'].includes(item.type)).map(item => item.call_id ?? item.id);
    const resultIds = items.filter(item => ['function_call_output', 'tool_result'].includes(item.type)).map(item => item.call_id ?? item.tool_use_id);
    assert.ok(ids.includes('detail'));
    assert.deepEqual(resultIds, ids);
    // The original run is still queryable via its stable ID even though its complete wire exchange was removed.
    const finalRequest = JSON.parse(requests[7]);
    const result = provider === 'openai' ? finalRequest.input.at(-1).output : finalRequest.messages.at(-1).content[0].content;
    assert.equal(JSON.parse(result).text, '14.5');
  });
}
