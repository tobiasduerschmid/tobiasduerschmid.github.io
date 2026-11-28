const { test, expect } = require('@playwright/test');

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
  const zoom = page.getByLabel('Diagram zoom', { exact: true });
  await expect(zoom).not.toHaveText('100%');
  const after = await center();
  expect(after.x).toBeCloseTo(anchor.x, 0);
  expect(after.y).toBeCloseTo(anchor.y, 0);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});
