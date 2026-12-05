const { test, expect } = require('@playwright/test');
const { openStudio, openMenu, closeMenu } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });

async function enabledStudio(page) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Enable AI assistant for this project').check();
  await closeMenu(studio);
  return studio;
}

test('chat resizes from its top left by mouse or keyboard and remembers its dimensions after minimizing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await enabledStudio(page);
  const launcher = button(studio, 'Open assistant chat');
  await launcher.click();
  const chat = studio.getByRole('region', { name: 'Architecture assistant', exact: true });
  const handle = button(chat, 'Resize chat');
  const original = await chat.boundingBox();
  const corner = await handle.boundingBox();
  const x = corner.x + corner.width / 2;
  const y = corner.y + corner.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 80, y - 64, { steps: 8 });
  await page.mouse.up();
  const dragged = await chat.boundingBox();
  expect(dragged.width - original.width).toBeGreaterThan(40);
  expect(dragged.height - original.height).toBeGreaterThan(32);
  expect(Math.abs(original.x + original.width - dragged.x - dragged.width)).toBeLessThan(2);
  expect(Math.abs(original.y + original.height - dragged.y - dragged.height)).toBeLessThan(2);

  await handle.press('Enter');
  const sizing = chat.getByRole('group', { name: 'Chat size', exact: true });
  const width = sizing.getByRole('slider', { name: 'Chat width', exact: true });
  const height = sizing.getByRole('slider', { name: 'Chat height', exact: true });
  await width.press('ArrowLeft');
  await height.press('ArrowLeft');
  await a11yCheckpoint(page, 'Chat sizing controls', { feature: 'architecture-studio', include: '[data-assistant-chat]' });
  await button(sizing, 'Done resizing').press('Enter');
  const adjusted = await chat.boundingBox();
  expect(adjusted.width).toBeLessThan(dragged.width);
  expect(adjusted.height).toBeLessThan(dragged.height);
  await button(chat, 'Minimize chat').click();
  await launcher.click();
  const restored = await chat.boundingBox();
  expect(restored.width).toBeCloseTo(adjusted.width, 0);
  expect(restored.height).toBeCloseTo(adjusted.height, 0);

  await page.setViewportSize({ width: 390, height: 720 });
  await expect(chat).toBeInViewport({ ratio: 1 });
  expect((await chat.boundingBox()).width).toBeLessThanOrEqual(390);
  await expect(button(chat, 'Send message')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await handle.click();
  await button(sizing, 'Reset size').click();
  const reset = await chat.boundingBox();
  expect(reset.width).toBeCloseTo(original.width, 0);
  expect(reset.height).toBeCloseTo(original.height, 0);
  await height.press('Escape');
  await expect(sizing).toBeHidden();
  await expect(handle).toBeFocused();
  await handle.press('Space');
  await expect(sizing).toBeVisible();
});

test('the launcher and open chat clear the phone toolbar without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await enabledStudio(page);
  const toolbar = studio.getByRole('group', { name: 'Canvas', exact: true });
  const launcher = button(studio, 'Open assistant chat');
  const chat = studio.getByRole('region', { name: 'Architecture assistant', exact: true });
  async function expectAboveToolbar(surface) {
    await expect(surface).toBeInViewport({ ratio: 1 });
    const box = await surface.boundingBox();
    const controls = await toolbar.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(controls.y + 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await expectAboveToolbar(launcher);
  await launcher.click();
  await expectAboveToolbar(chat);
  await expect(button(studio, 'Fit diagram')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
