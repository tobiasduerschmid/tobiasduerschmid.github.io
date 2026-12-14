// The guided tour's panel floats over the Studio and never shrinks it (css/architecture-studio-tour.css, rowInsets in
// editor-panels.mjs); its rings surround only what can be seen (tour-highlight.mjs); Start tour enters the Studio's
// Full screen mode (editor-tour-full-screen.mjs). Checked in a short window (1000 × 565) and a large one (1440 × 900),
// in the page and in Full screen. These tests play the first tour, so they follow its steps `next` (whose cue rings
// FR-2, "No scenario yet") and `deployment` (whose turn has the learner select mailer).
const { expect, test } = require('@playwright/test');
const { openTour } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const requirements = studio => studio.getByRole('region', { name: 'Requirements', exact: true });
const yourTurn = tour => tour.getByRole('group', { name: 'Your turn', exact: true });
const fullScreenToggle = studio => studio.locator('[data-studio-full-screen]');
const inFullScreen = page => page.locator('.architecture-studio.studio-full-screen');
const sizes = [{ width: 1000, height: 565 }, { width: 1440, height: 900 }];

const box = locator => locator.evaluate(element => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
});
const rounded = ({ left, top, right, bottom }) => [left, top, right, bottom].map(Math.round);
const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Let the tour's time pass, a second of the page's clock at a time, until `until()` holds. */
async function playUntil(page, until) {
  await expect.poll(async () => {
    await page.clock.runFor(1000);
    return until();
  }, { intervals: [20], timeout: 120_000 }).toBe(true);
}

/** The tour opened at `step`, played; in the page (`full` false: the learner leaves the Full screen Play entered). */
async function playStep(page, step, full) {
  await page.clock.install();
  const { studio, tour } = await openTour(page, { step });
  await button(tour, 'Play').click();
  await expect(inFullScreen(page), 'the first Play enters Full screen').toHaveCount(1);
  await expect(button(tour, 'Pause'), 'focus stays on the tour\'s main button').toBeFocused();
  if (!full) {
    await fullScreenToggle(studio).click();
    await expect(inFullScreen(page)).toHaveCount(0);
  }
  return { studio, tour };
}

