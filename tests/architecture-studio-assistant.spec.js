const { readFile } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu, chooseView, viewButton, loadExample } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const providerUrl = 'https://api.openai.com/v1/responses';
const button = (area, name) => area.getByRole('button', { name, exact: true });
const toggle = studio => studio.getByLabel('Enable AI assistant for this project');

const chatWindow = studio => studio.getByRole('region', { name: 'ThinkMate', exact: true });
const optionsDialog = page => page.getByRole('dialog', { name: 'ThinkMate options', exact: true });

async function openOptions(from) {
  await button(from, 'ThinkMate options').click();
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
  await button(studio, 'Open ThinkMate chat').click();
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

test('a worker comparison stays a draft and its evidence follows the project into Results', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const requests = [];
  const responses = [
    call('evaluate_alternatives', { alternatives: [{ edits: [{ find: 'Duration 820 ms;', replace: 'Duration 430 ms;' }] }] }),
    answer('Compared the two durations.'),
    answer('The previous experiment is available.'),
  ];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { output: [responses.shift()] } });
  });
  await send(chat, 'Which single host outages break structural readiness? Also test a 430 ms decoder.');
  await expect(chat.getByRole('log')).toContainText('Compared the two durations.');
  expect(JSON.stringify(requests[0].input)).toContain('structuralSingleFailures');
  const output = requests[1].input.find(item => item.type === 'function_call_output');
  const { baseline, alternatives } = JSON.parse(output.output);
  expect(baseline.workloads[0].meanMs).toBe(841);
  expect(alternatives[0].workloads[0].meanMs).toBe(451);
  await expect(chat.getByRole('region', { name: 'Proposed changes' })).toBeHidden();
  await chat.getByRole('combobox', { name: 'Switch chat' }).selectOption({ label: 'Results' });
  await send(chat, 'What was the previous experiment?');
  await expect(chat.getByRole('log')).toContainText('The previous experiment is available.');
  const evidence = JSON.stringify(requests[2].input);
  expect(evidence).toContain('previousExperiments');
  expect(evidence).toContain('Duration 820 ms;');
  expect(evidence).toContain('Duration 430 ms;');
});

test('a follow-up can revise the unapplied draft in its own chat until the student discards it', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const log = chat.getByRole('log');
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  const picker = chat.getByRole('combobox', { name: 'Switch chat' });
  const requests = [];
  const replies = [
    call('edit_design', { designId: 'baseline', edits: [{ find: 'Duration 820 ms;', replace: 'Duration 410 ms;' }] }),
    call('propose_design', { designId: 'candidate-1', reason: 'Try a shorter decoder duration.' }),
    answer('Ready to review.'),
    answer('Checking the original design.'),
    call('edit_design', { designId: 'pending-proposal', edits: [{ find: 'Duration 410 ms;', replace: 'Duration 450 ms;' }] }),
    call('propose_design', { designId: 'candidate-1', reason: 'Revise the draft to 450 ms.' }),
    answer('Finished revising.'),
    answer('Checked the current design.'),
  ];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { output: [replies.shift()] } });
  });
  await send(chat, 'Draft a quicker decoder without running it.');
  await expect(proposal).toContainText('410');
  await picker.selectOption({ label: 'Results' });
  await send(chat, 'Is there a draft in this chat?');
  await expect(log).toContainText('Checking the original design.');
  expect(JSON.stringify(requests.at(-1).input)).not.toContain('pending-proposal');
  await picker.selectOption({ label: 'Architecture' });
  await send(chat, 'Revise your draft to 450 ms.');
  await expect(log).toContainText('Finished revising.');
  expect(JSON.stringify(requests[4].input)).toContain('pending-proposal');
  await expect(proposal).toContainText('Revise the draft to 450 ms.');
  await proposal.getByText('Proposed design DSL').click();
  await expect(proposal.locator('pre')).toContainText('Duration 450 ms;');
  await button(proposal, 'Discard proposal').click();
  await send(chat, 'What is in the current design?');
  await expect(log).toContainText('Checked the current design.');
  expect(JSON.stringify(requests.at(-1).input)).not.toContain('pending-proposal');
  expect(JSON.stringify(requests.at(-1).input)).toContain('Duration 820 ms;');
});

test('new projects start with chat off and keep the chosen setting after reload', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await button(studio, 'New design').click();
  await openMenu(studio);
  await expect(toggle(studio)).not.toBeChecked();
  await expect(button(studio, 'ThinkMate options')).toBeHidden();
  await expect(button(studio, 'Open ThinkMate chat')).toBeHidden();
  const chat = await openChat(studio);
  await chat.getByRole('textbox', { name: 'Message' }).focus();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();
  await expect(button(studio, 'Open ThinkMate chat')).toBeFocused();
  await page.reload();
  await openMenu(studio);
  await expect(toggle(studio)).toBeChecked();
  await toggle(studio).uncheck();
  await page.reload();
  await openMenu(studio);
  await expect(button(studio, 'Open ThinkMate chat')).toBeHidden();
});

test('project options configure the docked chat while the canvas remains available for editing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const chat = chatWindow(studio);
  const launcher = button(studio, 'Open ThinkMate chat');
  await openMenu(studio);
  await toggle(studio).check();
  const options = await openOptions(studio);
  await expect(options.getByRole('textbox', { name: 'Message', exact: true })).toHaveCount(0);
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toHaveAccessibleDescription(/gpt-6-luna/);
  await options.getByLabel('API key', { exact: true }).fill('test-key-used-from-project-options');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await a11yCheckpoint(page, 'ThinkMate options opened from the project', { feature: 'architecture-studio', include: '[data-assistant-options]' });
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

test('reasoning follows the selected GPT model and survives reload without the session key', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  const model = options.getByRole('combobox', { name: 'Model', exact: true });
  const effort = options.getByRole('combobox', { name: 'Reasoning effort' });
  await expect(effort).toBeDisabled();
  await model.selectOption('gpt-5.4');
  await effort.selectOption('none');
  await model.selectOption('gpt-6.2-sol');
  await expect(effort).toHaveValue('');
  await expect(effort.getByRole('option', { name: 'Off', exact: true })).toHaveCount(0);
  await effort.selectOption('high');
  await button(options, 'Done').click();
  await page.reload();
  await button(studio, 'Open ThinkMate chat').click();
  await openOptions(chat);
  await expect(model).toHaveValue('gpt-6.2-sol');
  await expect(effort).toHaveValue('high');
  await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
  await button(options, 'Done').click();
  await useTestKey(chat);
  const requests = [];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { output: [answer('Check the queue.')] } });
  });
  await send(chat, 'How do I reduce latency?');
  await expect(chat.getByRole('log')).toContainText('Check the queue.');
  expect(requests[0]).toMatchObject({ model: 'gpt-6.2-sol', reasoning: { effort: 'high' } });
});

