const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu } = require('./helpers/architecture-studio');
const { readDesign, writeDesign } = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const answer = text => ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] });

async function providerReplies(page, ...outputs) {
  await page.route('https://api.openai.com/v1/responses', route => {
    const output = outputs.shift();
    return output ? route.fulfill({ json: { output: [output] } }) : route.abort();
  });
}

async function offerCandidate(page, baseline, candidate, explanation) {
  const tool = (name, args) => ({ type: 'function_call', call_id: name, name, arguments: JSON.stringify(args) });
  await providerReplies(page,
    tool('edit_design', { designId: 'baseline', edits: [{ find: await writeDesign(baseline), replace: await writeDesign(candidate) }] }),
    tool('propose_design', { designId: 'candidate-1', reason: explanation }), answer(explanation));
}

async function downloadDesign(studio) {
  await openMenu(studio);
  const downloading = studio.page().waitForEvent('download');
  await button(studio, 'Download DSL').click();
  const stream = await (await downloading).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  await closeMenu(studio);
  return readDesign(Buffer.concat(chunks).toString());
}

async function propose(page, edit) {
  const studio = await openStudio(page);
  const baseline = await downloadDesign(studio);
  const candidate = structuredClone(baseline);
  edit(candidate);
  await offerCandidate(page, baseline, candidate, 'The relay changes are ready for review.');
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await button(studio, 'Assistant options').click();
  const options = page.getByRole('dialog', { name: 'Assistant options' });
  await options.getByLabel('API key', { exact: true }).fill('test-only-proposal-key');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  await closeMenu(studio);
  await button(studio, 'Open assistant chat').click();
  const chat = studio.getByRole('region', { name: 'Architecture assistant', exact: true });
  await chat.getByRole('textbox', { name: 'Message' }).fill('Propose a change to the relay.');
  await button(chat, 'Send message').click();
  await button(chat, 'Review changes').click();
  const review = studio.getByRole('region', { name: 'Review proposed changes', exact: true });
  await expect(review).toBeVisible();
  return { studio, baseline, candidate, chat, review };
}

test('the canvas shows added, changed and removed elements and commits only the accepted changes as one edit', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, baseline, candidate, review, chat } = await propose(page, design => {
    const decoder = design.instances.find(item => item.id === 'decoder3');
    decoder.queue = 8;
    design.instances.push({ ...decoder, id: 'standbyDecoder', queue: 24 });
    design.connections = design.connections.filter(item => item.id !== 'live-alert');
  });
  await expect(review).toContainText('Change 1 of 3');
  await expect(review.getByRole('heading', { name: /Component decoder3.*queue/i })).toBeVisible();
  const enabledApply = review.getByRole('button', { name: 'Apply accepted changes', exact: true, disabled: false });
  await expect(enabledApply).toHaveCount(0);
  const canvas = review.getByRole('region', { name: 'Proposal diagram canvas' });
  await expect(canvas.getByRole('button', { name: /decoder3.*Changed/i })).toBeVisible();
  await expect(canvas.getByRole('button', { name: /standbyDecoder.*Added/i })).toBeVisible();
  await expect(canvas.getByRole('button', { name: /forwarder\.alert to alerts\.notify.*Removed/i })).toBeVisible();
  await expect(review.getByRole('row', { name: /(?:capacity|queue).*16.*8/i })).toBeVisible();
  const side = review.getByRole('combobox', { name: 'Diagram comparison' });
  await side.selectOption({ label: 'Current design' });
  await expect(canvas.getByRole('button', { name: /standbyDecoder/ })).toHaveCount(0);
  await side.selectOption({ label: 'Selected changes' });
  await expect(canvas.getByRole('button', { name: /standbyDecoder.*Added/i })).toBeVisible();
  await a11yCheckpoint(page, 'Main canvas reviewing a proposal', { feature: 'architecture-studio', include: '[data-architecture-studio]' });

  await button(review, 'DSL patch').click();
  const patch = review.getByRole('region', { name: 'DSL patch', exact: true });
  await expect(patch).toContainText(/@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/);
  await expect(patch).toContainText('Component decoder3 : Decoder');
  await expect(patch).toContainText(/-\s*WaitingCapacity 16;/);
  await expect(patch).toContainText(/\+\s*WaitingCapacity 8;/);
  await expect(patch).not.toContainText('standbyDecoder');
  await patch.getByRole('combobox', { name: 'Patch scope', exact: true }).selectOption({ label: 'Previewed selection' });
  await expect(patch).toContainText(/\+\s*Component standbyDecoder : Decoder/);
  await expect(patch).toContainText(/-\s*Connector live-alert/);
  await a11yCheckpoint(page, 'Proposal as a unified DSL patch', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
  await button(review, 'Visual editor').click();
  await expect(canvas).toBeVisible();

  await button(review, 'Reject change').click();
  await expect(review).toContainText('Change 2 of 3');
  await button(review, 'Back to studio').click();
  await expect(review).toBeHidden();
  await button(chat, 'Minimize chat').click();
  expect(await downloadDesign(studio)).toEqual(baseline);

  await button(studio, 'Review proposal').click();
  await expect(review).toContainText('Change 2 of 3');
  await expect(canvas.getByRole('button', { name: 'decoder3', exact: true })).toBeVisible();
  await expect(canvas.getByRole('button', { name: /decoder3.*Changed/i })).toHaveCount(0);
  await button(review, 'Previous change').click();
  await expect(review).toContainText('Change 1 of 3');
  await button(review, 'Accept change').click();
  await expect(review).toContainText('Change 2 of 3');
  await button(review, 'Accept change').click();
  await expect(review).toContainText('Change 3 of 3');
  await expect(enabledApply).toHaveCount(0);
  await button(review, 'Reject change').click();
  await button(review, 'Apply accepted changes').click();
  await expect(review).toBeHidden();
  await expect(button(studio, 'Review proposal')).toBeHidden();
  const applied = await downloadDesign(studio);
  expect(applied.instances).toEqual(candidate.instances);
  expect(applied.connections).toEqual(baseline.connections);
  await button(studio, 'Undo').click();
  expect(await downloadDesign(studio)).toEqual(baseline);
});

