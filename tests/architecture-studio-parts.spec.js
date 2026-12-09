// The build bar and its parts boxes (spec section 3): the bar shows the current view's part categories, each opens a
// box of parts beside it, and a row that leads further opens a nested box. Parts are placed by click, Enter or drag.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, newDesign, openStudio } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const region = (area, name) => area.getByRole('region', { name, exact: true });
const canvas = studio => region(studio, 'Diagram canvas');
const bar = (studio, view = 'Architecture') => studio.getByRole('group', { name: `Add to ${view}`, exact: true });
const decoders = studio => canvas(studio).getByRole('button', { name: /^decoder\d+$/ });

/**
 * A point of open canvas, clear of every panel and card, towards the bottom left (clear of where Properties opens at
 * the right): the first point of a grid over the canvas whose topmost element is the canvas itself (its viewport or
 * one of its drawing layers).
 */
async function openCanvasPoint(studio) {
  const point = await canvas(studio).evaluate(viewport => {
    const bounds = viewport.getBoundingClientRect();
    const onCanvas = (x, y) => {
      const hit = viewport.ownerDocument.elementFromPoint(x, y);
      return hit === viewport || (hit?.closest('[data-studio-viewport]') === viewport
        && !hit.closest('[data-diagram-node], button, [data-diagram-edge]'));
    };
    // Room for a card dropped here (its top left corner 16 px above and left of the pointer), all on open canvas.
    const roomy = (x, y) => [0, 110, 220].every(dx => [0, 60, 120].every(dy => onCanvas(x - 16 + dx, y - 16 + dy)));
    for (let y = bounds.bottom - 140; y > bounds.top; y -= 24) {
      for (let x = bounds.left + 24; x < bounds.right - 240; x += 24) {
        if (roomy(x, y)) return { x, y };
      }
    }
    return null;
  });
  expect(point, 'some canvas is open').not.toBeNull();
  return point;
}

test('categories open boxes, and the catalog opens a third level', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await expect(bar(studio).getByRole('button')).toHaveText(['Components', 'Connectors', 'Search', 'Text'].map(name => new RegExp(name)));
  const connectors = button(bar(studio), 'Connectors');
  await expect(connectors).toHaveAttribute('aria-expanded', 'false');

  await connectors.click();
  await expect(connectors).toHaveAttribute('aria-expanded', 'true');
  const box = region(studio, 'Connectors');
  await expect(box.getByRole('combobox', { name: 'New connectors', exact: true })).toBeVisible();
  const catalog = button(box, 'Connector catalog');
  await catalog.click();
  await expect(catalog).toHaveAttribute('aria-expanded', 'true');
  await expect(button(region(studio, 'Connector catalog'), 'Add Pipe')).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio parts boxes open', audit);

  // Another category replaces the open box, and its nested box closes with it.
  await button(bar(studio), 'Components').click();
  await expect(region(studio, 'Components')).toBeVisible();
  await expect(box).toBeHidden();
  await expect(region(studio, 'Connector catalog')).toBeHidden();
  await expect(connectors).toHaveAttribute('aria-expanded', 'false');
  await button(region(studio, 'Components'), 'Close Components').click();
  await expect(region(studio, 'Components')).toBeHidden();
});

test('the Connectors box lists the choice, then the catalog, then the library connector types', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await button(bar(studio), 'Connectors').click();
  const box = region(studio, 'Connectors');
  await button(box, 'Connector catalog').click();
  await button(region(studio, 'Connector catalog'), 'Add Pipe').click();
  // The placed Pipe is a library connector type now, offered after the catalog.
  const controls = box.locator('select, button:not([data-studio-parts-close], [data-studio-parts-back])');
  await expect(controls.first()).toHaveAccessibleName('New connectors');
  await expect(controls.nth(1)).toHaveAccessibleName('Connector catalog');
  await expect(controls.nth(2)).toHaveAccessibleName(/^Add /);
  await expect(button(box, 'Add Pipe')).toBeVisible();
});

test('a part placed from a box keeps the box open for the next one', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await expect(decoders(studio)).toHaveCount(4);
  await button(bar(studio), 'Components').click();
  const box = region(studio, 'Components');
  await button(box, 'Add Decoder').click();
  await expect(button(canvas(studio), 'decoder5')).toBeFocused();
  await expect(box).toBeVisible();

  await button(box, 'Add Decoder').press('Enter');
  await expect(button(canvas(studio), 'decoder6')).toBeFocused();
  await expect(decoders(studio)).toHaveCount(6);
});

