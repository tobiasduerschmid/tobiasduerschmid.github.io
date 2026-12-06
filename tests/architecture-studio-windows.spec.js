const { test, expect } = require('@playwright/test');
const { chooseView, closeMenu, newVersion, openMenu, openStudio, showProperties, versionSummary } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const studioIn = page => page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const viewBar = studio => studio.getByRole('group', { name: 'Studio views', exact: true });
const popOutAction = studio => studio.getByRole('menuitem', { name: 'Pop out view', exact: true });
const chatIn = area => area.getByRole('region', { name: 'Architecture assistant', exact: true });
const composer = chat => chat.getByRole('textbox', { name: 'Message', exact: true });

async function connectChat(studio) {
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  await button(studio, 'Open assistant chat').click();
  const chat = chatIn(studio);
  await button(chat, 'Assistant options').click();
  const options = studio.page().getByRole('dialog', { name: 'Assistant options', exact: true });
  await options.getByLabel('API key', { exact: true }).fill('test-only-window-key');
  await button(options, 'Use key').click();
  await expect(button(options, 'Lock key')).toBeVisible();
  await button(options, 'Done').click();
  return chat;
}

const answer = (route, text) => route.fulfill({ json: { output: [
  { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] },
] } });
const provider = 'https://api.openai.com/v1/responses';

async function popOut(studio) {
  await openMenu(studio);
  const [popup] = await Promise.all([
    studio.page().waitForEvent('popup'),
    button(studio, 'Pop out current view').click(),
  ]);
  return { popup, linked: studioIn(popup) };
}

test('a pinned desktop chat keeps its conversation visible across views and leaves Properties unobstructed', async ({ page }) => {
  await page.setViewportSize({ width: 1220, height: 850 });
  const studio = await openStudio(page);
  const chat = await connectChat(studio);
  const question = 'Why are the decoders queued?';
  const reply = 'Check the processing lanes first.';
  await page.route(provider, route => answer(route, [reply, ...Array.from({ length: 34 }, (_, index) =>
    'Compare the waiting time in run ' + (index + 1) + '.')].join('\n\n')));
  await composer(chat).fill(question);
  await composer(chat).press('Enter');
  await expect(chat.getByText(reply, { exact: true })).toBeVisible();
  await composer(chat).fill('What is the longest queue?');
  await button(chat, 'Pin chat across activities').click();

  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').press('Enter');
  const properties = await showProperties(studio);
  await expect.poll(async () => {
    const [window, card] = await Promise.all([chat.boundingBox(), properties.boundingBox()]);
    return window && card ? window.x + window.width - card.x : Infinity;
  }, { message: 'The chat must stay beside the Properties card' }).toBeLessThanOrEqual(0);
  await button(properties, 'Collapse properties').press('Enter');
  await expect(button(properties, 'Collapse properties')).toHaveAttribute('aria-expanded', 'false');
  await button(properties, 'Collapse properties').press('Enter');
  await a11yCheckpoint(page, 'Chat beside Properties', { feature: 'architecture-studio', include: '[data-architecture-studio]' });

  await openMenu(studio, 'Model DSL');
  await expect(studio.getByRole('heading', { name: 'Model DSL', exact: true })).toBeVisible();
  await button(studio, 'Back to the diagram').click();
  await chat.evaluate(window => { window.scrollTop = window.scrollHeight; });
  await expect(button(chat, 'Assistant options')).toBeInViewport({ ratio: 1 });
  await expect(composer(chat)).toBeInViewport({ ratio: 1 });
  await expect(composer(chat)).toHaveValue('What is the longest queue?');
  await expect(chat.getByRole('log')).toContainText(question);
  await expect(chat.getByRole('log')).toContainText(reply);
});

