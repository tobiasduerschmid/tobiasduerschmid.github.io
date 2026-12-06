const assert = require('node:assert/strict');
const test = require('node:test');

const protocol = import('../../js/architecture-studio/assistant-provider.mjs');
const common = {
  apiKey: 'synthetic-test-credential', instructions: 'Use the simulation.', prompt: 'Try a second replica.',
  history: [{ role: 'user', content: 'Measure latency.' }, { role: 'assistant', content: 'The baseline took 20 ms.' }],
  tools: [{ name: 'simulate', description: 'Measure a candidate', parameters: {
    type: 'object', properties: { replicas: { type: 'integer' } }, required: ['replicas'],
  } }],
  executeTool: async (name, args) => {
    assert.equal(name, 'simulate');
    assert.deepEqual(args, { replicas: 2 });
    return { latency: 12 };
  },
};

function recordFetch(replies, requests) {
  return async (url, init) => {
    requests.push({ url, ...init, payload: JSON.parse(init.body) });
    return Response.json(replies.shift());
  };
}

test('Free pins tool rounds and background summaries to the free route despite a stale paid model', async () => {
  const { runAssistant, requestBriefText } = await protocol;
  const options = { ...common, provider: 'free', model: 'anthropic/claude-sonnet-4.6', effort: 'high' };
  const requests = [];
  const measured = { output: [{ type: 'message', content: [{ text: 'Twelve milliseconds.' }] }] };
  const fetch = recordFetch([
    { output: [{ type: 'function_call', call_id: 'a', name: 'simulate', arguments: '{"replicas":2}' }] },
    measured, measured,
  ], requests);
  assert.equal(await runAssistant(options, fetch), 'Twelve milliseconds.');
  assert.equal(await requestBriefText(options, fetch), 'Twelve milliseconds.');
  assert.equal(requests.length, 3);
  for (const { url, payload } of requests) {
    assert.equal(url, 'https://openrouter.ai/api/v1/responses');
    assert.equal(payload.model, 'openrouter/free');
    assert.equal(payload.models, undefined);
    assert.equal(payload.reasoning, undefined);
  }
});

test('Free never tries a paid fallback when the quota is exhausted', async t => {
  const { runAssistant } = await protocol;
  const fetch = t.mock.fn(async () => new Response('private provider response', { status: 429 }));
  await assert.rejects(runAssistant({ ...common, provider: 'free' }, fetch), /free request limits/);
  assert.equal(fetch.mock.callCount(), 1);
});

for (const [provider, model, expectedModel] of [
  ['openai', 'gpt-6.2-astra', 'gpt-6-luna'],
  ['anthropic', 'claude-opus-5-5', 'claude-haiku-5-5'],
  ['openrouter', 'anthropic/claude-sonnet-4.6', 'anthropic/claude-haiku-5.5'],
  ['openrouter', 'openai/gpt-6.2-sol', 'openai/gpt-6-luna'],
  ['openrouter', 'openrouter/free', 'openrouter/free'],
  ['openrouter', 'openai/gpt-6.2-sol:free', 'openai/gpt-6.2-sol:free'],
  ['openrouter', 'another/model', 'another/model'],
  ['anthropic', 'private-model', 'private-model'],
  ['openai', 'gpt-5-nano', 'gpt-5-nano'],
]) {
  test(model + ' summarizes only the selected reply and accounts for the model used', async t => {
    const { summarizeForSpeech } = await import('../../js/architecture-studio/assistant-session.mjs');
    const text = '| Option | Latency |\n|---|---|\n| Two replicas | 12 ms |';
    const spoken = 'The two-replica run took twelve milliseconds.';
    const content = [{ type: 'text', text: spoken }];
    const response = provider === 'anthropic' ? { content } : { output: [{ type: 'message', content }] };
    response.usage = { input_tokens: 78, output_tokens: 12 };
    const requests = [];
    const spending = { before: t.mock.fn(), record: t.mock.fn() };
    const result = await summarizeForSpeech({ ...common, provider, model, text, spending }, recordFetch([response], requests));
    assert.equal(result, spoken);
    assert.equal(requests.length, 1);
    const { payload } = requests[0];
    assert.equal(payload.model, expectedModel);
    assert.deepEqual(spending.before.mock.calls.map(call => call.arguments), [[provider, expectedModel]]);
    assert.deepEqual(spending.record.mock.calls.map(call => call.arguments.slice(0, 2)), [[provider, expectedModel]]);
    assert.deepEqual(payload.input || payload.messages, [{ role: 'user', content: text }]);
    assert.equal(payload.tools, undefined);
    assert.doesNotMatch(payload.instructions ?? payload.system, /teaching assistant/i);
    assert.ok((payload.max_tokens || payload.max_output_tokens) <= 512);
    assert.equal(requests[0].body.includes(common.apiKey), false);
  });
}

