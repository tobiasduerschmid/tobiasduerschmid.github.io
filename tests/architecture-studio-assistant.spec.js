const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu, chooseView, viewButton } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const providerUrl = 'https://api.openai.com/v1/responses';
const button = (area, name) => area.getByRole('button', { name, exact: true });
const toggle = studio => studio.getByLabel('Enable AI assistant for this project');

const chatWindow = studio => studio.getByRole('region', { name: 'Architecture assistant', exact: true });
const optionsDialog = page => page.getByRole('dialog', { name: 'Assistant options', exact: true });

async function openOptions(from) {
  await button(from, 'Assistant options').click();
  const options = optionsDialog(from.page());
  await expect(options).toBeVisible();
  return options;
}

async function openSpeechOptions(chat) {
  const options = await openOptions(chat);
  if (!await options.getByRole('combobox', { name: 'Reading voice' }).isVisible()) {
    await options.getByText('Read aloud', { exact: true }).click();
  }
  return options;
}

async function openChat(studio) {
  await openMenu(studio);
  await toggle(studio).check();
  await closeMenu(studio);
  await button(studio, 'Open assistant chat').click();
  const chat = chatWindow(studio);
  await expect(chat).toBeVisible();
  return chat;
}

async function useTestKey(chat) {
  const options = await openOptions(chat);
  await options.getByLabel('API key', { exact: true }).fill('fake-studio-test-credential');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
}

async function send(chat, text) {
  await chat.getByLabel('Message', { exact: true }).fill(text);
  await button(chat, 'Send message').click();
}

const call = (name, args) => ({ type: 'function_call', name, arguments: JSON.stringify(args), call_id: name });
const answer = text => ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] });

test('new projects start with chat off and keep the chosen setting after reload', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await button(studio, 'New design').click();
  await openMenu(studio);
  await expect(toggle(studio)).not.toBeChecked();
  await expect(button(studio, 'Assistant options')).toBeHidden();
  await expect(button(studio, 'Open assistant chat')).toBeHidden();
  const chat = await openChat(studio);
  await chat.getByRole('textbox', { name: 'Message' }).focus();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();
  await expect(button(studio, 'Open assistant chat')).toBeFocused();
  await page.reload();
  await openMenu(studio);
  await expect(toggle(studio)).toBeChecked();
  await toggle(studio).uncheck();
  await page.reload();
  await openMenu(studio);
  await expect(button(studio, 'Open assistant chat')).toBeHidden();
});

test('project options configure the docked chat while the canvas remains available for editing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const chat = chatWindow(studio);
  const launcher = button(studio, 'Open assistant chat');
  await openMenu(studio);
  await toggle(studio).check();
  const options = await openOptions(studio);
  await expect(options.getByRole('textbox', { name: 'Message', exact: true })).toHaveCount(0);
  await options.getByLabel('API key', { exact: true }).fill('test-key-used-from-project-options');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await a11yCheckpoint(page, 'Assistant options opened from the project', { feature: 'architecture-studio', include: '[data-assistant-options]' });
  await button(options, 'Done').click();
  await expect(chat).toBeHidden();
  await closeMenu(studio);
  await expect(launcher).toBeInViewport();
  await expectBottomRight(launcher, studio);
  await launcher.click();
  await expect(chat.getByRole('textbox', { name: 'Message' })).toBeVisible();
  await expect(chat.getByRole('combobox', { name: 'Provider' })).toHaveCount(0);
  await expectBottomRight(chat, studio);
  await chooseView(studio, 'Deployment');
  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(chat).toBeVisible();
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer('Inspect host contention.')] } }));
  await send(chat, 'What should I check on the deployment?');
  await expect(chat.getByRole('log')).toContainText('Inspect host contention.');
});

async function expectBottomRight(surface, studio) {
  const bounds = await surface.boundingBox();
  const frame = await studio.boundingBox();
  const toolbar = await studio.getByRole('group', { name: 'Canvas', exact: true }).boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds.y + bounds.height, 'chat clears the bottom toolbar').toBeLessThanOrEqual(toolbar.y + 1);
  const right = frame.x + frame.width - bounds.x - bounds.width;
  const bottom = frame.y + frame.height - bounds.y - bounds.height;
  expect(right).toBeGreaterThanOrEqual(-1);
  expect(bottom).toBeGreaterThanOrEqual(-1);
  expect(right).toBeLessThan(frame.width / 4);
  expect(bottom).toBeLessThan(frame.height / 4);
  expect(bounds.x - frame.x).toBeGreaterThan(right);
  expect(bounds.y - frame.y).toBeGreaterThan(bottom);
}

