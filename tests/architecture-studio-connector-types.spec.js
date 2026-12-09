const { test, expect } = require('@playwright/test');
const { chooseView, newDesign, openStudio, paletteTool, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const featureAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const palette = studio => studio.getByRole('region', { name: 'Connectors', exact: true });
const catalog = studio => studio.getByRole('region', { name: 'Connector catalog', exact: true });
// The diagram's status line says exactly what was made; the save notice repeats it with more after it.
const status = (studio, text) => studio.getByRole('status')
  .filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });

/** Open the build bar's Connectors box, unless it is open. */
async function openConnectors(studio) {
  const category = button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Connectors');
  if (await category.getAttribute('aria-expanded') !== 'true') await category.press('Enter');
  return palette(studio);
}

async function openCatalog(studio) {
  const toggle = button(await openConnectors(studio), 'Connector catalog');
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  return catalog(studio);
}

test('the connector catalog names each connector and says what it does for its participants', async ({ page }) => {
  const studio = await openStudio(page);
  const entries = await openCatalog(studio);
  const names = ['Pipe', 'Message queue', 'Competing consumers', 'Publish–subscribe', 'Broadcast',
    'Synchronous call–return', 'Asynchronous call–return', 'Join'];
  for (const name of names) await expect(button(entries, `Add ${name}`)).toBeVisible();
  await expect(button(entries, 'Add Synchronous call–return')).toHaveAccessibleDescription(/caller waits for the matched reply/);
  await expect(button(entries, 'Add Asynchronous call–return')).toHaveAccessibleDescription(/caller continues at once/);
  await a11yCheckpoint(page, 'connector catalog open', featureAudit);
});

test('a publish–subscribe bus added and attached by keyboard runs and creates one typed Library type', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const diagram = canvas(studio);
  await button(diagram, /forwarder\.alert to alerts\.notify/).press('Enter');
  await page.keyboard.press('Delete');
  await expect(button(diagram, /forwarder\.alert to alerts\.notify/)).toHaveCount(0);

  await button(await openCatalog(studio), 'Add Publish–subscribe').press('Enter');
  await expect(status(studio, 'Publish–subscribe connector publishSubscribe1 added. Attach a port to give it an event type.')).toBeVisible();
  await button(diagram, /alert.*output on forwarder/).press('Enter');
  await button(diagram, /publisher.*input on publishSubscribe1/).press('Enter');
  await expect(status(studio, 'Connection saved. publishSubscribe1 now has connector type AlertPublishSubscribe.')).toBeVisible();
  await button(diagram, /subscriber.*output on publishSubscribe1/).press('Enter');
  await button(diagram, /notify.*input on alerts/).press('Enter');
  await expect(button(diagram, /forwarder\.alert to publishSubscribe1\.publisher/)).toBeVisible();
  await expect(button(diagram, /publishSubscribe1\.subscriber to alerts\.notify/)).toBeVisible();
  await a11yCheckpoint(page, 'catalog connector attached', featureAudit);

  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const connectors = studio.getByRole('table', { name: 'Simulated connectors', exact: true });
  const bus = connectors.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'publishSubscribe1', exact: true }) });
  await expect(bus.getByRole('cell').first()).toHaveText(/^[1-9][\d,]*$/);

  await chooseView(studio, 'Components');
  await expect(button(diagram, 'AlertPublishSubscribe')).toBeVisible();
  await expect(button(diagram, /^\w*PublishSubscribe\d*$/)).toHaveCount(1);
});

test('a connector placed from the catalog on a new design gets a Library type of its kind', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await button(await openCatalog(studio), 'Add Asynchronous call–return').press('Enter');
  await expect(button(canvas(studio), 'asyncCallReturn1')).toBeVisible();
  await chooseView(studio, 'Components');
  await expect(button(canvas(studio), 'AsyncCallReturn')).toBeVisible();
});

// Task 8: one Connector type field on every connector, New connectors in the palette, and the line notation.
const { loadExample } = require('./helpers/architecture-studio');

const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const typeField = studio => properties(studio).getByLabel('Connector type', { exact: true });

