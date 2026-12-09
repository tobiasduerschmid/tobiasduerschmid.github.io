const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu, chooseView } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const provider = 'https://api.openai.com/v1/responses';
const button = (area, name) => area.getByRole('button', { name, exact: true });
const chatIn = area => area.getByRole('region', { name: 'ThinkMate', exact: true });
const composer = chat => chat.getByRole('textbox', { name: 'Message', exact: true });
const picker = chat => chat.getByRole('combobox', { name: 'Switch chat' });
const answer = (route, text) => route.fulfill({ json: { output: [
  { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] },
] } });

async function connect(page) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  await button(studio, 'Open ThinkMate chat').click();
  const chat = chatIn(studio);
  await button(chat, 'ThinkMate options').click();
  const options = page.getByRole('dialog', { name: 'ThinkMate options' });
  await options.getByLabel('API key', { exact: true }).fill('test-only-topic-key');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  return { studio, chat };
}

async function manage(chat) {
  await button(chat, 'Manage chat').click();
  return chat.getByRole('dialog', { name: 'Manage chat' });
}

async function editDetails(chat, name, description) {
  const dialog = await manage(chat);
  await dialog.getByRole('textbox', { name: 'Chat name' }).fill(name);
  await dialog.getByRole('textbox', { name: 'Chat description' }).fill(description);
  await button(dialog, 'Save changes').click();
}

async function send(chat, prompt) {
  await composer(chat).fill(prompt);
  await composer(chat).press('Enter');
}

test('activity chats and a custom topic have separate local descriptions', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => {
    requests.push(route.request().postData());
    return answer(route, 'Inspect retry latency.');
  });
  const { chat } = await connect(page);
  await expect(picker(chat).getByRole('option', { name: 'Requirements', exact: true })).toHaveCount(1);
  await expect(picker(chat).getByRole('option', { name: 'Architecture', exact: true })).toHaveCount(1);
  await expect(picker(chat)).toHaveAccessibleDescription(/Components.*connections/);
  await expect(chat.getByRole('log')).toBeHidden();
  await picker(chat).selectOption({ label: 'Requirements' });
  await expect(picker(chat)).toHaveAccessibleDescription(/User stories.*quality attribute scenarios/);
  await expect(chat.getByRole('log')).toBeHidden();
  await button(chat, 'New chat').click();
  await expect(composer(chat)).toBeFocused();
  const summary = 'Questions for the private migration review';
  await editDetails(chat, 'Release planning', summary);
  await send(chat, 'What should we measure?');
  await expect(chat.getByRole('log')).toContainText('Inspect retry latency.');
  expect(requests[0]).not.toContain(summary);
  await picker(chat).selectOption({ label: 'Architecture' });
  await expect(chat.getByText(summary)).toBeHidden();
  await picker(chat).selectOption({ label: 'Release planning' });
  await expect(chat.getByText(summary)).toBeVisible();
  await expect(picker(chat)).toHaveAccessibleDescription(summary);
});

test('parallel topics keep their own replies, drafts and provider context across views', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => { requests.push(route); });
  const { studio, chat } = await connect(page);
  await picker(chat).selectOption({ label: 'Requirements' });
  await send(chat, 'Define the gold subscription promise.');
  await expect.poll(() => requests.length).toBe(1);
  await composer(chat).fill('What about refunds?');
  await picker(chat).selectOption({ label: 'Architecture' });
  await expect(composer(chat)).toHaveValue('');
  await expect(chat.getByRole('log')).toBeHidden();
  await send(chat, 'Inspect the east cluster.');
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].request().postData()).not.toContain('gold subscription');
  await answer(requests[0], 'Include offline access.');
  await expect(button(chat, 'New reply in Requirements')).toBeVisible();
  await expect(chat.getByRole('log')).not.toContainText('offline access');
  await expect(button(chat, 'Cancel request')).toBeVisible();
  await answer(requests[1], 'Check the secondary node.');
  await expect(chat.getByRole('log')).toContainText('secondary node');
  await chooseView(studio, 'Deployment');
  await button(chat, 'New reply in Requirements').click();
  await expect(chat.getByRole('log')).toContainText('offline access');
  await expect(chat.getByRole('log')).not.toContainText('secondary node');
  await expect(composer(chat)).toHaveValue('What about refunds?');
  await button(chat, 'Send message').click();
  await expect.poll(() => requests.length).toBe(3);
  const followup = requests[2].request().postData();
  expect(followup).toContain('offline access');
  expect(followup).toContain('gold subscription');
  expect(followup).not.toContain('east cluster');
  expect(followup).not.toContain('secondary node');
  await answer(requests[2], 'Add a refund criterion.');
  await expect(chat.getByRole('log')).toContainText('refund criterion');
});