test('chat uses the chosen API model, simulates a DSL change, and applies it as one undoable edit', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  const log = chat.getByRole('log', { name: 'Chat messages' });
  await page.route('https://api.openai.com/v1/models', route => route.fulfill({ json: { data: [{ id: 'account-model' }] } }));
  await options.getByLabel('API key', { exact: true }).fill('fake-studio-test-credential');
  await button(options, 'Load available models').click();
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption('account-model');
  await button(options, 'Use key').click();
  await button(options, 'Done').click();
  const firstPrompt = 'Can you halve decoder time?';
  const firstReply = 'The candidate simulation finished with the shorter decoder duration.';
  const nextReply = 'The baseline used 820 ms per decode.';
  const transcript = [];
  const steps = [
    [call('edit_design', { designId: 'baseline', edits: [{ find: 'Duration 820 ms;', replace: 'Duration 410 ms;' }] })],
    [call('simulate_design', { designId: 'candidate-1' })],
    [call('propose_design', { designId: 'candidate-1', reason: 'Halve the service time assumed for Decoder.' })],
    [answer(firstReply)], [answer(nextReply)],
  ];
  await page.route(providerUrl, async route => {
    const request = route.request().postDataJSON();
    transcript.push(request);
    await route.fulfill({ json: { output: steps[transcript.length - 1] } });
  });
  await send(chat, firstPrompt);
  await expect(log).toContainText(firstReply);
  expect(transcript.every(request => request.model === 'account-model')).toBe(true);
  const runOutput = transcript[2].input.find(item => item.type === 'function_call_output' && item.call_id === 'simulate_design');
  expect(JSON.parse(runOutput.output).outcomes.length).toBeGreaterThan(0);
  await expect(chat.getByRole('region', { name: 'Proposed changes' })).toContainText('410');
  await chat.getByText('Simulation evidence', { exact: true }).click();
  await expect(chat.getByText('Baseline · No completed run.')).toBeVisible();
  await expect(chat.getByText(/^Candidate · /)).toContainText(JSON.parse(runOutput.output).outcomes[0].headline);
  await a11yCheckpoint(page, 'Assistant with a simulation and an editable proposal', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await button(chat, 'Review changes').click();
  const review = studio.getByRole('region', { name: 'Review proposed changes', exact: true });
  await button(review, 'Accept change').click();
  await button(review, 'Apply accepted changes').click();
  await expect(review).toBeHidden();
  if (!await chat.isVisible()) await button(studio, 'Open assistant chat').click();
  await expect(log).toContainText(/applied/i);
  const followUp = 'What duration did the baseline use?';
  const composer = chat.getByRole('textbox', { name: 'Message' });
  await composer.fill(followUp);
  await openOptions(chat);
  await button(options, 'Done').click();
  await expect(composer).toHaveValue(followUp);
  await expect(log).toContainText(firstReply);
  await button(chat, 'Send message').click();
  await expect(log).toContainText(nextReply);
  expect(transcript.at(-1).input).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: 'user', content: firstPrompt }),
    expect.objectContaining({ role: 'assistant', content: expect.stringContaining(firstReply) }),
  ]));
  await button(chat, 'Minimize chat').click();
  await closeMenu(studio);
  await button(studio, 'Undo').click();
  await openMenu(studio, 'Model DSL');
  await expect(studio.getByLabel('Model DSL source')).toHaveValue(/Duration 820 ms;/);
});

test('continuing an availability analysis reuses its simulated candidate after bounded tool use', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const question = 'How can we optimize availability in this architecture?';
  const followUp = 'Which assumption should we test next?';
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const composer = chat.getByRole('textbox', { name: 'Message' });
  const resume = button(chat, 'Continue analysis');
  let readCount = 0;
  let checkpointSent = false;
  let resumedRequests = 0;
  let candidateId;
  let baselineMeasurement;
  let candidateMeasurement;
  await page.route(providerUrl, async route => {
    const request = route.request().postDataJSON();
    const latestQuestion = request.input.findLast(item => item.role === 'user').content;
    const resultFor = id => request.input.find(item => item.type === 'function_call_output' && item.call_id === id);
    let response;
    if (latestQuestion.startsWith(followUp)) {
      response = answer('Test the decoder repair time.');
    } else if (checkpointSent) {
      resumedRequests++;
      if (!resultFor('propose_design')) {
        response = call('propose_design', { designId: candidateId, reason: 'Review the shorter decoder service time.' });
      } else {
        response = answer('Review the tested decoder change.');
      }
    } else if (request.tool_choice === 'none') {
      checkpointSent = true;
      response = answer('The baseline measured ' + baselineMeasurement + '. A candidate is ready to review.');
    } else if (resultFor('candidate-run')) {
      candidateMeasurement = JSON.parse(resultFor('candidate-run').output).outcomes[0].headline;
      response = { ...call('read_studio', { source: 'dsl' }), call_id: 'read-' + ++readCount };
    } else if (resultFor('edit_design')) {
      candidateId = JSON.parse(resultFor('edit_design').output).designId;
      response = { ...call('simulate_design', { designId: candidateId }), call_id: 'candidate-run' };
    } else if (resultFor('baseline-run')) {
      baselineMeasurement = JSON.parse(resultFor('baseline-run').output).outcomes[0].headline;
      response = call('edit_design', { designId: 'baseline', edits: [{ find: 'Duration 820 ms;', replace: 'Duration 410 ms;' }] });
    } else {
      response = { ...call('simulate_design', { designId: 'baseline' }), call_id: 'baseline-run' };
    }
    await route.fulfill({ json: { output: [response] } });
  });

  await send(chat, question);
  await expect(log).toContainText('The baseline measured');
  expect(readCount).toBeGreaterThan(0);
  await expect(log).toContainText(baselineMeasurement);
  await expect(log.getByText(question, { exact: true })).toHaveCount(1);
  await expect(composer).toHaveValue('');
  await expect(button(chat, 'Retry message')).toBeHidden();
  await expect(resume).toBeVisible();
  await composer.fill(followUp);
  expect(resumedRequests).toBe(0);
  await resume.click();
  await expect(log).toContainText('Review the tested decoder change.');
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  await expect(proposal).toContainText('410');
  await proposal.getByText('Simulation evidence', { exact: true }).click();
  await expect(proposal.getByText(/^Baseline · /)).toContainText(baselineMeasurement);
  await expect(proposal.getByText(/^Candidate · /)).toContainText(candidateMeasurement);
  await expect(log.getByText(question, { exact: true })).toHaveCount(1);
  await expect(resume).toBeHidden();
  await expect(composer).toHaveValue(followUp);
  await button(chat, 'Send message').click();
  await expect(log).toContainText('Test the decoder repair time.');
  await expect(resume).toBeHidden();
});