test('dragging a part from a box places it where it is dropped', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  // A camera the student has moved stays put as the drawing grows.
  await button(studio, 'Zoom out').click();
  await button(bar(studio), 'Components').click();
  const tool = button(region(studio, 'Components'), 'Add Decoder');
  const drop = await openCanvasPoint(studio);
  const start = await tool.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(drop.x, drop.y, { steps: 10 });
  await page.mouse.up();

  const card = await canvas(studio).locator('[data-diagram-node="instance:decoder5"]').boundingBox();
  expect(card.x <= drop.x && drop.x <= card.x + card.width && card.y <= drop.y && drop.y <= card.y + card.height,
    'the new card covers the drop point').toBe(true);
});

test('Esc closes the innermost box first and returns focus to its opener', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const connectors = button(bar(studio), 'Connectors');
  await connectors.press('Enter');
  const catalog = button(region(studio, 'Connectors'), 'Connector catalog');
  await catalog.press('Enter');
  await button(region(studio, 'Connector catalog'), 'Add Pipe').focus();

  await page.keyboard.press('Escape');
  await expect(region(studio, 'Connector catalog')).toBeHidden();
  await expect(catalog).toBeFocused();
  await expect(catalog).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Escape');
  await expect(region(studio, 'Connectors')).toBeHidden();
  await expect(connectors).toBeFocused();
  await expect(connectors).toHaveAttribute('aria-expanded', 'false');
});

test('Deployment, Workloads and Availability show their parts on the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await expect(button(bar(studio, 'Deployment'), 'Add Host')).toBeVisible();
  await chooseView(studio, 'Workloads');
  await expect(button(bar(studio, 'Workload'), 'Add Workload')).toBeVisible();
  await chooseView(studio, 'Availability');
  await expect(button(bar(studio, 'Availability'), 'Add Ping/echo watchdog')).toBeVisible();
});

test('a view without usable parts opens no empty box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await newDesign(studio);
  await chooseView(studio, 'Workloads');
  const workload = button(bar(studio, 'Workload'), 'Add Workload');
  await expect(workload).toBeDisabled();
  await expect(workload).toHaveAccessibleDescription(/\S/);
  await expect(studio.locator('[data-studio-float="parts-box"]:visible')).toHaveCount(0);
});

test('Search finds a nested part', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await button(bar(studio), 'Search').click();
  const box = region(studio, 'Search');
  await box.getByRole('searchbox', { name: 'Search parts', exact: true }).fill('pipe');
  await expect(button(box, 'Add Pipe')).toBeVisible();
  await expect(button(box, 'Add Decoder')).toHaveCount(0);
  await button(box, 'Add Pipe').click();
  await expect(button(canvas(studio), 'pipe1')).toBeVisible();
});

test('double-clicking empty canvas offers the view’s parts at the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const point = await openCanvasPoint(studio);
  await page.mouse.dblclick(point.x, point.y);
  const menu = studio.getByRole('menu', { name: 'Add component here', exact: true });
  await expect(menu.getByRole('menuitem', { name: 'Decoder', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Pipe', exact: true }), 'the view\'s other parts too').toHaveCount(1);
  // At the pointer, moved up as far as a long list needs to fit the window.
  const box = await menu.boundingBox();
  expect(Math.abs(box.x - point.x), 'the menu opens at the pointer').toBeLessThan(12);
  expect(box.y).toBeLessThanOrEqual(point.y + 12);
  await menu.getByRole('menuitem', { name: 'Decoder', exact: true }).press('Enter');
  await expect(button(canvas(studio), 'decoder5')).toBeFocused();
});

test('the bar and its open boxes keep clear of Properties, the design path and the notation key', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(bar(studio), 'Connectors').click();
  await button(region(studio, 'Connectors'), 'Connector catalog').click();
  const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const covers = [bar(studio), region(studio, 'Connectors'), region(studio, 'Connector catalog')];
  const kept = [region(studio, 'Properties'), studio.getByRole('navigation', { name: 'Design path', exact: true }),
    studio.getByText('Diagram notation', { exact: true }).filter({ visible: true })];
  for (const cover of covers) {
    const box = await cover.boundingBox();
    for (const other of kept) expect(overlaps(box, await other.boundingBox()), 'nothing a student needs is covered').toBe(false);
  }
  // A box taller than the room scrolls inside itself.
  const catalog = region(studio, 'Connector catalog');
  expect(await catalog.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
});

test('Text on the bar switches to the design text and back, and the parts step aside meanwhile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  const text = button(bar(studio), 'Text');
  await expect(text).toHaveAttribute('aria-pressed', 'false');
  await text.click();
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByLabel('DSL source', { exact: true })).toBeVisible();
  await expect(button(bar(studio), 'Connectors')).toBeHidden();
  await text.click();
  await expect(text).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas(studio)).toBeVisible();
  await expect(button(bar(studio), 'Connectors')).toBeVisible();
});

