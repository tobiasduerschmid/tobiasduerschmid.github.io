const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

const session = import('../../js/architecture-studio/assistant-session.mjs');
const modelModule = import('../../js/architecture-studio/model.mjs');
const cache = import('../../js/architecture-studio/assistant-prompt-cache.mjs');
const readSkill = file => readFile(path.resolve(__dirname, '../../js/architecture-studio/skills', file), 'utf8');
const apiKey = 'synthetic-test-credential';

function call(provider, id, name, args) {
  return provider === 'openai'
    ? { type: 'function_call', name, call_id: id, arguments: JSON.stringify(args) }
    : { type: 'tool_use', name, id, input: args };
}

function reply(provider, items) {
  const content = [{ type: 'text', text: 'Check the output.' }];
  return Response.json(provider === 'openai'
    ? { output: items ?? [{ type: 'message', content }] }
    : { content: items ?? content });
}

function chatInstructions(request) {
  return request.instructions ?? request.system?.[0].text ?? request.input.find(message => message.role === 'developer')?.content[0].text;
}

test('ThinkMate can plan and answer with the same teaching guidance on every route without loading skills', async () => {
  const { optimizeArchitecture } = await session;
  const { blankModel } = await modelModule;
  const prefixes = new Set();
  for (const provider of ['openai', 'anthropic', 'openrouter', 'free']) {
    const protocol = provider === 'anthropic' ? 'anthropic' : 'openai';
    const requests = [];
    await optimizeArchitecture({ provider, apiKey, design: blankModel(), prompt: 'Which tradeoffs should we consider here?' }, {
      readSkill: async () => { throw new Error('Offline'); },
      async fetchRequest(_url, { body }) {
        requests.push(JSON.parse(body));
        return reply(protocol, requests.length === 1 ? [call(protocol, 'lookup', 'read_studio', { source: 'dsl' })] : undefined);
      },
    });
    assert.equal(requests.length, 2);
    for (const request of requests) {
      const instructions = chatInstructions(request);
      assert.match(instructions, /teaching assistant/i);
      prefixes.add(instructions);
      const dialogue = (request.input ?? request.messages).filter(message => message.role !== 'developer');
      assert.doesNotMatch(JSON.stringify(dialogue), /teaching assistant/i);
    }
  }
  assert.equal(prefixes.size, 1);
});