test('editing the studio design retires a paused analysis and the next question uses the new DSL', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const resume = button(chat, 'Continue analysis');
  const followUp = 'What decoder duration is in this version?';
  let readCount = 0;
  await page.route(providerUrl, async route => {
    const request = route.request().postDataJSON();
    const latestQuestion = request.input.findLast(item => item.role === 'user').content;
    let response;
    if (latestQuestion.startsWith(followUp)) {
      // The current snapshot can be cached separately from the latest question.
      const hasUpdatedDsl = request.input.some(item => item.role === 'user' && item.content.includes('Duration 430 ms;'));
      response = answer(hasUpdatedDsl ? 'The current decoder duration is 430 ms.' : 'The current version has the previous duration.');
    } else if (request.tool_choice === 'none') {
      response = answer('Check the decoder service time.');
    } else {
      response = { ...call('read_studio', { source: 'dsl' }), call_id: 'read-' + ++readCount };
    }
    await route.fulfill({ json: { output: [response] } });
  });

  await send(chat, 'How could I change decoder latency?');
  await expect(resume).toBeVisible();
  await openMenu(studio, 'Model DSL');
  const dslSheet = studio.getByRole('region', { name: 'Model DSL', exact: true });
  const source = dslSheet.getByLabel('Model DSL source', { exact: true });
  await source.fill((await source.inputValue()).replace('Duration 820 ms;', 'Duration 430 ms;'));
  await button(dslSheet, 'Apply DSL model').click();
  await expect(dslSheet.getByText('DSL model applied.', { exact: true })).toBeVisible();
  await button(dslSheet, 'Back to the diagram').click();
  await expect(chat).toBeVisible();
  await expect(resume).toBeHidden();
  await send(chat, followUp);
  await expect(chat.getByRole('log')).toContainText('The current decoder duration is 430 ms.');
});

test('retrying a failed send preserves the next draft and shows the original question once', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const question = 'How can we optimize availability in this architecture?';
  const nextDraft = 'Which repair time should I measure?';
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const composer = chat.getByRole('textbox', { name: 'Message' });
  const retry = button(chat, 'Retry message');
  const requests = [];
  let retryRequest;
  await page.route(providerUrl, async route => {
    const latestQuestion = route.request().postDataJSON().input.findLast(item => item.role === 'user').content;
    requests.push(latestQuestion);
    if (requests.length === 1) {
      await route.fulfill({ status: 503, json: {} });
      return;
    }
    if (requests.length === 2) { retryRequest = route; return; }
    await route.fulfill({ json: { output: [answer('Measure decoder repair time.')] } });
  });

  await send(chat, question);
  await expect(retry).toBeVisible();
  await expect(log.getByText(/waiting for the assistant/i)).toBeHidden();
  await expect(log.getByText(question, { exact: true })).toHaveCount(1);
  await expect(composer).toHaveValue('');
  await composer.fill(nextDraft);
  await retry.click();
  await expect.poll(() => Boolean(retryRequest)).toBe(true);
  await expect(log.getByText(/waiting for the assistant/i)).toBeInViewport({ ratio: 1 });
  await retryRequest.fulfill({ json: { output: [answer('Compare recovery strategies.')] } });
  await expect(log).toContainText('Compare recovery strategies.');
  expect(requests[1]).toEqual(expect.stringContaining(question));
  await expect(log.getByText(question, { exact: true })).toHaveCount(1);
  await expect(composer).toHaveValue(nextDraft);
  await expect(retry).toBeHidden();
  await button(chat, 'Send message').click();
  await expect(log).toContainText('Measure decoder repair time.');
});

