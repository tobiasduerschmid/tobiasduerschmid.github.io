// The ship look of Dead Air's board (design section 34; js/voidbound/board-ship-look.mjs): the airflow gauge follows a
// run, the blueprint lies behind the Deployment view and moves with it, the bridge's view takes only free room and can be
// paused, and `?look=plain` gives the board without any of it.
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound', exclude: '.board-studio iframe' });
const kite = page => page.locator('.board-kite');
const studio = page => page.frameLocator('.board-studio iframe');
const gauge = page => page.locator('.airflow-gauge');
const needle = page => gauge(page).locator('.airflow-needle').evaluate(item => parseFloat(item.style.getPropertyValue('--needle')));
const bridge = page => page.locator('.board-bridge-view');
const blueprint = page => studio(page).locator('.board-blueprint');

async function openBoard(page, { query = '', motion = 'reduce' } = {}) {
  await page.emulateMedia({ reducedMotion: motion });
  await page.goto('/games/stargazer/' + query);
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await expect(studio(page).locator('[data-diagram-select-node="instance:sensor"]').first()).toBeVisible({ timeout: 30000 });
}
async function toDesign(page) {
  await page.getByRole('navigation', { name: 'Parts of this exercise' }).getByRole('button', { name: /^3\. Design/ }).click();
  await expect(button(kite(page), 'Run my scenarios')).toBeVisible({ timeout: 30000 });
  await expect(blueprint(page)).toBeAttached();
}

test('the gauge reads full at rest and follows a run in words and needle: falling while the fans coast, none once the air has stopped', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1360, height: 860 });
  // With motion, so that the replay takes its time.
  await openBoard(page, { motion: 'no-preference' });
  await expect(gauge(page)).toContainText('Airflow Full');
  const full = await needle(page);
  for (let count = 0; count < 6; count++) await button(kite(page), 'Next').click();
  await button(kite(page), 'Run normal operation').click();
  await expect(kite(page)).toContainText('A command reached the fans', { timeout: 30000 });
  for (const act of ['Next', 'Next', 'Next', 'Next']) await button(kite(page), act).click();
  await button(kite(page), 'Run yesterday’s drill').click();
  await expect(kite(page)).toContainText('The primary stopped at tick', { timeout: 30000 });
  for (const act of ['Next', 'Next']) await button(kite(page), act).click();
  await button(kite(page), 'Run the jump: rail A fails').click();
  await expect(gauge(page)).toContainText('Airflow Falling', { timeout: 15000 });
  expect(await needle(page)).toBeLessThan(full);
  await expect(gauge(page)).toContainText('Airflow None', { timeout: 15000 });
  expect(await needle(page)).toBe(-full);
  // At rest again the gauge shows the ship as it is.
  await expect(gauge(page)).toContainText('Airflow Full', { timeout: 15000 });
});

test('at 1360 by 860 a label of the blueprint that would be cut off is left out, and whichever is there is whole', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page);
  await toDesign(page);
  await expect(blueprint(page)).toContainText('Core · reserve battery');
  await expect.poll(() => blueprint(page).evaluate(layer => {
    const view = layer.parentElement.getBoundingClientRect();
    return [...layer.querySelectorAll('.blueprint-label')].filter(label => {
      const box = label.getBoundingClientRect();
      return box.left < view.left || box.right > view.right || box.bottom > view.bottom;
    }).map(label => label.textContent);
  })).toEqual([]);
});

test('the blueprint lies behind every card, only in the Deployment view, and stays on its computers while the diagram is panned and zoomed', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1710, height: 1066 });
  await openBoard(page);
  await expect(blueprint(page)).toHaveCount(0);
  await toDesign(page);
  for (const words of ['Port', 'Starboard', 'Core · reserve battery']) await expect(blueprint(page)).toContainText(words);
  // Whatever lies at the middle of a card is the card, not the drawing.
  const covered = await studio(page).locator('.studio-diagram-node').evaluateAll(nodes => nodes.filter(node => node.getClientRects().length).filter(node => {
    const box = node.getBoundingClientRect();
    const layers = node.ownerDocument.elementsFromPoint(box.left + box.width / 2, box.top + 6);
    return layers.some(item => item.closest('.board-blueprint'));
  }).length);
  expect(covered).toBe(0);
  // The rail A bus keeps its distance from the rail A computer, measured in the frame after the wheel or a drag.
  const distance = () => studio(page).locator('.board-blueprint').evaluate(layer => new Promise(resolve => layer.ownerDocument.defaultView.requestAnimationFrame(() => {
    const bus = layer.querySelector('[data-signal="rail-a"] .blueprint-contact').getBoundingClientRect();
    const host = layer.ownerDocument.querySelector('[data-diagram-node="host:RailA"]').getBoundingClientRect();
    resolve({ across: (host.left - bus.left) / host.width, down: (bus.top - host.top) / host.width, width: host.width, left: host.left });
  })));
  const rest = await distance();
  // Zoomed in (the fitted diagram has no room to pan), then a drag from an empty spot of the canvas.
  const stage = await page.locator('.board-studio iframe').boundingBox();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.keyboard.down('Control');
  for (let notch = 0; notch < 3; notch++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  const near = await distance();
  expect(near.width).toBeGreaterThan(rest.width);
  const empty = await studio(page).locator('[data-studio-viewport]').first().evaluate(viewport => {
    const box = viewport.getBoundingClientRect();
    for (let y = box.bottom - 30; y > box.top + 20; y -= 16) for (let x = box.left + 20; x < box.right - 20; x += 16) {
      const hit = document.elementFromPoint(x, y);
      if (viewport.contains(hit) && !hit.closest('[data-diagram-node], [data-diagram-edge], button')) return { x, y };
    }
    return null;
  });
  await page.mouse.move(stage.x + empty.x, stage.y + empty.y);
  await page.mouse.down();
  await page.mouse.move(stage.x + empty.x + 60, stage.y + empty.y - 30, { steps: 6 });
  const during = await distance();
  await page.mouse.up();
  expect(Math.abs(during.left - near.left)).toBeGreaterThan(20);
  for (const now of [near, during]) {
    expect(Math.abs(now.across - rest.across) * now.width).toBeLessThanOrEqual(2);
    expect(Math.abs(now.down - rest.down) * now.width).toBeLessThanOrEqual(2);
  }
  // In another view the dotted ground is back.
  await page.getByRole('group', { name: 'Diagram views' }).getByRole('button', { name: 'Architecture' }).click();
  await expect(blueprint(page)).toBeHidden();
});

