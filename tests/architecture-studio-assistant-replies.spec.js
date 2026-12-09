const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const respond = (route, text) => route.fulfill({ json: {
  output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
} });

async function ask(page, question, provider) {
  await page.route('https://api.openai.com/v1/responses', provider);
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  await button(studio, 'Open ThinkMate chat').click();
  const chat = studio.getByRole('region', { name: 'ThinkMate', exact: true });
  await button(chat, 'ThinkMate options').click();
  const options = page.getByRole('dialog', { name: 'ThinkMate options' });
  await options.getByLabel('API key', { exact: true }).fill('test-only-reply-credential');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  await chat.getByLabel('Message', { exact: true }).fill(question);
  await button(chat, 'Send message').click();
  return chat;
}

test('plain code containing a class stays code beside an unlabeled diagram with UML markers', async ({ page }) => {
  const code = 'class Decoder {\n  decode(frame) { return frame.payload; }\n}';
  const reply = [
    'The decoder extracts a payload.', '```', code, '```',
    'The relay passes it a frame.', '```', '@startuml', 'caption: The relay sends each frame to the decoder.',
    'participant relay: Relay', 'participant decoder: Decoder', 'relay ->> decoder : frame', '@enduml', '```',
  ].join('\n');
  const chat = await ask(page, 'Show the decoder and its handoff.', route => respond(route, reply));
  const log = chat.getByRole('log');
  await expect(log.getByRole('img')).toHaveAccessibleName(/relay asynchronously messages decoder.*frame/i);
  await expect(log.getByRole('code')).toHaveText(code);
  await expect(log.getByRole('figure')).toHaveCount(1);
  await expect(log).not.toContainText('diagram looks incomplete');
});

test('a temporary summary failure reads only the short introduction and allows a fresh summary on replay', async ({ page }) => {
  await page.addInitScript(() => {
    window.spoken = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    window.speechSynthesis.getVoices = () => [{ name: 'Local English', lang: 'en-US', voiceURI: 'local' }];
    window.speechSynthesis.speak = utterance => {
      window.spoken.push(utterance.text);
      utterance.onstart?.();
    };
  });
  const opening = 'The spare decoder takes over, but some requests still finish late.';
  const details = 'Each burst temporarily overwhelms the single remaining worker. '.repeat(16);
  const reply = [opening, '', '1. Compare the queue.', '2. Check the deadline.', '', details].join('\n');
  const summary = 'The spare handles the outage but falls behind during bursts. Check the queue against the deadline.';
  let calls = 0;
  const chat = await ask(page, 'Explain the recovery run.', route => {
    calls++;
    if (calls === 1) return respond(route, reply);
    if (calls === 2) return route.fulfill({ status: 429, json: {} });
    return respond(route, summary);
  });
  const read = button(chat, 'Read latest reply');
  const spoken = () => page.evaluate(() => window.spoken.join(''));
  await read.click();
  await expect.poll(spoken).toBe(opening);
  await expect(chat.getByRole('status').filter({ hasText: /summary unavailable/i })).toBeVisible();
  await a11yCheckpoint(page, 'Unavailable spoken summary', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await button(chat, 'ThinkMate options').click();
  const options = page.getByRole('dialog', { name: 'ThinkMate options' });
  await options.getByText('Read aloud', { exact: true }).click();
  await options.getByRole('combobox', { name: 'Reading voice' }).selectOption('');
  await button(options, 'Done').click();
  await expect.poll(spoken).toBe(opening + opening);
  expect(calls, 'changing voice must not request another summary').toBe(2);
  await button(chat, 'Stop reading').click();
  await read.click();
  await expect.poll(spoken).toBe(opening + opening + summary);
  await expect(chat).not.toContainText(/summary unavailable/i);
  expect(calls).toBe(3);
});
