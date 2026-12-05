const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, openMenu, paletteTool, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });

async function openBrokenRelay(page) {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.model.title === 'Interplanetary Relay').model);
  model.title = 'Relay with a spare input';
  model.types.find(type => type.id === 'Decoder').inputs.push({ id: 'input1', event: 'Frame' });
  model.connections.push({ id: 'spare', from: 'receiver.dispatch', to: 'decoder4.input1', mode: 'dispatch', delayMs: 0 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace' });
  await openMenu(studio);
  await studio.getByLabel('Open DSL design').setInputFiles(await studioFiles.file(model, 'relay.arch'));
  await expect(studio.getByRole('heading', { name: model.title })).toBeVisible();
  return { studio, canvas: studio.getByRole('region', { name: 'Diagram canvas' }) };
}

test('device settings explain how a missing route can be repaired and describe local delivery', async ({ page }) => {
  const { studio } = await openBrokenRelay(page);
  await chooseView(studio, 'Deployment');
  await button(studio, 'Network settings').click();
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await expect(properties.getByRole('combobox', { name: 'Device transport' })).toHaveCount(0);
  await expect(properties).toContainText(/network output.*network input/i);
  await expect(properties).toContainText(/same device/i);
});

test('a missing input handler marks only its wire and receiving port, and the repair link selects the right input', async ({ page }) => {
  const { studio, canvas } = await openBrokenRelay(page);
  const alert = studio.getByRole('alert');
  const wire = button(canvas, /receiver\.dispatch to decoder4\.input1/i);
  const port = button(canvas, /^input1 .*input on decoder4$/i);
  const otherPort = button(canvas, /^input1 .*input on decoder3$/i);
  await expect(alert).toContainText('decoder4.input1');
  await expect(alert).toContainText(/Frame/);
  await expect(alert).not.toContainText('connections[10]');
  await expect(wire).toHaveAccessibleDescription(/handler/i);
  await expect(port).toHaveAccessibleDescription(/handler/i);
  await expect(otherPort).not.toHaveAccessibleDescription(/handler/i);
  await button(studio, 'Run simulation').click();
  await button(alert, 'Show connection').press('Enter');
  await expect(wire).toBeFocused();
  await expect(wire).toHaveAttribute('aria-pressed', 'true');
  await a11yCheckpoint(page, 'Missing behavior on a diagram connection', { feature: 'architecture-studio', include: '[data-architecture-studio]' });

  await button(alert, 'Open Decoder behavior').press('Enter');
  const input = button(canvas, 'input1');
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-pressed', 'true');
  await expect(input).toHaveAccessibleDescription(/handler/i);
  await (await paletteTool(studio, 'Handler')).press('Enter');
  await expect(alert).toBeEmpty();
  await chooseView(studio, 'Architecture');
  await expect(port).not.toHaveAccessibleDescription(/handler/i);
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(alert).toContainText('decoder4.input1');
  await page.reload();
  await button(studio.getByRole('alert'), 'Show connection').click();
  await expect(wire).toHaveAccessibleDescription(/handler/i);
});
