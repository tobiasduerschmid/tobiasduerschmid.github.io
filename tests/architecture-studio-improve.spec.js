// Improving a design: tactics from the element they apply to, a catalog in the course's vocabulary, applied
// tactics on the canvas, and findings whose remedies act.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, closeMenu, loadExample, openMenu, openStudio, viewButton, viewControl } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const tacticForm = studio => studio.locator('[data-studio-tactic-form]');
const overlayOn = (studio, element) => canvas(studio).getByRole('group', { name: `Overlays on ${element}`, exact: true });
const diagramStatus = studio => studio.locator('[data-studio-diagram-status]');

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

/** A category disclosure of the tactic catalog, by its name. */
const category = (studio, name) => studio.locator('details').filter({ has: studio.page().locator(':scope > summary', { hasText: new RegExp(`^${name} · \\d+ tactics?$`) }) });

async function openCatalog(studio) {
  await openMenu(studio);
  await button(studio, 'Styles and tactics').click();
  await studio.getByText('Tactic catalog', { exact: true }).click();
}

/** Apply the open tactic form as it stands: preview, then apply. */
async function previewAndApply(studio) {
  await button(tacticForm(studio), 'Preview tactic').click();
  await expect(tacticForm(studio).getByRole('status')).toHaveText('Tactic preview ready.');
  await button(tacticForm(studio), 'Apply tactic').click();
  await expect(tacticForm(studio).getByRole('status')).toHaveText('Tactic applied.');
}

test('a tactic chosen on a component is prefilled, applied, and shown on the canvas with its effective value', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const tactics = properties(studio).getByRole('group', { name: 'Tactics', exact: true });
  await expect(button(tactics, 'Replicate and distribute…')).toBeVisible();
  await a11yCheckpoint(page, 'component properties with tactics', audit);

  await button(tactics, 'Increase waiting capacity…').click();
  await expect(studio.getByLabel('Tactic', { exact: true })).toBeFocused();
  await expect(studio.getByLabel('Tactic', { exact: true })).toHaveValue('increase-waiting-capacity');
  await expect(studio.getByLabel('Target instance', { exact: true })).toHaveValue('decoder1');
  await expect(tacticForm(studio).getByLabel('Waiting capacity', { exact: true })).toHaveValue('32');
  await previewAndApply(studio);

  await chooseView(studio, 'Architecture');
  await expect(overlayOn(studio, 'decoder1')).toHaveText('tactic tactic-1');
  await expect(overlayOn(studio, 'decoder2')).toHaveCount(0);
  // The overlay rows grew the cards, which can move decoder1 under a panel; the keyboard selects it wherever it is.
  await button(canvas(studio), 'decoder1').press('Enter');
  const capacity = properties(studio).getByLabel('Waiting capacity', { exact: true });
  await expect(capacity, 'the authored value stays as drawn').toHaveValue('16');
  await expect(capacity).toHaveAccessibleDescription('Effective with tactic-1: 32');

  await button(canvas(studio), 'tactic tactic-1: Edit tactic tactic-1').click();
  await expect(studio.getByLabel('Tactic application ID', { exact: true })).toHaveValue('tactic-1');
  await expect(studio.getByLabel('Tactic application ID', { exact: true })).toBeFocused();
  await expect(button(tacticForm(studio), 'New tactic')).toBeVisible();
});

test('the Actions menu offers the same tactics from the keyboard', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').focus();
  await page.keyboard.press('Shift+F10');
  const actions = page.getByRole('menu', { name: 'Actions for decoder1', exact: true });
  await actions.getByRole('menuitem', { name: 'Apply tactic', exact: true }).press('Enter');
  const tactics = page.getByRole('menu', { name: 'Tactics for decoder1', exact: true });
  await expect(tactics.getByRole('menuitem')).toHaveText(['Replicate and distribute…', 'Increase waiting capacity…']);
  await page.keyboard.press('Enter');
  await expect(studio.getByLabel('Tactic', { exact: true })).toHaveValue('replicate-and-distribute');
  await expect(studio.getByLabel('Target instance', { exact: true })).toHaveValue('decoder1');
  await expect(studio.getByLabel('Ingress connection', { exact: true })).toHaveValue('dispatch1');
});