test('a spoken abstract keeps the finding between two oversized listings within the input budget', async () => {
  const { summarizeForSpeech } = await import('../../js/architecture-studio/assistant-session.mjs');
  const listing = ['```', 'sample: 123 ms\n'.repeat(1400), '```'].join('\n');
  const finding = 'Only the second run met the deadline, with 18 ms to spare.';
  const text = ['Compare both runs.', listing, finding, listing, 'Check the energy cost next.'].join('\n\n');
  const requests = [];
  await summarizeForSpeech({ ...common, provider: 'anthropic', text }, async (_url, { body }) => {
    requests.push(JSON.parse(body));
    return answered('anthropic', finding);
  });
  const input = requests[0].messages[0].content;
  assert.ok(input.length <= 24000);
  assert.ok(input.startsWith('Compare both runs.'));
  assert.ok(input.includes(finding));
  assert.ok(input.endsWith('Check the energy cost next.'));
});

test('missing Haiku access retries only the summary on the selected Anthropic model', async () => {
  const { summarizeForSpeech } = await import('../../js/architecture-studio/assistant-session.mjs');
  const requests = [];
  const options = { ...common, provider: 'anthropic', model: 'claude-sonnet-4-6', text: '1. Keep the existing devices.' };
  const text = await summarizeForSpeech(options, async (_url, { body }) => {
    requests.push(JSON.parse(body));
    return requests.length === 1 ? new Response(null, { status: 404 }) : answered('anthropic', 'Keep the existing devices.');
  });
  assert.equal(text, 'Keep the existing devices.');
  assert.deepEqual(requests.map(request => request.model), ['claude-haiku-5-5', options.model]);
  assert.deepEqual(requests[0].thinking, { type: 'disabled' });
  assert.deepEqual(requests[1].messages, [{ role: 'user', content: options.text }]);
  assert.equal(requests[1].tools, undefined);
});

test('rate limits do not trigger a more expensive summary request', async () => {
  const { summarizeForSpeech } = await import('../../js/architecture-studio/assistant-session.mjs');
  const models = [];
  await assert.rejects(summarizeForSpeech({
    ...common, provider: 'openai', model: 'gpt-6.2-sol', text: '1. Test failover.',
  }, async (_url, { body }) => {
    models.push(JSON.parse(body).model);
    return new Response(null, { status: 429 });
  }), /429/);
  assert.deepEqual(models, ['gpt-6-luna']);
});

