const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { openCanvasCorner, openMenu, showAllMeasurements, showText } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const path = '/SEBook/tools/architecture-studio';
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const navigation = (studio, name) => studio.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const source = studio => studio.getByLabel('DSL source', { exact: true });

async function open(page) {
  await page.goto(path);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(navigation(canvas(studio), 'receiver')).toBeVisible();
  return studio;
}

async function importDesign(studio, model) {
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'saved.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
}

test('right-click duplication saves one independent instance on the same host and keeps its wires on the original', async ({ page }) => {
  const studio = await open(page);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Instance duplication';
  const decoder = model.instances.find(item => item.id === 'decoder1');
  decoder.queue = 23;
  decoder.streamId = 'decoder-explicit-stream';
  await importDesign(studio, model);

  await navigation(canvas(studio), 'decoder1').click({ button: 'right' });
  const menu = studio.getByRole('menu', { name: 'Actions for decoder1', exact: true });
  await expect(menu).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio component context menu', audit);
  await menu.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  await expect(navigation(canvas(studio), 'decoder1-copy1')).toBeFocused();
  await showText(studio);
  await expect(source(studio)).toHaveValue(/Component decoder1-copy1 : Decoder \{\s*Host Compute;\s*WaitingCapacity 23;\s*Stream "decoder1-copy1";/);
  await expect(source(studio)).not.toHaveValue(/Attachment decoder1-copy1\./);
  await navigation(studio, 'Undo').click();
  await expect(source(studio)).not.toHaveValue(/Component decoder1-copy1 /);
  await navigation(studio, 'Redo').click();
  await page.reload();
  await expect(navigation(canvas(studio), 'decoder1-copy1')).toBeVisible();
  await navigation(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toBeVisible();
});

test('the component Actions menu deletes its component and Undo brings it back', async ({ page }) => {
  const studio = await open(page);
  const diagram = canvas(studio);
  const decoder = navigation(diagram, 'decoder4');
  await decoder.click({ button: 'right' });
  await studio.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expect(decoder).toHaveCount(0);
  await expect(diagram).toBeFocused();
  await navigation(studio, 'Undo').click();
  await expect(decoder).toBeVisible();
});

test('the keyboard context menu changes only to a compatible component type and keeps existing endpoint bindings', async ({ page }) => {
  const studio = await open(page);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Type selection';
  const decoder = model.types.find(item => item.id === 'Decoder');
  model.types.push({ ...structuredClone(decoder), id: 'BackupDecoder' });
  const wrong = structuredClone(decoder);
  wrong.id = 'DifferentEvent';
  wrong.inputs[0].event = 'Alert';
  model.types.push(wrong);
  await importDesign(studio, model);

  const actor = navigation(canvas(studio), 'decoder1');
  await actor.press('Shift+F10');
  const actions = studio.getByRole('menu', { name: 'Actions for decoder1', exact: true });
  await expect(actions.getByRole('menuitem', { name: 'Duplicate', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const types = studio.getByRole('menu', { name: 'Component types for decoder1', exact: true });
  await expect(types.getByRole('menuitem', { name: /DifferentEvent/ })).toBeDisabled();
  await expect(types.getByRole('menuitem', { name: /DifferentEvent/ })).toContainText(/decode.*Frame/);
  await page.keyboard.press('Escape');
  await expect(actor).toBeFocused();
  await actor.press('Shift+F10');
  await actions.getByRole('menuitem', { name: 'Change component type', exact: true }).click();
  await types.getByRole('menuitem', { name: 'BackupDecoder', exact: true }).press('Enter');
  await showText(studio);
  await expect(source(studio)).toHaveValue(/Component decoder1 : BackupDecoder \{/);
  await expect(source(studio)).toHaveValue(/Attachment decoder1\.decode To dispatch1\.destination;/);
  await expect(source(studio)).toHaveValue(/Component decoder2 : Decoder \{/);
});

test('right-clicking open canvas adds an existing component type near the selected point', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await open(page);
  const diagram = canvas(studio);
  // Open canvas below the panels at the canvas's top.
  const corner = await openCanvasCorner(studio);
  await diagram.click({ button: 'right', position: { x: corner.x + 36, y: corner.y + 42 } });
  await studio.getByRole('menuitem', { name: 'Add component here', exact: true }).click();
  await studio.getByRole('menuitem', { name: 'Decoder', exact: true }).click();
  const decoder = navigation(diagram, 'decoder5');
  await expect(decoder).toBeFocused();
  const after = await decoder.boundingBox();
  const area = await diagram.boundingBox();
  expect(after.x - (area.x + corner.x)).toBeLessThan(105);
  expect(after.y - (area.y + corner.y)).toBeLessThan(100);
});

test.describe('component actions on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the visible Actions button opens a tappable menu for the selected component', async ({ page }) => {
    const studio = await open(page);
    await navigation(canvas(studio), 'receiver').tap();
    const actions = navigation(studio, 'Actions for receiver');
    await expect(actions).toBeVisible();
    await actions.tap();
    await expect(actions).toHaveAttribute('aria-expanded', 'true');
    await studio.getByRole('menuitem', { name: 'Duplicate', exact: true }).tap();
    await expect(navigation(canvas(studio), 'receiver-copy1')).toBeInViewport();
  });
});
