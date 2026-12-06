// Overlays: rows from Deployment, Workloads and Results on the Architecture and Deployment cards, on request.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, loadExample, openStudio, viewButton } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const overlayOn = (studio, element) => canvas(studio).getByRole('group', { name: `Overlays on ${element}`, exact: true });
const overlayChoice = (studio, name) => studio.getByRole('checkbox', { name, exact: true });

async function openOverlays(studio) {
  // On a phone Overlays waits under More canvas actions.
  const overlays = studio.getByText('Overlays', { exact: true });
  if (!await overlays.isVisible()) await studio.getByLabel('More canvas actions', { exact: true }).click();
  await overlays.click();
  await expect(overlayChoice(studio, 'Allocation')).toBeVisible();
}

/** Escape closes the open overlay list, which covers part of the canvas, and returns to its summary. */
async function closeOverlays(studio) {
  await studio.page().keyboard.press('Escape');
  await expect(overlayChoice(studio, 'Allocation')).toBeHidden();
}

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

const finding = (studio, text) => studio.getByRole('list', { name: 'Risks and nonrisks', exact: true })
  .getByRole('listitem').filter({ hasText: text });

test('the Architecture diagram shows no host until Allocation is checked, and the row opens the component in Deployment', async ({ page }) => {
  const studio = await openStudio(page);
  await expect(canvas(studio), 'the default view is a pure component-and-connector view').not.toContainText('{host =');

  await openOverlays(studio);
  await overlayChoice(studio, 'Allocation').check();
  await expect(overlayOn(studio, 'decoder1')).toHaveText('{host = Compute}');
  await a11yCheckpoint(page, 'architecture with the allocation overlay', audit);
  await closeOverlays(studio);

  await button(canvas(studio), '{host = Compute}: Open decoder1 in Deployment').click();
  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'decoder1')).toBeFocused();
  await expect(button(canvas(studio), 'decoder1')).toHaveAttribute('aria-pressed', 'true');
});

test('a workload row marks where the workload arrives and opens it in Workloads', async ({ page }) => {
  const studio = await openStudio(page);
  await openOverlays(studio);
  await overlayChoice(studio, 'Workloads').check();
  await expect(overlayOn(studio, 'receiver')).toHaveText('contact arrives at receive');
  await expect(overlayOn(studio, 'archive')).toHaveText('contact completes at written');
  await closeOverlays(studio);

  await button(canvas(studio), 'contact arrives at receive: Open workload contact').click();
  await expect(viewButton(studio, 'Workloads')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'contact')).toBeFocused();
});

test('Results waits for a run, and Show on diagram checks it and selects the element', async ({ page }) => {
  const studio = await openStudio(page);
  await openOverlays(studio);
  // Before a run it can already be on; it says why nothing shows yet.
  await expect(overlayChoice(studio, 'Results')).toBeEnabled();
  await expect(overlayChoice(studio, 'Results')).toHaveAccessibleDescription('No current results: they show here after the next run.');
  await expect(canvas(studio)).not.toContainText('served');
  await closeOverlays(studio);

  await run(studio);
  await button(finding(studio, 'on average at alerts'), 'Show on diagram').click();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'alerts')).toBeFocused();
  // The same numbers as the time table: 160 services over the 8 runs, no waiting, 820 ms of processing.
  await expect(overlayOn(studio, 'decoder1')).toHaveText('160 served · wait 0 ms · work 820 ms');
  await a11yCheckpoint(page, 'architecture with the results overlay', audit);
  await openOverlays(studio);
  await expect(overlayChoice(studio, 'Results')).toBeChecked();

  await chooseView(studio, 'Deployment');
  await expect(overlayOn(studio, 'Compute')).toHaveText('71% busy');
});