test('Sonnet offers model-specific thinking controls and sends the chosen effort', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider' }).selectOption('anthropic');
  const model = options.getByRole('combobox', { name: 'Model', exact: true });
  const effort = options.getByRole('combobox', { name: 'Reasoning effort' });
  await expect(effort.getByRole('option', { name: 'Extra high' })).toHaveCount(0);
  await model.selectOption('claude-sonnet-5');
  await effort.selectOption('none');
  await model.selectOption('claude-sonnet-5-5');
  await expect(effort).toHaveValue('');
  await expect(effort.getByRole('option', { name: 'Off', exact: true })).toHaveCount(0);
  await effort.selectOption('xhigh');
  await button(options, 'Done').click();
  await useTestKey(chat);
  const requests = [];
  await page.route('https://api.anthropic.com/v1/messages', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { content: [{ type: 'text', text: 'Check the bottleneck.' }] } });
  });
  await send(chat, 'What should we measure?');
  await expect(chat.getByRole('log')).toContainText('Check the bottleneck.');
  expect(requests[0]).toMatchObject({
    model: 'claude-sonnet-5-5', thinking: { type: 'adaptive' }, output_config: { effort: 'xhigh' },
  });
});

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
  if (!await chat.isVisible()) await button(studio, 'Open ThinkMate chat').click();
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
  await expect(log.getByText(/considering your question/i)).toBeHidden();
  await expect(log.getByText(question, { exact: true })).toHaveCount(1);
  await expect(composer).toHaveValue('');
  await composer.fill(nextDraft);
  await retry.click();
  await expect.poll(() => Boolean(retryRequest)).toBe(true);
  await expect(log.getByText(/considering your question/i)).toBeInViewport({ ratio: 1 });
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

test('a slow provider after a guide lookup shows elapsed time and resumes with the guide results', async ({ page }) => {
  await page.clock.install();
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const log = chat.getByRole('log');
  const requests = [];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 2) return;
    const response = requests.length === 1
      ? call('load_skills', { topics: ['tactics/availability'] })
      : answer('Check whether the standby shares a host.');
    return route.fulfill({ json: { output: [response] } });
  });
  await send(chat, 'hot standby please');
  await expect.poll(() => requests.length).toBe(2);
  await expect(log).not.toContainText('Consulting the Studio guides');
  await page.clock.fastForward(60_000);
  await expect(log).toContainText(/Waiting for OpenAI.*6\d s/i);
  await expect(button(chat, 'Cancel request')).toBeVisible();
  await page.clock.fastForward(121_000);
  await expect(log).toContainText(/timed out/i);
  expect(requests).toHaveLength(2);
  await button(chat, 'Continue analysis').click();
  await expect(log).toContainText('Check whether the standby shares a host.');
  const guide = request => request.input.find(item => item.type === 'function_call_output' && item.call_id === 'load_skills');
  expect(guide(requests[1]).output).toContain('## tactics/availability');
  expect(guide(requests[2])).toEqual(guide(requests[1]));
  await expect(log.getByText('hot standby please', { exact: true })).toHaveCount(1);
});

test('a stalled first request can be retried without resending automatically or losing a draft', async ({ page }) => {
  await page.clock.install();
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  let calls = 0;
  await page.route(providerUrl, route => {
    if (++calls === 1) return;
    return route.fulfill({ json: { output: [answer('The decoder is on Compute.')] } });
  });
  await send(chat, 'Where is the decoder?');
  await expect.poll(() => calls).toBe(1);
  const draft = chat.getByRole('textbox', { name: 'Message' });
  await draft.fill('What else is on that host?');
  await page.clock.fastForward(181_000);
  await expect(chat.getByRole('log')).toContainText(/timed out/i);
  expect(calls).toBe(1);
  await button(chat, 'Retry message').click();
  await expect(chat.getByRole('log')).toContainText('The decoder is on Compute.');
  await expect(draft).toHaveValue('What else is on that host?');
  expect(calls).toBe(2);
});

