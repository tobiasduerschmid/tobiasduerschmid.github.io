const { expect, test } = require('@playwright/test');
const { chooseView, openStudio } = require('./helpers/architecture-studio');

const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const card = (studio, id) => canvas(studio).locator(`[data-diagram-node="${id}"]`);
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });

/** Press a Move button in the selected element's Properties card (its Layout section). */
async function move(studio, direction) {
  const layout = properties(studio).getByText('Layout', { exact: true });
  const button = properties(studio).getByRole('button', { name: direction, exact: true });
  if (!await button.isVisible()) await layout.click();
  await button.click();
}

const top = async locator => Math.round((await locator.boundingBox()).y);
const left = async locator => Math.round((await locator.boundingBox()).x);

test('a component type moved away and back lines up with its neighbour again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  const receiver = card(studio, 'type:Receiver');
  const decoder = card(studio, 'type:Decoder');
  await expect(decoder).toBeVisible();
  expect(await top(decoder), 'placed side by side, their tops line up').toBe(await top(receiver));
  const start = await top(decoder);

  await canvas(studio).getByRole('button', { name: 'Decoder', exact: true }).click();
  await move(studio, 'Move down');
  await expect.poll(() => top(decoder)).toBeGreaterThan(start);
  await move(studio, 'Move up');
  await expect.poll(() => top(decoder), 'back where it was').toBe(start);
  expect(await top(decoder), 'and in line with Receiver again').toBe(await top(receiver));
});

test('a component moved right and back returns to its column', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const decoder1 = card(studio, 'instance:decoder1');
  const decoder2 = card(studio, 'instance:decoder2');
  expect(await left(decoder1)).toBe(await left(decoder2));
  await canvas(studio).getByRole('button', { name: 'decoder1', exact: true }).click();
  await move(studio, 'Move right');
  await expect.poll(() => left(decoder1)).toBeGreaterThan(await left(decoder2));
  await move(studio, 'Move left');
  await expect.poll(() => left(decoder1), 'back in the column of decoder2').toBe(await left(decoder2));
});

test('the dots mark the snap grid, so a placed card sits on grid lines through the dots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const box = await card(studio, 'instance:receiver').boundingBox();
  const dots = await canvas(studio).evaluate(element => {
    const style = getComputedStyle(element);
    const frame = element.getBoundingClientRect();
    const first = value => Number.parseFloat(value.split(',')[0]);
    const size = first(style.backgroundSize);
    // The dot sits at the centre of its tile.
    return { x: frame.left + element.clientLeft + first(style.backgroundPositionX) + size / 2,
      y: frame.top + element.clientTop + first(style.backgroundPositionY) + size / 2, size };
  });
  // A dot every second snap line: the card's corner is a whole number of half-spacings from a dot.
  const lines = value => value / (dots.size / 2);
  expect(Math.abs(lines(box.x - dots.x) - Math.round(lines(box.x - dots.x))), 'left edge on a grid line').toBeLessThan(0.1);
  expect(Math.abs(lines(box.y - dots.y) - Math.round(lines(box.y - dots.y))), 'top edge on a grid line').toBeLessThan(0.1);
});