test('changing a line to Publish–subscribe keeps both ends, explains the type, and Undo restores the line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const diagram = canvas(studio);
  const line = button(diagram, 'Queued: forwarder.alert to alerts.notify');
  await expect(line).toHaveAccessibleDescription('delay = 10 ms');
  await line.press('Enter');
  await expect(properties(studio).getByRole('heading', { name: 'Connector live-alert', exact: true })).toBeVisible();
  await expect(properties(studio).getByLabel('Source role attached to', { exact: true })).toHaveValue('forwarder.alert');
  await expect(properties(studio).getByLabel('Destination role attached to', { exact: true })).toHaveValue('alerts.notify');
  await expect(typeField(studio)).toHaveAccessibleDescription('The sender continues without waiting. It does not learn whether the receiver finished.');
  await expect(button(diagram, 'Move source')).toBeVisible();
  await expect(button(diagram, 'Move destination')).toBeVisible();
  await a11yCheckpoint(page, 'line selected with its connector type', featureAudit);

  await typeField(studio).selectOption({ label: 'Publish–subscribe' });
  await expect(button(diagram, 'live-alert')).toBeVisible();
  await expect(button(diagram, /forwarder\.alert to live-alert\.publisher/)).toBeVisible();
  await expect(button(diagram, /live-alert\.subscriber to alerts\.notify/)).toBeVisible();
  await expect(line).toHaveCount(0);
  await expect(typeField(studio)).toHaveValue('AlertPublishSubscribe');
  await expect(typeField(studio)).toHaveAccessibleDescription(/^Each matching subscriber gets its own copy\. The item arrives after 10 ms\./);
  await a11yCheckpoint(page, 'line converted to a publish–subscribe connector', featureAudit);

  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const connectors = studio.getByRole('table', { name: 'Simulated connectors', exact: true });
  const bus = connectors.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'live-alert', exact: true }) });
  await expect(bus.getByRole('cell').first()).toHaveText(/^[1-9][\d,]*$/);

  await button(studio, 'Undo').click();
  await chooseView(studio, 'Architecture');
  await expect(line).toBeVisible();
  await expect(button(diagram, 'live-alert')).toHaveCount(0);
});

test('a conversion the type cannot hold is refused by keyboard, leaves the lines, and keeps focus on the field', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const diagram = canvas(studio);
  const dispatchLines = button(diagram, /^Dispatch: receiver\.dispatch to decoder\d\.decode$/);
  await expect(dispatchLines).toHaveCount(4);
  await button(diagram, 'Dispatch: receiver.dispatch to decoder1.decode').press('Enter');
  await typeField(studio).focus();
  await page.keyboard.type('Pi');
  const refusal = 'A Pipe connects one writer to one reader. This output has 4 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first.';
  await expect(studio.getByRole('alert').filter({ hasText: refusal })).toBeVisible();
  await expect(typeField(studio)).toBeFocused();
  await expect(typeField(studio)).toHaveValue('direct:dispatch');
  await expect(typeField(studio)).toHaveAccessibleDescription(/routing policy hands each item to one of the receivers/);
  await expect(dispatchLines).toHaveCount(4);
  await expect(button(studio, 'Undo')).toBeDisabled();
  await a11yCheckpoint(page, 'connector conversion refused', featureAudit);
});

test('New connectors draws the chosen type, and a second receiver joins the same connector', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const diagram = canvas(studio);
  await button(diagram, /forwarder\.alert to alerts\.notify/).press('Enter');
  await page.keyboard.press('Delete');
  await expect(button(diagram, /forwarder\.alert to alerts\.notify/)).toHaveCount(0);

  const drawWith = (await openConnectors(studio)).getByRole('combobox', { name: 'New connectors', exact: true });
  await expect(drawWith).toHaveValue('direct:queue');
  await drawWith.selectOption({ label: 'Publish–subscribe' });
  await expect(studio.getByText('New connectors are drawn as Publish–subscribe.', { exact: true })).toBeVisible();
  await button(diagram, /alert.*output on forwarder/).press('Enter');
  await button(diagram, /notify.*input on alerts/).press('Enter');
  await expect(button(diagram, 'alertPublishSubscribe1')).toBeVisible();
  await expect(button(diagram, /forwarder\.alert to alertPublishSubscribe1\.publisher/)).toBeVisible();

  await (await paletteTool(studio, 'AlertReceiver')).press('Enter');
  await expect(button(diagram, 'alertReceiver1')).toBeVisible();
  await button(diagram, /alert.*output on forwarder/).press('Enter');
  await button(diagram, /notify.*input on alertReceiver1/).press('Enter');
  await expect(button(diagram, /alertPublishSubscribe1\.subscriber to alertReceiver1\.notify/)).toBeVisible();
  await expect(diagram.getByRole('button', { name: /^alertPublishSubscribe\d+$/ })).toHaveCount(1);
  await a11yCheckpoint(page, 'connector drawn with a chosen type', featureAudit);
});

test('a call–return made asynchronous keeps its attachments, frees the caller, and the workload still completes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'show-cue-call', 'Concert cues · call–return');
  const diagram = canvas(studio);
  for (const call of ['display-call', 'archive-call']) {
    await button(diagram, call).click();
    await expect(typeField(studio)).toHaveAccessibleDescription(/The caller waits for the reply\.$/);
    await typeField(studio).selectOption({ label: 'Asynchronous call–return' });
    await expect(typeField(studio)).toHaveAccessibleDescription(/The caller continues at once/);
  }
  await expect(diagram.getByText('caller = continues', { exact: true })).toHaveCount(2);
  await expect(button(diagram, /desk\.show to display-call\.caller/)).toBeVisible();
  await expect(button(diagram, /display-call\.return to desk\.displayReply/)).toBeVisible();

  await button(studio, 'Run simulation').click();
  const time = studio.getByRole('table', { name: 'Components and connectors', exact: true });
  const desk = time.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'desk', exact: true }) });
  await expect(desk.getByRole('cell').nth(3)).toHaveText('0');
  const archive = time.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'archive', exact: true }) });
  await expect(archive.getByRole('cell').first()).toHaveText(/^[1-9]\d*$/);
});