test('cancelling a slow reply clears its timer and leaves the next request independent', async ({ page }) => {
  await page.clock.install();
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const log = chat.getByRole('log');
  const pending = [];
  await page.route(providerUrl, route => { pending.push(route); });
  await send(chat, 'Check the decoder.');
  await expect.poll(() => pending.length).toBe(1);
  await page.clock.fastForward(160_000);
  await expect(log).toContainText('Waiting for OpenAI');
  await button(chat, 'Cancel request').click();
  await expect(log).toContainText('Request cancelled.');
  await send(chat, 'Check the receiver.');
  await expect.poll(() => pending.length).toBe(2);
  await page.clock.fastForward(31_000);
  await expect(log).toContainText(/Waiting for OpenAI.*3\d s/);
  await pending[1].fulfill({ json: { output: [answer('The receiver is on Antenna.')] } });
  await expect(log).toContainText('The receiver is on Antenna.');
  await page.clock.fastForward(181_000);
  await expect(log).not.toContainText(/timed out|Waiting for OpenAI/i);
  await expect(button(chat, 'Retry message')).toBeHidden();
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
    const heading = type === 'sequence' ? '## Sequence Diagrams' : '## Component Diagrams';
    const start = manual.indexOf(heading + '\n');
    expect(start).toBeGreaterThan(0);
    expect(input.includes(manual.slice(start, manual.indexOf('\n## ', start)))).toBe(true);
    expect(input).not.toContain('## C4 Model Diagrams');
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

test('an Opus reply draws the QS-4 sequence after a component view and uses compact layout for both', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider' }).selectOption('anthropic');
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption({ label: 'Enter a custom model ID' });
  await options.getByRole('textbox', { name: 'Custom model ID' }).fill('claude-opus-5-5');
  await button(options, 'Done').click();
  await useTestKey(chat);
  const sequence = [
    '```archuml-sequence',
    '@startuml',
    'caption: QS-4 records a host repair, not the backlog draining',
    'participant host: marsLocalHost',
    'participant bulk: marsBulk',
    'participant rx: earthReceiver',
    'host ->> host : fail and repair in about 0.3 s, which is what QS-4 records',
    'bulk ->> rx : backlog frames, which nothing measures',
    '@enduml',
    '```',
  ].join('\n');
  const structure = [
    '```archuml-component', '@startuml', 'layout landscape', 'layout shadows off',
    'component marsBulk', 'component earthReceiver', 'marsBulk --> earthReceiver : frames', '@enduml', '```',
  ].join('\n');
  const replies = [
    structure + '\n\nHere is the repair sequence.\n\n' + sequence,
    sequence.replace('archuml-sequence', 'archuml-component').replaceAll('\n', '\n  '),
  ];
  const requests = [];
  await page.route('https://api.anthropic.com/v1/messages', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { content: [{ type: 'text', text: replies.shift() }] } });
  });
  await send(chat, 'Explain the structure and what QS-4 actually measures.');
  const figures = chat.getByRole('log').getByRole('figure');
  const checkSequence = async figure => {
    await expect(figure.getByRole('img')).toHaveAccessibleName(/host asynchronously messages host.*0\.3 s.*bulk asynchronously messages rx.*backlog frames/i);
    await expect(figure.locator('figcaption')).toHaveText('QS-4 records a host repair, not the backlog draining');
    await expect(figure.locator('svg text').filter({ hasText: 'QS-4' })).toBeVisible();
  };
  await checkSequence(figures.nth(1));
  await expect(figures.first().getByRole('img')).toHaveAccessibleName(/component.*marsBulk.*earthReceiver/i);
  for (const figure of await figures.all()) {
    await figure.getByText('Diagram source (ArchUML)', { exact: true }).click();
    const source = await figure.getByRole('region', { name: 'ArchUML diagram source' }).innerText();
    expect(source.match(/^layout compact\b/gm)).toHaveLength(1);
    expect(source).not.toContain('layout landscape');
  }
  await expect(figures.first().locator('pre')).toContainText('layout shadows off');
  await send(chat, 'Show just the sequence again.');
  await checkSequence(figures.nth(2));
  expect(requests).toHaveLength(2);
  expect(requests[0].model).toBe('claude-opus-5-5');
  await a11yCheckpoint(page, 'Compact chat diagrams', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
});

test('Sonnet receives complete, drawable ArchUML examples even without a diagram request', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider' }).selectOption('anthropic');
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption('claude-sonnet-5-5');
  await button(options, 'Done').click();
  await useTestKey(chat);
  const examples = [];
  await page.route('https://api.anthropic.com/v1/messages', route => {
    const { system } = route.request().postDataJSON();
    const prompt = system.map(block => block.text).join('\n');
    examples.push(...prompt.matchAll(/^```archuml-(sequence|component)\n@startuml\ncaption: (.+)\n[\s\S]*?\n@enduml\n```$/gm));
    const text = examples.map(match => match[0]).join('\n\n') || 'No complete diagrams.';
    return route.fulfill({ json: { content: [{ type: 'text', text }] } });
  });
  await send(chat, 'How does the handoff work?');
  const figures = chat.getByRole('log').getByRole('figure');
  await expect(figures).toHaveCount(2);
  expect(examples.map(match => match[1]).sort()).toEqual(['component', 'sequence']);
  for (const [i, [, type, caption]] of examples.entries()) {
    const figure = figures.nth(i);
    await expect(figure.locator('figcaption')).toHaveText(caption);
    await expect(figure.locator('svg')).toBeVisible();
    await expect(figure.getByRole('img')).toHaveAccessibleName(type === 'sequence'
      ? /sequence diagram.*calls.*replies to.*asynchronously messages/i : /component diagram/i);
  }
});

test('ThinkMate recovers the Map Shuffle Reduce sequence without UML markers or a caption colon', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const caption = 'Map → Shuffle → Reduce: one survey, two regions, two species';
  const lines = [
    'caption ' + caption,
    'participant coord : Actor',
    'participant job : SurveyJob',
    'participant north : NorthMap',
    'participant south : SouthMap',
    'participant ferns : SpeciesCounter',
    'participant mosses : SpeciesCounter',
    'coord -> job : start',
    'job ->> north : scan (broadcast)',
    'job ->> south : scan (broadcast)',
    'north ->> ferns : fern ×2',
    'north ->> mosses : moss ×1',
    'south ->> ferns : fern ×1',
    'south ->> mosses : moss ×1',
    'north ->> job : finished',
    'south ->> job : finished',
    'job ->> ferns : close (flush)',
    'job ->> mosses : close (flush)',
    'ferns ->> job : tallied (3)',
    'mosses ->> job : tallied (2)',
    'job --> coord : completed',
  ];
  const replies = [
    ['Here is one survey.', '```archuml-sequence', ...lines, '```', 'Both counters return a tally.'].join('\n'),
    '**' + lines.join(' ') + '**',
    lines.join('\n'),
  ];
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(replies.shift())] } }));
  for (const [i, question] of ['Trace the survey.', 'Repeat the sequence.', 'Just the diagram please.'].entries()) {
    await send(chat, question);
    const figure = chat.getByRole('log').getByRole('figure').nth(i);
    await expect(figure.locator('figcaption')).toHaveText(caption);
    await expect(figure.getByRole('img')).toHaveAccessibleName(/6 participants.*coord calls job.*north asynchronously messages ferns.*fern ×2.*job replies to coord.*completed/);
    await expect(figure.locator('svg')).toContainText('tallied (3)');
    await expect(figure.locator('svg')).toContainText('tallied (2)');
    await expect(figure.locator('pre')).toBeHidden();
    await figure.getByText('Diagram source (ArchUML)').click();
    const source = await figure.locator('pre').innerText();
    expect(source.split('\n')).toEqual(['@startuml', 'caption: ' + caption, expect.stringMatching(/^layout compact/),
      'layout wrap 110', ...lines.slice(1), '@enduml']);
  }
  await expect(chat.getByText('Both counters return a tally.')).toBeVisible();
});

