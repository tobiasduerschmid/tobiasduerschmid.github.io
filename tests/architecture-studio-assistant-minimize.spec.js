const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu } = require('./helpers/architecture-studio');

const providerUrl = 'https://api.openai.com/v1/responses';
const button = (area, name) => area.getByRole('button', { name, exact: true });
const assistant = page => page.getByRole('region', { name: 'Architecture assistant', exact: true });
const optionsDialog = page => page.getByRole('dialog', { name: 'Assistant options', exact: true });

async function connectChat(page, { autoRead = false } = {}) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  const launcher = button(studio, 'Open assistant chat');
  await launcher.click();
  const chat = assistant(page);
  await button(chat, 'Assistant options').click();
  const options = optionsDialog(page);
  await options.getByLabel('API key', { exact: true }).fill('test-only-memory-key');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  if (autoRead) {
    await options.getByText('Read aloud', { exact: true }).click();
    await options.getByRole('checkbox', { name: 'Read new replies aloud' }).check();
  }
  await button(options, 'Done').click();
  return { studio, launcher, chat, options };
}

function respond(route, text) {
  return route.fulfill({ json: {
    output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }],
  } });
}

test('a minimized chat finishes and reads its reply, then sends the retained draft with its history', async ({ page }) => {
  const requests = [];
  await page.route(providerUrl, route => { requests.push(route); });
  const { launcher, chat } = await connectChat(page, { autoRead: true });
  await page.evaluate(() => {
    window.spokenReplies = [];
    window.speechSynthesis.speak = utterance => { window.spokenReplies.push(utterance.text); };
  });
  const composer = chat.getByRole('textbox', { name: 'Message' });
  const send = button(chat, 'Send message');
  const question = 'Which queue should I measure?';
  const reply = 'Measure the decoder queue first.';
  const draft = 'Which measurement would show a bottleneck?';
  await composer.fill(question);
  await send.click();
  await expect.poll(() => requests.length).toBe(1);
  await composer.fill(draft);
  await button(chat, 'Minimize chat').click();
  await expect(chat).toBeHidden();
  await expect(launcher).toBeFocused();

  await respond(requests[0], reply);
  await expect.poll(() => page.evaluate(() => window.spokenReplies)).toContain(reply);
  await expect(chat).toBeHidden();
  await launcher.press('Enter');
  const log = chat.getByRole('log', { name: 'Chat messages' });
  await expect(log).toContainText(question);
  await expect(log).toContainText(reply);
  await expect(composer).toHaveValue(draft);
  await composer.press('Escape');
  await expect(chat).toBeHidden();
  await expect(launcher).toBeFocused();
  await launcher.press('Enter');
  await expect(composer).toHaveValue(draft);
  await send.click();
  await expect.poll(() => requests.length).toBe(2);
  const followUp = requests[1].request();
  expect(await followUp.headerValue('authorization')).toBe('Bearer test-only-memory-key');
  expect(followUp.postDataJSON().input).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: 'user', content: question }),
    expect.objectContaining({ role: 'assistant', content: expect.stringContaining(reply) }),
    expect.objectContaining({ role: 'user', content: expect.stringContaining(draft) }),
  ]));
  await respond(requests[1], 'Compare arrival rate with service rate.');
  await expect(log).toContainText('Compare arrival rate with service rate.');
});

for (const action of ['locking the key', 'reloading the tab']) {
  test(`${action} while chat is minimized requires a key for the next send`, async ({ page }) => {
    const { studio, launcher, chat, options } = await connectChat(page);
    let providerCalls = 0;
    await page.route(providerUrl, route => {
      providerCalls++;
      return respond(route, 'Provider received a message.');
    });
    await button(chat, 'Minimize chat').click();
    if (action === 'locking the key') {
      await openMenu(studio, 'Assistant options');
      await button(options, 'Lock key').click();
      await button(options, 'Done').click();
      await closeMenu(studio);
    } else {
      await page.reload();
    }
    await launcher.click();
    await chat.getByRole('textbox', { name: 'Message' }).fill('Inspect the worker queue.');
    await button(chat, 'Send message').click();
    await expect(options.getByLabel('API key', { exact: true })).toBeEditable();
    await expect(options.getByLabel('API key', { exact: true })).toHaveValue('');
    expect(providerCalls).toBe(0);
  });
}