test('an assistant reply uses semantic Markdown and an accessible inline architecture diagram', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const caption = 'Follow the frame before measuring the queue.';
  const reply = [
    '## Test the decoder queue',
    '',
    '- Measure **queue depth** before changing `Decoder`.',
    '- Keep arrival times fixed.',
    '',
    '```text',
    'Duration 410 ms;',
    '```',
    '',
    '```archuml-sequence',
    '@startuml',
    'caption: ' + caption,
    'participant receiver: Receiver',
    'participant decoder: Decoder',
    'receiver ->> decoder: frame',
    '@enduml',
    '```',
  ].join('\n');
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(reply)] } }));
  await send(chat, 'Can you show me where to measure the queue?');

  await expect(log.getByRole('heading', { name: 'Test the decoder queue', exact: true })).toBeVisible();
  const items = log.getByRole('list').filter({ hasText: 'Keep arrival times fixed.' }).getByRole('listitem');
  await expect(items).toHaveText(['Measure queue depth before changing Decoder.', 'Keep arrival times fixed.']);
  await expect(items.getByRole('strong')).toHaveText('queue depth');
  await expect(items.getByRole('code')).toHaveText('Decoder');
  await expect(log.locator('pre').filter({ hasText: 'Duration 410 ms;' })).toBeVisible();
  const figure = log.getByRole('figure');
  await expect(figure.locator('svg')).toBeVisible();
  await expect(figure.getByRole('img')).toHaveAccessibleName(/Receiver.*Decoder|Decoder.*Receiver/i);
  await expect(figure.locator('figcaption')).toContainText(/Receiver.*Decoder|Decoder.*Receiver|Follow the frame/i);
  await a11yCheckpoint(page, 'Formatted chat reply with a sequence diagram', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
});

test('a requirements draft supplies INVEST up front and the agent can request the SE Book examples together', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const requests = [];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    const response = requests.length === 1
      ? call('load_skills', { topics: ['requirements/stories', 'requirements/scenarios'] })
      : answer('Keep one owner for author search.');
    return route.fulfill({ json: { output: [response] } });
  });
  await send(chat, 'Draft requirements for a library catalogue.');
  await expect(chat.getByRole('log')).toContainText('Keep one owner for author search.');
  expect(requests).toHaveLength(2);
  const initial = JSON.stringify(requests[0].input);
  expect(initial).toContain('INVEST');
  expect(initial).not.toContain('Octavia Butler');
  const guides = requests[1].input.find(item => item.type === 'function_call_output' && item.call_id === 'load_skills').output;
  expect(guides).toContain('Octavia Butler');
  expect(guides).toContain('deadlineMs 500');
  expect(guides).not.toContain('## requirements\n');
});

for (const [type, topic] of [['sequence', 'sequence'], ['component', 'structure']]) {
  test('chat loads the published ArchUML reference and renders its ' + type + ' guide example', async ({ page }) => {
    const studio = await openStudio(page);
    const chat = await openChat(studio);
    await useTestKey(chat);
    const manual = await readFile(path.resolve(__dirname, '../js/ArchUML/REFERENCE.md'), 'utf8');
    const guide = await readFile(path.resolve(__dirname, '../js/architecture-studio/skills/archuml/references', topic + '.md'), 'utf8');
    const [example, caption] = guide.match(/```archuml-\w+\n@startuml\ncaption: (.+)\n[\s\S]+?\n@enduml\n```/);
    const requests = [];
    await page.route(providerUrl, route => {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ json: { output: [answer(example)] } });
    });
    await send(chat, 'Draw a ' + type + ' diagram showing the handoff.');
    const figure = chat.getByRole('log').getByRole('figure');
    await expect(figure.getByRole('img')).toBeVisible();
    await expect(figure.locator('figcaption')).toHaveText(caption);
    expect(requests).toHaveLength(1);
    const input = requests[0].input.map(message => message.content).join('\n');
    expect(input.includes(manual), 'the entire deployed reference reaches the provider').toBe(true);
    expect(input.includes(guide.trim()), 'the relevant guide accompanies the first request').toBe(true);
    expect(input).toContain('## archuml\n');
    expect(input).not.toContain('archuml unavailable');
    await a11yCheckpoint(page, 'ArchUML ' + type + ' guide example', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  });
}

