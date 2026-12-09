// Readable layout: nothing a student reads wraps letter by letter, sits on another label, or lies outside its frame.
// Each test asserts the property the student sees (line counts, intersections, viewport containment), not positions.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, openMenu, openStudio, paletteTool, showAllMeasurements } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });

/** How many lines an element's text occupies, from the text's own line boxes. */
const lineCount = locator => locator.evaluate(element => {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))).size;
});

const intersects = (a, b, clearance = 0) => a.x < b.x + b.width + clearance && b.x < a.x + a.width + clearance
  && a.y < b.y + b.height + clearance && b.y < a.y + a.height + clearance;

/** Saved diagram positions for the relay's Architecture view, applied through Model DSL. */
async function applyLayout(studio, layout) {
  await openMenu(studio);
  await button(studio, 'Model DSL').click();
  const source = studio.getByLabel('Model DSL source', { exact: true });
  const design = await studioFiles.readDesign(await source.inputValue());
  design.diagramLayout = { topology: layout };
  await source.fill(await studioFiles.writeDesign(design));
  await button(studio, 'Apply DSL model').click();
  await expect(studio.locator('[data-studio-json-status]')).toHaveText('DSL model applied.');
  await chooseView(studio, 'Architecture');
}
const column = (x, ids, y) => ids.map((id, index) => [`instance:${id}`, { x, y: y + index * 124 }]);
const relayColumns = (sinkX, sinkY = 158) => Object.fromEntries([
  ...column(24, ['receiver'], 194), ...column(361, ['decoder1', 'decoder2', 'decoder3', 'decoder4'], 24),
  ...column(698, ['forwarder'], 190), ...column(sinkX, ['archive', 'alerts'], sinkY),
]);

test('a workload card states its arrivals in at most two lines and keeps each handle label on one line', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Workloads');
  const card = canvas(studio).locator('[data-diagram-node="workload:contact"]');
  const detail = card.getByText('every 250 ms (4 requests/s) · within 1,200 ms', { exact: true });
  expect(await lineCount(detail)).toBeLessThanOrEqual(2);
  for (const handle of ['Completes at', 'Arrives at', 'Also check']) {
    expect(await lineCount(card.getByText(handle, { exact: true })), `${handle} stays on one line`).toBe(1);
  }
});

test('a fieldset legend in Properties is larger than body text and smaller than the element heading, in both themes', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const panel = properties(studio);
  const size = locator => locator.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  for (const dark of [false, true]) {
    await page.evaluate(on => document.documentElement.classList.toggle('dark-mode', on), dark);
    const heading = await size(panel.getByRole('heading', { name: 'decoder1', exact: true }));
    const body = await size(panel.getByText('Instance ID', { exact: true }));
    for (const legend of ['Behavior of Decoder', 'Tactics']) {
      const legendSize = await size(panel.locator('legend', { hasText: legend }));
      expect(legendSize, `${legend} is above body size`).toBeGreaterThan(body);
      expect(legendSize, `${legend} is below the element heading`).toBeLessThan(heading);
    }
  }
});