for (const [provider, model, effort, expected] of [
  ['openai', 'gpt-4.1-mini', 'high', {}],
  ['openai', 'gpt-5.4', 'none', { reasoning: { effort: 'none' } }],
  ['openai', 'gpt-5.5', '', {}],
  ['openai', 'gpt-5.5', 'medium', { reasoning: { effort: 'medium' } }],
  ['openai', 'gpt-5.6-sol', 'max', { reasoning: { effort: 'max' } }],
  ['openai', 'gpt-6.2-sol', 'none', {}],
  ['openai', 'unknown-model', 'high', {}],
  ['anthropic', 'claude-sonnet-4-6', 'xhigh', {}],
  ['anthropic', 'claude-sonnet-5', 'none', { thinking: { type: 'disabled' } }],
  ['anthropic', 'claude-sonnet-5-5', 'none', {}],
  ['anthropic', 'claude-sonnet-5-5', 'between_tools', { thinking: { type: 'between_tools' } }],
  ['anthropic', 'claude-sonnet-5-5', 'low', { thinking: { type: 'adaptive' }, output_config: { effort: 'low' } }],
]) {
  test(model + ' validates ' + (effort || 'default') + ' effort throughout a simulation', async () => {
    const { runAssistant } = await protocol;
    const requests = [];
    const input = { replicas: 2 };
    const content = [{ type: 'text', text: 'Compare latency.' }];
    const replies = provider === 'openai' ? [
      { output: [{ type: 'function_call', call_id: 'one', name: 'simulate', arguments: JSON.stringify(input) }] },
      { output: [{ type: 'message', content }] },
    ] : [
      { content: [{ type: 'tool_use', id: 'one', name: 'simulate', input }] }, { content },
    ];
    await runAssistant({ ...common, provider, model, effort }, recordFetch(replies, requests));
    assert.equal(requests.length, 2);
    for (const { payload } of requests) {
      for (const key of ['reasoning', 'thinking', 'output_config']) assert.deepEqual(payload[key], expected[key]);
    }
  });
}

test('cancelling before spoken summarization makes no provider request', async () => {
  const { summarizeForSpeech } = await import('../../js/architecture-studio/assistant-session.mjs');
  await assert.rejects(summarizeForSpeech({
    ...common, provider: 'openai', text: 'A short table', signal: AbortSignal.abort(),
  }, () => assert.fail('Unexpected request')), { name: 'AbortError' });
});

test('OpenAI receives local simulation evidence linked to its original call and the prior dialogue', async () => {
  const { runAssistant } = await protocol;
  const requests = [];
  const call = { type: 'function_call', call_id: 'candidate1', name: 'simulate', arguments: '{"replicas":2}' };
  const replies = [
    { output: [call] },
    { output: [{ type: 'message', content: [{ type: 'output_text', text: 'Latency fell to 12 ms.' }] }] },
  ];
  const text = await runAssistant({ ...common, provider: 'openai' }, recordFetch(replies, requests));
  assert.equal(text, 'Latency fell to 12 ms.');
  const [first, second] = requests;
  assert.equal(first.url, 'https://api.openai.com/v1/responses');
  assert.equal(first.headers.Authorization, 'Bearer ' + common.apiKey);
  assert.deepEqual(first.payload.input, [...common.history, { role: 'user', content: common.prompt }]);
  assert.equal(first.payload.store, false);
  assert.equal(second.payload.input.at(-2).call_id, 'candidate1');
  assert.deepEqual(second.payload.input.at(-1), { type: 'function_call_output', call_id: 'candidate1', output: '{"latency":12}' });
  assert.equal(first.payload.tools[0].parameters.properties.replicas.type, 'integer');
  for (const request of requests) {
    assert.equal(request.redirect, 'error');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.body.includes(common.apiKey), false);
  }
});