test('phone Properties takes priority while chat keeps its draft and finishes replying', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const studio = await openStudio(page);
  const chat = await connectChat(studio);
  let deliver;
  const pending = new Promise(resolve => { deliver = resolve; });
  await page.route(provider, async route => { await pending; await answer(route, 'Measure decoder throughput.'); });
  await composer(chat).fill('What should I measure?');
  await composer(chat).press('Enter');
  await expect(chat.getByText('Waiting for the assistant…', { exact: true })).toBeVisible();
  await composer(chat).fill('A follow-up draft');
  try {
    await openMenu(studio, 'Find');
    const find = studio.getByRole('searchbox', { name: 'Search design', exact: true });
    await find.fill('decoder1');
    await find.press('Enter');
    const drawer = button(studio.getByRole('group', { name: 'decoder1 actions', exact: true }), 'Properties');
    await drawer.press('Enter');
    const properties = studio.getByRole('dialog', { name: 'Properties', exact: true });
    await expect(properties.getByLabel('Instance ID', { exact: true })).toHaveValue('decoder1');
    await expect(chat).toBeHidden();
    await button(properties, 'Close properties').press('Enter');
    await expect(drawer).toBeFocused();
  } finally {
    deliver();
  }
  await expect(composer(chat)).toHaveValue('A follow-up draft');
  await expect(chat.getByRole('log')).toContainText('Measure decoder throughput.');
});

test('right-clicking Results opens a linked simulation window while the original keeps its view', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const studio = await openStudio(page);
  await button(viewBar(studio), 'Results').click({ button: 'right' });
  await expect(popOutAction(studio)).toBeFocused();
  await a11yCheckpoint(page, 'View bar context menu', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
  const [popup] = await Promise.all([page.waitForEvent('popup'), popOutAction(studio).click()]);
  const results = studioIn(popup);
  await expect(results.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(button(viewBar(studio), 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(studio, 'Back')).toHaveAttribute('aria-disabled', 'true');
  const { linked: architecture } = await popOut(studio);
  await expect(button(canvas(architecture), 'receiver')).toBeVisible();
  await button(results, 'Run simulation').click();
  await expect(results.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await expect(architecture.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await expect(button(canvas(studio), 'receiver')).toBeVisible();

  // Auto-run is on by default. Turn it off in the linked window to inspect the stale result after an edit.
  await button(results, 'Auto-run simulation').click();
  await expect(button(studio, 'Auto-run simulation')).toHaveAttribute('aria-pressed', 'false');
  await button(canvas(studio), 'decoder1').press('Enter');
  const properties = await showProperties(studio);
  await properties.getByLabel('Instance ID', { exact: true }).fill('backupDecoder');
  await button(properties, 'Save properties').click();
  await expect(results.getByText(/Results are stale/)).toBeVisible();
});

test('a folded view button opens its popout menu by keyboard and linked views can open siblings', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const studio = await openStudio(page);
  const fold = button(studio, 'View: Architecture');
  await fold.click();
  const deployment = button(viewBar(studio), 'Deployment');
  await deployment.press('Shift+F10');
  await expect(popOutAction(studio)).toBeFocused();
  await popOutAction(studio).press('Escape');
  await expect(popOutAction(studio)).toBeHidden();
  await expect(deployment).toBeFocused();

  await deployment.press('ContextMenu');
  const [popup] = await Promise.all([page.waitForEvent('popup'), popOutAction(studio).press('Enter')]);
  const linked = studioIn(popup);
  await expect(button(canvas(linked), 'Compute')).toBeVisible();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(button(canvas(studio), 'receiver')).toBeVisible();

  await popup.setViewportSize({ width: 1920, height: 900 });
  await button(viewBar(linked), 'Results').click({ button: 'right' });
  const [sibling] = await Promise.all([page.context().waitForEvent('page'), popOutAction(linked).click()]);
  await expect(studioIn(sibling).getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(button(viewBar(linked), 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await popup.close();
  await button(studioIn(sibling), 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
});

test('a scalability sweep completed in a linked window appears in both views', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio, 'Scalability');
  const { linked } = await popOut(studio);
  const sweep = linked.getByRole('region', { name: 'Scalability', exact: true });
  await sweep.getByLabel('Arrival pattern', { exact: true }).selectOption('periodic');
  await sweep.getByLabel('Offered rates (requests/s)', { exact: true }).fill('15');
  await button(sweep, 'Run scalability sweep').click();
  const rates = area => area.getByRole('table', { name: 'Scalability sweep results', exact: true })
    .getByRole('cell', { name: '15', exact: true }).first();
  await expect(rates(sweep)).toBeVisible();
  await expect(rates(studio)).toBeVisible();
});

test('a Properties window opens on the selected element and follows the Studio theme', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').press('Enter');
  const properties = await showProperties(studio);
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    button(properties, 'Pop out Properties').click(),
  ]);
  await expect(popup).toHaveTitle(/decoder1.*Properties/);
  const linked = studioIn(popup);
  await expect(linked.getByRole('region', { name: 'Properties', exact: true })
    .getByLabel('Instance ID', { exact: true })).toHaveValue('decoder1');
  await button(studio, 'Dark mode').click();
  await expect(button(linked, 'Dark mode')).toHaveAttribute('aria-pressed', 'true');
  await button(linked, 'Dark mode').click();
  await expect(button(studio, 'Dark mode')).toHaveAttribute('aria-pressed', 'false');
});

test('a linked editor commits into the original project and shares Undo, versions, and independent navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  const { linked } = await popOut(studio);
  await expect(button(canvas(linked), 'Compute')).toBeVisible();
  await chooseView(studio, 'Architecture');
  await button(canvas(linked), 'decoder1').press('Enter');
  const properties = await showProperties(linked);
  await properties.getByLabel('Instance ID', { exact: true }).fill('backupDecoder');
  await button(properties, 'Save properties').click();
  await expect(button(canvas(studio), 'backupDecoder')).toBeVisible();
  await expect(button(canvas(linked), 'Compute')).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(button(canvas(linked), 'decoder1')).toBeVisible();
  await expect(button(canvas(linked), 'backupDecoder')).toBeHidden();
  await newVersion(studio, 'Replica test');
  await expect(versionSummary(linked, 'Replica test')).toBeVisible();
  await expect(button(canvas(linked), 'Compute')).toBeVisible();
});

test('a linked source editor keeps unapplied text when the committed model changes elsewhere', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio, 'Model DSL');
  const { linked } = await popOut(studio);
  const modelDsl = linked.getByRole('region', { name: 'Model DSL', exact: true });
  const source = modelDsl.getByRole('textbox', { name: 'Model DSL source', exact: true });
  const draft = (await source.inputValue()).replace('Duration 820 ms;', 'Duration 430 ms;');
  await source.fill(draft);
  await chooseView(studio, 'Architecture');
  await button(canvas(studio), 'decoder1').press('Enter');
  const properties = await showProperties(studio);
  await properties.getByLabel('Instance ID', { exact: true }).fill('backupDecoder');
  await button(properties, 'Save properties').click();
  await expect(modelDsl.getByText(/changed while this draft was open/)).toBeVisible();
  await expect(source).toHaveValue(draft);
  await button(modelDsl, 'Apply DSL model').click();
  await expect(modelDsl.getByText(/Reload the current model/i)).toBeVisible();
  await expect(button(canvas(studio), 'backupDecoder')).toBeVisible();
});

