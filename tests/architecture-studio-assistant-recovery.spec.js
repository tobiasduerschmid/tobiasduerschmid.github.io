const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu, chooseView, newDesign } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const provider = 'https://api.openai.com/v1/responses';
const button = (area, name) => area.getByRole('button', { name, exact: true });
const message = chat => chat.getByRole('textbox', { name: 'Message', exact: true });

async function connect(page, { blank = false } = {}) {
  const studio = await openStudio(page);
  if (blank) await newDesign(studio);
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  const launcher = button(studio, 'Open ThinkMate chat');
  await launcher.click();
  const chat = studio.getByRole('region', { name: 'ThinkMate', exact: true });
  await button(chat, 'ThinkMate options').click();
  const options = page.getByRole('dialog', { name: 'ThinkMate options' });
  await options.getByLabel('API key', { exact: true }).fill('test-only-session-key');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  return { studio, chat, launcher };
}

test('a background failure points back to the correct chat and retry preserves the next draft', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => { requests.push(route); });
  const { chat } = await connect(page);
  const question = 'Which link carries the frames?';
  const followup = 'What about retransmission?';
  await message(chat).fill(question);
  await button(chat, 'Send message').click();
  await expect.poll(() => requests.length).toBe(1);
  await message(chat).fill(followup);
  await chat.getByRole('combobox', { name: 'Switch chat' }).selectOption({ label: 'Requirements' });
  await message(chat).fill('Keep this requirement private.');
  await requests[0].fulfill({ status: 503, json: {} });

  const notification = button(chat, 'Request failed in Architecture');
  await expect(notification).toBeVisible();
  await expect(button(chat, 'Retry message')).toBeHidden();
  await expect(message(chat)).toHaveValue('Keep this requirement private.');
  await notification.press('Enter');
  await expect(message(chat)).toHaveValue(followup);
  await expect(notification).toBeHidden();
  const retry = button(chat, 'Retry message');
  await expect(retry).toBeInViewport();
  await a11yCheckpoint(page, 'Retry a background message', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await retry.click();
  await expect.poll(() => requests.length).toBe(2);
  const input = requests[1].request().postDataJSON().input;
  expect(input.findLast(item => item.role === 'user').content).toContain(question);
  expect(JSON.stringify(input)).not.toContain('Keep this requirement private.');
  await requests[1].fulfill({ json: { output: [
    { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Check the uplink.' }] },
  ] } });
  await expect(chat.getByRole('log')).toContainText('Check the uplink.');
  await expect(chat.getByRole('log').getByText(question, { exact: true })).toHaveCount(1);
  await expect(message(chat)).toHaveValue(followup);
});

test('a failed request while minimized signals the failure until the chat is reopened', async ({ page }) => {
  const requests = [];
  await page.route(provider, route => { requests.push(route); });
  const { chat, launcher } = await connect(page);
  await message(chat).fill('Can we reduce delays?');
  await button(chat, 'Send message').click();
  await expect.poll(() => requests.length).toBe(1);
  await button(chat, 'Minimize chat').click();
  await requests[0].fulfill({ status: 503, json: {} });
  await expect(launcher).toHaveAccessibleDescription(/request failed/i);
  await launcher.press('Enter');
  await expect(button(chat, 'Retry message')).toBeInViewport();
  await button(chat, 'Minimize chat').click();
  await expect(launcher).not.toHaveAccessibleDescription(/request failed/i);
});

test('a requirements shortcut offers to add its prompt without discarding or submitting a draft', async ({ page }) => {
  await page.route(provider, route => route.abort());
  const { studio, chat } = await connect(page, { blank: true });
  await chooseView(studio, 'Requirements');
  const idea = 'Keep telemetry measurements for 30 days.';
  const fullDraft = idea.padEnd(8000, 'a');
  await message(chat).fill(fullDraft);
  await button(chat, 'Minimize chat').click();
  await button(studio, 'Draft with assistant').click();
  await expect(message(chat)).toHaveValue(fullDraft);
  const add = button(chat, 'Add suggested prompt to draft');
  await add.click();
  await expect(chat).toContainText('Shorten your draft');
  await expect(message(chat)).toHaveValue(fullDraft);
  await message(chat).fill(idea);
  await a11yCheckpoint(page, 'Add the suggested prompt to a draft', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await add.click();
  await expect(message(chat)).toHaveValue(/Keep telemetry measurements for 30 days\.[\s\S]+one user story.*scenario/i);
  await expect(message(chat)).toBeFocused();
  await expect(add).toBeHidden();
  await expect(chat.getByRole('log', { includeHidden: true })).toBeEmpty();
});