test('a placement cannot be applied without its proposed host', async ({ page }) => {
  const { studio, baseline, candidate, review } = await propose(page, design => {
    design.hosts.push({ ...design.hosts[0], id: 'RelayStandbyHost' });
    design.instances.find(item => item.id === 'decoder3').host = 'RelayStandbyHost';
  });
  await expect(review).toContainText('Change 1 of 2');
  await button(review, 'Accept change').click();
  await expect(review).toContainText('Change 2 of 2');
  await button(review, 'Reject change').click();
  await expect(review.getByRole('button', { name: 'Apply accepted changes', exact: true, disabled: false })).toHaveCount(0);
  await expect(review).toContainText(/(existing|unknown|missing|undefined) host|host .* (missing|unknown|exist)/i);
  await button(review, 'Accept change').click();
  await button(review, 'Apply accepted changes').click();
  await expect(review).toBeHidden();
  const applied = await downloadDesign(studio);
  expect(applied.hosts).toEqual(candidate.hosts);
  expect(applied.instances).toEqual(candidate.instances);
  await button(studio, 'Undo').click();
  expect(await downloadDesign(studio)).toEqual(baseline);
});

test('review preserves an unapplied DSL draft and retires the proposal when the author applies that draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, baseline, chat, review } = await propose(page, design => {
    design.instances.find(item => item.id === 'decoder3').queue = 4;
  });
  await button(review, 'Back to studio').click();
  await button(chat, 'Pin chat across activities').click();
  await openMenu(studio, 'Model DSL');
  const sheet = studio.getByRole('region', { name: 'Model DSL', exact: true });
  const source = sheet.getByLabel('Model DSL source', { exact: true });
  const authorDraft = (await source.inputValue()).replace('Duration 820 ms;', 'Duration 430 ms;');
  await source.fill(authorDraft);
  await button(chat, 'Review changes').click();
  await button(review, 'Accept change').click();
  await expect(review).toContainText(/unapplied source text/i);
  await expect(button(review, 'Apply accepted changes')).toBeDisabled();
  await button(review, 'Back to studio').click();
  await expect(source).toHaveValue(authorDraft);
  await button(sheet, 'Apply DSL model').click();
  await expect(sheet.getByText('DSL model applied.', { exact: true })).toBeVisible();
  await button(sheet, 'Back to the diagram').click();
  await expect(chat).toContainText(/design changed.*new proposal/i);
  await expect(button(chat, 'Review changes')).toBeHidden();
  await expect(button(studio, 'Review proposal')).toBeHidden();
  await button(chat, 'Minimize chat').click();
  const applied = await downloadDesign(studio);
  expect(await writeDesign(applied)).toContain('Duration 430 ms;');
  expect(applied.instances).toEqual(baseline.instances);
  await button(studio, 'Undo').click();
  expect(await downloadDesign(studio)).toEqual(baseline);
});