test('chat repairs mixed sequence notation and sends the diagram and design guidance', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const caption = 'The monitor sends a ping and the outbox sends an echo on a separate connector.';
  const reply = [
    '```archuml-component',
    '@startuml',
    'caption: ' + caption,
    'component marsMonitor: marsMonitor',
    'component marsOutbox: marsOutbox',
    'marsMonitor ->> marsOutbox : marsPing (Ping)',
    'marsOutbox ->> marsMonitor : marsEcho (Echo)',
    '@enduml',
    '```',
  ].join('\n');
  let instructions;
  await page.route(providerUrl, route => {
    instructions = route.request().postDataJSON().instructions;
    return route.fulfill({ json: { output: [answer(reply)] } });
  });
  await send(chat, 'Show the monitor ping and echo.');

  const figure = chat.getByRole('figure');
  await expect(figure.getByRole('img')).toHaveAccessibleName(/marsMonitor.*marsOutbox/i);
  await expect(figure.locator('svg')).toContainText('marsPing (Ping)');
  await expect(figure.locator('svg')).toContainText('marsEcho (Echo)');
  await expect(figure.locator('figcaption')).toHaveText(caption);
  await figure.getByText('Diagram source (ArchUML)', { exact: true }).click();
  await expect(figure.locator('pre')).toContainText('participant marsMonitor: marsMonitor');
  expect(instructions).toContain('ArchUML notation reference');
  expect(instructions).toContain('A ->> B : event is asynchronous');
  expect(instructions).toContain('Software Design Toolkit (Studio summary)');
});

test('an incomplete diagram leaves its source readable and external markup stays inert', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const remoteRequests = [];
  await page.route('https://assets.example.test/**', async route => {
    remoteRequests.push(route.request().url());
    await route.abort();
  });
  const reply = [
    'Inspect the receiver first.',
    '',
    '<button>Change the model</button>',
    '',
    '[Visit external notes](https://assets.example.test/notes)',
    '',
    '[Embedded text](data:text/plain,diagram)',
    '',
    '![Remote diagram](https://assets.example.test/diagram.png)',
    '',
    '```archuml-sequence',
    '@startuml',
    'participant source: UnfinishedReceiver',
    '```',
  ].join('\n');
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(reply)] } }));
  await send(chat, 'Walk me through this receiver.');
  await expect(log.getByText('Inspect the receiver first.', { exact: true })).toBeVisible();
  await expect(log.locator('pre').filter({ hasText: 'participant source: UnfinishedReceiver' })).toBeVisible();
  await expect(button(log, 'Change the model')).toHaveCount(0);
  await expect(log.getByRole('link', { name: 'Visit external notes' })).toHaveAttribute('href', 'https://assets.example.test/notes');
  await expect(log.getByRole('link', { name: 'Embedded text' })).toHaveCount(0);
  await expect(log).toContainText('Remote diagram');
  await expect(log.getByRole('img')).toHaveCount(0);
  expect(remoteRequests).toEqual([]);
});

/** The rendered start of the text, including space taken up by an icon or padding before it. */
function firstLetter(locator) {
  return locator.evaluate(element => {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 1);
    const { x, y } = range.getBoundingClientRect();
    return { x, y };
  });
}

test('short and long answers begin where their waiting message appeared beneath the question', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const pendingRequests = [];
  await page.route(providerUrl, route => { pendingRequests.push(route); });
  const measurements = Array.from({ length: 30 }, (_, index) => 'Measure the queue in trial ' + (index + 1) + '.');
  const exchanges = [
    { question: 'Which trials should I measure?', lines: measurements },
    { question: 'Which trial should I repeat first?', lines: ['Repeat the first trial.'] },
  ];
  for (const [index, { question, lines }] of exchanges.entries()) {
    await send(chat, question);
    await expect.poll(() => pendingRequests.length).toBe(index + 1);
    const questionLine = log.getByText(question, { exact: true });
    const author = log.getByText('Assistant', { exact: true }).last();
    const waiting = log.getByText(/waiting for the assistant/i);
    await expect(waiting).toBeInViewport({ ratio: 1 });
    await expect(chat.getByText(/waiting for the assistant/i)).toHaveCount(1);
    if (index === 0) await a11yCheckpoint(page, 'Pending inline assistant reply', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
    const asked = await questionLine.boundingBox();
    const signed = await author.boundingBox();
    const start = await firstLetter(waiting);
    expect(asked.y + asked.height).toBeLessThanOrEqual(signed.y + 1);
    expect(signed.y + signed.height).toBeLessThanOrEqual(start.y + 1);

    await pendingRequests[index].fulfill({ json: { output: [answer(lines.join('\n\n'))] } });
    const firstLine = log.getByText(lines[0], { exact: true });
    await expect(firstLine).toBeInViewport({ ratio: 1 });
    await expect(log.getByText(lines.at(-1), { exact: true })).toBeAttached();
    await expect(chat.getByText(/waiting for the assistant/i)).toBeHidden();
    const reply = await firstLetter(firstLine);
    const signature = await author.boundingBox();
    expect(Math.abs(reply.x - start.x), 'the reply keeps the waiting line’s left edge').toBeLessThanOrEqual(2);
    expect(Math.abs(reply.y - start.y), 'the reply keeps the waiting line’s top edge').toBeLessThanOrEqual(2);
    expect(Math.abs(signature.y - signed.y), 'the assistant label stays in place').toBeLessThanOrEqual(2);
  }
});