test('a rail that loses power in a replay goes dark in the blueprint, says so, and has power again at rest', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { motion: 'no-preference' });
  await toDesign(page);
  await button(kite(page), 'Run my scenarios').click();
  await button(kite(page), 'Skip').click();
  const port = blueprint(page).locator('.blueprint-label--port');
  await expect(port).toHaveAttribute('data-power', 'off', { timeout: 15000 });
  await expect(port).toContainText('off');
  await expect(blueprint(page).locator('.blueprint-label--starboard')).toHaveAttribute('data-power', 'on');
  await expect(port).toHaveAttribute('data-power', 'on', { timeout: 20000 });
});

for (const size of [{ width: 1360, height: 860 }, { width: 1280, height: 720 }]) {
  test(`at ${size.width} by ${size.height} the bridge’s monitor ends Kite’s column: at its foot with room, else after his controls, and the column scrolls to it`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBoard(page);
    const column = await kite(page).boundingBox();
    const at = await bridge(page).boundingBox();
    expect(column.y + column.height - at.y - at.height, 'from the monitor to the column’s foot').toBeLessThan(16);
    await checkpoint(page, `the ship look, first stop at ${size.width}`);
    await toDesign(page);
    // Design's controls come first, unmoved; the monitor is whole under them, a scroll away.
    const run = await button(kite(page), 'Run my scenarios').boundingBox();
    expect(run.y + run.height).toBeLessThanOrEqual((await bridge(page).boundingBox()).y);
    await button(bridge(page), 'Back to bridge').scrollIntoViewIfNeeded();
    await expect(bridge(page).locator('canvas')).toBeInViewport({ ratio: 0.99 });
    await checkpoint(page, `the ship look, Design at ${size.width}`);
  });
}

test('the star counts in the bridge’s view until the student pauses it, and stands still under reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { motion: 'no-preference' });
  await expect(bridge(page)).toHaveAttribute('data-state', 'running');
  const picture = () => bridge(page).locator('canvas').evaluate(canvas => canvas.toDataURL());
  await expect.poll(async () => { const first = await picture(); await page.evaluate(() => new Promise(requestAnimationFrame)); return first !== await picture(); }, { timeout: 15000 }).toBe(true);
  await button(bridge(page), 'Pause the view').click();
  await expect(bridge(page)).toHaveAttribute('data-state', 'still');
  const paused = await picture();
  await page.evaluate(() => new Promise(resolve => { let frames = 60; const next = () => (frames-- ? requestAnimationFrame(next) : resolve()); next(); }));
  expect(await picture()).toBe(paused);
  await expect(button(bridge(page), 'Play the view')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bridge(page).getByRole('button', { name: /the view$/ })).toBeHidden();
  await expect(bridge(page)).toHaveAttribute('data-state', 'still');
});

test('“?look=plain” opens the board without the ship look, with the same words and controls', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await openBoard(page, { query: '?look=plain' });
  for (const part of [gauge(page), bridge(page), blueprint(page)]) await expect(part).toHaveCount(0);
  await expect(page.locator('#exercise-room')).not.toHaveAttribute('data-look');
  await expect(kite(page)).toContainText('I’m Kite');
  await button(kite(page), 'Next').click();
  await expect(kite(page)).toContainText('This is the Architecture view.');
});

test('the diagram stays dark like its console, whatever theme the reader or the browser asks for', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/?mission=dead-air&phase=criteria&view=deployment');
  const root = studio(page).locator('html');
  await expect(blueprint(page)).toBeAttached({ timeout: 30000 });
  await expect(root).toHaveClass(/dark-mode/);
  await root.evaluate(html => html.classList.remove('dark-mode'));
  await expect(root).toHaveClass(/dark-mode/);
  // Paper is light, and the page still answers while it prints; then the console is dark again.
  await page.emulateMedia({ media: 'print' });
  await expect(root).toHaveClass(/print-light-mode/);
  await expect(root).not.toHaveClass(/dark-mode/);
  await page.emulateMedia({ media: 'screen' });
  await expect(root).toHaveClass(/dark-mode/);
});
