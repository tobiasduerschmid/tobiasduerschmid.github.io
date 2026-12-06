const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { openStudio } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (root, name) => root.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const autoRun = studio => button(studio.getByRole('group', { name: 'Run', exact: true }), 'Auto-run simulation');
const overlaysOn = (studio, name) => canvas(studio).getByRole('group', { name: `Overlays on ${name}`, exact: true });
const resultsRow = (studio, name) => overlaysOn(studio, name).locator('[data-overlay="results"]');
/** Set the Auto-run switch to `on`, pressing it only when it is not so already (it is on by default). */
async function setAutoRun(studio, on) {
  const toggle = autoRun(studio);
  if ((await toggle.getAttribute('aria-pressed')) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', String(on));
}

/** Run the relay once and come back to the diagram. */
async function runOnce(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(studio.locator('[data-studio-result-ready]')).toHaveCount(1);
  await button(studio, 'Back to the diagram').click();
  await expect(button(canvas(studio), 'decoder2')).toBeVisible();
}

/** Whether the Results overlay is checked, read from the Overlays list (opened and closed again). */
async function resultsOverlayChecked(studio) {
  const overlays = studio.locator('[data-studio-overlays]');
  await overlays.locator('summary').click();
  const checked = await overlays.getByRole('checkbox', { name: 'Results', exact: true }).isChecked();
  await overlays.locator('summary').click();
  return checked;
}

/** Check the Results overlay in the canvas panel's Overlays list, then close the list. */
async function showResultsOverlay(studio) {
  const overlays = studio.locator('[data-studio-overlays]');
  await overlays.locator('summary').click();
  await overlays.getByRole('checkbox', { name: 'Results', exact: true }).check();
  await overlays.locator('summary').click();
}

/** Set decoder2's processing time in its Properties card, as one edit that changes the simulation. */
async function setProcessingTime(studio, ms) {
  await button(canvas(studio), 'decoder2').click();
  const field = studio.getByRole('region', { name: 'Properties', exact: true })
    .getByLabel('Processing time for decode (ms)', { exact: true });
  await field.fill(String(ms));
  await field.press('Enter');
}

test('Auto-run is on by default and shows beside Run; turned off, it waits for the first run to show', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  // On by default, it shows from the start so it can be switched off before any run.
  await expect(autoRun(studio)).toBeVisible();
  await expect(autoRun(studio)).toHaveAttribute('aria-pressed', 'true');
  await setAutoRun(studio, false);
  await page.reload();
  await expect(autoRun(studio), 'off, nothing to re-run before the first run').toBeHidden();
  await runOnce(studio);
  await expect(autoRun(studio)).toBeVisible();
  await expect(autoRun(studio)).toHaveAttribute('aria-pressed', 'false');
  // Small, like the Dark mode switch beside it: an icon button no taller than its neighbours.
  const [toggle, run] = [await autoRun(studio).boundingBox(), await button(studio, 'Run simulation').boundingBox()];
  expect(toggle.height).toBeLessThanOrEqual(run.height + 1);
  await a11yCheckpoint(page, 'Architecture Studio auto-run switch', audit);
});

test('with Auto-run on, an edit updates the results in the background and the diagram stays open', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await runOnce(studio);
  await showResultsOverlay(studio);
  const before = (await resultsRow(studio, 'decoder2').first().textContent()).trim();
  await setAutoRun(studio, true);

  await setProcessingTime(studio, 100);
  // No Run press: the results come back on their own, on the diagram, without opening the Results sheet.
  await expect.poll(async () => (await resultsRow(studio, 'decoder2').first().textContent())?.trim(),
    'decoder2 shows results for the new processing time').not.toBe(before);
  await expect(resultsRow(studio, 'decoder2').first()).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeHidden();
  await expect(studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status')).toContainText('Results updated');
  await expect(studio.locator('[data-studio-result-ready]')).toHaveCount(1);
});

