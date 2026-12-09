// Task 8b: a connector type opens as its elements, a catalog preset is customized, and its elements change by keyboard.
const { test, expect } = require('@playwright/test');
const { chooseView, loadExample, openStudio, paletteTool } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const featureAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const field = (area, name) => area.getByLabel(name, { exact: true });
const contract = (studio, sentence) => studio.getByText(sentence, { exact: true });

const presetContract = 'Each matching subscriber gets its own copy. The item arrives after 3 ms. A receiver that cannot admit the item drops it. '
  + 'The sender continues at once.';
const durableContract = 'Each matching subscriber gets its own copy. Each receiver has its own buffer of 8 items, which blocks the sender when full. '
  + 'The item arrives after 3 ms. A busy receiver is waited for until it can admit the item. The sender continues once the item is accepted.';

async function openConnector(studio, typeId) {
  await chooseView(studio, 'Components');
  await button(canvas(studio), `Open ${typeId} connector`).press('Enter');
  await expect(studio.getByRole('heading', { name: `${typeId} connector`, exact: true })).toBeFocused();
}

async function customize(studio) {
  await button(studio, 'Customize').press('Enter');
  await expect(button(studio, 'Customize')).toBeHidden();
}

/** Rejected or lost arrivals at one element, from the result summary's time table. */
async function rejectedAt(studio, element) {
  const time = studio.getByRole('table', { name: 'Components and connectors', exact: true });
  const row = time.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name: element, exact: true }) });
  const cell = row.getByRole('cell').nth(4);
  // The count comes first, then any causes: "2 (queue full 2)".
  await expect(cell).toHaveText(/^\d+\b/);
  return Number((await cell.textContent()).match(/^\d+/)[0]);
}

async function runSimulation(studio) {
  await button(studio, 'Run simulation').press('Enter');
  await expect(studio.getByRole('table', { name: 'Components and connectors', exact: true })).toBeVisible();
}

/** A slow subscriber with no waiting places, and a notice every 2 ms until the horizon: the console subscriber cannot keep up. */
async function overloadConsole(studio) {
  await button(canvas(studio), 'console').press('Enter');
  const panel = properties(studio);
  const time = field(panel.getByRole('group', { name: 'Rule for receive', exact: true }), 'it works for');
  await time.fill('5');
  await time.press('Enter');
  await expect(time).toHaveValue('5');
  await field(panel, 'Waiting capacity').fill('0');
  await button(panel, 'Save properties').press('Enter');
  await expect(field(panel, 'Waiting capacity')).toHaveValue('0');
  await chooseView(studio, 'Workloads');
  await button(canvas(studio), 'urgent-notice').press('Enter');
  await field(panel, 'Arrival pattern').selectOption({ label: 'Periodic (steady rate)' });
  await field(panel, 'Interval (ms)').fill('2');
  await button(panel, 'Save properties').press('Enter');
  await expect(canvas(studio).getByText(/^every 2 ms /)).toBeVisible();
}

test('a durable subscription made from the catalog’s publish–subscribe loses fewer notices, and its contract says why', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await overloadConsole(studio);
  await runSimulation(studio);
  const before = await rejectedAt(studio, 'console');
  expect(before, 'the overloaded subscriber rejects notices with the catalog connector').toBeGreaterThan(0);

  await openConnector(studio, 'NoticeChannel');
  await expect(contract(studio, presetContract)).toBeVisible();
  await expect(studio.getByText('This is the catalog’s Publish–subscribe. Customize it to change its elements.', { exact: true })).toBeVisible();
  await expect(button(studio, 'Add Receiver buffer')).toHaveCount(0);
  await a11yCheckpoint(page, 'catalog connector opened read-only', featureAudit);
  await customize(studio);

  await (await paletteTool(studio, 'Receiver buffer')).press('Enter');
  await expect(button(canvas(studio), 'Buffer · receiver · 8 · block')).toBeVisible();
  await button(canvas(studio), 'Deliver · reject').press('Enter');
  await field(properties(studio), 'When the receiver is busy').selectOption({ label: 'Wait until it can take the item' });
  await expect(contract(studio, durableContract)).toBeVisible();
  await expect(button(canvas(studio), 'Deliver · wait')).toBeVisible();
  await a11yCheckpoint(page, 'customized connector with a receiver buffer', featureAudit);

  await runSimulation(studio);
  const after = await rejectedAt(studio, 'console');
  expect(after, 'the receiver buffer holds notices the busy subscriber cannot take yet').toBeLessThan(before);
});

test('a change the composition rules refuse shows the rule, keeps the model, and keeps focus on the field', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await openConnector(studio, 'NoticeChannel');
  await customize(studio);
  await expect(await paletteTool(studio, 'Reply')).toBeDisabled();
  await expect(button(studio, 'Add Reply'))
    .toHaveAccessibleDescription('Reply needs the request and reply roles of a call–return connector type.');

  await button(canvas(studio), 'Deliver · reject').press('Enter');
  const busy = field(properties(studio), 'When the receiver is busy');
  await busy.focus();
  await busy.selectOption({ label: 'Wait until it can take the item' });
  await expect(studio.getByRole('alert').filter({ hasText: 'Wait and poll need a buffer to hold the item.' })).toBeVisible();
  await expect(busy).toBeFocused();
  await expect(busy).toHaveValue('reject');
  await expect(contract(studio, presetContract)).toBeVisible();
  await expect(button(canvas(studio), 'Deliver · reject')).toBeVisible();
  await a11yCheckpoint(page, 'connector element change refused', featureAudit);
});

test('a call–return connector shows its reply row, and its Reply element’s Caller makes it asynchronous', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'show-cue-call', 'Concert cues · call–return');
  await openConnector(studio, 'ShowCueCall');
  for (const role of ['caller', 'callee', 'reply', 'return']) await expect(canvas(studio).getByText(role, { exact: true })).toBeVisible();
  await customize(studio);

  await button(canvas(studio), 'Reply · timeout 1,000 ms · caller waits').press('Enter');
  await field(properties(studio), 'Caller').selectOption({ label: 'Continues (asynchronous)' });
  await expect(studio.getByText(/The caller continues at once, and the reply arrives later at its continuation input\.$/)).toBeVisible();
  await expect(button(canvas(studio), 'Reply · timeout 1,000 ms · caller continues')).toBeVisible();
  await a11yCheckpoint(page, 'call–return connector made asynchronous', featureAudit);

  await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Components').press('Enter');
  await chooseView(studio, 'Architecture');
  await expect(canvas(studio).getByText('caller = continues', { exact: true })).toHaveCount(1);
});

test('Customize a copy gives one placed connector its own type and opens it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await button(canvas(studio), 'notifications').press('Enter');
  await button(properties(studio), 'Customize a copy').press('Enter');
  await expect(studio.getByRole('heading', { name: 'NoticeChannelCustom connector', exact: true })).toBeFocused();
  await expect(await paletteTool(studio, 'Receiver buffer')).toBeEnabled();
  await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Architecture').press('Enter');
  await button(canvas(studio), 'notifications').press('Enter');
  await expect(field(properties(studio), 'Connector type')).toHaveValue('NoticeChannelCustom');
});