test('Anthropic receives a result for every call including diagnostics for unknown tools', async () => {
  const { runAssistant } = await protocol;
  const requests = [];
  const calls = [
    { type: 'tool_use', id: 'bad', name: 'invented', input: {} },
    { type: 'tool_use', id: 'good', name: 'simulate', input: { replicas: 2 } },
  ];
  const replies = [{ content: calls }, { content: [{ type: 'text', text: 'Compare the two runs.' }] }];
  const text = await runAssistant({ ...common, provider: 'anthropic' }, recordFetch(replies, requests));
  assert.equal(text, 'Compare the two runs.');
  const [first, second] = requests;
  assert.equal(first.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(first.headers['x-api-key'], common.apiKey);
  assert.equal(first.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(first.payload.tools[0].input_schema.properties.replicas.type, 'integer');
  assert.deepEqual(first.payload.messages.slice(0, -1), common.history);
  assert.deepEqual(second.payload.messages.at(-2), { role: 'assistant', content: calls });
  const results = second.payload.messages.at(-1);
  assert.equal(results.role, 'user');
  assert.deepEqual(results.content.map(({ tool_use_id, is_error }) => [tool_use_id, is_error]), [['bad', true], ['good', false]]);
  assert.deepEqual(JSON.parse(results.content[1].content), { latency: 12 });
  assert.equal(second.body.includes(common.apiKey), false);
});

test('a rejected credential cannot appear in the user-facing provider error', async () => {
  const { runAssistant } = await protocol;
  const echo = async () => new Response(common.apiKey, { status: 401 });
  await assert.rejects(runAssistant({ ...common, provider: 'anthropic' }, echo), error => {
    return /401/.test(error.message) && !error.message.includes(common.apiKey);
  });
});

test('aborting after provider output prevents tool execution and a follow-up request', async () => {
  const { runAssistant } = await protocol;
  const controller = new AbortController();
  let callCount = 0;
  const abortAfterReply = async () => {
    controller.abort();
    return Response.json({ content: [{ type: 'tool_use', id: 'late', name: 'simulate', input: { replicas: 2 } }] });
  };
  await assert.rejects(runAssistant({
    ...common, provider: 'anthropic', signal: controller.signal, executeTool: () => { callCount++; },
  }, abortAfterReply), { name: 'AbortError' });
  assert.equal(callCount, 0);
});

const optimizationQuestion = 'How can we optimize availability in this architecture?';
const readCall = (provider, id, offset) => provider === 'openai'
  ? { type: 'function_call', name: 'read_studio', call_id: id, arguments: JSON.stringify({ source: 'result', offset }) }
  : { type: 'tool_use', name: 'read_studio', id, input: { source: 'result', offset } };
const requested = (provider, content) => Response.json(provider === 'openai' ? { output: content } : { content });
const answered = (provider, text) => requested(provider, provider === 'openai'
  ? [{ type: 'message', content: [{ type: 'output_text', text }] }] : [{ type: 'text', text }]);

for (const provider of ['openai', 'anthropic']) {
  test(provider + ' rejects a whitespace-only reply instead of recording an empty chat bubble', async () => {
    const { runAssistant } = await protocol;
    await assert.rejects(runAssistant({ ...common, provider }, async () => answered(provider, '  \n ')), /no answer/i);
  });

  test(provider + ' answers an availability question from completed evidence when the model repeats a lookup', async () => {
    const { runAssistant } = await protocol;
    const model = provider === 'openai' ? 'gpt-6.2-sol' : 'claude-sonnet-5-5';
    let requests = 0;
    let executions = 0;
    const reply = await runAssistant({
      ...common, provider, model, prompt: optimizationQuestion, tools: [{ name: 'read_studio' }],
      executeTool() { executions++; return { observedReadyShare: 0.91 }; },
    }, async (_url, { body }) => {
      const payload = JSON.parse(body);
      assert.equal(payload.model, model);
      requests++;
      if (!payload.tool_choice) return requested(provider, [readCall(provider, 'read-' + requests, 0)]);
      assert.deepEqual(payload.tool_choice, provider === 'openai' ? 'none' : { type: 'none' });
      assert.ok(body.includes(optimizationQuestion));
      assert.ok(body.includes('observedReadyShare') && body.includes('0.91'));
      assert.ok(!body.includes('read-2'), 'the synthesis has no unanswered duplicate call');
      return answered(provider, 'The service was ready 91% of the simulated time.');
    });
    assert.match(reply, /91%/);
    assert.equal(executions, 1);
    assert.equal(requests, 3);
  });
}

test('a large parallel batch accounts for every requested tool and reserves a final answer', async () => {
  const { runAssistant } = await protocol;
  let executed = 0;
  const calls = Array.from({ length: 72 }, (_, index) => readCall('anthropic', String(index), index));
  const reply = await runAssistant({
    ...common, provider: 'anthropic', tools: [{ name: 'read_studio' }],
    executeTool() { executed++; return { available: true }; },
  }, async (_url, { body }) => {
    const payload = JSON.parse(body);
    if (!payload.tool_choice) return requested('anthropic', calls);
    const results = payload.messages.at(-1).content;
    assert.deepEqual(results.map(entry => entry.tool_use_id), calls.map(entry => entry.id));
    assert.equal(results.filter(entry => !entry.is_error).length, executed);
    return answered('anthropic', 'The baseline run is available.');
  });
  assert.equal(executed, 64);
  assert.match(reply, /baseline/);
});

test('a series of different lookups still ends with synthesis and preserves local facts if the provider goes offline', async () => {
  const { runAssistant } = await protocol;
  let executions = 0;
  let finalRequests = 0;
  const response = await runAssistant({
    ...common, provider: 'openai', tools: [{ name: 'read_studio' }],
    executeTool() { executions++; return { available: true }; },
    localSummary: () => 'Baseline readiness was 91%.',
  }, async (_url, { body }) => {
    if (JSON.parse(body).tool_choice === 'none') {
      finalRequests++;
      throw new Error('offline');
    }
    assert.ok(executions < 32, 'evidence collection must terminate');
    return requested('openai', [readCall('openai', String(executions), executions)]);
  });
  assert.equal(executions, 24);
  assert.equal(finalRequests, 1);
  assert.equal(response, 'Baseline readiness was 91%.');
});

test('OpenAI lists account-specific models with no project data or key in the URL', async () => {
  const { listProviderModels } = await protocol;
  const result = await listProviderModels({ provider: 'openai', apiKey: common.apiKey }, async (url, request) => {
    assert.equal(url, 'https://api.openai.com/v1/models');
    assert.equal(request.headers.Authorization, 'Bearer ' + common.apiKey);
    assert.equal(request.body, undefined);
    assert.equal(request.redirect, 'error');
    return Response.json({ data: [{ id: 'model-custom' }] });
  });
  assert.deepEqual(result, [{ id: 'model-custom', label: 'model-custom' }]);
});

test('Anthropic paginates by cursor and keeps credentials on its own origin', async () => {
  const { listProviderModels } = await protocol;
  const urls = [];
  const cursor = 'https://outside.invalid/should-stay-a-cursor';
  const models = await listProviderModels({ provider: 'anthropic', apiKey: common.apiKey }, async (address, request) => {
    const url = new URL(address);
    urls.push(url);
    assert.equal(url.origin, 'https://api.anthropic.com');
    assert.equal(url.pathname, '/v1/models');
    assert.equal(request.headers['x-api-key'], common.apiKey);
    assert.equal(request.body, undefined);
    assert.equal(request.redirect, 'error');
    assert.equal(url.href.includes(common.apiKey), false);
    if (urls.length === 1) return Response.json({ data: [{ id: 'one', display_name: 'One' }], has_more: true, last_id: cursor });
    assert.equal(url.searchParams.get('after_id'), cursor);
    return Response.json({ data: [{ id: 'two', display_name: 'Two' }], has_more: false });
  });
  assert.equal(urls.length, 2);
  assert.deepEqual(models, [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }]);
});

test('a Claude billing 400 is actionable and never retried or echoed', async () => {
  const { runAssistant } = await protocol;
  let sent = 0;
  await assert.rejects(runAssistant({ ...common, provider: 'anthropic', model: 'claude-sonnet-5-5' }, async () => {
    sent++;
    return Response.json({ error: { type: 'invalid_request_error',
      message: 'Your credit balance is too low. ' + common.apiKey + ' PRIVATE DESIGN' } }, { status: 400 });
  }), error => {
    assert.match(error.message, /credit balance/);
    assert.ok(!error.message.includes(common.apiKey));
    assert.doesNotMatch(error.message, /PRIVATE DESIGN/);
    return true;
  });
  assert.equal(sent, 1);
});