test('the Results overlay stays on while results are stale and shows the next run without being checked again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  // With Auto-run off, results stay stale after an edit until the next run.
  await setAutoRun(studio, false);
  await runOnce(studio);
  await showResultsOverlay(studio);
  await expect(resultsRow(studio, 'decoder2')).not.toHaveCount(0);

  await setProcessingTime(studio, 300);
  await expect(resultsRow(studio, 'decoder2'), 'stale results are hidden').toHaveCount(0);
  expect(await resultsOverlayChecked(studio), 'the overlay stays on').toBe(true);

  await runOnce(studio);
  expect(await resultsOverlayChecked(studio)).toBe(true);
  await expect(resultsRow(studio, 'decoder2'), 'the next run shows again by itself').not.toHaveCount(0);
});

test('turning Auto-run off is remembered in this browser; on, the default, stores nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('architecture-studio-auto-run'))).toBeNull();
  await setAutoRun(studio, false);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('architecture-studio-auto-run'))).toBe('0');
  await page.reload();
  await runOnce(studio);
  await expect(autoRun(studio)).toHaveAttribute('aria-pressed', 'false');
  await setAutoRun(studio, true);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('architecture-studio-auto-run'))).toBeNull();
});

/** The box of each card on the canvas, keyed by its name, to compare before and after an update. */
async function cardBoxes(studio) {
  return studio.page().evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-diagram-node]')]
    .map(card => [card.dataset.diagramNode, (({ width, height }) => [Math.round(width), Math.round(height)])(card.getBoundingClientRect())])));
}

test('while Auto-run updates, results stay in place as placeholders, so nothing on the canvas jumps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await runOnce(studio);
  await showResultsOverlay(studio);
  const before = await cardBoxes(studio);
  await setAutoRun(studio, true);
  // Watch every frame: the decoder2 card must never lose its results row, and no card may change size.
  await page.evaluate(() => {
    window.studioJitter = [];
    const watch = () => {
      const card = document.querySelector('[data-diagram-node="instance:decoder2"]');
      if (card && !card.querySelector('[data-overlay="results"]')) window.studioJitter.push('results row gone');
      if (window.studioWatching) requestAnimationFrame(watch);
    };
    window.studioWatching = true;
    requestAnimationFrame(watch);
  });
  await setProcessingTime(studio, 150);
  // During the update the row says it is updating, and the Results sheet would show its note.
  await expect(resultsRow(studio, 'decoder2').first()).toContainText('Updating');
  await expect(studio.locator('[data-studio-results]')).toHaveAttribute('aria-busy', 'true');
  await expect(studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status')).toContainText('Results updated');
  await expect(resultsRow(studio, 'decoder2').first()).not.toContainText('Updating');
  const jitter = await page.evaluate(() => { window.studioWatching = false; return window.studioJitter; });
  expect(jitter, 'the results row stays on the card throughout').toEqual([]);
  expect(await cardBoxes(studio), 'no card changed size').toEqual(before);
  await expect(button(studio, 'View results'), 'View results stays where it was').toBeVisible();
});

test('turning Auto-run off while results wait hides them as stale', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await runOnce(studio);
  await showResultsOverlay(studio);
  await setAutoRun(studio, true);
  await setProcessingTime(studio, 200);
  await setAutoRun(studio, false);
  await expect(resultsRow(studio, 'decoder2')).toHaveCount(0);
  await expect(studio.locator('[data-studio-results]')).not.toHaveAttribute('aria-busy', 'true');
});

test('the site bar names the tool instead of the author and keeps the SE Book link', async ({ page }) => {
  await openStudio(page);
  const bar = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(bar.getByText('Architecture Studio', { exact: true })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Tobias Dürschmid' })).toHaveCount(0);
  await expect(bar.getByRole('link', { name: 'SE Book', exact: true })).toHaveAttribute('href', '/SEBook/');
});