test('editing the design or loading an example clears the result rows, and Results stays on for the next run', async ({ page }) => {
  // With Auto-run off (it is on by default), an edit leaves the results stale until the next run.
  await page.addInitScript(() => localStorage.setItem('architecture-studio-auto-run', '0'));
  const studio = await openStudio(page);
  await run(studio);
  await chooseView(studio, 'Architecture');
  await openOverlays(studio);
  await overlayChoice(studio, 'Results').check();
  await expect(overlayOn(studio, 'decoder4')).toContainText('served');

  // An edit makes the results stale: their rows go, the overlay stays checked and says why nothing shows.
  await button(canvas(studio), 'decoder4').click();
  await page.keyboard.press('Delete');
  await expect(button(canvas(studio), 'decoder4')).toHaveCount(0);
  await openOverlays(studio);
  await expect(overlayChoice(studio, 'Results')).toBeChecked();
  await expect(studio.getByText('No current results: they show here after the next run.', { exact: true })).toBeVisible();
  await expect(canvas(studio)).not.toContainText('served');

  // The next run shows on the diagram without checking Results again.
  await run(studio);
  await chooseView(studio, 'Architecture');
  await expect(overlayOn(studio, 'decoder1')).toContainText('served');

  // A replaced design has no results either; the overlay stays on for its first run.
  await loadExample(studio, 'pipeline', 'Inspection pipeline', { replace: true });
  await openOverlays(studio);
  await expect(overlayChoice(studio, 'Results')).toBeChecked();
  await expect(canvas(studio)).not.toContainText('served');
});

test('with every overlay on, the relay cards keep their ports clear and do not overlap', async ({ page }) => {
  const studio = await openStudio(page);
  await run(studio);
  await chooseView(studio, 'Architecture');
  await openOverlays(studio);
  for (const name of ['Allocation', 'Workloads', 'Results']) await overlayChoice(studio, name).check();
  await expect(overlayOn(studio, 'receiver')).toHaveText(/^\{host = Antenna\}contact arrives at receive640 served/);
  await button(studio, 'Fit diagram').click();

  const layout = await canvas(studio).evaluate(viewport => [...viewport.querySelectorAll('.studio-diagram-nodes > [data-diagram-node]')]
    .map(card => {
      const box = card.getBoundingClientRect();
      const overlay = card.querySelector('.studio-diagram-overlay')?.getBoundingClientRect();
      const covered = [...card.querySelectorAll('button:not(.studio-diagram-overlay-row)')]
        .map(control => control.getBoundingClientRect()).some(control => overlay && control.bottom > overlay.top + 0.5);
      return { id: card.dataset.diagramNode, box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom }, covered };
    }));
  expect(layout.filter(card => card.covered).map(card => card.id), 'overlay rows sit below every name, port and handle').toEqual([]);
  const overlaps = layout.flatMap((first, index) => layout.slice(index + 1)
    .filter(second => first.box.left < second.box.right && second.box.left < first.box.right &&
      first.box.top < second.box.bottom && second.box.top < first.box.bottom)
    .map(second => `${first.id} / ${second.id}`));
  expect(overlaps, 'no two cards overlap').toEqual([]);
});

test('the overlay control reflows at 320 px without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const studio = await openStudio(page);
  await openOverlays(studio);
  await overlayChoice(studio, 'Workloads').check();
  await expect(overlayOn(studio, 'receiver')).toHaveText('contact arrives at receive');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    { message: 'the page must not scroll sideways' }).toBeLessThanOrEqual(0);
});

test('the overlays a student checks are remembered across a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await openOverlays(studio);
  await overlayChoice(studio, 'Workloads').check();
  await overlayChoice(studio, 'Results').check();
  await page.reload();
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  await openOverlays(studio);
  await expect(overlayChoice(studio, 'Workloads')).toBeChecked();
  await expect(overlayChoice(studio, 'Results')).toBeChecked();
  await expect(overlayChoice(studio, 'Allocation')).not.toBeChecked();
  // Unchecking is remembered too.
  await overlayChoice(studio, 'Workloads').uncheck();
  await page.reload();
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  await openOverlays(studio);
  await expect(overlayChoice(studio, 'Workloads')).not.toBeChecked();
  await expect(overlayChoice(studio, 'Results')).toBeChecked();
});