test('rejecting every change leaves the saved design and undo history untouched', async ({ page }) => {
  const { studio, baseline, chat, review } = await propose(page, design => {
    design.instances.find(item => item.id === 'decoder1').queue = 8;
    design.instances.find(item => item.id === 'decoder2').queue = 12;
  });
  await button(review, 'Reject change').click();
  await expect(review).toContainText('Change 2 of 2');
  await button(review, 'Reject change').click();
  await expect(review).toContainText(/0 accepted.*2 rejected.*0 pending/i);
  await expect(button(review, 'Apply accepted changes')).toBeDisabled();
  const jump = review.getByRole('combobox', { name: 'Go to change', exact: true });
  await expect(jump.getByRole('option', { name: /decoder1.*Rejected/i })).toHaveCount(1);
  await jump.selectOption({ index: 0 });
  await expect(review).toContainText('Change 1 of 2');
  await expect(button(review, 'Reject change')).toHaveAttribute('aria-pressed', 'true');
  await button(review, 'Discard proposal').click();
  await expect(review).toBeHidden();
  await expect(button(studio, 'Review proposal')).toBeHidden();
  await button(chat, 'Minimize chat').click();
  await expect(button(studio, 'Undo')).toBeDisabled();
  expect(await downloadDesign(studio)).toEqual(baseline);
});

test('asking for an explanation or receiving the same proposal preserves earlier review decisions', async ({ page }) => {
  const { baseline, candidate, chat, review } = await propose(page, design => {
    design.instances.find(item => item.id === 'decoder1').queue = 8;
    design.instances.find(item => item.id === 'decoder2').queue = 12;
  });
  await button(review, 'Reject change').click();
  async function resumeAfter(question, reply) {
    await button(review, 'Back to studio').click();
    await chat.getByRole('textbox', { name: 'Message' }).fill(question);
    await button(chat, 'Send message').click();
    await expect(chat.getByRole('log')).toContainText(reply);
    await button(chat, 'Review changes').click();
    await expect(review).toContainText('Change 2 of 2');
    await expect(review).toContainText(/0 accepted.*1 rejected.*1 pending/i);
  }
  const clarification = 'The two queue limits can be evaluated independently.';
  await providerReplies(page, answer(clarification));
  await resumeAfter('What happens if I keep just one queue limit?', clarification);
  const repeated = 'The proposed limits are still eight and twelve frames.';
  await offerCandidate(page, baseline, candidate, repeated);
  await resumeAfter('Show me the same proposed limits again.', repeated);
  await button(review, 'Previous change').click();
  await expect(button(review, 'Reject change')).toHaveAttribute('aria-pressed', 'true');
});

test('each activity keeps its own proposal and review decisions until the model changes', async ({ page }) => {
  const { studio, chat, review } = await propose(page, design => {
    design.instances.find(item => item.id === 'decoder1').queue = 8;
    design.instances.find(item => item.id === 'decoder2').queue = 12;
  });
  await button(review, 'Reject change').click();
  await button(review, 'Back to studio').click();
  const picker = chat.getByRole('combobox', { name: 'Switch chat' });
  await picker.selectOption({ label: 'Requirements' });
  await expect(button(chat, 'Review changes')).toBeHidden();
  await expect(button(studio, 'Review proposal')).toBeHidden();
  await picker.selectOption({ label: 'Architecture' });
  await button(chat, 'Review changes').click();
  await expect(review).toContainText('Change 2 of 2');
  await expect(review).toContainText(/0 accepted.*1 rejected.*1 pending/i);
  await button(review, 'Accept change').click();
  await button(review, 'Apply accepted changes').click();
  await expect(chat.getByRole('log')).toContainText('Accepted 1 of 2');
  await expect(button(studio, 'Review proposal')).toBeHidden();
});