test('a blocking call offers decoupling and says how it differs from changing the connection', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'checkout', 'Checkout microservices');
  await button(canvas(studio), /^Blocking call/).first().click();
  const tactics = properties(studio).getByRole('group', { name: 'Tactics', exact: true });
  await expect(tactics).toContainText('Changing the connector type edits the design. A tactic records the change as a named decision you can compare and remove.');
  await button(tactics, 'Decouple (introduce concurrency)…').click();
  await expect(studio.getByLabel('Tactic', { exact: true })).toHaveValue('decouple-blocking');
});

test('the catalog states what each tactic costs, and a property tactic opens its field on the selected element', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').click();
  await openCatalog(studio);
  // A host came from: its category, Manage resources (Increase resources), is open and the others closed.
  await expect(category(studio, 'Manage resources')).toHaveAttribute('open', '');
  await expect(category(studio, 'Control resource demand')).not.toHaveAttribute('open', '');
  const resources = studio.getByRole('listitem', { name: 'Increase resources', exact: true });
  await expect(resources).toContainText('Inhibits');
  const prioritize = studio.getByRole('listitem', { name: 'Prioritize events', exact: true });
  await expect(prioritize).toBeHidden();
  await studio.getByText('Control resource demand · 6 tactics', { exact: true }).click();
  await expect(prioritize).toContainText('A workload’s priority decides which of its requests a host that schedules by fixed priority serves first.');
  await a11yCheckpoint(page, 'tactic catalog', audit);

  await button(resources, 'Show where to change it: Increase resources').click();
  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(properties(studio).getByLabel('Processing lanes', { exact: true })).toBeFocused();
  await expect(properties(studio).getByLabel('Host ID', { exact: true })).toHaveValue('Compute');
});

test('a finding’s remedy that names a value sets it as one undoable edit and focuses the field', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Workloads');
  await button(canvas(studio), 'contact').click();
  await properties(studio).getByLabel('On time at least (%)', { exact: true }).fill('95');
  await button(properties(studio), 'Save properties').click();
  await run(studio);

  await button(studio, 'Set runs to 59').click();
  await expect(viewButton(studio, 'Workloads')).toHaveAttribute('aria-pressed', 'true');
  const runs = properties(studio).getByLabel('Replications', { exact: true });
  await expect(runs).toHaveValue('59');
  await expect(runs).toBeFocused();
  await expect(diagramStatus(studio)).toHaveText('Replications set to 59.');

  await button(studio, 'Undo').click();
  await expect(properties(studio).getByLabel('Replications', { exact: true })).toHaveValue('8');
});