test('chat restores missing component markers only in diagram blocks and preserves incomplete source', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const body = ['component Sensor', 'component Relay', 'Sensor --> Relay : frames'];
  const reply = [
    '```text', ...body, '```',
    '```archuml', 'caption Sensor sends frames to Relay.', ...body, '```',
    '```archuml-component', '@startuml', 'component Hub {', ...body, '```',
  ].join('\n');
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(reply)] } }));
  await send(chat, 'Show the relay.');
  const log = chat.getByRole('log');
  await expect(log.getByRole('img')).toHaveAccessibleName(/component.*Sensor.*Relay/i);
  await expect(log.getByRole('figure').first().locator('figcaption')).toHaveText('Sensor sends frames to Relay.');
  await expect(log.locator('pre').filter({ hasText: 'component Hub {' })).toBeVisible();
  await expect(log.getByRole('figure')).toHaveCount(2);
});

test('a compact module view draws dependencies across all three packages in chat', async ({ page }) => {
  test.setTimeout(90000);
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const source = `@startuml
caption: Four component types and four connector types share five event contracts
layout compact 697x529
package "Event contracts" {
  class Survey <<event>>
  class Partition <<event>>
  class Flush <<event>>
  class Tally <<event>>
  class Unit <<event>>
}
package "Component types" {
  class SurveyJob <<module>>
  class NorthMap <<module>>
  class SouthMap <<module>>
  class SpeciesCounter <<module>>
}
package "Connector types" {
  class PartitionWork <<connector>>
  class PartitionBarrier <<connector>>
  class EndOfShuffle <<connector>>
  class CompletedTallies <<connector>>
}
SurveyJob ..> Survey
SurveyJob ..> Partition
SurveyJob ..> Flush
SurveyJob ..> Tally
NorthMap ..> Survey
NorthMap ..> Unit
NorthMap ..> Partition
SouthMap ..> Survey
SouthMap ..> Unit
SouthMap ..> Partition
SpeciesCounter ..> Unit
SpeciesCounter ..> Flush
SpeciesCounter ..> Tally
PartitionWork ..> Survey
PartitionBarrier ..> Partition
EndOfShuffle ..> Flush
CompletedTallies ..> Tally
@enduml`;
  const reply = ['```archuml-class', source, '```'].join('\n');
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(reply)] } }));
  await send(chat, 'Show which event contracts the modules and connectors depend on.');
  const figure = chat.getByRole('log').getByRole('figure');
  await expect(figure.locator('svg')).toBeVisible({ timeout: 65000 });
  await expect(figure.getByRole('img')).toHaveAccessibleName(/SurveyJob/);
  for (const label of ['Event contracts', 'Component types', 'Connector types', 'Unit', 'SpeciesCounter', 'CompletedTallies']) {
    await expect(figure.locator('svg')).toContainText(label);
  }
  await expect(figure).toContainText('Four component types and four connector types share five event contracts');
  await expect(figure.getByRole('region', { name: 'ArchUML diagram source' })).toBeHidden();
});

test('compact layout also applies to state, deployment, activity, class and on-demand use case diagrams', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const diagrams = [
    ['state', 'state Waiting\n[*] --> Waiting\nWaiting --> [*] : delivered', 'Waiting'],
    ['deployment', 'node "Surface" as surface <<device>> {\ncomponent Relay\n}', 'Surface'],
    ['activity', '(*) --> "Send frame"\n"Send frame" --> (*)', 'Send frame'],
    ['class', 'layout compact 900x600\nclass Frame\nclass Packet\nFrame *-- Packet', 'Packet'],
    ['usecase', 'actor "Operator" as op\nusecase "Check status" as check\nop -- check', 'Check status'],
  ];
  const reply = diagrams.map(([type, body]) =>
    ['```archuml-' + type, '@startuml', body, '@enduml', '```'].join('\n')).join('\n\n');
  await page.route(providerUrl, route => route.fulfill({ json: { output: [answer(reply)] } }));
  await send(chat, 'Show the relay from five perspectives.');
  const figures = chat.getByRole('log').getByRole('figure');
  await expect(figures).toHaveCount(diagrams.length);
  await expect(chat.getByRole('log').getByRole('img')).toHaveCount(4);
  const last = figures.last();
  await button(last, 'Draw diagram').press('Enter');
  await expect(last.getByText('Diagram source (ArchUML)', { exact: true })).toBeFocused();
  for (const [i, [, , label]] of diagrams.entries()) {
    const figure = figures.nth(i);
    await expect(figure.getByRole('img')).toBeVisible();
    await expect(figure.locator('svg')).toContainText(label);
    await figure.getByText('Diagram source (ArchUML)', { exact: true }).click();
    const source = await figure.getByRole('region', { name: 'ArchUML diagram source' }).innerText();
    expect(source.match(/^layout compact\b/gm)).toHaveLength(1);
  }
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
    const author = log.getByText('ThinkMate', { exact: true }).last();
    const waiting = log.getByText(/considering your question/i);
    await expect(waiting).toBeInViewport({ ratio: 1 });
    await expect(chat.getByText(/considering your question/i)).toHaveCount(1);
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
    await expect(chat.getByText(/considering your question/i)).toBeHidden();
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
    const waiting = log.getByText(/considering your question/i);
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
  await expect(chat.getByText(/considering your question/i)).toBeHidden();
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
  const headerButton = await button(chat, 'ThinkMate options').boundingBox();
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

test('Chrome voices summarize evidence beyond the opening paragraph on demand and automatically', async ({ page }) => {
  await installChromeVoices(page);
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const options = await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Reading voice' })).toHaveValue('google-en');
  await button(options, 'Done').click();
  const abstract = 'The decoder queue held 140 frames instead of 180. Check whether the workers can keep up during a burst.';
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
    '',
    'The remaining question is whether the workers can keep up during a burst.',
  ].join('\n');
  const summaries = [];
  await page.route(providerUrl, async route => {
    const request = route.request().postDataJSON();
    if (!request.tools?.length) summaries.push(request.input);
    await route.fulfill({ json: { output: [answer(request.tools?.length ? structuredReply : abstract)] } });
  });
  await send(chat, 'Where should I look?');
  await expect(chat.getByRole('log')).toContainText('Inspect the waiting frames.');
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
  await button(chat, 'Read latest reply').click();
  await expect.poll(() => page.evaluate(() => window.spoken)).toEqual([{ voice: 'Google US English', text: abstract }]);
  expect(summaries).toEqual([[{ role: 'user', content: structuredReply }]]);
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
    { voice: 'Google US English', text: abstract }, { voice: 'System English', text: abstract },
  ]);
  expect(summaries).toHaveLength(2);
  await button(chat, 'Minimize chat').click();
  await expect(chat).toBeHidden();
  expect(await page.evaluate(() => window.speechSynthesis.speaking)).toBe(true);
  await button(studio, 'Open ThinkMate chat').click();
  await button(chat, 'Stop reading').click();
  expect(await page.evaluate(() => window.speechSynthesis.speaking)).toBe(false);
});