test('detaching and returning chat keeps the same pending request, draft, credentials and history', async ({ page }) => {
  const studio = await openStudio(page);
  const requests = [];
  await page.context().route(provider, route => { requests.push(route); });
  const chat = await connectChat(studio);
  await composer(chat).fill('What limits throughput?');
  await composer(chat).press('Enter');
  await expect.poll(() => requests.length).toBe(1);
  await composer(chat).fill('How do I measure that?');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    button(chat, 'Pop out chat').click(),
  ]);
  const remote = chatIn(popup);
  await expect(remote.getByText('Waiting for the assistant…', { exact: true })).toBeVisible();
  await expect(chat).toBeHidden();
  await answer(requests[0], 'The decoder is the first bottleneck to check.');
  await expect(remote.getByRole('log')).toContainText('The decoder is the first bottleneck to check.');
  await expect(composer(remote)).toHaveValue('How do I measure that?');
  await a11yCheckpoint(popup, 'Detached assistant chat', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
  await button(popup, 'Return chat to Studio').click();
  await expect(composer(chat)).toHaveValue('How do I measure that?');
  await composer(chat).press('Enter');
  await expect.poll(() => requests.length).toBe(2);
  const followUp = requests[1].request();
  expect(await followUp.headerValue('authorization')).toBe('Bearer test-only-window-key');
  expect(followUp.postDataJSON().input).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: 'assistant', content: 'The decoder is the first bottleneck to check.' }),
  ]));
  await answer(requests[1], 'Compare arrival rate with service rate.');
  await expect(chat.getByRole('log')).toContainText('Compare arrival rate with service rate.');
});