test('on a hand-arranged relay with every overlay and a tactic, no two cards overlap', async ({ page }) => {
  const studio = await openStudio(page);
  // Saved positions 20 px apart, as a student might leave them, before any row makes a card taller.
  const column = (x, ids, y = 24) => ids.map((id, index) => [`instance:${id}`, { x, y: y + index * 124 }]);
  const layout = Object.fromEntries([
    ...column(24, ['receiver'], 194), ...column(361, ['decoder1', 'decoder2', 'decoder3', 'decoder4']),
    ...column(698, ['forwarder'], 190), ...column(1035, ['archive', 'alerts'], 158),
  ]);
  await openMenu(studio);
  await button(studio, 'Model DSL').click();
  const source = studio.getByLabel('Model DSL source', { exact: true });
  const design = await studioFiles.readDesign(await source.inputValue());
  design.diagramLayout = { topology: layout };
  design.tacticApplications = [{ id: 'tunedQueue', request: { id: 'increase-waiting-capacity', instanceId: 'decoder1', capacity: 32 } }];
  await source.fill(await studioFiles.writeDesign(design));
  await button(studio, 'Apply DSL model').click();
  await expect(studio.locator('[data-studio-json-status]')).toHaveText('DSL model applied.');

  await run(studio);
  await chooseView(studio, 'Architecture');
  await studio.getByText('Overlays', { exact: true }).click();
  for (const name of ['Allocation', 'Workloads', 'Results']) await studio.getByRole('checkbox', { name, exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(overlayOn(studio, 'decoder1')).toContainText('tactic tunedQueue');
  await button(studio, 'Fit diagram').click();

  const boxes = await canvas(studio).evaluate(viewport => [...viewport.querySelectorAll('.studio-diagram-nodes > [data-diagram-node]')]
    .map(card => {
      const box = card.getBoundingClientRect();
      return { id: card.dataset.diagramNode, left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    }));
  const overlaps = boxes.flatMap((first, index) => boxes.slice(index + 1)
    .filter(second => first.left < second.right && second.left < first.right && first.top < second.bottom && second.top < first.bottom)
    .map(second => `${first.id} / ${second.id}`));
  expect(overlaps, 'no two cards overlap').toEqual([]);
});

test('a declared style shows on the canvas, explains itself, and leads to its violation', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'pipeline', 'Inspection pipeline');
  const diagram = canvas(studio);
  await button(studio, 'Style: none declared').click();

  const form = studio.locator('[data-studio-style-form]');
  await expect(form.getByLabel('Style profile', { exact: true })).toHaveValue('pipes-and-filters');
  const requirements = form.getByRole('list', { name: 'What the style requires', exact: true });
  await expect(requirements.getByRole('listitem')).toHaveText([
    'Roles: source (any number), filter (at least 1), sink (any number).',
    'Allowed connectors: source to filter by Queued or Pipe; filter to filter by Queued or Pipe; filter to sink by Queued or Pipe.',
    'No cycles: events never flow back to an earlier stage.',
  ]);
  await expect(form.getByText(/^Promotes: Filters are independent/u)).toContainText('Costs:');
  await button(form, 'Suggest roles').click();
  await expect(form.getByRole('status')).toHaveText(/^Roles suggested from the connections: filter inspect, pack\./u);
  await expect(form.getByLabel('Filter role', { exact: true })).toHaveValues(['inspect', 'pack']);
  await a11yCheckpoint(page, 'style form with requirements, qualities and suggested roles', audit);
  await button(form, 'Save style claim').click();
  await expect(form.getByRole('status')).toHaveText('No style violations.');

  await chooseView(studio, 'Architecture');
  await expect(diagram.getByText('«filter»', { exact: true })).toHaveCount(2);
  // The chip sits beside the design name, or in the Menu when the top row has no room for it.
  await viewControl(studio, 'Style: Pipes and filters, conforms');
  await closeMenu(studio);
  await button(diagram, 'Queued: inspect.done to pack.take').click();
  const type = properties(studio).getByLabel('Connector type', { exact: true });
  // Option groups have no role in Chromium's tree; their label is what the open list shows above its options.
  const allowed = type.locator('optgroup').first();
  await expect(allowed).toHaveAttribute('label', 'Allowed by Pipes and filters');
  await expect(allowed.getByRole('option')).toHaveText(['Queued', 'Pipe']);
  await a11yCheckpoint(page, 'pipeline with style stereotypes and status', audit);

  await type.selectOption({ label: 'Blocking call' });
  await (await viewControl(studio, 'Style: Pipes and filters, 1 violation')).click();
  await button(form, 'Check style').click();
  await expect(form.getByRole('status')).toHaveText('1 style violation.');
  await button(form, 'Show in Architecture').click();
  await expect(properties(studio).getByRole('heading', { name: 'Connector inspected', exact: true })).toBeVisible();
  await expect(properties(studio).getByLabel('Connector type', { exact: true })).toHaveValue('direct:call');
  await a11yCheckpoint(page, 'style violation shown in Architecture', audit);
});

test('opened from nowhere, the tactic catalog shows each category closed with its count, and its cards use the width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await openCatalog(studio);
  for (const [name, count] of [['Control resource demand', 6], ['Manage resources', 6], ['Detect faults', 4], ['Recover from faults', 5], ['Prevent faults', 1]]) {
    await expect(studio.getByText(`${name} · ${count} ${count === 1 ? 'tactic' : 'tactics'}`, { exact: true })).toBeVisible();
    await expect(category(studio, name)).not.toHaveAttribute('open', '');
  }
  await studio.getByText('Recover from faults · 5 tactics', { exact: true }).click();
  const cards = studio.getByRole('list', { name: 'Availability: Recover from faults', exact: true }).getByRole('listitem');
  await expect(cards).toHaveCount(5);
  const tops = await cards.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 3)).size, 'the first three cards share a row at 1440 px').toBe(1);
});

test('a tactic chosen on a component opens the catalog on that tactic’s category', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio).getByRole('group', { name: 'Tactics', exact: true }), 'Increase waiting capacity…').click();
  await studio.getByText('Tactic catalog', { exact: true }).click();
  await expect(category(studio, 'Manage resources')).toHaveAttribute('open', '');
  await expect(studio.getByRole('listitem', { name: 'Bound queue sizes', exact: true })).toBeVisible();
  await expect(category(studio, 'Recover from faults')).not.toHaveAttribute('open', '');
  await a11yCheckpoint(page, 'tactic catalog opened on a category', audit);
});