for (const size of sizes) {
  for (const full of [false, true]) {
    const where = `${size.width} × ${size.height}, ${full ? 'Full screen' : 'in the page'}`;

    test(`${where}: the tour panel with a turn open leaves the Requirements sheet as it is without the panel, and rings only what shows`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize(size);
      const { studio, tour } = await playStep(page, 'next', full);
      const ring = studio.locator('.studio-tour-ring');
      const label = studio.locator('.studio-tour-label');
      await playUntil(page, async () => (await label.isVisible()) && (await label.textContent()) === 'No scenario yet');
      const fr2 = requirements(studio).getByRole('button', { name: /^FR-2\b/ });
      const sheet = await box(requirements(studio));
      const entry = await box(fr2);
      const seen = { left: Math.max(entry.left, sheet.left), top: Math.max(entry.top, sheet.top),
        right: Math.min(entry.right, sheet.right), bottom: Math.min(entry.bottom, sheet.bottom) };
      expect(seen.bottom - seen.top, 'FR-2 is scrolled into view').toBeGreaterThan(10);
      const ringed = await box(ring);
      // The ring surrounds the visible part of FR-2 by its gap (4 px), which its border fills, and reaches no further.
      for (const [side, outside] of [['left', -1], ['top', -1], ['right', 1], ['bottom', 1]]) {
        const by = (ringed[side] - seen[side]) * outside;
        expect(by, `the ring's ${side} edge`).toBeGreaterThanOrEqual(0);
        expect(by, `the ring's ${side} edge`).toBeLessThanOrEqual(8);
      }

      await playUntil(page, () => yourTurn(tour).isVisible());
      await playUntil(page, async () => (await tour.locator('[data-studio-tour-subtitle]').textContent()) === '');
      const withTurn = rounded(await box(requirements(studio)));
      // Hide tour panel leaves a chip in the bottom row's stead: the sheet as the Studio has it without the panel.
      await button(tour, 'Hide tour panel').click();
      await expect(yourTurn(tour)).toBeHidden();
      expect(withTurn, 'the sheet has the same box with the turn open as without the panel').toEqual(rounded(await box(requirements(studio))));
      const sheet2 = await box(requirements(studio));
      const workspace = await box(studio);
      expect(workspace.bottom - sheet2.bottom, 'the sheet reaches down to the bottom row, as on the Studio page').toBeLessThan(80);
    });

    test(`${where}: Properties reaches down to the bottom row beside the tour panel, and never under it`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize(size);
      const { studio, tour } = await playStep(page, 'deployment', full);
      await playUntil(page, () => yourTurn(tour).isVisible());
      // Selected with the keyboard: in the short window the tour panel covers most of the canvas, and whether mailer
      // shows beside it or under it depends on where the canvas sits; what is checked here is where Properties goes.
      await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'mailer').press('Enter');
      const properties = studio.locator('.studio-diagram-properties');
      await expect(properties).toBeVisible();
      const card = await box(properties);
      // Properties' room ends one gap above the bottom row (--studio-inset-bottom), which the tour panel adds nothing to.
      const line = await page.locator('[data-studio-workspace]').evaluate(workspace => workspace.getBoundingClientRect().bottom
        - parseFloat(getComputedStyle(workspace).getPropertyValue('--studio-inset-bottom')));
      // The bottom row's highest panel other than the tour's (the status line, the design path, the canvas panel).
      const rowTop = await page.locator('.studio-float-row-bottom').evaluate(row => Math.min(...[...row.querySelectorAll('[data-studio-float]')]
        .filter(panel => !panel.matches('[data-studio-tour-panel]') && panel.getBoundingClientRect().height > 1)
        .map(panel => panel.getBoundingClientRect().top)));
      const panel = await box(tour);
      expect(Math.abs(line - rowTop), 'the bottom line is the top of the bottom row, without the tour panel').toBeLessThanOrEqual(1);
      expect(panel.bottom, 'the tour panel sits above that line, over the workspace').toBeLessThan(line);
      expect(card.bottom, 'Properties stays above the bottom line').toBeLessThanOrEqual(line);
      expect(intersects(card, panel), 'Properties and the tour panel do not overlap').toBe(false);
    });
  }
}

test('a ring is not drawn when its target is scrolled out of sight', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1000, height: 565 });
  const { studio } = await playStep(page, 'next', false);
  const label = studio.locator('.studio-tour-label');
  await playUntil(page, async () => (await label.isVisible()) && (await label.textContent()) === 'No scenario yet');
  await expect(studio.locator('.studio-tour-ring')).toBeVisible();
  // The learner scrolls the sheet down until FR-2 is out of sight above its top edge.
  const sheet = requirements(studio);
  await sheet.evaluate(element => {
    const scroller = [element, ...element.querySelectorAll('*')].find(node => node.scrollHeight > node.clientHeight + 1
      && /auto|scroll/.test(getComputedStyle(node).overflowY));
    scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.clock.runFor(100);
  const fr2 = sheet.getByRole('button', { name: /^FR-2\b/ });
  const entry = await box(fr2);
  const shown = await box(sheet);
  if (entry.bottom <= shown.top) await expect(studio.locator('.studio-tour-ring'), 'no ring around what cannot be seen').toBeHidden();
  else expect(entry.bottom, 'the sheet scrolls far enough to hide FR-2').toBeLessThanOrEqual(shown.top);
});

test('Start tour enters Full screen; leaving it with the Studio\'s button sticks; Exit tour leaves only what the tour entered', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  await button(tour, 'Start tour').click();
  await expect(inFullScreen(page)).toHaveCount(1);
  await expect(fullScreenToggle(studio)).toHaveAccessibleName('Exit full screen');
  await fullScreenToggle(studio).click();
  await expect(inFullScreen(page)).toHaveCount(0);
  await button(tour, 'Pause').click();
  await button(tour, 'Play').click();
  await expect(inFullScreen(page), 'not forced back on by a later Play').toHaveCount(0);
  await expect(fullScreenToggle(studio)).toHaveAccessibleName('Full screen');
});