test('clearing requires confirmation and starts fresh without losing another chat or the unlocked key', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => {
    requests.push(route.request().postData());
    return answer(route, 'Reply number ' + requests.length);
  });
  const { chat } = await connect(page);
  await send(chat, 'Keep this question');
  await expect(chat.getByRole('log')).toContainText('Reply number 1');
  await button(chat, 'New chat').click();
  await send(chat, 'Remove this question');
  await expect(chat.getByRole('log')).toContainText('Reply number 2');
  await composer(chat).fill('Remove this draft');
  const dialog = await manage(chat);
  await a11yCheckpoint(page, 'Manage chat', { feature: 'architecture-studio', include: '[data-chat-manager]' });
  await button(dialog, 'Clear chat history').click();
  await expect(dialog).toContainText('Remove this question');
  await page.keyboard.press('Escape');
  await expect(button(chat, 'Manage chat')).toBeFocused();
  await expect(composer(chat)).toHaveValue('Remove this draft');
  await manage(chat);
  await button(dialog, 'Clear chat history').click();
  await button(dialog, 'Clear chat history').click();
  await expect(composer(chat)).toHaveValue('');
  await expect(chat.getByRole('log')).toBeHidden();
  await send(chat, 'Start again');
  await expect(chat.getByRole('log')).toContainText('Reply number 3');
  expect(requests[2]).not.toMatch(/Remove this question|Reply number 2|Keep this question/);
  await picker(chat).selectOption({ label: 'Architecture' });
  await expect(chat.getByRole('log')).toContainText('Reply number 1');
});

test('deleting a working chat in the pop-out returns to the surviving draft in Studio', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => { requests.push(route); });
  const { chat } = await connect(page);
  await composer(chat).fill('Unsent user story');
  const popupPromise = page.waitForEvent('popup');
  await button(chat, 'Pop out chat').click();
  const popup = await popupPromise;
  const remote = chatIn(popup);
  await button(remote, 'New chat').click();
  await send(remote, 'Temporary topic');
  await expect.poll(() => requests.length).toBe(1);
  const dialog = await manage(remote);
  await button(dialog, 'Delete chat').click();
  await button(dialog, 'Delete chat').click();
  await expect(composer(remote)).toHaveValue('Unsent user story');
  await answer(requests[0], 'Late response');
  await button(popup, 'Return chat to Studio').click();
  await expect(composer(chat)).toHaveValue('Unsent user story');
  await expect(picker(chat).getByRole('option', { name: 'Requirements', exact: true })).toHaveCount(1);
  await expect(picker(chat).getByRole('option', { name: 'Architecture', exact: true })).toHaveCount(1);
  await expect(chat.getByRole('log')).toBeHidden();
  await expect(picker(chat).getByRole('option', { name: /Temporary topic/ })).toHaveCount(0);
});

test('navigation follows the activity while pinning keeps a chosen chat until unpinned', async ({ page }) => {
  const { studio, chat } = await connect(page);
  await composer(chat).fill('Check the architecture');
  await chooseView(studio, 'Requirements');
  await expect(picker(chat)).toHaveAccessibleDescription(/User stories/);
  await expect(composer(chat)).toHaveValue('');
  await editDetails(chat, 'Stories', 'Enrollment and payment');
  await composer(chat).fill('Define enrollment');
  const pin = button(chat, 'Pin chat across activities');
  await pin.click();
  await chooseView(studio, 'Deployment');
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(composer(chat)).toHaveValue('Define enrollment');
  await pin.click();
  await expect(picker(chat)).toHaveAccessibleDescription(/Hosts/);
  await expect(composer(chat)).toHaveValue('');
  await chooseView(studio, 'Architecture');
  await expect(composer(chat)).toHaveValue('Check the architecture');
  await chooseView(studio, 'Requirements');
  await expect(picker(chat)).toHaveAccessibleDescription('Enrollment and payment');
  await expect(composer(chat)).toHaveValue('Define enrollment');
});

