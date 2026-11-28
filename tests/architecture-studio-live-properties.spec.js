const { test, expect } = require('@playwright/test');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const field = (area, name) => area.getByLabel(name, { exact: true });

async function openStudio(page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  return { studio, canvas, properties: studio.getByRole('region', { name: 'Properties', exact: true }) };
}

test('editing transfer delay updates the diagram source without using Save properties', async ({ page }) => {
  const { studio, canvas, properties } = await openStudio(page);
  await button(canvas, /forwarder\.alert to alerts\.notify/).press('Enter');
  await field(properties, 'Transfer delay (ms)').fill('27');
  await studio.getByRole('tab', { name: 'DSL', exact: true }).click();
  await expect(field(studio, 'DSL source')).toHaveValue(/Connector live-alert\s*\{[^}]*Delay 27 ms;/);
});

test('settled typing keeps the identifier caret and coalesces undo', async ({ page }) => {
  const { studio, canvas, properties } = await openStudio(page);
  await button(canvas, 'receiver').click();
  const identifier = field(properties, 'Instance ID');
  await identifier.fill('radio');
  await expect(button(canvas, 'radio')).toBeVisible();
  await expect(identifier).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.insertText('X');
  await expect(button(canvas, 'radiXo')).toBeVisible();
  await expect(identifier).toHaveValue('radiXo');
  await expect(identifier).toBeFocused();

  await button(studio, 'Undo').click();
  await expect(button(canvas, 'receiver')).toBeVisible();
  await expect(button(canvas, 'radio')).toHaveCount(0);
  await button(studio, 'Redo').click();
  await expect(button(canvas, 'radiXo')).toBeVisible();
});

test('a duplicate identifier stays editable without changing the model', async ({ page }) => {
  const { studio, canvas, properties } = await openStudio(page);
  await button(canvas, 'receiver').click();
  const identifier = field(properties, 'Instance ID');
  await identifier.fill('decoder1');
  await expect(studio.getByRole('alert')).toContainText(/already has a member with that identifier/i);
  await expect(identifier).toHaveValue('decoder1');
  await expect(button(canvas, 'receiver')).toBeVisible();
  await expect(button(studio, 'Undo')).toBeDisabled();
  await identifier.fill('relayReceiver');
  await expect(button(canvas, 'relayReceiver')).toBeVisible();
  await expect(studio.getByRole('alert')).toBeEmpty();
});

test('editing a valid host property redraws the current deployment immediately', async ({ page }) => {
  const { studio, canvas, properties } = await openStudio(page);
  await button(studio, 'Deployment').click();
  await button(canvas, 'Antenna').click();
  const lanes = field(properties, 'Processing lanes');
  await lanes.fill('2');
  await expect(canvas.getByText('2 processing lanes', { exact: true })).toBeVisible();
  await expect(lanes).toBeFocused();
});

test('renaming a shared type updates every instance in the Architecture DSL', async ({ page }) => {
  const { studio, canvas, properties } = await openStudio(page);
  await button(studio, 'Library').click();
  await button(canvas, 'Decoder').click();
  await field(properties, 'Component type ID').fill('ImageDecoder');
  await expect(button(canvas, 'ImageDecoder')).toBeVisible();

  await button(studio, 'Architecture').click();
  await studio.getByRole('tab', { name: 'DSL', exact: true }).click();
  await expect(field(studio, 'DSL source')).toHaveValue(/Component decoder1 : ImageDecoder[^]*Component decoder4 : ImageDecoder/);
  await button(studio, 'Undo').click();
  await expect(field(studio, 'DSL source')).toHaveValue(/Component decoder1 : Decoder[^]*Component decoder4 : Decoder/);
});
