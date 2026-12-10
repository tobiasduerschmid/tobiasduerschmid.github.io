const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, openMenu } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const allocation = (area, instance, host) => area.getByRole('button', {
  name: new RegExp(`^Allocation on ${host}, resource allocation for ${instance}\\.`),
});

async function deployment(page) {
  await page.setViewportSize({ width: 1728, height: 1000 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace' });
  await chooseView(studio, 'Deployment');
  await button(studio, 'Fit diagram').click();
  return { studio, canvas: studio.getByRole('region', { name: 'Diagram canvas' }) };
}

async function center(control) {
  const box = await control.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function offset(control, relativeTo) {
  const a = await center(control);
  const b = await center(relativeTo);
  return { x: Math.round(a.x - b.x), y: Math.round(a.y - b.y) };
}

async function movePointer(page, source, point) {
  const start = await center(source);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 14 });
}

test('dragging the allocation on top of another occurrence changes its host, persists, and undoes in one step', async ({ page }) => {
  const { studio, canvas } = await deployment(page);
  const decoder = button(canvas, 'decoder2');
  const compute = button(canvas, 'Compute');
  const operations = button(canvas, 'Operations');
  const original = await offset(decoder, compute);
  const receivingOccupant = button(canvas, 'forwarder');
  const target = await center(receivingOccupant);
  await movePointer(page, allocation(canvas, 'decoder2', 'Compute'), target);
  await expect(studio.getByRole('status').filter({ hasText: /drop.*Operations/i })).toBeVisible();
  await page.mouse.up();
  await expect(allocation(canvas, 'decoder2', 'Operations')).toBeVisible();
  await expect(allocation(canvas, 'forwarder', 'Operations')).toBeVisible();
  const assigned = await offset(decoder, operations);
  // Both component header buttons must still be independently selectable inside the destination.
  await decoder.click();
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await expect(properties.getByLabel('Assigned host', { exact: true })).toHaveValue('Operations');
  // The keyboard reaches forwarder even where the Properties card now floats over it.
  await receivingOccupant.press('Enter');
  await expect(properties.getByLabel('Instance ID')).toHaveValue('forwarder');
  // With the card collapsed to its heading, a pointer reaches both again.
  const collapse = button(properties, 'Collapse properties');
  await collapse.click();
  await decoder.click();
  await receivingOccupant.click();
  await collapse.click();
  await expect(properties.getByLabel('Instance ID')).toHaveValue('forwarder');
  await button(studio, 'Undo').click();
  await expect(allocation(canvas, 'decoder2', 'Compute')).toBeVisible();
  await expect.poll(() => offset(decoder, compute)).toEqual(original);
  await button(studio, 'Redo').click();
  await expect(allocation(canvas, 'decoder2', 'Operations')).toBeVisible();
  await expect.poll(() => offset(decoder, operations)).toEqual(assigned);
  await page.reload();
  await chooseView(studio, 'Deployment');
  await expect(allocation(canvas, 'decoder2', 'Operations')).toBeVisible();
  await decoder.press('Enter');
  await expect(properties.getByLabel('Assigned host', { exact: true })).toHaveValue('Operations');
  await properties.getByLabel('Assigned host', { exact: true }).selectOption('Antenna');
  await button(properties, 'Save properties').press('Enter');
  await expect(allocation(canvas, 'decoder2', 'Antenna')).toBeVisible();
});

test('dropping outside every device leaves the component inside its original host without resizing it', async ({ page }) => {
  const { studio, canvas } = await deployment(page);
  const decoder = button(canvas, 'decoder2');
  const compute = button(canvas, 'Compute');
  const initial = await offset(decoder, compute);
  const frame = await canvas.boundingBox();
  await movePointer(page, decoder, { x: frame.x + 5, y: frame.y + frame.height - 6 });
  await page.mouse.up();
  await expect(allocation(canvas, 'decoder2', 'Compute')).toBeVisible();
  await expect.poll(() => offset(decoder, compute)).toEqual(initial);
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('moving a composite places its co-located roles together, while dragging one binding only moves that role', async ({ page }) => {
  const { studio, canvas } = await deployment(page);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const design = structuredClone(studioExamples.find(item => item.id === 'nested').model);
  const link = design.assemblyLibrary.find(item => item.id === 'Link');
  link.hostRoles.push('stamper');
  link.instances.find(item => item.id === 'marker').host = 'stamper';
  for (const occurrence of design.assemblies) occurrence.hosts.stamper = 'physical';
  design.hosts.push({ ...design.hosts[0], id: 'spare' });
  design.networkLinks = [{ id: 'uplink', from: 'physical', to: 'spare', bidirectional: true, latencyMs: 1, bandwidthMbps: 100 }];
  await openMenu(studio);
  await studio.getByLabel('Open DSL design').setInputFiles(await studioFiles.file(design, 'two-role-links.arch'));
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  await chooseView(studio, 'Deployment');
  await button(studio, 'Fit diagram').click();
  const binding = (instance, role, host) => button(canvas, `${role} on ${host}, resource allocation for ${instance}.role:${role}`);
  const dropOn = async (source, host) => {
    await movePointer(page, source, await center(button(canvas, host)));
    await page.mouse.up();
  };

  await dropOn(button(canvas, 'left'), 'spare');
  await expect(binding('left', 'processor', 'spare')).toBeVisible();
  await expect(binding('left', 'stamper', 'spare')).toBeVisible();
  await expect(binding('right', 'processor', 'physical')).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(binding('left', 'processor', 'physical')).toBeVisible();
  await expect(binding('left', 'stamper', 'physical')).toBeVisible();
  await button(studio, 'Redo').click();

  await dropOn(binding('left', 'stamper', 'spare'), 'physical');
  await expect(binding('left', 'processor', 'spare')).toBeVisible();
  await expect(binding('left', 'stamper', 'physical')).toBeVisible();
  await expect(button(canvas, 'left · stamper')).toBeVisible();
  await expect(button(canvas, 'left · processor')).toBeVisible();
  await button(studio, 'Fit diagram').click();
  await dropOn(binding('left', 'stamper', 'physical'), 'spare');
  await expect(binding('left', 'stamper', 'spare')).toBeVisible();
  await expect(button(canvas, 'left · stamper')).toHaveCount(0);
  await page.reload();
  await chooseView(studio, 'Deployment');
  await expect(binding('left', 'processor', 'spare')).toBeVisible();
  await expect(binding('right', 'stamper', 'physical')).toBeVisible();
});

test('older off-device coordinates reopen inside their assigned host and an occurrence can move to an earlier-painted device', async ({ page }) => {
  const { studio, canvas } = await deployment(page);
  await openMenu(studio);
  const download = page.waitForEvent('download');
  await button(studio, 'Download DSL').click();
  const pieces = [];
  for await (const piece of await (await download).createReadStream()) pieces.push(piece);
  const legacy = await studioFiles.readDesign(Buffer.concat(pieces).toString());
  legacy.title = 'Older Relay layout';
  legacy.diagramLayout = { deployment: { 'instance:decoder3': { x: 8400, y: 4200 } } };
  // Existing files with pre-DSL coordinates still open through the migration path.
  await studio.getByLabel('Open DSL design').setInputFiles({
    name: 'older-relay.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await expect(studio.getByRole('heading', { name: legacy.title, exact: true })).toBeVisible();
  await chooseView(studio, 'Deployment');
  await button(studio, 'Fit diagram').click();
  // The workspace scrolls inside itself, and its clip rounds the ratio of a wholly visible box to 0.9999995.
  await expect(allocation(canvas, 'decoder3', 'Compute')).toBeInViewport({ ratio: 0.999 });
  const decoder = button(canvas, 'decoder3');
  const sibling = button(canvas, 'decoder1');
  const local = await offset(decoder, sibling);
  expect(Math.hypot(local.x, local.y)).toBeLessThan(450);
  expect((await decoder.boundingBox()).height).toBeGreaterThan(16);

  // Operations is painted after Antenna. Hit-testing a drop must work in both directions.
  const archive = button(canvas, 'archive');
  await movePointer(page, archive, await center(button(canvas, 'Antenna')));
  await page.mouse.up();
  await expect(allocation(canvas, 'archive', 'Antenna')).toBeVisible();
  await archive.press('Enter');
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await expect(properties.getByLabel('Assigned host', { exact: true })).toHaveValue('Antenna');
  await button(studio, 'Undo').press('Enter');
  await expect(allocation(canvas, 'archive', 'Operations')).toBeVisible();
});

test('moving a component to another device by drag does not select it or open its properties', async ({ page }) => {
  const { studio, canvas } = await deployment(page);
  const target = await center(button(canvas, 'forwarder'));
  await movePointer(page, allocation(canvas, 'decoder2', 'Compute'), target);
  await page.mouse.up();
  await expect(allocation(canvas, 'decoder2', 'Operations')).toBeVisible();
  await expect(button(canvas, 'decoder2')).toHaveAttribute('aria-pressed', 'false');
  await expect(studio.getByRole('region', { name: 'Properties', exact: true })).toBeHidden();
});