test('short prose plays directly while a long conversational reply gets a spoken abstract', async ({ page }) => {
  await installChromeVoices(page);
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const short = 'Both decoders share one host.';
  const long = [
    short,
    'An outage on that host takes both decoders offline at once. Moving one to a different host gives you a way to keep processing frames during the outage.',
    'That still leaves the link from the receiver. Both paths use the same link, so an interruption there can stop both streams even if the hosts are healthy.',
    'In the last run, the surviving decoder handled 90 of the 100 frames before the deadline. The other ten arrived too late to help the operator.',
    'I would check the deadline with just one decoder running before relying on this design. We also need a separate test for the shared link.',
  ].join('\n\n');
  const abstract = 'Separate hosts help, but ten frames still missed the deadline. The shared link also needs a test.';
  const replies = [short, long, abstract];
  const requests = [];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { output: [answer(replies.shift())] } });
  });
  const spoken = () => page.evaluate(() => window.spoken.map(item => item.text));
  await send(chat, 'Where are the decoders?');
  await button(chat, 'Read latest reply').click();
  await expect.poll(spoken).toEqual([short]);
  expect(requests).toHaveLength(1);
  await button(chat, 'Stop reading').click();
  await send(chat, 'What changes if we separate them?');
  await expect(chat.getByRole('log')).toContainText('a separate test for the shared link');
  expect(requests).toHaveLength(2);
  await button(chat, 'Read latest reply').click();
  await expect.poll(spoken).toEqual([short, abstract]);
  expect(requests[2].input).toEqual([{ role: 'user', content: long }]);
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
  expect(requests[0].model).toBe('gpt-4.1-mini');
  expect(summaryRequest.model).toBe('gpt-6-luna');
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
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toHaveAccessibleDescription(/claude-haiku-5-5/);
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption({ label: 'Enter a custom model ID' });
  await options.getByRole('textbox', { name: 'Custom model ID', exact: true }).fill('private-custom-model');
  await expect(options.getByRole('textbox', { name: 'Custom model ID', exact: true })).toHaveAccessibleDescription(/selected model/);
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
  await button(studio, 'Open ThinkMate chat').click();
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
  await button(studio, 'Open ThinkMate chat').click();
  await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('anthropic');
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toHaveValue('account-v2');
  await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
  await expect(options.getByLabel('Read new replies aloud')).toBeChecked();
  const voice = options.getByRole('combobox', { name: 'Reading voice' });
  await expect(voice).toHaveValue('local-en');
  await voice.selectOption({ label: 'Browser default' });

  await page.reload();
  await button(studio, 'Open ThinkMate chat').click();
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
  await button(studio, 'Open ThinkMate chat').click();
  await openSpeechOptions(chat);
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('openai');
  await expect(options.getByLabel('Read new replies aloud')).not.toBeChecked();
  await expect(voice).toHaveValue('google-en');
});

test('spending combines tool rounds per message, persists across reload and enforces project budgets', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const catalog = [];
  await page.route('https://models.dev/api.json', route => {
    catalog.push(route.request().headers());
    return route.fulfill({ json: { openai: { models: {
      'gpt-4.1-mini': { cost: { input: 2, cache_read: 1, output: 10 } },
    } } } });
  });
  let calls = 0;
  await page.route(providerUrl, route => {
    calls++;
    return route.fulfill({ json: {
      usage: { input_tokens: 5000, input_tokens_details: { cached_tokens: 1000 }, output_tokens: 100 },
      output: [calls === 1 ? call('read_recent_chats', {}) : answer('Done with ' + calls)],
    } });
  });
  const options = await openOptions(chat);
  await options.getByText('Spending and budgets', { exact: true }).click();
  await options.getByLabel('Project budget in USD').fill('0.03');
  await options.getByLabel('Stop new requests at either budget').check();
  await button(options, 'Save budgets').click();
  await expect(options).toContainText('Budgets saved.');
  await button(options, 'Done').click();
  await useTestKey(chat);
  await send(chat, 'Check recent decisions.');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0200');
  await send(chat, 'What next?');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0100');
  await expect(chat).toContainText('Project reached 100%');
  await chat.getByRole('button', { name: /Model context/ }).click();
  await expect(chat).toContainText('Chat $0.0300 · $0.0150/message');
  await expect(chat).toContainText('All projects $0.0300 · $0.0150/message');
  expect(catalog).toHaveLength(1);
  expect(catalog[0]).not.toHaveProperty('authorization');
  expect(catalog[0]).not.toHaveProperty('referer');
  await page.reload();
  await button(studio, 'Open ThinkMate chat').click();
  await useTestKey(chat);
  await send(chat, 'More?');
  await expect(chat).toContainText('Spending limit reached');
  expect(calls).toBe(3);
  await openOptions(chat);
  await options.getByText('Spending and budgets', { exact: true }).click();
  await expect(options).toContainText('Project $0.0300 · $0.0150/message');
});

test('a budget stop between tool rounds retains the draft and requires explicit continuation', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const requests = [];
  const replies = [
    call('edit_design', { designId: 'baseline', edits: [{ find: 'Duration 820 ms;', replace: 'Duration 410 ms;' }] }),
    call('propose_design', { designId: 'candidate-1', reason: 'Try the faster decoder.' }),
    answer('The draft is ready.'),
  ];
  await page.route(providerUrl, route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { output: [replies.shift()], usage: { input_tokens: 10000, output_tokens: 0 } } });
  });
  async function setBudget(amount) {
    const options = await openOptions(chat);
    const budget = options.getByLabel('Project budget in USD');
    if (!await budget.isVisible()) await options.getByText('Spending and budgets', { exact: true }).click();
    await budget.fill(amount);
    await options.getByLabel('Stop new requests at either budget').check();
    await button(options, 'Save budgets').click();
    await expect(options).toContainText('Budgets saved.');
    await button(options, 'Done').click();
  }
  await setBudget('0.01');
  await send(chat, 'Propose a faster decoder.');
  await expect(chat.getByRole('log')).toContainText('Spending limit reached');
  const resume = button(chat, 'Continue analysis');
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(chat.getByRole('log').getByText(/Spending limit reached/)).toHaveCount(2);
  await setBudget('0.05');
  expect(requests).toHaveLength(1);
  await resume.click();
  await expect(chat.getByRole('log')).toContainText('The draft is ready.');
  await expect(chat.getByRole('region', { name: 'Proposed changes' })).toContainText('410');
  expect(requests).toHaveLength(3);
});