for (const viewport of [{ width: 1024, height: 640 }, { width: 900, height: 700 }]) {
  test(`at ${viewport.width}×${viewport.height} the open boxes keep clear of Properties`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const studio = await openStudio(page);
    await button(canvas(studio), 'decoder1').click();
    const properties = region(studio, 'Properties');
    await expect(properties).toBeVisible();
    await button(bar(studio), 'Connectors').click();
    await button(region(studio, 'Connectors'), 'Connector catalog').click();
    await expect(button(region(studio, 'Connector catalog'), 'Add Pipe')).toBeVisible();
    const kept = await properties.boundingBox();
    for (const name of ['Connectors', 'Connector catalog']) {
      const box = await region(studio, name).boundingBox();
      expect(box.x + box.width, `${name} ends left of Properties`).toBeLessThanOrEqual(kept.x);
    }
  });
}

for (const scale of ['1.5em', '2em']) {
  test(`at ${scale} text in a 1024 × 640 window every build bar control can be focused and is uncovered`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 640 });
    const studio = await openStudio(page);
    await page.addStyleTag({ content: `.architecture-studio { font-size: ${scale} !important; }` });
    const controls = await bar(studio).getByRole('button').all();
    expect(controls.length).toBeGreaterThan(3);
    for (const control of controls) {
      await control.focus();
      await expect(control).toBeFocused();
      const name = await control.textContent();
      await expect.poll(() => control.evaluate(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return element.contains(element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2));
      }), `${name.trim()} is uncovered at its centre`).toBe(true);
    }
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 720 } });
  // On a phone each level of the Add sheet is a modal dialog.
  const region = (area, name) => area.getByRole('dialog', { name, exact: true });

  test('Add opens a bottom sheet that drills down to a part, and placing it closes the sheet', async ({ page }) => {
    const studio = await openStudio(page);
    const add = button(studio, 'Add');
    await expect(add).toBeInViewport({ ratio: 1 });
    await expect(add).toHaveAttribute('aria-expanded', 'false');
    await add.click();
    await expect(add).toHaveAttribute('aria-expanded', 'true');
    const sheet = region(studio, 'Add to Architecture');
    await expect(sheet.getByRole('heading', { name: 'Add to Architecture', exact: true })).toBeVisible();
    // The sheet spans the bottom of the screen, and each category is a row a finger tall.
    const box = await sheet.boundingBox();
    expect(Math.round(box.width), 'the sheet spans the width').toBeGreaterThanOrEqual(300);
    expect(Math.round(box.y + box.height), 'the sheet ends at the bottom of the screen').toBeGreaterThanOrEqual(714);
    for (const name of ['Components', 'Connectors']) {
      expect((await button(sheet, name).boundingBox()).height, `${name} is a 44 px row`).toBeGreaterThanOrEqual(44);
    }
    await a11yCheckpoint(page, 'Architecture Studio Add sheet on a phone', audit);

    await button(sheet, 'Connectors').click();
    const connectors = region(studio, 'Connectors');
    await expect(connectors).toBeVisible();
    await expect(sheet).toBeHidden();
    // Back leads up one level, to the row that led down.
    await button(connectors, 'Back to Add to Architecture').click();
    await expect(sheet).toBeVisible();
    await expect(button(sheet, 'Connectors')).toBeFocused();
    await button(sheet, 'Connectors').click();
    await button(connectors, 'Connector catalog').click();
    const catalog = region(studio, 'Connector catalog');
    await expect(catalog).toBeVisible();
    await expect(connectors).toBeHidden();
    await expect(button(catalog, 'Back to Connectors')).toBeVisible();

    await button(catalog, 'Add Pipe').click();
    await expect(button(canvas(studio), 'pipe1')).toBeVisible();
    await expect(catalog).toBeHidden();
    await expect(sheet).toBeHidden();
    await expect(add).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('Esc in the Add sheet leads up one level at a time, then closes it onto Add', async ({ page }) => {
    const studio = await openStudio(page);
    await button(studio, 'Add').click();
    await button(region(studio, 'Add to Architecture'), 'Components').click();
    await expect(region(studio, 'Components')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(region(studio, 'Add to Architecture'), 'Components')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(region(studio, 'Add to Architecture')).toBeHidden();
    await expect(button(studio, 'Add')).toBeFocused();
  });

  test('Search in the Add sheet finds a nested part', async ({ page }) => {
    const studio = await openStudio(page);
    await button(studio, 'Add').click();
    await button(region(studio, 'Add to Architecture'), 'Search').click();
    const search = region(studio, 'Search');
    await search.getByRole('searchbox', { name: 'Search parts', exact: true }).fill('pipe');
    await button(search, 'Add Pipe').click();
    await expect(button(canvas(studio), 'pipe1')).toBeVisible();
    await expect(search).toBeHidden();
  });
});
