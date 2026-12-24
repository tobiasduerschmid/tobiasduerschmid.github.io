// Talking to the crew on Dead Air's board (design section 36): whoever speaks appears large beside the diagram, as a
// hologram, with their words and the student's replies over its foot. The diagram and the instruments stay in view and in
// use, so Mara's limits land on the computers while she names them. And the two keys back to the bridge.
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound', exclude: '.board-studio iframe' });
const kite = page => page.locator('.board-kite');
const talk = page => page.getByRole('region', { name: 'Conversation' });
const face = page => talk(page).locator('.board-crew-face');
const phaseKey = (page, name) => page.getByRole('navigation', { name: 'Parts of this exercise' }).getByRole('button', { name: new RegExp(`^\\d\\. ${name}`) });

async function openTalks(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(phaseKey(page, 'Requirements')).toBeVisible({ timeout: 30000 });
  await phaseKey(page, 'Requirements').click();
  await expect(button(kite(page), 'Talk to Mara')).toBeVisible({ timeout: 30000 });
}
const within = (inner, outer) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;

for (const [size, least] of [[{ width: 1280, height: 720 }, 400], [{ width: 1360, height: 860 }, 420], [{ width: 2000, height: 1290 }, 640]]) {
  test(`at ${size.width} by ${size.height} whoever talks is at least ${least} px large beside the whole diagram, with every word and reply in view`, async ({ page }) => {
    await page.setViewportSize(size);
    await openTalks(page);
    await button(kite(page), 'Talk to Mara').click();
    await button(talk(page), 'Go on').click();
    await button(talk(page), 'And the second?').click();
    // Her three questions are up now: the most the conversation holds.
    await expect(button(talk(page), 'What would you build?')).toBeVisible();
    const portrait = await face(page).boundingBox();
    expect(Math.min(portrait.width, portrait.height)).toBeGreaterThanOrEqual(least);
    const column = await talk(page).boundingBox();
    for (const part of [talk(page).getByText('And nothing more runs on the reserve computer.'), ...await talk(page).getByRole('button').all()]) {
      expect(within(await part.boundingBox(), column), `${await part.innerText()} in view`).toBe(true);
    }
    // The picture's edge fades over its first fifth: no computer, and none of her limits on them, reaches past that.
    const computers = page.frameLocator('.board-studio iframe').locator('[data-diagram-node^="host:"]');
    const limits = page.locator('.board-mara-tags .board-pin-tag');
    await expect(computers).toHaveCount(3);
    await expect(limits).toHaveCount(3);
    const drawn = [...await computers.all(), ...await limits.all()];
    for (const part of drawn) {
      const box = await part.boundingBox();
      expect(box.x + box.width, 'a computer or a limit beside the face').toBeLessThanOrEqual(portrait.x + portrait.width * 0.2);
    }
    await checkpoint(page, `a talk at ${size.width}`);
  });
}

// Tobias's window: 1710 by 1066. No part of the board may lie bare while an instrument is squeezed beside it.
test('at 1710 by 1066 the conversation fills its column, and the instruments share the whole row under the diagram', async ({ page }) => {
  await page.setViewportSize({ width: 1710, height: 1066 });
  await openTalks(page);
  const deck = page.locator('.board-bench');
  const strip = page.locator('.board-strip');
  const pins = page.locator('[data-gauge="mara-limits"]');
  await expect.poll(async () => (await strip.boundingBox()).width / (await deck.boundingBox()).width, { message: 'the strip alone, over the row' }).toBeGreaterThan(0.95);
  await button(kite(page), 'Talk to Mara').click();
  await button(talk(page), 'Go on').click();
  await button(talk(page), 'And the second?').click();
  await expect(pins).toBeVisible();
  const [row, air, limits] = [await deck.boundingBox(), await strip.boundingBox(), await pins.boundingBox()];
  expect(Math.abs(air.y - limits.y), 'strip and limits side by side').toBeLessThan(2);
  expect((air.width + limits.width) / row.width, 'together over the row').toBeGreaterThan(0.95);
  expect(Math.max(air.height, limits.height) / row.height, 'and as tall as the row').toBeGreaterThan(0.85);
  const column = await talk(page).boundingBox();
  const portrait = await face(page).boundingBox();
  const words = await page.locator('.board-crew-words').boundingBox();
  expect(column.y + column.height - (words.y + words.height), 'the words end the column').toBeLessThan(16);
  expect(portrait.y + portrait.height, 'the picture reaches the words').toBeGreaterThan(words.y);
  // They cover the coat, never the face: its chin is above 0.62 of the picture.
  expect(words.y).toBeGreaterThan(portrait.y + portrait.height * 0.62);
});