test('a new project has its own average and shares the total budget with previous projects', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  let calls = 0;
  await page.route(providerUrl, route => {
    calls++;
    return route.fulfill({ json: { output: [answer('Measured.')],
      usage: { input_tokens: calls * 10000, output_tokens: 0 } } });
  });
  await useTestKey(chat);
  await send(chat, 'First design');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0100');
  await button(chat, 'Minimize chat').click();
  await openMenu(studio, 'New design');
  await expect(studio.getByRole('heading', { name: 'Untitled architecture' })).toBeVisible();
  await openChat(studio);
  await useTestKey(chat);
  await send(chat, 'Second design');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0200');
  const options = await openOptions(chat);
  await options.getByText('Spending and budgets', { exact: true }).click();
  await expect(options).toContainText('Project $0.0200 · $0.0200/message');
  await expect(options).toContainText('All projects $0.0300 · $0.0150/message');
  await options.getByLabel('All projects budget in USD').fill('0.03');
  await options.getByLabel('Stop new requests at either budget').check();
  await button(options, 'Save budgets').click();
  await expect(options).toContainText('Budgets saved.');
  await button(options, 'Done').click();
  await send(chat, 'Another measurement');
  await expect(chat).toContainText('Spending limit reached');
  expect(calls).toBe(2);
});

test('the fallback catalog prices a reply and missing usage is marked incomplete', async ({ page }) => {
  const studio = await openStudio(page);
  await page.route('https://models.dev/api.json', route => route.fulfill({ status: 503 }));
  await page.route('https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
    route => route.fulfill({ json: {
      'gpt-4.1-mini': { litellm_provider: 'openai', input_cost_per_token: 0.000003, output_cost_per_token: 0.00001 },
    } }));
  let count = 0;
  await page.route(providerUrl, route => route.fulfill({ json: {
    usage: count++ ? undefined : { input_tokens: 1000, output_tokens: 100 },
    output: [answer('Reply ' + count)],
  } }));
  const chat = await openChat(studio);
  await useTestKey(chat);
  await send(chat, 'First');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0040');
  await send(chat, 'Second');
  await expect(chat.getByRole('log')).toContainText('Estimated unavailable (1 unpriced)');
});

test('Sonnet 5.5 keeps ten real simulation results available for review after a rejected follow-up', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  await options.getByRole('combobox', { name: 'Provider' }).selectOption('anthropic');
  await options.getByRole('combobox', { name: 'Model', exact: true }).selectOption('claude-sonnet-5-5');
  await button(options, 'Done').click();
  await useTestKey(chat);
  const tool = (id, name, input) => ({ type: 'tool_use', id, name, input });
  const ids = Array.from({ length: 10 }, (_, i) => 'candidate-' + (i + 1));
  const requests = [];
  await page.route('https://api.anthropic.com/v1/messages', route => {
    requests.push(route.request().postDataJSON().messages);
    const respond = content => route.fulfill({ json: { content } });
    switch (requests.length) {
      case 1: return respond(ids.map((id, i) => tool('edit-' + id, 'edit_design', {
        designId: 'baseline', edits: [{ find: 'Duration 820 ms;', replace: 'Duration ' + (800 - 10 * i) + ' ms;' }],
      })));
      case 2: return respond(ids.map(designId => tool('run-' + designId, 'simulate_design', { designId })));
      case 3: return route.fulfill({ status: 400, json: { error: {
        type: 'invalid_request_error', message: 'Workspace spend limit reached. PRIVATE PROVIDER DETAIL',
      } } });
      case 4: return respond([tool('select', 'propose_design', { designId: 'candidate-10', reason: 'Review this decoder duration.' })]);
      default: return respond([{ type: 'text', text: 'Review the measured alternative.' }]);
    }
  });
  await send(chat, 'Design ten alternatives, simulate them and propose the best one.');
  const log = chat.getByRole('log');
  await expect(log).toContainText('spending limit', { timeout: 30000 });
  await expect(log).not.toContainText('PRIVATE PROVIDER DETAIL');
  await expect(button(chat, 'Retry message')).toBeHidden();
  expect(requests).toHaveLength(3);
  const outputs = requests[2].at(-1).content;
  expect(outputs.map(result => result.tool_use_id)).toEqual(ids.map(id => 'run-' + id));
  for (const result of outputs) expect(JSON.parse(result.content).available).toBe(true);
  await button(chat, 'Continue analysis').click();
  await expect(log).toContainText('Review the measured alternative.');
  const overview = requests[3].find(item => typeof item.content === 'string' && item.content.includes('Current workspace:'));
  const evidence = JSON.parse(overview.content.split('Current workspace:\n')[1]);
  expect(evidence.simulations.filter(run => run.measured && run.id !== 'baseline').map(run => run.id)).toEqual(ids);
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  await expect(proposal).toContainText('710');
  await proposal.getByText('Simulation evidence', { exact: true }).click();
  await expect(proposal).toContainText(JSON.parse(outputs.at(-1).content).outcomes[0].headline);
});

