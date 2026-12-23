// Bringing a selected element into view moves the canvas so that no diagram control is left partly under a floating
// panel with less than 24 px of it to press (WCAG 2.5.8).
const fs = require('node:fs');
const path = require('node:path');
const { expect, test } = require('@playwright/test');
const { chooseView, openMenu, openStudio } = require('./helpers/architecture-studio');

const design = fs.readFileSync(path.join(__dirname, 'fixtures', 'architecture-studio-three-hosts.arch'));

/**
 * The diagram controls that a floating panel covers so far that the part left to press is under 24 px across, by a
 * description of each: the way an accessibility checker measures a partly obscured target. A control wholly under a
 * panel is out of reach and not counted. The panels are the workspace's floating panels; one anchored to the drawing
 * (the selection toolbar) moves with it and is left out. Geometry is not in the accessibility tree, so it is read from
 * the page.
 */
function cramped(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-studio-viewport]');
    const panels = [...document.querySelectorAll('[data-studio-float]')]
      .filter(panel => !panel.hasAttribute('data-studio-float-anchored') && panel.getClientRects().length > 0)
      .map(panel => ({ name: panel.dataset.studioFloat, box: panel.getBoundingClientRect() }));
    const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    /** The largest rectangle inside `box` that no box of `covers` overlaps, as [width, height]. */
    function largestUncovered(box, covers) {
      const xs = [...new Set([box.left, box.right, ...covers.flatMap(c => [c.left, c.right])])].filter(x => x >= box.left && x <= box.right).sort((a, b) => a - b);
      const ys = [...new Set([box.top, box.bottom, ...covers.flatMap(c => [c.top, c.bottom])])].filter(y => y >= box.top && y <= box.bottom).sort((a, b) => a - b);
      let best = [0, 0];
      for (let a = 0; a < xs.length; a += 1) for (let b = a + 1; b < xs.length; b += 1) {
        for (let c = 0; c < ys.length; c += 1) for (let d = c + 1; d < ys.length; d += 1) {
          const rect = { left: xs[a], right: xs[b], top: ys[c], bottom: ys[d] };
          if (covers.some(cover => intersects(rect, cover))) continue;
          if ((xs[b] - xs[a]) * (ys[d] - ys[c]) > best[0] * best[1]) best = [xs[b] - xs[a], ys[d] - ys[c]];
        }
      }
      return best;
    }
    return [...canvas.querySelectorAll('button')].flatMap(control => {
      const box = control.getBoundingClientRect();
      if (!box.width || !box.height) return [];
      const covering = panels.filter(panel => intersects(box, panel.box));
      if (!covering.length) return [];
      const [width, height] = largestUncovered(box, covering.map(panel => panel.box));
      if (width === 0 || (width >= 24 && height >= 24) || (width >= box.width && height >= box.height)) return [];
      const name = control.dataset.diagramOpen ?? control.getAttribute('aria-label') ?? control.textContent.trim();
      return [`${name} under ${covering.map(panel => panel.name).join(', ')}`];
    });
  });
}

/**
 * Wait until the drawing and the floating panels hold still: a selection pans the canvas, opens Properties, and pans
 * again once the panels are measured with it.
 */
async function settled(page) {
  const layout = () => page.evaluate(() => JSON.stringify([
    ...[...document.querySelectorAll('[data-studio-viewport] button')].slice(0, 40).map(control => control.getBoundingClientRect()),
    ...[...document.querySelectorAll('[data-studio-float]')].map(panel => panel.getBoundingClientRect()),
  ]));
  let previous;
  await expect.poll(async () => {
    const now = await layout();
    const still = now === previous;
    previous = now;
    return still;
  }, { message: 'the canvas and the panels come to rest', intervals: [150, 150, 250] }).toBe(true);
}

test('selecting an element in a frame-sized window leaves no control cramped under the floating panels', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles({ name: 'three-hosts.arch', mimeType: 'text/plain', buffer: design });
  await expect(studio.getByRole('heading', { name: 'Three hosts and a spare', exact: true })).toBeVisible();
  await chooseView(studio, 'Deployment');
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });

  for (const name of ['RailA', 'primary', 'Reserve', 'sensor', 'RailB', 'spare']) {
    await settled(page);
    const before = new Set(await cramped(page));
    await canvas.getByRole('button', { name, exact: true }).click();
    await expect(studio.getByRole('region', { name: 'Properties', exact: true })).toBeVisible();
    await settled(page);
    const newlyCramped = (await cramped(page)).filter(entry => !before.has(entry));
    expect(newlyCramped, `after selecting ${name}`).toEqual([]);
  }
});