test('a component’s type behavior comes directly under its component type, before host and capacity', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const panel = properties(studio);
  const order = await panel.evaluate(root => {
    const labelled = text => [...root.querySelectorAll('label, legend')].find(element => element.textContent.trim() === text);
    return ['Component type', 'Behavior of Decoder', 'Assigned host', 'Waiting capacity']
      .map(text => labelled(text)).map((element, index, all) => index === 0
        || Boolean(all[index - 1].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  expect(order, 'Component type, then Behavior of Decoder, then Assigned host, then Waiting capacity').toEqual([true, true, true, true]);
});

for (const [category, name, item] of [['Components', 'New component type', 'Add Router'], ['Connectors', 'Connector catalog', 'Add Pipe']]) {
  test(`${name} opens beside its box over the canvas without moving it, and Escape closes it`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const studio = await openStudio(page);
    const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
    const documentTop = locator => locator.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
    const canvasTop = await documentTop(canvas(studio));
    const barTop = await documentTop(bar);
    await button(bar, category).press('Enter');
    const toggle = button(studio.getByRole('region', { name: category, exact: true }), name);
    const list = studio.getByRole('region', { name, exact: true });

    await toggle.press('Enter');
    await expect(button(list, item)).toBeVisible();
    expect(await documentTop(canvas(studio)), 'the canvas stays where it was').toBe(canvasTop);
    expect(await documentTop(bar), 'the build bar stays where it was').toBe(barTop);
    expect(intersects(await list.boundingBox(), await canvas(studio).boundingBox()), 'the box lies over the canvas').toBe(true);
    await a11yCheckpoint(page, `${name} open over the canvas`, audit);

    // Boxes close only when asked: a press on the canvas leaves them open.
    await canvas(studio).click({ position: { x: 1300, y: 600 } });
    await expect(list).toBeVisible();

    await button(list, item).focus();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
}

test('a tool in the connector catalog places its connector from the keyboard and keeps the catalog open', async ({ page }) => {
  const studio = await openStudio(page);
  const catalog = await paletteTool(studio, 'Pipe').then(() => studio.getByRole('region', { name: 'Connector catalog', exact: true }));
  await button(catalog, 'Add Pipe').press('Enter');
  await expect(button(canvas(studio), 'pipe1')).toBeVisible();
  await expect(catalog, 'the catalog stays open for the next connector').toBeVisible();
});

test('at 320 px the open parts boxes cause no horizontal page scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const studio = await openStudio(page);
  for (const [part, name] of [['Router', 'New component type'], ['Pipe', 'Connector catalog']]) {
    await expect(await paletteTool(studio, part)).toBeVisible();
    // At 320 px each box is a level of the Add sheet, a modal dialog.
    await expect(studio.getByRole('dialog', { name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} fits 320 px`).toBeLessThanOrEqual(320);
  }
});

/** Open the batch example's Incremental connector, six columns wide, at the given viewport width. */
async function openIncremental(page, width) {
  await page.setViewportSize({ width, height: 900 });
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption('batch');
  await button(studio, 'Load example').click();
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Open Incremental connector').click();
  await expect(studio.getByRole('heading', { name: 'Incremental connector', exact: true })).toBeVisible();
  const frame = await canvas(studio).boundingBox();
  const cards = await canvas(studio).locator('.studio-diagram-nodes > [data-diagram-node]').evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    return { id: item.dataset.diagramNode, x: box.x, width: box.width, scale: box.width / item.offsetWidth };
  }));
  return { frame, cards };
}

test('a wide connector opens fitted to the canvas width, with its text at 70% or more', async ({ page }) => {
  const { frame, cards } = await openIncremental(page, 1280);
  for (const card of cards) {
    expect(card.x, `${card.id} starts inside the canvas`).toBeGreaterThanOrEqual(frame.x);
    expect(card.x + card.width, `${card.id} ends inside the canvas`).toBeLessThanOrEqual(frame.x + frame.width);
    expect(card.scale, 'text stays at 70% or more').toBeGreaterThanOrEqual(0.7 - 1e-6);
  }
});

test('on a narrow canvas a wide connector opens at 70% with its first role in view', async ({ page }) => {
  const { frame, cards } = await openIncremental(page, 768);
  const first = cards.find(card => card.id === 'role:writer');
  expect(first.scale).toBeCloseTo(0.7, 2);
  expect(first.x, 'the first role is in view').toBeGreaterThanOrEqual(frame.x);
  expect(first.x + first.width).toBeLessThanOrEqual(frame.x + frame.width);
});

test('in the relay, no connection caption touches a port handle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const diagram = canvas(studio);
  const captions = await diagram.getByRole('button', { name: /^(Queued|Dispatch): / }).evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    return { name: item.getAttribute('aria-label'), x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  // The + handles are drawn on the port buttons; they carry no name of their own.
  const handles = await diagram.locator('.studio-uml-extend').evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  const touching = captions.filter(caption => handles.some(handle => intersects(caption, handle, 2))).map(caption => caption.name);
  expect(touching).toEqual([]);
});

test('on a short selected line, source and destination sit apart and on no caption or card', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  // The archive column 116 px right of the forwarder: the save line is short.
  await applyLayout(studio, relayColumns(1040, 200));
  await button(canvas(studio), 'Queued: forwarder.save to archive.write').press('Enter');
  const roles = canvas(studio).locator('.studio-diagram-grip-role');
  await expect(roles.filter({ visible: true })).toHaveCount(2);
  const boxOf = locator => locator.evaluateAll(items => items.filter(item => item.checkVisibility()).map(item => {
    const box = item.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  const [source, destination] = await boxOf(roles);
  expect(intersects(source, destination), 'source and destination do not overlap').toBe(false);
  const cards = await boxOf(canvas(studio).locator('.studio-diagram-nodes > [data-diagram-node]'));
  const captions = await boxOf(canvas(studio).getByRole('button', { name: /^Queued: / }));
  for (const role of [source, destination]) {
    expect(cards.some(card => intersects(role, card)), 'a role word is on no card').toBe(false);
    expect(captions.some(caption => intersects(role, caption)), 'a role word is on no caption').toBe(false);
  }
});

test('with overlays on, a card dragged right under another moves clear of the cards it would cover', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await applyLayout(studio, relayColumns(1035));
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await chooseView(studio, 'Architecture');
  await studio.getByText('Overlays', { exact: true }).click();
  for (const name of ['Allocation', 'Workloads', 'Results']) await studio.getByRole('checkbox', { name, exact: true }).check();
  await page.keyboard.press('Escape');
  await button(studio, 'Fit diagram').click();

  const diagram = canvas(studio);
  const upper = await diagram.locator('[data-diagram-node="instance:decoder1"]').boundingBox();
  const moved = await diagram.locator('[data-diagram-node="instance:decoder3"]').boundingBox();
  const grip = await button(diagram, 'decoder3').boundingBox();
  const start = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  const shift = { x: upper.x - moved.x, y: upper.y + upper.height + 6 - moved.y };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + shift.x / 2, start.y + shift.y / 2, { steps: 8 });
  await page.mouse.move(start.x + shift.x, start.y + shift.y, { steps: 8 });
  await page.mouse.up();
  await expect(studio.getByText('Moved decoder3.', { exact: true })).toBeVisible();

  const boxes = await diagram.locator('.studio-diagram-nodes > [data-diagram-node]').evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    return { id: item.dataset.diagramNode, x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  const overlaps = boxes.flatMap((first, index) => boxes.slice(index + 1).filter(second => intersects(first, second, -1))
    .map(second => `${first.id} / ${second.id}`));
  expect(overlaps, 'no two cards overlap').toEqual([]);
});

test('at 320 px the older measurement tables keep whole words and the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').press('Enter');
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await showAllMeasurements(studio);
  for (const caption of ['Simulated workloads', 'Exact handler durations', 'Simulated instance waiting']) {
    const headers = studio.getByRole('table', { name: caption, exact: true }).getByRole('columnheader');
    const split = await headers.evaluateAll(cells => cells.slice(1).filter(cell => {
      const range = cell.ownerDocument.createRange();
      range.selectNodeContents(cell);
      const lines = new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))).size;
      return lines > cell.textContent.trim().split(/\s+/).length;
    }).map(cell => cell.textContent.trim()));
    expect(split, `${caption}: no header breaks inside a word`).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