test('Architecture can discover and read Requirements by name, excluding drafts and cleared turns', async ({ page }) => {
  const requests = [];
  const call = (name, args) => ({ type: 'function_call', call_id: name, name, arguments: JSON.stringify(args) });
  const replies = [
    'Use a ten minute grace period.',
    call('list_chats', {}),
    call('read_chat', { name: 'Requirements' }),
    'Keep the grace period configurable.',
    call('read_chat', { name: 'Requirements' }),
    'There are no remaining turns.',
  ];
  await page.route(provider, route => {
    requests.push(route.request().postDataJSON());
    const reply = replies.shift();
    return typeof reply === 'string' ? answer(route, reply) : route.fulfill({ json: { output: [reply] } });
  });
  const { studio, chat } = await connect(page);
  await chooseView(studio, 'Requirements');
  await send(chat, 'Consider the enrollment grace period.');
  await expect(chat.getByRole('log')).toContainText('ten minute grace period');
  await composer(chat).fill('Private unsent note');
  await chooseView(studio, 'Architecture');
  await send(chat, 'Check the other conversation.');
  await expect(chat.getByRole('log')).toContainText('Keep the grace period configurable.');
  const output = index => requests[index].input.filter(entry => entry.type === 'function_call_output').at(-1).output;
  expect(requests[1].tools.map(tool => tool.name)).toEqual(expect.arrayContaining(['list_chats', 'read_chat']));
  expect(JSON.stringify(requests[1])).not.toContain('enrollment grace period');
  expect(output(2)).toContain('Requirements');
  expect(output(2)).not.toContain('ten minute grace period');
  expect(output(3)).toContain('enrollment grace period');
  expect(output(3)).toContain('ten minute grace period');
  expect(output(3)).not.toContain('Private unsent note');
  await expect(chat.getByRole('log')).toContainText('Read chat · Requirements');
  await chooseView(studio, 'Requirements');
  const dialog = await manage(chat);
  await button(dialog, 'Clear chat history').click();
  await button(dialog, 'Clear chat history').click();
  await chooseView(studio, 'Architecture');
  await send(chat, 'Check again.');
  await expect(chat.getByRole('log')).toContainText('no remaining turns');
  expect(JSON.parse(output(5)).text).toBe('[]');
});

test('a pinned chat gets the current view and selection while retaining its own skills and token meter', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const requests = [];
  await page.route(provider, route => {
    requests.push(route.request().postDataJSON());
    return answer(route, 'Check the shared network. ' + requests.length);
  });
  const { studio, chat } = await connect(page);
  const ring = chat.getByRole('button', { name: /Recent chat history/ });
  await expect(ring).toHaveAccessibleName(/history · 0 of 16,384 tokens/);
  await chooseView(studio, 'Requirements');
  await editDetails(chat, 'Stories', 'Registration questions');
  await send(chat, 'What should I do here?');
  await expect(chat.getByRole('log')).toContainText('shared network. 1');
  await expect(ring).toHaveAccessibleName(/history · [1-9].*tokens/);
  await ring.click();
  await expect(chat.getByText(/Studio counts recent messages locally/)).toBeVisible();
  await a11yCheckpoint(page, 'Chat token meter', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await ring.click();
  await button(chat, 'Pin chat across activities').click();
  await chooseView(studio, 'Deployment');
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'Compute').press('Enter');
  await send(chat, 'What is selected here?');
  await expect(chat.getByRole('log')).toContainText('shared network. 2');
  const focus = request => JSON.parse(request.input.find(item => typeof item.content === 'string' &&
    item.content.startsWith('Current Studio view')).content.split('\n')[1]);
  expect(focus(requests[0]).currentView.view).toBe('requirements');
  expect(focus(requests[1])).toMatchObject({ currentChat: 'Stories', currentView: {
    view: 'deployment-diagram', selection: { kind: 'node', recordId: 'Compute' },
  } });
  for (const request of requests) {
    expect(request.input[0].content).toContain('## requirements/stories');
    expect(request.input[0].content).toContain('## requirements/scenarios');
  }
  await button(chat, 'Pin chat across activities').click();
  await expect(ring).toHaveAccessibleName(/history · 0 of 16,384 tokens/);
  await send(chat, 'What is here?');
  await expect(chat.getByRole('log')).toContainText('shared network. 3');
  expect(requests[2].input[0].content).toContain('## views/mappings');
  expect(JSON.stringify(requests[2].input)).not.toContain('## requirements/stories');
});

