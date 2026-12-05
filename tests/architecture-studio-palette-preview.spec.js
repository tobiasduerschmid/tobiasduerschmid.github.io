const { expect, test } = require('@playwright/test');
const { openCanvasCorner, paletteTool } = require('./helpers/architecture-studio');

async function startPaletteDrag(page) {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const decoder = canvas.getByRole('button', { name: 'decoder5', exact: true });
  const outline = canvas.locator('.studio-diagram-placement-preview');
  await expect(canvas.getByRole('button', { name: 'receiver', exact: true })).toBeVisible();
  const tool = await paletteTool(studio, 'Decoder');
  await expect(tool).toBeVisible();
  await studio.getByRole('button', { name: 'Zoom out', exact: true }).click();
  const start = await tool.boundingBox();
  // The canvas runs under the panels; the drag moves over its open part below them.
  const canvasBox = await canvas.boundingBox();
  const corner = await openCanvasCorner(studio);
  const frame = { x: canvasBox.x + corner.x, y: canvasBox.y + corner.y };
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(frame.x + 420, frame.y + 180, { steps: 10 });
  return { studio, canvas, decoder, outline, tool, frame };
}

async function outlinePosition(outline) {
  return outline.evaluate(path => {
    const { x, y } = path.getBBox();
    return { x, y };
  });
}

test('a palette outline follows the pointer at zoom and its final position becomes the component position', async ({ page }) => {
  const { studio, decoder, outline, frame } = await startPaletteDrag(page);
  const undo = studio.getByRole('button', { name: 'Undo', exact: true });
  await expect(outline).toBeVisible();
  await expect(decoder).toHaveCount(0);
  await expect(undo).toBeDisabled();
  const initial = await outlinePosition(outline);

  await page.mouse.move(frame.x + 640, frame.y + 300, { steps: 8 });
  await expect.poll(() => outlinePosition(outline)).not.toEqual(initial);
  const droppedAt = await outlinePosition(outline);
  await page.mouse.up();

  await expect(outline).toBeHidden();
  await expect(decoder).toBeVisible();
  const position = await decoder.evaluate(name => {
    const component = name.closest('[data-diagram-node]');
    return { x: component.offsetLeft, y: component.offsetTop };
  });
  expect(position).toEqual(droppedAt);
  await expect(undo).toBeEnabled();
});

test('releasing a palette drag outside the canvas clears the outline without adding a component', async ({ page }) => {
  const { studio, decoder, outline, tool } = await startPaletteDrag(page);
  await expect(outline).toBeVisible();
  const outside = await tool.boundingBox();
  await page.mouse.move(outside.x + outside.width / 2, outside.y + outside.height / 2, { steps: 8 });
  await expect(outline).toBeHidden();
  await page.mouse.up();
  await expect(decoder).toHaveCount(0);
  await expect(studio.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});

test('Escape cancels a palette drag even when the pointer is released over the canvas', async ({ page }) => {
  const { studio, decoder, outline } = await startPaletteDrag(page);
  await expect(outline).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(outline).toBeHidden();
  await page.mouse.up();
  await expect(decoder).toHaveCount(0);
  await expect(studio.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});
