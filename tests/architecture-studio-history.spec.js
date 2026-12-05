const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { canvasTool, chooseView, closeMenu, openMenu, paletteTool, showAllMeasurements, showText } = require('./helpers/architecture-studio');

const studioPath = '/SEBook/tools/architecture-studio';
const button = (root, name) => root.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });

async function openStudio(page) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  return studio;
}

async function rename(studio, name) {
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill(name);
  await button(studio, 'Save design name').click();
  await closeMenu(studio);
}

async function inspectExport(studio) {
  await openMenu(studio);
  const pending = studio.page().waitForEvent('download');
  await button(studio, 'Download DSL').click();
  const pieces = [];
  for await (const piece of await (await pending).createReadStream()) pieces.push(piece);
  await closeMenu(studio);
  return studioFiles.readDesign(Buffer.concat(pieces).toString());
}

async function distance(first, second) {
  const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
  return { x: Math.round(a.x - b.x), y: Math.round(a.y - b.y) };
}

async function nudge(studio, element, direction) {
  await button(canvas(studio), element).click();
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await properties.getByText('Layout', { exact: true }).click();
  await button(properties, `Move ${direction}`).click();
}

test('a committed DSL edit can be undone in another view and redone from the text', async ({ page }) => {
  const studio = await openStudio(page);
  await showText(studio);
  const source = studio.getByLabel('DSL source', { exact: true });
  const original = await source.inputValue();
  const edited = original.replace('WaitingCapacity 16;', 'WaitingCapacity 23;');
  await source.fill(edited);
  await button(studio, 'Apply text').click();
  await expect(source).toHaveValue(edited);

  await chooseView(studio, 'Deployment');
  await button(studio, 'Undo').click();
  await chooseView(studio, 'Architecture');
  await expect(source).toHaveValue(original);
  await button(studio, 'Redo').click();
  await expect(source).toHaveValue(edited);

  await page.reload();
  await showText(studio);
  await expect(source).toHaveValue(edited);
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('model history shortcuts preserve the browser undo stack in the DSL draft', async ({ page }) => {
  const studio = await openStudio(page);
  await rename(studio, 'Relay revision');
  const title = name => studio.getByRole('heading', { name, exact: true });
  await button(studio, 'Text').focus();
  for (const [undo, redo] of [['Control+z', 'Control+y'], ['Meta+z', 'Meta+Shift+z'], ['Control+z', 'Control+Shift+z']]) {
    await page.keyboard.press(undo);
    await expect(title('Interplanetary Relay')).toBeVisible();
    await page.keyboard.press(redo);
    await expect(title('Relay revision')).toBeVisible();
  }

  await showText(studio);
  const source = studio.getByLabel('DSL source', { exact: true });
  const original = await source.inputValue();
  await source.focus();
  await page.keyboard.insertText('// un-applied draft\n');
  await expect(source).toHaveValue(/un-applied draft/);
  const platform = await page.evaluate(() => navigator.platform);
  await page.keyboard.press(platform.startsWith('Mac') ? 'Meta+z' : 'Control+z');
  await expect(source).toHaveValue(original);
  await expect(title('Relay revision')).toBeVisible();
});

test('new edits discard a redo branch and opening a new design starts fresh history', async ({ page }) => {
  const studio = await openStudio(page);
  await rename(studio, 'First revision');
  await button(studio, 'Undo').click();
  await expect(button(studio, 'Redo')).toBeEnabled();
  await rename(studio, 'Second revision');
  await expect(button(studio, 'Redo')).toBeDisabled();
  await expect(button(studio, 'Undo')).toBeEnabled();

  await openMenu(studio);
  await button(studio, 'New design').click();
  await button(page, 'Replace design').click();
  await expect(studio.getByRole('heading', { name: 'Untitled architecture', exact: true })).toBeVisible();
  await expect(button(studio, 'Undo')).toBeDisabled();
  await expect(button(studio, 'Redo')).toBeDisabled();
});

test('Delete removes a focused component and its wires in one undoable edit', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const view = canvas(studio);
  const revision = [
    button(view, 'decoder4'),
    button(view, 'Dispatch: receiver.dispatch to decoder4.decode'),
    button(view, 'Queued: decoder4.decoded to forwarder.forward'),
  ];
  await revision[0].press('Delete');
  for (const element of revision) await expect(element).toHaveCount(0);
  await expect(view).toBeFocused();

  await chooseView(studio, 'Results');
  await button(studio, 'Undo').click();
  await chooseView(studio, 'Architecture');
  for (const element of revision) await expect(element).toBeVisible();
  await button(studio, 'Redo').click();
  for (const element of revision) await expect(element).toHaveCount(0);
});

test('Backspace deletes a focused wire and still edits text in Properties', async ({ page }) => {
  const studio = await openStudio(page);
  const view = canvas(studio);
  const decoder = button(view, 'decoder4');
  const wire = button(view, 'Dispatch: receiver.dispatch to decoder4.decode');
  await decoder.click();
  const id = studio.getByRole('region', { name: 'Properties', exact: true }).getByLabel('Instance ID', { exact: true });
  await id.press('ControlOrMeta+a');
  await id.press('Backspace');
  await expect(id).toHaveValue('');
  await expect(decoder).toBeVisible();
  await id.fill('decoder4');

  await wire.press('Backspace');
  await expect(wire).toHaveCount(0);
  await expect(decoder).toBeVisible();
});

test('layout reset and its history preserve the architecture, simulation, and other diagrams', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const reset = await canvasTool(studio, 'Reset layout');
  await expect(reset).toBeDisabled();
  const receiver = button(canvas(studio), 'receiver');
  const decoder = button(canvas(studio), 'decoder1');
  const initial = await distance(receiver, decoder);
  const box = await receiver.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 68, y + 34, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => distance(receiver, decoder)).not.toEqual(initial);
  const moved = await distance(receiver, decoder);

  await chooseView(studio, 'Deployment');
  const antenna = button(canvas(studio), 'Antenna');
  const compute = button(canvas(studio), 'Compute');
  const automaticHosts = await distance(antenna, compute);
  await nudge(studio, 'Antenna', 'down');
  await expect.poll(() => distance(antenna, compute)).not.toEqual(automaticHosts);
  const movedHosts = await distance(antenna, compute);
  const { diagramLayout: originalLayouts, ...architecture } = await inspectExport(studio);
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(latency).toBeVisible();

  await chooseView(studio, 'Architecture');
  await (await canvasTool(studio, 'Reset layout')).press('Enter');
  await expect.poll(() => distance(receiver, decoder)).toEqual(initial);
  await expect(reset).toBeDisabled();
  const { diagramLayout: resetLayouts, ...sameArchitecture } = await inspectExport(studio);
  expect(resetLayouts.topology).toBeUndefined();
  expect(resetLayouts.deployment).toEqual(originalLayouts.deployment);
  expect(sameArchitecture).toEqual(architecture);

  await chooseView(studio, 'Results');
  await expect(latency).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(latency).toBeVisible();
  await chooseView(studio, 'Architecture');
  await expect.poll(() => distance(receiver, decoder)).toEqual(moved);
  await button(studio, 'Redo').click();
  await expect.poll(() => distance(receiver, decoder)).toEqual(initial);

  await chooseView(studio, 'Deployment');
  await expect.poll(() => distance(antenna, compute)).toEqual(movedHosts);
  await (await canvasTool(studio, 'Reset layout')).click();
  await expect.poll(() => distance(antenna, compute)).toEqual(automaticHosts);
});

