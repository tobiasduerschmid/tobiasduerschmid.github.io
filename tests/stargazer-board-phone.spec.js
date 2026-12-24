// Dead Air's board on small windows: a phone held upright or sideways and an upright tablet. The page may be longer than
// the window there, but nothing leaves it at the side, the diagram stays large enough to read, and a conversation shows
// its face and its words together.
const { test, expect } = require('@playwright/test');
const { button, kite, crew } = require('./stargazer-board-walk');

const BOARD = '/games/stargazer/?mission=dead-air&view=deployment&phase=';
const UPRIGHT = [[320, 640], [390, 844]];
const SIDEWAYS = [[568, 320], [734, 343], [932, 430]];
const TABLET = [[810, 1080]];
const at = size => size.join(' by ');

async function open(page, [width, height], phase) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(BOARD + phase);
  await expect(button(kite(page), phase === 'design' ? 'Run my scenarios' : 'Talk to the captain')).toBeVisible({ timeout: 30000 });
}
/** The controls that stand past a side of the window, or cut off by a box at a side. */
const cutAtSide = page => page.locator('#exercise-room').evaluate(room => [...room.querySelectorAll('button, select, input, summary')]
  .filter(control => control.checkVisibility({ visibilityProperty: true }))
  .flatMap(control => {
    const box = control.getBoundingClientRect();
    let left = 0, right = innerWidth;
    for (let around = control.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowX === 'visible') continue;
      const frame = around.getBoundingClientRect();
      left = Math.max(left, frame.left);
      right = Math.min(right, frame.right);
    }
    return box.width > 1 && (box.left < left - 1 || box.right > right + 1) ? [`${control.innerText || control.ariaLabel}: ${Math.round(box.left)} to ${Math.round(box.right)}`] : [];
  }));

for (const size of [...UPRIGHT, ...SIDEWAYS, ...TABLET]) {
  for (const phase of ['criteria', 'design']) {
    test(`at ${at(size)} every control of ${phase} stands inside the window’s sides`, async ({ page }) => {
      await open(page, size, phase);
      expect(await cutAtSide(page)).toEqual([]);
      for (const name of [/^1\. Understand/, /^2\. Requirements/, /^3\. Design/]) await expect(page.locator('.board-phases').getByRole('button', { name })).toBeVisible();
    });
  }
}

for (const size of [...UPRIGHT, ...SIDEWAYS]) {
  test(`at ${at(size)} the page stays responsive with the ship drawn behind the diagram`, async ({ page }) => {
    await page.setViewportSize({ width: size[0], height: size[1] });
    await page.goto(BOARD + 'criteria');
    await expect(button(kite(page), 'Talk to the captain')).toBeVisible({ timeout: 30000 });
    await expect(page.frameLocator('.board-studio iframe').locator('.board-blueprint')).toBeAttached();
    // The Studio fits the diagram a moment later; a page that is busy with itself never gets to this press.
    await expect.poll(() => page.locator('.board-studio').evaluate(box => box.isConnected), { timeout: 5000 }).toBe(true);
    await button(kite(page), 'Talk to the captain').click({ timeout: 5000 });
    await expect(crew(page).getByRole('status')).toContainText(/\S/, { timeout: 5000 });
  });
}

for (const size of SIDEWAYS) {
  test(`on a phone held sideways, ${at(size)}, the diagram has more than half the window’s height`, async ({ page }) => {
    await open(page, size, 'design');
    const stage = await page.locator('.board-studio').boundingBox();
    expect(stage.height).toBeGreaterThan(size[1] / 2);
  });

  test(`on a phone held sideways, ${at(size)}, a face and what it says are seen together`, async ({ page }) => {
    await open(page, size, 'criteria');
    await button(kite(page), 'Talk to the captain').click();
    const reply = button(crew(page), 'Go on');
    await expect(reply).toBeVisible();
    expect(await cutAtSide(page)).toEqual([]);
    await reply.scrollIntoViewIfNeeded();
    await expect(crew(page).getByRole('status')).toBeInViewport({ ratio: .99 });
    await expect(reply).toBeInViewport({ ratio: .99 });
    await expect(crew(page).locator('.board-crew-face')).toBeInViewport({ ratio: .8 });
  });
}

for (const size of [...UPRIGHT, SIDEWAYS[1]]) {
  test(`at ${at(size)} every key is at least 24 px high, and the frame’s light does not cross the page as it scrolls`, async ({ page }) => {
    await open(page, size, 'design');
    const low = await page.locator('.board button').evaluateAll(keys => keys.filter(key => key.checkVisibility({ visibilityProperty: true }) && key.getBoundingClientRect().width > 1)
      .map(key => [key.innerText, key.getBoundingClientRect().height]).filter(([, height]) => height < 24));
    expect(low).toEqual([]);
    const light = await page.locator('#exercise-room').evaluate(room => {
      const strip = getComputedStyle(room, '::after');
      return { drawn: strip.content !== 'none' && strip.display !== 'none', short: parseFloat(strip.height) < room.scrollHeight - 1 };
    });
    expect(light.drawn && light.short).toBe(false);
  });
}

for (const size of [...UPRIGHT, ...SIDEWAYS, ...TABLET]) {
  test(`at ${at(size)} the choice of a voice stands clear of the speaker’s name`, async ({ page }) => {
    await open(page, size, 'criteria');
    await button(kite(page), 'Talk to the captain').click();
    const words = await crew(page).getByText('Captain Minho Ko', { exact: true }).evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      return { left, right, top, bottom };
    });
    const voice = await page.locator('.board-your-voice').boundingBox();
    expect(words.right <= voice.x || words.left >= voice.x + voice.width || words.bottom <= voice.y || words.top >= voice.y + voice.height - 1).toBe(true);
  });
}