test('separate guide steps on the same canvas restore their drafts', async ({ page }) => {
  const { studio, chat } = await connect(page);
  const path = studio.getByRole('navigation', { name: 'Design path' });
  async function step(name) {
    if (!await path.getByRole('list').isVisible()) await path.getByText(/^Step \d of 8: /).click();
    await path.getByRole('button', { name }).click();
  }
  await step(/^Architecture /);
  await expect(picker(chat)).toHaveAccessibleDescription(/Components, connections and the overall design/);
  await composer(chat).fill('Keep component boundaries');
  await step(/^Availability /);
  await expect(picker(chat)).toHaveAccessibleDescription(/Failure assumptions/);
  await expect(composer(chat)).toHaveValue('');
  await step(/^Architecture /);
  await expect(composer(chat)).toHaveValue('Keep component boundaries');
});

test('a recent-message lookup orders overlapping conversations by send and reply times', async ({ page }) => {
  const pending = [];
  await page.route(provider, route => { pending.push(route); });
  const { chat } = await connect(page);
  await send(chat, 'First question');
  await expect.poll(() => pending.length).toBe(1);
  await picker(chat).selectOption({ label: 'Requirements' });
  await send(chat, 'Second question');
  await expect.poll(() => pending.length).toBe(2);
  await answer(pending[1], 'Quick response');
  await expect(chat.getByRole('log')).toContainText('Quick response');
  await answer(pending[0], 'Later response');
  await expect(button(chat, 'New reply in Architecture')).toBeVisible();
  await composer(chat).fill('Private unfinished thought');
  await button(chat, 'New chat').click();
  await send(chat, 'What did the other chats decide?');
  await expect.poll(() => pending.length).toBe(3);
  await pending[2].fulfill({ json: { output: [
    { type: 'function_call', call_id: 'recency', name: 'read_recent_chats', arguments: '{}' },
  ] } });
  await expect.poll(() => pending.length).toBe(4);
  const { input } = pending[3].request().postDataJSON();
  const messages = JSON.parse(JSON.parse(input.at(-1).output).text);
  expect(messages.map(item => [item.name, item.content])).toEqual([
    ['Architecture', 'Later response'], ['Requirements', 'Quick response'],
    ['Requirements', 'Second question'], ['Architecture', 'First question'],
  ]);
  const times = messages.map(item => Date.parse(item.timestamp));
  expect(times.every(Number.isFinite)).toBe(true);
  expect(times).toEqual([...times].sort((a, b) => b - a));
  await answer(pending[3], 'Compare the decisions.');
  await expect(chat.getByRole('log')).toContainText('Read recent messages · Architecture, Requirements');
});