test('at 1710 by 1066 Design has the scenarios, the strip and Mara’s pins in one row, each as tall as the row', async ({ page }) => {
  await page.setViewportSize({ width: 1710, height: 1066 });
  await openTalks(page);
  await page.locator('.board-phase', { hasText: 'Design' }).click();
  const criterion = page.locator('[data-gauge="criterion"]');
  await expect(criterion).toBeVisible();
  const row = await page.locator('.board-bench').boundingBox();
  const boxes = [await criterion.boundingBox(), await page.locator('.board-strip').boundingBox(), await page.locator('[data-gauge="mara-limits"]').boundingBox()];
  for (const [index, box] of boxes.entries()) {
    expect(Math.abs(box.y - boxes[0].y), 'on one line').toBeLessThan(2);
    expect(box.height / row.height, 'as tall as the row').toBeGreaterThan(0.85);
    if (index) expect(box.x).toBeGreaterThanOrEqual(boxes[index - 1].x + boxes[index - 1].width);
  }
  // Every heading of the table is whole, and nothing on the row scrolls.
  expect(await page.locator('.board-bench').evaluate(deck => deck.scrollHeight <= deck.clientHeight + 1 && deck.scrollWidth <= deck.clientWidth + 1)).toBe(true);
});

test('while Mara talks her limits land on the computers and on the deck in view, the diagram stays in use, and Kite waits until she is done', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openTalks(page);
  await button(kite(page), 'Talk to Mara').click();
  await expect(button(talk(page), 'Go on')).toBeFocused();
  await expect(kite(page)).toBeHidden();
  await button(talk(page), 'Go on').click();
  await expect(talk(page)).toContainText('five watts between them');
  await expect(page.locator('.board-mara-tags')).toContainText('Mara: 5 W together');
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toContainText('at most 5 W');
  // The other views are a press away while she talks.
  await page.getByRole('group', { name: 'Diagram views' }).getByRole('button', { name: 'Availability' }).click();
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-node="connector-instance:watch"]')).toBeVisible();
  await button(talk(page), 'And the second?').click();
  await expect(page.getByRole('list', { name: 'Mara’s technical constraints' })).toContainText('the sensor and the fans only');
  await button(talk(page), 'That’s all for now').click();
  await button(talk(page), 'Go on').click();
  await expect(talk(page)).toHaveCount(0);
  await expect(button(kite(page), 'Talk to the captain')).toBeFocused();
});

test('at 375 px the face comes first, every word and reply can be reached under it, and the deck stays uncovered', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openTalks(page);
  await button(kite(page), 'Talk to Mara').click();
  await expect(face(page)).toBeInViewport({ ratio: 0.9 });
  await button(talk(page), 'Go on').click();
  expect((await face(page).boundingBox()).width).toBeGreaterThanOrEqual(300);
  const pins = await page.getByRole('list', { name: 'Mara’s technical constraints' }).boundingBox();
  expect(pins.y + pins.height).toBeLessThanOrEqual((await talk(page).boundingBox()).y);
  for (const reply of await talk(page).getByRole('button').all()) {
    await reply.scrollIntoViewIfNeeded();
    await expect(reply).toBeInViewport();
  }
  await checkpoint(page, 'a talk at 375 px');
});

for (const [where, scope] of [['the bridge’s monitor', '.board-bridge-view'], ['the top rail', '.mission-bar']]) {
  test(`“Back to bridge” on ${where} leads to the bridge`, async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 860 });
    await openTalks(page);
    await button(page.locator(scope), 'Back to bridge').click();
    await expect(page.locator('#exercise-room')).toBeHidden();
    await expect(button(page, 'Continue')).toBeVisible();
  });
}