test('simulation evidence shows the energy gain and lane cost, with uncertain latency kept separate', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  await useTestKey(chat);
  const replies = [
    call('edit_design', { designId: 'baseline', edits: [
      { find: 'Duration 820 ms;', replace: 'Duration 410 ms;' },
      { find: 'Lanes 4;', replace: 'Lanes 5;' },
    ] }),
    call('simulate_design', { designId: 'candidate-1' }),
    call('propose_design', { designId: 'candidate-1', reason: 'Trade one extra lane for a shorter decode.' }),
    answer('Review the measurements.'),
  ];
  let requests = 0;
  await page.route(providerUrl, route => route.fulfill({ json: { output: [replies[requests++]] } }));
  await send(chat, 'Compare the tradeoffs of faster decoding with an extra lane.');
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  const summary = proposal.getByText('Simulation evidence', { exact: true });
  await summary.click();
  await expect(proposal).toContainText('Baseline · No completed run.');
  await button(proposal, 'Run comparison').click();
  await expect(proposal).toContainText('1 better');
  await expect(proposal).toContainText('1 worse');
  const metric = label => proposal.getByRole('listitem').filter({ has: page.getByText(label, { exact: true }) });
  const energy = metric('Mean energy');
  await expect(energy).toContainText('Better');
  await expect(energy).toContainText('1,983.9 J →');
  await expect(energy).toContainText('1,327.9 J');
  await expect(energy).toContainText('656 J less');
  const lanes = metric('Processing lanes');
  await expect(lanes).toContainText('Worse');
  await expect(lanes).toContainText('1 more');
  await proposal.getByText(/^Uncertain \(/).click();
  const latency = metric('Mean latency · contact');
  await expect(latency).toContainText('410 ms less');
  await expect(latency).toContainText('Lower is better.');
  await expect(latency).not.toContainText('Better');
  await proposal.getByText(/^Unchanged \(/).click();
  await expect(metric('Hosts')).toContainText('Unchanged');
  expect(requests).toBe(4);
  await a11yCheckpoint(page, 'Chat simulation evidence', { feature: 'architecture-studio', include: '[data-chat-evidence]' });
});

test('removing the busy observation keeps the survey completion metrics comparable', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'keyed-reduction', 'Plant survey · shuffle by species and reduce');
  const chat = await openChat(studio);
  await useTestKey(chat);
  const replies = [
    call('simulate_design', { designId: 'baseline' }),
    call('edit_design', { designId: 'baseline', edits: [
      { find: 'Observe busy At job.busy {\n        Deadline 1 ms;\n      }', replace: '' },
    ] }),
    call('simulate_design', { designId: 'candidate-1' }),
    call('propose_design', { designId: 'candidate-1', reason: 'Remove the busy observation.' }),
    answer('Review the survey measurements.'),
  ];
  await page.route(providerUrl, route => route.fulfill({ json: { output: [replies.shift()] } }));
  await send(chat, 'Remove only the busy milestone and compare the runs.');
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  await proposal.getByText('Simulation evidence', { exact: true }).click();
  await expect(proposal.getByText(/Defined differently/)).toContainText('output milestones');
  await proposal.getByText(/^Unchanged \(/).click();
  const metric = label => proposal.getByRole('listitem').filter({ has: page.getByText(label + ' · survey', { exact: true }) });
  for (const label of ['On-time share', 'Mean latency', 'Completed per second']) {
    await expect(metric(label)).toContainText('Unchanged');
  }
  await expect(metric('On-time share')).toContainText('100% →');
  await expect(metric('Mean latency')).toContainText('3 ms →');
  await proposal.getByText(/^Not compared \(/).click();
  await expect(metric('On time at busy')).toContainText('Not in this version');
  await expect(metric('95% finish within')).toContainText('Unavailable in both versions');
  await expect(metric('95% finish within')).toContainText('at least 20 completed requests');
  await expect(proposal).not.toContainText('Only resource counts are judged');
});

test('chat does not count energy saved by reducing the workload as a design improvement', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  await useTestKey(chat);
  const replies = [
    call('simulate_design', { designId: 'baseline' }),
    call('edit_design', { designId: 'baseline', edits: [
      { find: 'Interval 250 ms;', replace: 'Interval 500 ms;' },
      { find: 'Lanes 4;', replace: 'Lanes 5;' },
    ] }),
    call('simulate_design', { designId: 'candidate-1' }),
    call('propose_design', { designId: 'candidate-1', reason: 'Reduce arrivals and add capacity.' }),
    answer('Review the lighter workload.'),
  ];
  await page.route(providerUrl, route => route.fulfill({ json: { output: [replies.shift()] } }));
  await send(chat, 'What happens if we halve the request rate and add a lane?');
  const proposal = chat.getByRole('region', { name: 'Proposed changes' });
  await proposal.getByText('Simulation evidence', { exact: true }).click();
  await expect(proposal).toContainText('0 better');
  await expect(proposal).toContainText('1 worse');
  await expect(proposal.getByText(/Workloads differ/)).toBeVisible();
  await expect(proposal.getByText(/Defined differently/)).toContainText('arrival rate');
  await expect(button(proposal, 'Run comparison')).toBeHidden();
  await proposal.getByText(/^Not compared \(/).click();
  const energy = proposal.getByRole('listitem').filter({ has: page.getByText('Mean energy', { exact: true }) });
  await expect(energy).toContainText('J less');
  await expect(energy).toContainText('Not comparable');
});

async function startFreeSignIn(page, options) {
  await page.context().route('https://openrouter.ai/auth?*', route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Test authorization</title>' }));
  await options.getByRole('combobox', { name: 'Provider', exact: true }).selectOption({ label: 'Free via OpenRouter' });
  await expect(options.getByLabel('API key', { exact: true })).toBeHidden();
  await expect(options.getByLabel('Key storage')).toBeHidden();
  await expect(button(options, 'Load available models')).toBeHidden();
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toBeDisabled();
  const opened = page.context().waitForEvent('page');
  await button(options, 'Sign in with OpenRouter').click();
  const popup = await opened;
  await popup.waitForURL(/^https:\/\/openrouter\.ai\/auth\?/);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  const authorization = new URL(popup.url()).searchParams;
  const callback = new URL(authorization.get('callback_url'));
  expect(callback.origin).toBe(new URL(page.url()).origin);
  expect(authorization.get('code_challenge_method')).toBe('S256');
  expect(authorization.has('code_verifier')).toBe(false);
  expect(authorization.get('expiration')).toBe('1-hour');
  callback.searchParams.set('state', authorization.get('state'));
  callback.searchParams.set('code', 'one-time-test-code');
  return { popup, callback, authorization };
}

test('Free via OpenRouter signs in without a pasted key, runs tools at zero cost and forgets the key on reload', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  const key = 'synthetic-openrouter-session-secret';
  const exchanges = [];
  const turns = [];
  await page.route('https://openrouter.ai/api/v1/auth/keys', route => {
    exchanges.push(route.request().postDataJSON());
    return route.fulfill({ json: { key } });
  });
  await page.route('https://openrouter.ai/api/v1/responses', route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + key);
    turns.push(route.request().postDataJSON());
    const output = turns.length === 1 ? call('simulate_design', { designId: 'baseline' }) : answer('Free simulation complete.');
    return route.fulfill({ json: { output: [output] } });
  });
  const { popup, callback, authorization } = await startFreeSignIn(page, options);
  const forged = new URL(callback);
  forged.searchParams.set('state', 'a'.repeat(43));
  forged.searchParams.set('code', 'other-code');
  await popup.goto(forged.href);
  await expect(popup.getByRole('status')).toContainText('Returning to Architecture Studio');
  expect(new URL(popup.url()).search).toBe('');
  await expect(button(options, 'Cancel sign-in')).toBeVisible();
  await popup.goto(callback.href).catch(error => { if (!popup.isClosed()) throw error; });
  await expect(button(options, 'Disconnect')).toBeVisible();
  expect(exchanges).toHaveLength(1);
  expect(exchanges[0].code).toBe('one-time-test-code');
  expect(exchanges[0].code_challenge_method).toBe('S256');
  expect(createHash('sha256').update(exchanges[0].code_verifier).digest('base64url')).toBe(authorization.get('code_challenge'));
  await a11yCheckpoint(page, 'Connected to free models', { feature: 'architecture-studio', include: '[data-assistant-options]' });
  await button(options, 'Done').click();
  await send(chat, 'Simulate the baseline.');
  await expect(chat.getByRole('log')).toContainText('Free simulation complete.');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0000');
  expect(turns.map(turn => turn.model)).toEqual(['openrouter/free', 'openrouter/free']);
  expect(turns[0].session_id).toBeTruthy();
  expect(turns[1].session_id).toBe(turns[0].session_id);
  expect(JSON.parse(turns[1].input.find(item => item.type === 'function_call_output').output).available).toBe(true);
  const storage = await page.context().storageState({ indexedDB: true });
  const exposed = JSON.stringify([storage, turns, await page.evaluate(() => ({ ...sessionStorage })), await page.content()]);
  for (const secret of [key, exchanges[0].code_verifier, exchanges[0].code]) expect(exposed).not.toContain(secret);
  await page.reload();
  await button(studio, 'Open ThinkMate chat').click();
  await send(chat, 'Try again.');
  await expect(options.getByRole('combobox', { name: 'Provider', exact: true })).toHaveValue('free');
  await expect(button(options, 'Sign in with OpenRouter')).toBeFocused();
  expect(turns).toHaveLength(2);
});