test('a nested layout reset arranges a feedback cycle and an unwired component in one step', async ({ page }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'nested').model);
  const assembly = model.assemblyLibrary.find(item => item.id === 'Link');
  assembly.connections.push({ id: 'recheck', from: 'marker.done', to: 'inner.start', mode: 'queue', delayMs: 1 });
  assembly.instances.push({ id: 'spare', type: 'Stamp', host: 'processor', queue: 0 });

  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'feedback.arch'));
  await button(canvas(studio), 'Open left assembly').click();
  await expect(button(canvas(studio), 'Queued: marker.done to inner.start')).toBeVisible();
  const marker = button(canvas(studio), 'marker');
  const spare = button(canvas(studio), 'spare');
  const inner = button(canvas(studio), 'inner');
  const positions = () => Promise.all([distance(marker, inner), distance(spare, inner)]);
  const automatic = await positions();
  await nudge(studio, 'marker', 'right');
  await nudge(studio, 'spare', 'down');
  const manual = await positions();
  expect(manual[0]).not.toEqual(automatic[0]);
  expect(manual[1]).not.toEqual(automatic[1]);

  await (await canvasTool(studio, 'Reset layout')).click();
  await expect.poll(positions).toEqual(automatic);
  await button(studio, 'Undo').click();
  await expect.poll(positions).toEqual(manual);
  await button(studio, 'Redo').click();
  await expect.poll(positions).toEqual(automatic);
});

test.describe('phone history', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a layout reset in the canvas panel can be undone and redone from the text', async ({ page }) => {
    const studio = await openStudio(page);
    await (await paletteTool(studio, 'AlertReceiver')).tap();
    // A palette click leaves an unarranged diagram to the automatic layout; a move button places the element by hand.
    // On a phone Properties opens on demand from the selection toolbar, as a sheet over the bottom of the screen.
    await button(studio.getByRole('group', { name: /actions$/ }), 'Properties').tap();
    const properties = studio.getByRole('dialog', { name: 'Properties', exact: true });
    await properties.getByText('Layout', { exact: true }).tap();
    await button(properties, 'Move down').tap();
    await button(properties, 'Close properties').tap();
    const reset = await canvasTool(studio, 'Reset layout');
    await reset.tap();
    await expect(reset).toBeDisabled();
    await studio.getByLabel('More canvas actions', { exact: true }).tap();
    await button(studio, 'Text').tap();
    // Undo and Redo stay in the canvas panel beside the text.
    await expect(button(studio, 'Undo')).toBeInViewport();
    await button(studio, 'Undo').tap();
    await expect(button(studio, 'Redo')).toBeEnabled();
    await button(studio, 'Redo').tap();
    await expect(button(studio, 'Redo')).toBeDisabled();
    await button(studio, 'Text').tap();
    await expect(button(studio, 'Text')).toHaveAttribute('aria-pressed', 'false');
    await expect(await canvasTool(studio, 'Reset layout')).toBeDisabled();
  });
});