test('each provider shows the last full input and cache hits separately from the chat budget', async ({ page }) => {
  const expose = headers => ({ ...headers, 'access-control-expose-headers': Object.keys(headers).join(', ') });
  await page.route(provider, route => route.fulfill({ headers: expose({
    'x-ratelimit-remaining-requests': '0', 'x-ratelimit-remaining-tokens': '34567',
  }), json: {
    usage: { input_tokens: 20500, input_tokens_details: { cached_tokens: 16000 }, output_tokens: 73 },
    output: [{ type: 'message', content: [{ type: 'output_text', text: 'OpenAI result' }] }],
  } }));
  const calls = [];
  await page.route('https://api.anthropic.com/v1/messages', route => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({ headers: expose({
      'anthropic-ratelimit-input-tokens-remaining': '43000', 'anthropic-ratelimit-output-tokens-remaining': '7000',
    }), json: {
      usage: { input_tokens: 500, cache_read_input_tokens: 7000, cache_creation_input_tokens: 2500, output_tokens: 88 },
      content: calls.length === 1
        ? [{ type: 'tool_use', id: 'other', name: 'read_recent_chats', input: {} }]
        : [{ type: 'text', text: 'Anthropic result' }],
    } });
  });
  const { chat } = await connect(page);
  await send(chat, 'OpenAI-only question');
  await expect(chat.getByRole('log')).toContainText('OpenAI result');
  const ring = chat.getByRole('button', { name: /Model context/ });
  await expect(ring).toHaveAccessibleName(/20,500 of 1,047,576 input tokens/);
  await ring.click();
  const details = chat.getByText(/Studio counts recent messages locally/);
  await expect(details).toContainText('0 requests, 34,567 tokens remaining.');
  await expect(details.getByRole('link', { name: /OpenAI billing/ })).toHaveAttribute('href', 'https://platform.openai.com/settings/organization/billing/overview');
  await expect(details).toContainText('16,000 cached. 73 output tokens.');
  await expect(details).toContainText('of 16,384 tokens');
  await ring.click();
  await button(chat, 'ThinkMate options').click();
  const options = page.getByRole('dialog', { name: 'ThinkMate options' });
  await options.getByRole('combobox', { name: 'Provider', exact: true }).selectOption('anthropic');
  await options.getByLabel('API key', { exact: true }).fill('test-anthropic-only');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  await picker(chat).selectOption({ label: 'Requirements' });
  await send(chat, 'What were the previous decisions?');
  await expect(chat.getByRole('log')).toContainText('Anthropic result');
  expect(JSON.stringify(calls)).not.toContain('OpenAI-only');
  expect(JSON.parse(calls[1].messages.at(-1).content[0].content).text).toBe('[]');
  await expect(ring).toHaveAccessibleName(/10,000 of 1,000,000 input tokens/);
  await ring.click();
  await expect(details).toContainText('43,000 input tokens, 7,000 output tokens remaining.');
  await expect(details.getByRole('link', { name: /Anthropic billing/ })).toHaveAttribute('href', 'https://platform.claude.com/spending/billing');
  await expect(details).toContainText('7,000 cached. 88 output tokens.');
});

test('a large reply triggers a brief on the next send and the original conversation stays readable', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => {
    const request = route.request().postDataJSON();
    requests.push(request);
    if (!request.tools) return answer(route, 'Retain the existing floor on throughput.');
    return answer(route, requests.length === 1 ? 'Long evidence' + ' trial'.repeat(17000) : 'The throughput target remains.');
  });
  const { chat } = await connect(page);
  await send(chat, 'Keep the throughput floor.');
  const ring = chat.getByRole('button', { name: /Recent chat history/ });
  await expect(ring).toHaveAccessibleName(/100%/);
  await send(chat, 'What constraint remains?');
  await expect(chat.getByRole('log')).toContainText('The throughput target remains.');
  await expect(chat.getByRole('log')).toContainText('Long evidence');
  await expect(ring).not.toHaveAccessibleName(/100%/);
  expect(requests).toHaveLength(3);
  expect(requests[1].tools).toBeUndefined();
  const latest = JSON.stringify(requests[2].input);
  expect(latest).toContain('Retain the existing floor on throughput.');
  expect(latest).not.toContain('Long evidence');
});

test('the assistant follows a linked view selection and returns to the main canvas after it closes', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 920 });
  const requests = [];
  await page.route(provider, route => {
    const { input } = route.request().postDataJSON();
    const context = input.find(item => typeof item.content === 'string' && item.content.startsWith('Current Studio view'));
    requests.push(JSON.parse(context.content.split('\n')[1]).currentView);
    return answer(route, 'Inspected selection ' + requests.length);
  });
  const { chat, studio } = await connect(page);
  await button(chat, 'Pin chat across activities').click();
  await openMenu(studio);
  const [popup] = await Promise.all([page.waitForEvent('popup'), button(studio, 'Pop out current view').click()]);
  const linked = popup.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = linked.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  await chooseView(linked, 'Deployment');
  await button(canvas, 'Compute').press('Enter');
  await send(chat, 'Where is this?');
  await expect(chat.getByRole('log')).toContainText('Inspected selection 1');
  expect(requests[0]).toMatchObject({ view: 'deployment-diagram', selection: { recordId: 'Compute' } });
  await popup.close();
  await send(chat, 'Which view now?');
  await expect(chat.getByRole('log')).toContainText('Inspected selection 2');
  expect(requests[1]).toMatchObject({ view: 'topology', selection: null });
});