test('reading an earlier reply keeps the reader in place until they select Latest reply', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const firstReply = Array.from({ length: 18 }, (_, index) => 'Check the queue in run ' + (index + 1) + '.').join('\n\n');
  let allowReply;
  const waitForRelease = new Promise(resolve => { allowReply = resolve; });
  const question = 'What should I compare across those runs?';
  await page.route(providerUrl, async route => {
    const current = route.request().postDataJSON().input.findLast(item => item.role === 'user').content;
    if (current.startsWith(question)) {
      await waitForRelease;
      await route.fulfill({ json: { output: [answer('Compare queue depth across runs.')] } });
      return;
    }
    await route.fulfill({ json: { output: [answer(firstReply)] } });
  });
  await send(chat, 'List the runs I should inspect.');
  const log = chat.getByRole('log');
  await expect(log).toContainText('Check the queue in run 18.');
  await send(chat, question);
  const earlierReply = log.getByText('Check the queue in run 1.', { exact: true });
  try {
    const conversation = chat.getByRole('region', { name: 'Conversation and proposals' });
    const waiting = log.getByText(/waiting for the assistant/i);
    await expect(waiting).toBeInViewport({ ratio: 1 });
    const noticeBounds = await waiting.boundingBox();
    const conversationBounds = await conversation.boundingBox();
    expect(noticeBounds.y).toBeGreaterThanOrEqual(conversationBounds.y - 1);
    expect(noticeBounds.y + noticeBounds.height).toBeLessThanOrEqual(conversationBounds.y + conversationBounds.height + 1);
    await conversation.press('Home');
    await expect(earlierReply).toBeInViewport();
  } finally {
    allowReply();
  }
  const newest = log.getByText('Compare queue depth across runs.', { exact: true });
  await expect(newest).toBeAttached();
  await expect(chat.getByText(/waiting for the assistant/i)).toBeHidden();
  await expect(chat.getByText('Reply received.', { exact: true })).toBeHidden();
  await expect(earlierReply).toBeInViewport();
  await expect(newest).not.toBeInViewport();
  await button(chat, 'Latest reply').press('Enter');
  await expect(newest).toBeInViewport();
  await expect(button(chat, 'Latest reply')).toBeHidden();
});

test('Enter sends a multiline draft once and leaves IME confirmation to the text editor', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const ready = chat.getByRole('img', { name: 'API key ready', exact: true });
  await expect(ready).toBeHidden();
  await useTestKey(chat);
  await expect(ready).toBeVisible();
  const readyBounds = await ready.boundingBox();
  const headerButton = await button(chat, 'Assistant options').boundingBox();
  expect(readyBounds.width).toBeLessThanOrEqual(headerButton.height);
  await expect(chat.getByText('Ready to chat.', { exact: true })).toBeHidden();

  const requests = [];
  await page.route(providerUrl, route => { requests.push(route); });
  const composer = chat.getByRole('textbox', { name: 'Message' });
  const log = chat.getByRole('log', { name: 'Chat messages' });
  const firstLine = 'Compare the two queues.';
  const secondLine = 'Start with the decoder.';
  await composer.fill(firstLine);
  await composer.press('End');
  await composer.press('Shift+Enter');
  await page.keyboard.insertText(secondLine);
  const question = firstLine + '\n' + secondLine;
  await expect(composer).toHaveValue(question);
  await composer.dispatchEvent('compositionstart');
  await composer.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
  await composer.dispatchEvent('compositionend');
  await expect(composer).toHaveValue(question);
  await expect(log.getByText(firstLine, { exact: false })).toHaveCount(0);
  expect(requests).toHaveLength(0);

  await composer.press('Enter');
  await expect.poll(() => requests.length).toBe(1);
  await expect(button(chat, 'Send message')).toBeHidden();
  await expect(button(chat, 'Cancel request')).toBeVisible();
  await expect(log).toContainText(firstLine);
  await expect(composer).toHaveValue('');
  expect(requests[0].request().postDataJSON().input.findLast(entry => entry.role === 'user').content).toContain(question);
  const draft = 'Keep this follow-up while the first reply is pending.';
  await composer.fill(draft);
  await composer.press('Enter');
  await expect(composer).toHaveValue(draft);
  await requests[0].fulfill({ json: { output: [answer('Inspect the decoder queue.')] } });
  await expect(log).toContainText('Inspect the decoder queue.');
  await expect(button(chat, 'Send message')).toBeVisible();
  await expect(button(chat, 'Cancel request')).toBeHidden();
  await expect(log).not.toContainText(draft);
  expect(requests).toHaveLength(1);

  const options = await openOptions(chat);
  await button(options, 'Lock key').click();
  await button(options, 'Done').click();
  await expect(ready).toBeHidden();
});