test('Canceling OpenRouter sign-in rejects a late callback and restores manual provider options', async ({ page }) => {
  const chat = await openChat(await openStudio(page));
  const options = await openOptions(chat);
  const { callback } = await startFreeSignIn(page, options);
  const exchanges = [];
  await page.route('https://openrouter.ai/api/v1/auth/keys', route => {
    exchanges.push(route.request());
    return route.fulfill({ json: { key: 'late-credential' } });
  });
  await button(options, 'Cancel sign-in').click();
  await expect(button(options, 'Sign in with OpenRouter')).toBeFocused();
  const late = await page.context().newPage();
  await late.goto(callback.href);
  await expect(late.getByRole('status')).toContainText('original sign-in is no longer available', { timeout: 10000 });
  expect(exchanges).toHaveLength(0);
  await options.getByRole('combobox', { name: 'Provider', exact: true }).selectOption('openrouter');
  await expect(options.getByLabel('API key', { exact: true })).toBeVisible();
  await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
  await expect(options.getByRole('combobox', { name: 'Model', exact: true })).toBeEnabled();
});

test('OpenRouter discovers tool models, runs a simulation and restores its encrypted connection', async ({ page }) => {
  const studio = await openStudio(page);
  const chat = await openChat(studio);
  const options = await openOptions(chat);
  const provider = options.getByRole('combobox', { name: 'Provider', exact: true });
  const model = options.getByRole('combobox', { name: 'Model', exact: true });
  const key = 'router-test-only';
  const phrase = 'a unique test passphrase';
  const requests = [];
  await page.route('https://openrouter.ai/api/v1/**', route => {
    const request = route.request();
    expect(request.headers().authorization).toBe('Bearer ' + key);
    if (request.method() === 'GET') {
      expect(request.url()).toContain('/models?supported_parameters=tools');
      return route.fulfill({ json: { data: [
        { id: 'vendor/text', supported_parameters: ['temperature'] },
        { id: 'vendor/agent', name: 'Agent', supported_parameters: ['tools'], context_length: 64000 },
      ] } });
    }
    expect(request.url()).toBe('https://openrouter.ai/api/v1/responses');
    requests.push(request.postDataJSON());
    const output = requests.length === 1 ? call('simulate_design', { designId: 'baseline' }) : answer('Baseline measured.');
    return route.fulfill({ json: { output: [output], usage: { input_tokens: 400, output_tokens: 80, cost: 0.0025 } } });
  });
  await provider.selectOption('openrouter');
  await expect(model).toHaveValue('moonshotai/kimi-k2.7-code');
  await expect(model.getByRole('option', { name: 'z-ai/glm-5.3', exact: true })).toHaveCount(1);
  await options.getByLabel('API key', { exact: true }).fill(key);
  await button(options, 'Load available models').click();
  await model.selectOption('vendor/agent');
  await expect(model.getByRole('option', { name: /vendor\/text/ })).toHaveCount(0);
  await options.getByRole('combobox', { name: 'Key storage' }).selectOption('save');
  await options.getByLabel('Vault passphrase').fill(phrase);
  await button(options, 'Encrypt and use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  await send(chat, 'Run the baseline.');
  await expect(chat.getByRole('log')).toContainText('Baseline measured.');
  await expect(chat.getByRole('log')).toContainText('Estimated $0.0050');
  expect(requests).toHaveLength(2);
  expect(requests[0].model).toBe('vendor/agent');
  expect(requests[0].session_id).toBeTruthy();
  expect(requests[1].session_id).toBe(requests[0].session_id);
  expect(JSON.parse(requests[1].input.find(item => item.type === 'function_call_output').output).available).toBe(true);
  expect(JSON.stringify(requests)).not.toContain(key);
  await chat.getByRole('button', { name: /400 of 64,000/ }).click();
  await expect(chat.getByRole('link', { name: /OpenRouter billing/ })).toHaveAttribute('href', 'https://openrouter.ai/settings/credits');
  await page.reload();
  await button(studio, 'Open ThinkMate chat').click();
  await expect(provider).toHaveValue('openrouter');
  await expect(model).toHaveValue('vendor/agent');
  await options.getByLabel('Vault passphrase').fill(phrase);
  await button(options, 'Unlock key').click();
  await expect(options).toBeHidden();
  await openOptions(chat);
  await provider.selectOption('openai');
  await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
  await expect(button(options, 'Lock key')).toBeHidden();
});
