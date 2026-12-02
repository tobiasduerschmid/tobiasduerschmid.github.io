const { test, expect } = require('@playwright/test');
const { showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const named = (root, role, name) => root.getByRole(role, { name, exact: true });

async function openSource(page, view) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = named(page, 'region', 'Architecture Studio workspace');
  if (view) await named(studio, 'button', view).click();
  await named(studio, 'tab', 'DSL').click();
  return { studio, source: studio.getByLabel('DSL source', { exact: true }), list: named(studio, 'listbox', 'Completion suggestions') };
}

async function selectText(source, text, length = text.length) {
  await source.focus();
  await source.evaluate((field, { text, length }) => {
    const offset = field.value.indexOf(text);
    if (offset < 0) throw new Error(`Source does not contain ${text}`);
    field.setSelectionRange(offset + text.length - length, offset + text.length);
  }, { text, length });
}

test('a typed host prefix completes from Deployment and keeps native source undo until Apply', async ({ page }) => {
  const { studio, source, list } = await openSource(page, 'Deployment');
  const original = await source.inputValue();
  await selectText(source, 'Allocate receiver To Antenna', 'Antenna'.length);
  await page.keyboard.press('C');
  await page.keyboard.press('o');
  await page.keyboard.press('m');
  await expect(list.getByRole('option', { name: /Compute/ })).toBeVisible();
  await expect(list.getByRole('option', { name: /Antenna/ })).toHaveCount(0);
  await a11yCheckpoint(page, 'Architecture Studio open DSL suggestions', audit);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(source).toHaveValue(original.replace('Allocate receiver To Antenna', 'Allocate receiver To Compute'));
  await expect(source).toBeFocused();
  const command = (await page.evaluate(() => navigator.platform)).startsWith('Mac') ? 'Meta' : 'Control';
  await page.keyboard.press(`${command}+z`);
  await expect(source).toHaveValue(/Allocate receiver To Com;/);
  await expect(named(studio, 'button', 'Undo')).toBeDisabled();
  await selectText(source, 'Allocate receiver To Com', 'Com'.length);
  await page.keyboard.insertText('"Com');
  await source.press('Control+Space');
  await expect(list.getByRole('option', { name: /Compute/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(source).toHaveValue(/Allocate receiver To "Compute";/);
  await named(studio, 'button', 'Apply text').click();
  await named(studio, 'tab', 'Diagram').click();
  const deployment = named(studio, 'region', 'Diagram canvas');
  await expect(named(deployment, 'button', 'Compute')).toBeVisible();
  await named(studio, 'button', 'Run simulation').click();
  await showAllMeasurements(studio);
  await expect(named(studio, 'table', 'Observed workload latency')).toBeVisible();
  await named(studio, 'button', 'Deployment').click();
  await named(studio, 'tab', 'DSL').click();
  await named(studio, 'button', 'Undo').click();
  await expect(source).toHaveValue(original);
});

test('workload completion follows port direction and keeps an incomplete draft on tab switches', async ({ page }) => {
  const { studio, source, list } = await openSource(page, 'Workloads');
  const original = await source.inputValue();
  await selectText(source, 'Target receiver.receive', 'receive'.length);
  await page.keyboard.press('Backspace');
  await source.press('Control+Space');
  await expect(list.getByRole('option', { name: /receiver\.receive/ })).toBeVisible();
  await expect(list.getByRole('option', { name: /receiver\.dispatch/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(source).toHaveValue(original.replace('receiver.receive', 'receiver.'));
  await named(studio, 'tab', 'Diagram').click();
  await named(studio, 'tab', 'DSL').click();
  await expect(source).toHaveValue(/Target receiver\.;/);
  await selectText(source, 'Completion archive.written', 'written'.length);
  await page.keyboard.press('Backspace');
  await named(studio, 'button', 'Suggest').click();
  await expect(list.getByRole('option', { name: /archive\.write\b/ })).toHaveCount(0);
  await list.getByRole('option', { name: /archive\.written/ }).click();
  await expect(source).toHaveValue(/Completion archive\.written;/);
});

test.describe('phone source editing', () => {
  test.use({ viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true });

  test('a touch-selected Library suggestion uses the component being edited', async ({ page }) => {
    const { studio, source, list } = await openSource(page, 'Library');
    await selectText(source, 'Emit save', 'save'.length);
    await page.keyboard.press('Backspace');
    await named(studio, 'button', 'Suggest').tap();
    await expect(list.getByRole('option', { name: /dispatch|decoded/ })).toHaveCount(0);
    await list.getByRole('option', { name: /^alert\b/ }).tap();
    await expect(source).toHaveValue(/Emit alert;/);
    await expect(list).toBeHidden();
  });
});