async function installChromeVoices(page) {
  // A headless browser has no voice service. Supply its public speech interface and observe utterances.
  await page.addInitScript(() => {
    const synth = new EventTarget();
    const voices = [
      { name: 'System English', voiceURI: 'local-en', lang: 'en-US', localService: true },
      { name: 'Google US English', voiceURI: 'google-en', lang: 'en-US', localService: false },
    ];
    synth.getVoices = () => voices;
    window.spoken = [];
    synth.speak = utterance => {
      synth.speaking = true;
      window.spoken.push({ voice: utterance.voice?.name, text: utterance.text });
      utterance.onstart?.();
    };
    synth.cancel = () => { synth.speaking = false; };
    Object.defineProperty(window, 'speechSynthesis', { value: synth });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
  });
}

test('Chrome voices read a structured takeaway on demand or automatically and keep reading when minimized', async ({ page }) => {
  await installChromeVoices(page);
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const options = await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Reading voice' })).toHaveValue('google-en');
  await button(options, 'Done').click();
  const takeaway = 'Start with the decoder queue because it holds incoming frames while workers are busy.';
  const structuredReply = [
    'Start with the **decoder** `queue` because it holds incoming frames while workers are busy.',
    '',
    '## Measurements',
    '',
    '1. Check the arrival interval.',
    '2. Measure service time.',
    '3. Count the busy workers.',
    '4. Inspect the waiting frames.',
    '',
    '| Trial | Frames |',
    '| --- | --- |',
    '| Baseline | 180 |',
    '| Candidate | 140 |',
    '',
    '```archuml-sequence',
    '@startuml',
    'participant receiver: Receiver',
    'participant decoder: Decoder',
    'receiver ->> decoder: enqueue',
    '@enduml',
    '```',
  ].join('\n');
  let requests = 0;
  await page.route(providerUrl, async route => {
    requests++;
    await route.fulfill({ json: { output: [answer(structuredReply)] } });
  });
  await send(chat, 'Where should I look?');
  await expect(chat.getByRole('log')).toContainText('Inspect the waiting frames.');
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
  await button(chat, 'Read latest reply').click();
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([{ voice: 'Google US English', text: takeaway }]);
  expect(requests).toBe(1);
  await expect(button(chat, 'Read latest reply')).toBeHidden();
  await button(chat, 'Stop reading').click();
  await expect(button(chat, 'Stop reading')).toBeHidden();
  await expect(button(chat, 'Read latest reply')).toBeEnabled();
  await openSpeechOptions(chat);
  await options.getByRole('combobox', { name: 'Reading voice' }).selectOption('local-en');
  await options.getByLabel('Read new replies aloud').check();
  await button(options, 'Done').click();
  await send(chat, 'What next?');
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([
    { voice: 'Google US English', text: takeaway }, { voice: 'System English', text: takeaway },
  ]);
  expect(requests).toBe(2);
  await button(chat, 'Minimize chat').click();
  await expect(chat).toBeHidden();
  expect(await page.evaluate(() => window.speechSynthesis.speaking)).toBe(true);
  await button(studio, 'Open assistant chat').click();
  await button(chat, 'Stop reading').click();
  expect(await page.evaluate(() => window.speechSynthesis.speaking)).toBe(false);
});

test('reading a list-first reply requests one spoken summary and reuses it for replay', async ({ page }) => {
  await installChromeVoices(page);
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const structuredReply = [
    '## Compare decoder recovery',
    '',
    '1. Record when a decoder first goes offline.',
    '2. Measure the delay until a healthy decoder handles its workload.',
    '3. Check whether the backlog clears afterward.',
  ].join('\n');
  const spokenSummary = 'Measure how quickly a healthy decoder takes over and whether it clears the backlog.';
  const requests = [];
  await page.route(providerUrl, async route => {
    requests.push(route.request().postDataJSON());
    const text = requests.length === 1 ? structuredReply : spokenSummary;
    await route.fulfill({ json: { output: [answer(text)] } });
  });
  await send(chat, 'How should I compare decoder recovery?');
  const log = chat.getByRole('log', { name: 'Chat messages' });
  await expect(log.getByRole('listitem')).toHaveCount(3);
  const read = button(chat, 'Read latest reply');
  await expect(read).toBeEnabled();
  expect(requests).toHaveLength(1);
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
  await read.click();
  const utterance = { voice: 'Google US English', text: spokenSummary };
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([utterance]);
  expect(requests).toHaveLength(2);
  const summaryRequest = requests[1];
  expect(summaryRequest.model).toBe(requests[0].model);
  expect(summaryRequest.tool_choice === 'none' || !summaryRequest.tools?.length).toBe(true);
  expect(JSON.stringify(summaryRequest.input)).toContain('whether the backlog clears afterward');
  await expect(log.getByRole('listitem')).toHaveCount(3);
  await button(chat, 'Stop reading').click();
  await read.click();
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([utterance, utterance]);
  expect(requests).toHaveLength(2);
});