for (const [provider, model] of [['openai', 'gpt-4.1-mini'], ['openai', 'gpt-6.2-sol'], ['anthropic', 'claude-sonnet-4-6']]) {
  test(model + ' keeps a stable prompt and appends one batch of skill and project evidence', async () => {
    const { optimizeArchitecture } = await session;
    const { blankModel } = await modelModule;
    const design = { ...blankModel(), title: 'Private test design' };
    const prompt = 'Review these user stories.';
    const requests = [];
    const result = await optimizeArchitecture({ provider, model, apiKey, design, prompt }, {
      readSkill,
      async fetchRequest(_url, { body }) {
        requests.push(JSON.parse(body));
        return reply(provider, requests.length === 1 ? [
          call(provider, 'guides', 'load_skills', { topics: ['requirements/stories', 'design-review/ownership', 'simulation/metrics'] }),
          call(provider, 'records', 'read_studio', { source: 'requirements' }),
        ] : undefined);
      },
    });
    assert.equal(result.text, 'Check the output.');
    assert.equal(requests.length, 2);
    const [first, second] = requests;
    const initial = first.input ?? first.messages;
    const appended = second.input ?? second.messages;
    assert.deepEqual(second.tools, first.tools);
    assert.deepEqual(second.system ?? second.instructions, first.system ?? first.instructions);
    assert.deepEqual(appended.slice(0, initial.length), initial);
    assert.equal(initial.at(-1).content, prompt);
    assert.ok(JSON.stringify(initial).includes('Octavia Butler'));
    assert.ok(!JSON.stringify(initial).includes('## simulation/metrics'));
    assert.equal(JSON.stringify(appended).split('Octavia Butler').length, JSON.stringify(initial).split('Octavia Butler').length);
    const outputs = provider === 'openai' ? appended.filter(item => item.type === 'function_call_output') : appended.at(-1).content;
    assert.deepEqual(outputs.map(item => item.call_id ?? item.tool_use_id), ['guides', 'records']);
    const loaded = outputs[0].output ?? outputs[0].content;
    assert.match(loaded, /## design-review\/ownership/);
    assert.match(loaded, /## simulation\/metrics/);
    assert.ok(!JSON.stringify(requests).includes(apiKey));
    const fixed = chatInstructions(first);
    assert.match(fixed, /teaching assistant/i);
    assert.match(fixed, /INVEST/);
    assert.doesNotMatch(fixed, /Octavia Butler|Private test design|# ArchUML Syntax Reference/);
    const snapshot = initial.find(item => JSON.stringify(item.content).includes('Private test design'));
    if (provider === 'anthropic') {
      assert.equal(first.cache_control.type, 'ephemeral');
      for (const block of [first.system[0], initial[0].content[0], snapshot.content[0]]) {
        assert.equal(block.cache_control.type, 'ephemeral');
      }
    } else {
      assert.equal(first.store, false);
      assert.equal(first.prompt_cache_key, second.prompt_cache_key);
      assert.doesNotMatch(first.prompt_cache_key, /Private test design/);
      if (model === 'gpt-6.2-sol') {
        assert.equal(initial[0].role, 'developer');
        assert.equal(first.instructions, undefined);
        for (const message of [initial[0], initial[1], snapshot]) assert.equal(message.content[0].prompt_cache_breakpoint.mode, 'explicit');
      } else {
        assert.ok(first.instructions);
        assert.ok(!JSON.stringify(first).includes('prompt_cache_breakpoint'));
      }
    }
  });
}

test('the full ArchUML manual survives oversized tool exchanges and continuation exactly once', async () => {
  const { optimizeArchitecture } = await session;
  const { blankModel } = await modelModule;
  const provider = 'openai';
  const manual = await readSkill('../../ArchUML/REFERENCE.md');
  const steps = [
    [call(provider, 'manual', 'load_skills', { topics: ['archuml'] })],
    Array.from({ length: 40 }, (_, offset) => call(provider, 'bulk' + offset, 'read_studio', { source: 'language', offset })),
    [call(provider, 'check', 'read_studio', { source: 'requirements' })],
    [call(provider, 'repeat', 'read_studio', { source: 'requirements' })],
    undefined, undefined,
  ];
  const requests = [];
  const first = await optimizeArchitecture({ provider, design: blankModel(), apiKey, prompt: 'Help me explain the event order.' }, {
    readSkill, async fetchRequest(_url, { body }) {
      requests.push(JSON.parse(body));
      return reply(provider, steps.shift());
    },
  });
  await first.continueAnalysis({ apiKey });
  assert.equal(requests.length, 6);
  assert.equal(requests[4].tool_choice, 'none');
  assert.equal(requests[4].instructions, requests[0].instructions);
  assert.ok(!JSON.stringify(requests[0]).includes('# ArchUML Syntax Reference'));
  for (const { input } of requests.slice(1)) {
    const text = input.map(item => item.output ?? item.content).join('\n');
    assert.equal(text.split(manual).length, 2, 'complete manual present once');
  }
  assert.ok(!JSON.stringify(requests.at(-1)).includes('bulk0'));
});

test('a new question reuses the unchanged prefix and drops unrelated guidance', async () => {
  const { optimizeArchitecture } = await session;
  const { blankModel } = await modelModule;
  const requests = [];
  const provider = 'openai';
  for (const [title, prompt] of [['Project A', '/views'], ['Project A', '$views'], ['Project B', 'Hello']]) {
    await optimizeArchitecture({ provider, design: { ...blankModel(), title }, apiKey, prompt }, {
      readSkill, async fetchRequest(_url, { body }) { requests.push(JSON.parse(body)); return reply(provider); },
    });
  }
  const [a, b, c] = requests;
  assert.deepEqual(a.input.slice(0, -1), b.input.slice(0, -1));
  assert.equal(a.instructions, c.instructions);
  assert.equal(a.prompt_cache_key, c.prompt_cache_key);
  assert.ok(JSON.stringify(a.input).includes('## views'));
  assert.ok(!JSON.stringify(c.input).includes('## views'));
  assert.ok(!JSON.stringify(c).includes('Project A'));
});

test('the future OpenRouter Responses format uses session routing and translated breakpoints without direct OpenAI keys', async () => {
  const { responsesPrompt } = await cache;
  const history = [{ role: 'user', content: 'Question' }];
  const settings = { provider: 'openrouter', sessionId: 'opaque-17', tools: [], instructions: 'Fixed', snapshot: 'Project' };
  for (const model of ['anthropic/claude-sonnet-4-6', 'openai/gpt-6.2-sol']) {
    const request = responsesPrompt({ ...settings, model }, history);
    assert.equal(request.session_id, settings.sessionId);
    assert.equal(request.prompt_cache_key, undefined);
    assert.equal(request.input[0].content[0].prompt_cache_breakpoint.mode, 'explicit');
    assert.equal(request.input[1].content[0].prompt_cache_breakpoint.mode, 'explicit');
    assert.equal(request.cache_control?.type, model.startsWith('anthropic/') ? 'ephemeral' : undefined);
    assert.deepEqual(request.input.at(-1), history[0]);
  }
  const other = responsesPrompt({ ...settings, model: 'custom/model' }, history);
  assert.equal(other.session_id, settings.sessionId);
  assert.ok(!JSON.stringify(other).includes('prompt_cache_breakpoint'));
});

test('one-off summaries skip paid cache writes on supported models and omit all workspace context', async () => {
  const { responsesPrompt, anthropicPrompt } = await cache;
  const options = { model: 'gpt-5.6', instructions: 'Summarize', snapshot: 'Private data', guidance: ['Guides'] };
  const input = [{ role: 'user', content: 'Only the reply' }];
  const request = responsesPrompt(options, input);
  assert.deepEqual(request.prompt_cache_options, { mode: 'explicit' });
  assert.deepEqual(request.input, input);
  assert.deepEqual(anthropicPrompt(options, input), { system: 'Summarize', messages: input });
});

test('different diagram questions cache common instructions before type-specific ArchUML sections', async () => {
  const { optimizeArchitecture } = await session;
  const { blankModel } = await modelModule;
  const provider = 'anthropic';
  const requests = [];
  for (const prompt of ['Draw a sequence diagram for the heartbeat.', 'Draw a component diagram for the gateway.']) {
    await optimizeArchitecture({ provider, design: blankModel(), apiKey, prompt }, {
      readSkill, async fetchRequest(_url, { body }) { requests.push(JSON.parse(body)); return reply(provider); },
    });
  }
  const [first, second] = requests.map(request => request.messages);
  assert.equal(first[0].content[0].cache_control.type, 'ephemeral');
  assert.ok(first[0].content[0].text === second[0].content[0].text);
  assert.deepEqual(first[1], second[1]);
  assert.match(first.at(-2).content, /## archuml\/sequence/);
  assert.match(second.at(-2).content, /## archuml\/structure/);
  assert.match(first.at(-2).content, /## Sequence Diagrams/);
  assert.doesNotMatch(first.at(-2).content, /## Component Diagrams/);
  assert.match(second.at(-2).content, /## Component Diagrams/);
  assert.doesNotMatch(second.at(-2).content, /## Sequence Diagrams/);
});

test('an edit preserves the cacheable DSL and history, applies one lossless patch and exposes the live canonical source', async () => {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { printDesignDsl, parseDesignDsl } = await import('../../js/architecture-studio/analysis.mjs');
  const { optimizeArchitecture } = await session;
  const design = studioExamples.find(e => e.id === 'relay').model;
  const original = printDesignDsl(design);
  const changed = original.replace('Duration 820 ms;', 'Duration 430 ms;');
  const memory = {};
  const provider = 'anthropic';
  const requests = [];
  const history = [{ role: 'user', content: 'Explain the baseline.' }, { role: 'assistant', content: 'Old measurement. '.repeat(350) }];
  for (const source of [original, changed]) {
    await optimizeArchitecture({ design: parseDesignDsl(source), provider, model: 'claude-sonnet-4-6', memory, history, apiKey,
      prompt: 'Check the decoder.', chats: { skills: ['views'] } }, { readSkill,
      async fetchRequest(_url, { body }) {
        requests.push(JSON.parse(body));
        return reply(provider, requests.length === 2 ? [call(provider, 'source', 'read_studio', { source: 'dsl' })] : undefined);
      },
    });
  }
  const [before, after, followup] = requests;
  const historyEnd = before.messages.findIndex(m => m.role === 'assistant');
  assert.ok(historyEnd > 0);
  assert.deepEqual(before.messages.slice(0, historyEnd + 1), after.messages.slice(0, historyEnd + 1));
  assert.equal(after.messages[historyEnd].content[0].cache_control.type, 'ephemeral');
  assert.ok(JSON.stringify(after).match(/"cache_control"/g).length <= 4);
  const patch = JSON.parse(after.messages.find(m => typeof m.content === 'string' && m.content.includes('Current DSL update')).content.split('\n')[1]);
  assert.equal(original.replace(patch.find, () => patch.replace), changed);
  assert.equal(JSON.parse(followup.messages.at(-1).content[0].content).text, changed.slice(0, 6000));
  assert.equal(history[1].content, 'Old measurement. '.repeat(350));
});

test('successive small edits reconstruct the current design without chaining patches and periodically refresh', async () => {
  const { projectSnapshot } = await import('../../js/architecture-studio/assistant-snapshot.mjs');
  const memory = {};
  const baseline = 'System "Example" {\n' + '  // unchanged declaration\n'.repeat(80) + '  Duration 820 ms;\n}';
  for (let i = 0; i <= 5; i++) {
    const text = baseline.replace('820', String(820 - i));
    const { snapshot, currentFacts } = projectSnapshot({ dsl: { text, nextOffset: null } }, memory, 'openai', 'one', i);
    const source = JSON.parse(snapshot.split('\n')[1]).dsl.text;
    if (i === 0 || i === 5) {
      assert.equal(source, text);
      assert.doesNotMatch(currentFacts, /DSL update/);
    } else {
      assert.equal(source, baseline);
      const patch = JSON.parse(currentFacts.split('\n')[1]);
      assert.equal(source.replace(patch.find, () => patch.replace), text);
    }
  }
});

test('a stale, paged, large or different-model update gets an independent current snapshot', async () => {
  const { projectSnapshot } = await import('../../js/architecture-studio/assistant-snapshot.mjs');
  const memory = {};
  const source = 'Model\n' + 'other declaration\n'.repeat(100) + 'duration 20\n';
  const snapshot = (text, time, model = 'first', nextOffset = null) =>
    projectSnapshot({ dsl: { text, nextOffset } }, memory, 'anthropic', model, time);
  snapshot(source, 0);
  for (const [text, time, model, offset] of [
    [source.replace('20', '21'), 300001], [source.replace('20', '22'), 300002, 'second'],
    [source.replaceAll('other', 'new'), 300003, 'second'], [source.slice(0, 500), 300004, 'second', 500],
  ]) {
    const part = snapshot(text, time, model, offset);
    assert.equal(JSON.parse(part.snapshot.split('\n')[1]).dsl.text, text);
    assert.doesNotMatch(part.currentFacts, /DSL update/);
  }
});
