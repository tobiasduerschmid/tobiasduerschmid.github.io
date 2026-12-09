const { test, expect } = require('@playwright/test');
const { openCanvasCorner, paletteTool } = require('./helpers/architecture-studio');

const button = (root, name) => root.getByRole('button', { name, exact: true });
const diagramCanvas = page => page.getByRole('region', { name: 'Diagram canvas', exact: true });
const studio = page => page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });

async function panCanvas(page, canvas, dx, dy) {
  const { x, y, width, height } = await canvas.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.wheel(dx, dy);
}

test('two-axis trackpad movement pans the diagram and a pinch keeps the point under the cursor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/SEBook/tools/architecture-studio');
  const canvas = page.getByRole('region', { name: 'Diagram canvas', exact: true });
  const receiver = canvas.getByRole('button', { name: 'receiver', exact: true });
  await expect(receiver).toBeVisible();
  const center = async () => {
    const { x, y, width, height } = await receiver.boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  const initial = await center();
  await page.mouse.move(initial.x, initial.y);
  await page.mouse.wheel(-60, 45);
  await expect.poll(async () => {
    const target = await center();
    return [Math.round(target.x - initial.x), Math.round(target.y - initial.y)];
  }).toEqual([60, -45]);

  const anchor = await center();
  await page.mouse.move(anchor.x, anchor.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -70);
  await page.keyboard.up('Control');
  const zoom = page.getByRole('status', { name: 'Diagram zoom', exact: true });
  await expect(zoom).not.toHaveText('100%');
  const after = await center();
  expect(after.x).toBeCloseTo(anchor.x, 0);
  expect(after.y).toBeCloseTo(anchor.y, 0);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});

test('components can be placed and wired left of and above the original drawing', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/SEBook/tools/architecture-studio');
  const canvas = diagramCanvas(page);
  const receiver = button(canvas, 'receiver');
  const decoder = button(canvas, 'decoder5');
  await expect(receiver).toBeInViewport({ ratio: .95 });

  await panCanvas(page, canvas, -660, -370);
  // The corner is taken once the Components box is open, so the drop lands beside it.
  const tool = await paletteTool(studio(page), 'Decoder');
  const corner = await openCanvasCorner(studio(page));
  await tool.dragTo(canvas, { targetPosition: { x: corner.x + 120, y: corner.y + 100 } });
  await button(page, 'Fit diagram').click();

  async function expectDecoderAboveAndLeft() {
    await expect(decoder).toBeInViewport({ ratio: .95 });
    await expect(receiver).toBeInViewport({ ratio: .95 });
    const [placed, original] = await Promise.all([decoder.boundingBox(), receiver.boundingBox()]);
    expect(placed.x + placed.width).toBeLessThan(original.x);
    expect(placed.y + placed.height).toBeLessThan(original.y);
  }

  await expectDecoderAboveAndLeft();
  await button(canvas, 'dispatch Out · Frame, output on receiver').click();
  await button(canvas, 'decode In · Frame, input on decoder5').click();
  const wire = button(canvas, 'Dispatch: receiver.dispatch to decoder5.decode');
  await wire.click();
  await expect(wire).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await button(page, 'Fit diagram').click();
  await expectDecoderAboveAndLeft();
  await expect(wire).toBeInViewport({ ratio: .95 });
});

test('Fit includes elements separated by many viewport heights', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/SEBook/tools/architecture-studio');
  const canvas = diagramCanvas(page);
  const receiver = button(canvas, 'receiver');
  await expect(receiver).toBeInViewport({ ratio: .95 });

  await panCanvas(page, canvas, 0, 7000);
  // The corner is taken once the Components box is open, so the drop lands beside it.
  const tool = await paletteTool(studio(page), 'Decoder');
  const corner = await openCanvasCorner(studio(page));
  await tool.dragTo(canvas, { targetPosition: { x: corner.x + 140, y: corner.y + 180 } });
  await button(page, 'Fit diagram').click();
  // The design path sits above the canvas, so the canvas's lower edge can start below the fold.
  await canvas.scrollIntoViewIfNeeded();

  await expect(receiver).toBeInViewport({ ratio: .95 });
  await expect(button(canvas, 'decoder5')).toBeInViewport({ ratio: .95 });

  const zoom = page.getByRole('status', { name: 'Diagram zoom', exact: true });
  const overview = await zoom.textContent();
  await button(page, 'Zoom in').click();
  await expect(zoom).not.toHaveText(overview);
  await button(page, 'Zoom out').click();
  await expect(zoom).toHaveText(overview);
});