test('a reloaded chat restores the selected custom model and unlocks with just its passphrase', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider', exact: true }).selectOption('anthropic');
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption({ label: 'Enter a custom model ID' });
  await options.getByRole('textbox', { name: 'Custom model ID', exact: true }).fill('private-custom-model');
  await options.getByRole('combobox', { name: 'Key storage' }).selectOption('save');
  await options.getByLabel('API key', { exact: true }).fill('test-only-anthropic-key');
  await options.getByLabel('Vault passphrase', { exact: false }).fill('test only unique long passphrase');
  await button(options, 'Encrypt and use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  const requests = [];
  await page.route('https://api.anthropic.com/**', async route => {
    requests.push({ url: route.request().url(), body: route.request().postDataJSON() });
    await route.fulfill({ json: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Measure decoder utilization.' }] } });
  });
  await page.reload();
  await expect(options).toBeHidden();
  await button(studio, 'Open assistant chat').click();
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('anthropic');
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toHaveValue('private-custom-model');
  await expect(options.getByRole('combobox', { name: 'Key storage' })).toHaveValue('unlock');
  await expect(options.getByLabel('API key', { exact: true })).toBeHidden();
  const passphrase = options.getByLabel('Vault passphrase', { exact: false });
  await expect(passphrase).toBeFocused();
  expect(requests).toEqual([]);
  await passphrase.fill('test only unique long passphrase');
  await button(options, 'Unlock key').click();
  await expect(options).toBeHidden();
  await expect(chat.getByLabel('Message', { exact: true })).toBeFocused();
  await send(chat, 'What is the bottleneck?');
  await expect(chat.getByRole('log')).toContainText('Measure decoder utilization.');
  expect(requests).toHaveLength(1);
  expect(requests[0].body.model).toBe('private-custom-model');
  expect(JSON.stringify(requests)).not.toContain('test-only-anthropic-key');
  expect(JSON.stringify(requests)).not.toContain('test only unique long passphrase');
  const cookie = (await page.context().cookies()).find(cookie => cookie.name === 'architecture-studio-assistant-connection');
  expect(JSON.parse(decodeURIComponent(cookie.value))).toEqual({ provider: 'anthropic', model: 'private-custom-model' });

  await openOptions(chat);
  await button(options, 'Lock key').click();
  await button(options, 'Done').click();
  const nextQuestion = 'Which workload caused it?';
  await send(chat, nextQuestion);
  await expect(options).toContainText('Enter or unlock a provider key before sending a message.');
  expect(requests).toHaveLength(1);
  await button(options, 'Done').click();
  await expect(chat.getByLabel('Message', { exact: true })).toHaveValue(nextQuestion);
});

test('account model and read-aloud preferences survive reload when set in different tabs', async ({ page, context }) => {
  await installChromeVoices(page);
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const speechPage = await context.newPage();
  await installChromeVoices(speechPage);
  const speechChat = await openChat(await openStudio(speechPage));
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider', exact: true }).selectOption('anthropic');
  await options.getByLabel('API key', { exact: true }).fill('test-account-model-key');
  let modelLists = 0;
  await page.route('https://api.anthropic.com/v1/models**', async route => {
    modelLists++;
    await route.fulfill({ json: { data: [{ id: 'account-v2', display_name: 'Account model' }] } });
  });
  await button(options, 'Load available models').click();
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption({ label: 'Account model' });
  await button(options, 'Done').click();
  const speech = await openSpeechOptions(speechChat);
  await speech.getByRole('combobox', { name: 'Reading voice' }).selectOption('local-en');
  await speech.getByLabel('Read new replies aloud').check();
  await speechPage.close();

  await page.reload();
  await button(studio, 'Open assistant chat').click();
  await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('anthropic');
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toHaveValue('account-v2');
  await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
  await expect(options.getByLabel('Read new replies aloud')).toBeChecked();
  const voice = options.getByRole('combobox', { name: 'Reading voice' });
  await expect(voice).toHaveValue('local-en');
  await voice.selectOption({ label: 'Browser default' });

  await page.reload();
  await button(studio, 'Open assistant chat').click();
  await openSpeechOptions(chat);
  await expect(voice).toHaveValue('');
  expect(modelLists).toBe(1);

  await page.goto('/cookies/');
  for (const key of ['connection', 'auto-read', 'voice']) {
    const remove = button(page, 'Delete architecture-studio-assistant-' + key);
    await remove.click();
    await expect(remove).toBeDisabled();
  }
  await openStudio(page);
  await button(studio, 'Open assistant chat').click();
  await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('openai');
  await expect(options.getByLabel('Read new replies aloud')).not.toBeChecked();
  await expect(voice).toHaveValue('google-en');
});
