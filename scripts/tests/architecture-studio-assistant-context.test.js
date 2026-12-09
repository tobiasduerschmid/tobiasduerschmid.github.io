const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { readFile } = require('node:fs/promises');
const studio = file => import('../../js/architecture-studio/' + file + '.mjs');
const readSkill = file => readFile(path.resolve(__dirname, '../../js/architecture-studio/skills', file), 'utf8');
const example = async id => structuredClone((await studio('examples')).studioExamples.find(entry => entry.id === id).model);

test('token pressure retires whole messages while many short exchanges remain verbatim', async () => {
  const { chatContextUsage, conversationContext } = await studio('assistant-context');
  const pair = content => [{ role: 'user', content: 'Why?' }, { role: 'assistant', content }];
  const short = Array.from({ length: 100 }, () => pair('Check the run.')).flat();
  assert.deepEqual(conversationContext(short).recent, short);
  const formerLimit = pair(' token'.repeat(13000));
  assert.deepEqual(conversationContext(formerLimit).recent, formerLimit);
  const long = pair(' token'.repeat(17000));
  const history = [...long, ...short];
  const usage = chatContextUsage(history);
  assert.ok(usage.used >= usage.limit);
  const compacted = conversationContext(history);
  assert.deepEqual(compacted.retiring, long);
  assert.deepEqual(compacted.recent, short);
  assert.equal(chatContextUsage(history, compacted.notedTurns).used, chatContextUsage(short).used);
  const sameSize = pair('345678'.repeat(9000));
  const prose = pair(' token'.repeat(9000));
  assert.equal(chatContextUsage(sameSize).used > usage.limit, true);
  assert.equal(chatContextUsage(prose).used < usage.limit, true);
  assert.equal(conversationContext(prose).retiring.length, 0);
  assert.deepEqual(conversationContext(sameSize).retiring, sameSize);
});

test('a normal model travels whole, while a large model keeps the full view, backlog and pageable source', async () => {
  const { createAssistantWorkspace } = await studio('assistant-tools');
  const { printDesignDsl, printArchitectureDsl } = await studio('studio-dsl');
  const design = await example('checkout');
  assert.ok(printDesignDsl(design).length > 6000);
  const normal = createAssistantWorkspace({ design }).context();
  assert.equal(normal.dsl.text, printDesignDsl(design));
  assert.equal(normal.dsl.nextOffset, null);
  const large = { ...design, diagramLayout: { topology: Object.fromEntries(Array.from({ length: 2200 },
    (_, i) => ['sample' + i, { x: i, y: i * 2 }])) }, review: {
    requirements: [{ id: 'checkout', title: 'Pay once', criteria: [{ id: 'one', markdown: 'One charge after retry.' }] }],
    scenarios: [{ id: 'fast', requirement: 'checkout', source: 'Customer', stimulus: 'Pay', environment: 'Peak',
      artifact: 'Billing', response: 'Confirmation', measure: 'Within one second' }],
  } };
  const workspace = createAssistantWorkspace({ design: large });
  const { dsl, requirements } = workspace.context();
  assert.ok(dsl.nextOffset > 0);
  assert.deepEqual(requirements.records, large.review);
  const projection = { kind: 'deployment' };
  const { currentView } = workspace.viewContext({ view: 'deployment-diagram', projection, selection: null });
  assert.equal(currentView.viewDsl, printArchitectureDsl(large, projection));
  const next = await workspace.executeTool('read_studio', { source: 'dsl', offset: dsl.nextOffset });
  assert.ok(printDesignDsl(large).startsWith(dsl.text + next.text));
  const view = { view: 'json' };
  assert.equal(workspace.viewContext(view).currentView.viewDsl, printDesignDsl(large));
});

test('an oversized backlog retains an addressable index and the selected Requirements view has every record', async () => {
  const { createAssistantWorkspace } = await studio('assistant-tools');
  const requirements = Array.from({ length: 50 }, (_, i) =>
    ({ id: 'r' + i, title: 'Story ' + i, markdown: ' verify'.repeat(390) }));
  const workspace = createAssistantWorkspace({ design: { ...await example('network'), review: { requirements } } });
  const { index } = workspace.context().requirements;
  assert.deepEqual(index.requirements.map(item => item.id), requirements.map(item => item.id));
  const last = await workspace.executeTool('read_studio', { source: 'requirements', path: ['requirements', '49'] });
  assert.deepEqual(JSON.parse(last.text), requirements[49]);
  assert.deepEqual(workspace.viewContext({ view: 'requirements' }).currentView.requirements, requirements);
});

test('all activity chats supply their published guidance on the first request without duplicate lookups', async () => {
  const { activityChats } = await studio('assistant-activities');
  const { createSkillReader } = await studio('assistant-skills');
  for (const [, name, , topics] of activityChats) {
    const reader = createSkillReader(readSkill);
    const [prefix] = await reader.forQuestion('What should I do here?', undefined, topics);
    for (const topic of topics) {
      assert.ok(prefix.includes('## ' + topic + '\n'), name);
      assert.ok(!prefix.includes('unavailable. Proceed'), name);
    }
    assert.match(await reader.load(topics), /already supplied/i);
  }
});

for (const provider of ['openai', 'anthropic']) {
  test(provider + ' keeps an identical prefix through the shared conversation when selection and question change', async () => {
    const { optimizeArchitecture } = await studio('assistant-session');
    const design = await example('network');
    const requests = [];
    const history = [{ role: 'user', content: 'Is bandwidth fixed?' }, { role: 'assistant', content: 'Currently yes.' }];
    for (const [prompt, view] of [['Review these user stories.', 'requirements'], ['Improve latency.', 'results']]) {
      await optimizeArchitecture({ design, history, provider, apiKey: 'fake', prompt, view: { view, selection: null },
        chats: { name: 'Pinned', skills: ['views', 'design-review'] } }, { readSkill,
        async fetchRequest(_url, { body }) {
          const data = JSON.parse(body);
          requests.push(data.input ?? data.messages);
          return Response.json(provider === 'openai' ? { output: [{ type: 'message', content: [{ text: 'OK' }] }] }
            : { content: [{ type: 'text', text: 'OK' }] });
        },
      });
    }
    const [first, next] = requests;
    const end = first.findIndex(message => message.content === 'Currently yes.') + 1;
    assert.ok(end > 2);
    assert.deepEqual(first.slice(0, end), next.slice(0, end));
    assert.ok(JSON.stringify(first.slice(0, end)).includes('Architecture Studio snapshot'));
    assert.match(JSON.stringify(first.slice(end)), /requirements\/stories/);
    assert.match(JSON.stringify(next.slice(end)), /tactics\/performance/);
  });
}
