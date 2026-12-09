const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, newDesign, openStudio, paletteTool, viewButton } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const designPath = studio => studio.getByRole('navigation', { name: 'Design path', exact: true });
const startCard = studio => studio.getByRole('heading', { name: 'Start your architecture', exact: true });
const nextAction = (path, label) => button(path, `${label}, next step`);
/** The design path's chip, which names the current step: Step N of 8: <label>. */
const chip = path => path.getByText(/^Step \d of 8: /);

/** Open the chip's steps, unless they are open. */
async function openSteps(path) {
  const steps = path.getByRole('list');
  if (!await steps.isVisible()) await chip(path).click();
  await expect(steps).toBeVisible();
}

async function expectNoHorizontalScroll(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    { message: 'the page must not scroll sideways' }).toBeLessThanOrEqual(0);
}

const stepLabels = ['Requirements', 'Component types', 'Architecture', 'Availability', 'Deployment', 'Workload', 'Simulate', 'Improve'];

test('the design path has eight steps from Requirements to Improve', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await openSteps(path);
  const names = await path.getByRole('listitem').getByRole('button').allInnerTexts();
  expect(names.map(name => name.replace(/\s+/g, ' ').trim()).map(name => stepLabels.find(label => name.startsWith(`${label} `))))
    .toEqual(stepLabels);
});

test('a blank design is led from requirements to a first result', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  const path = designPath(studio);
  await expect(startCard(studio)).toBeVisible();
  await expect(canvas(studio).getByRole('button')).toHaveCount(0);
  await expect(chip(path)).toHaveText('Step 1 of 8: Requirements');
  await openSteps(path);
  await expect(button(path, /^Requirements Not started/)).toHaveAttribute('aria-current', 'step');
  await a11yCheckpoint(page, 'design path and start card on a blank design', audit);

  await nextAction(path, 'Define requirements').press('Enter');
  const requirements = studio.getByRole('region', { name: 'Requirements', exact: true });
  await expect(path.getByRole('list')).toBeHidden();
  await expect(requirements.getByRole('heading', { name: 'Requirements', exact: true })).toBeFocused();
  await button(requirements, '+ Functional requirement').click();
  await requirements.getByLabel('Title', { exact: true }).fill('Forward each incoming event');
  await expect(chip(path)).toHaveText('Step 1 of 8: Requirements');
  await button(requirements, 'Save functional requirement').click();
  await expect(chip(path)).toHaveText('Step 2 of 8: Component types');
  await openSteps(path);
  await expect(button(path, /^Requirements Done/)).toBeVisible();
  await expect(button(path, /^Component types Not started/)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('Escape');

  await nextAction(path, 'Define a component type').press('Enter');
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas(studio).getByRole('button', { name: /^Component1\b/ })).toHaveCount(1);
  await expect(button(canvas(studio), 'Component1'), 'the new type is selected').toHaveAttribute('aria-pressed', 'true');
  await expect(chip(path)).toHaveText('Step 3 of 8: Architecture');
  await nextAction(path, 'Place a component').press('Enter');
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(startCard(studio)).toBeHidden();
  // Architecture shows one component, of the type just defined; the Studio names it.
  await expect(canvas(studio).locator('[data-diagram-node]'), 'the canvas has one component').toHaveCount(1);
  await expect(canvas(studio).getByRole('button', { pressed: true }), 'focus moves to the new component').toBeFocused();
  await expect(studio.getByRole('region', { name: 'Properties', exact: true }).getByLabel('Component type', { exact: true }))
    .toHaveValue('Component1');
  await expect(chip(path)).toHaveText('Step 6 of 8: Workload');
  await nextAction(path, 'Add workload').click();
  await expect(chip(path)).toHaveText('Step 7 of 8: Simulate');
  await nextAction(path, 'Run simulation').click();

  const outcomes = studio.getByRole('region', { name: 'Workload outcomes', exact: true });
  await expect(outcomes).toContainText('8 of 8 observed');
  await expect(outcomes).toContainText('8 of 8 eligible · 1,000 ms deadline');
  await expect(chip(path)).toHaveText('Step 2 of 8: Component types');
  await expect(nextAction(path, 'Edit Component1')).toBeVisible();
  await openSteps(path);
  await expect(button(path, /^Component types Uses defaults/)).toHaveAttribute('aria-current', 'step');
  await expect(path.getByText(/^Component1 still uses the starter behavior/)).toBeVisible();
  await a11yCheckpoint(page, 'design path after the first run', audit);
});

test('Edit on the path opens Components with the starter type selected', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await chooseView(studio, 'Architecture');
  await (await paletteTool(studio, 'New component')).click();
  const path = designPath(studio);
  await nextAction(path, 'Add workload').click();
  await nextAction(path, 'Run simulation').click();
  await nextAction(path, 'Edit Component1').press('Enter');
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Component1')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('region', { name: 'Properties', exact: true }).getByLabel('Component type ID', { exact: true }))
    .toHaveValue('Component1');
});

test('the start card offers requirements first and leads through a first type to a first component', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  const studio = await openStudio(page);
  await newDesign(studio);
  const path = designPath(studio);
  const action = await nextAction(path, 'Define requirements').boundingBox();
  const panel = await path.boundingBox();
  expect(action.x + action.width).toBeLessThanOrEqual(panel.x + panel.width);
  await button(studio, 'Define requirements').click();
  await expect(studio.getByRole('region', { name: 'Requirements', exact: true })).toBeVisible();
  await chooseView(studio, 'Architecture');
  await button(studio, 'Define a component type').click();
  await expect(button(canvas(studio), 'Component1')).toHaveAttribute('aria-pressed', 'true');
  await chooseView(studio, 'Architecture');
  await button(studio, 'Place a component').click();
  await expect(nextAction(path, 'Add workload')).toBeVisible();
  // Undo takes back the component, not the type: the start card offers to place one again.
  await button(studio, 'Undo').click();
  await expect(chip(path)).toHaveText('Step 1 of 8: Requirements');
  await expect(button(studio, 'Place a component')).toBeVisible();
});

test('the start card leads to the example designs and the guided tour', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await expect(studio.getByRole('link', { name: 'Take the guided tour', exact: true }))
    .toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-tour$/);
  await button(studio, 'Open an example').press('Enter');
  await expect(studio.getByLabel('Example design', { exact: true })).toBeFocused();
});

test('a step opens its view and closes the steps, and the chip opens and closes them', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await openSteps(path);
  await button(path, /^Requirements Not started/).click();
  await expect(viewButton(studio, 'Requirements')).toHaveAttribute('aria-pressed', 'true');
  await openSteps(path);
  await button(path, /^Deployment Done/).click();
  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Compute')).toBeVisible();
  await expect(button(path, /^Architecture Done/), 'choosing a step closes the steps').toBeHidden();

  await openSteps(path);
  await button(path, /^Workload Done/).press('Enter');
  await expect(viewButton(studio, 'Workloads')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'contact')).toBeVisible();

  await openSteps(path);
  await chip(path).click();
  await expect(button(path, /^Architecture Done/)).toBeHidden();
  await expect(nextAction(path, 'Run simulation'), 'the next action stays in view').toBeVisible();
  await chip(path).press('Enter');
  await expect(button(path, /^Architecture Done/)).toBeVisible();
});

test('an edit after a run sends the path back to Simulate, and a new design starts it over', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await nextAction(path, 'Run simulation').click();
  await openSteps(path);
  await expect(button(path, /^Simulate Done/)).toBeVisible();
  await expect(button(path, /^Improve Open/)).toBeVisible();
  // Nothing in the relay can fail, so after a run the path suggests Availability before Improve.
  await expect(button(path, /^Availability Uses defaults/)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('Escape');

  await chooseView(studio, 'Architecture');
  await (await paletteTool(studio, 'Decoder')).click();
  await openSteps(path);
  await expect(button(path, /^Simulate Needs attention/)).toHaveAttribute('aria-current', 'step');
  await expect(path.getByText('The design changed after the last run.', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await newDesign(studio, { replace: true });
  await openSteps(path);
  await expect(button(path, /^Simulate Not started/)).toBeVisible();
  await expect(button(path, /^Improve After the first run/)).toBeVisible();
  await expect(button(path, /^Requirements Not started/)).toHaveAttribute('aria-current', 'step');
});

test('the Architecture build bar keeps New component under New component type, below the types to reuse', async ({ page }) => {
  const studio = await openStudio(page);
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  await button(bar, 'Components').click();
  const components = studio.getByRole('region', { name: 'Components', exact: true });
  await expect(button(components, 'Add Decoder')).toBeVisible();
  await expect(button(components, 'Add New component')).toHaveCount(0);
  await button(components, 'New component type').click();
  await expect(button(studio.getByRole('region', { name: 'New component type', exact: true }), 'Add New component')).toBeVisible();
});

test.describe('at 320 CSS pixels', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('the design path reflows at 320 px without horizontal scroll', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    const path = designPath(studio);
    await expect(button(path, /^Component types Not started/), 'the steps start closed').toBeHidden();
    await expect(nextAction(path, 'Define requirements')).toBeVisible();
    await chip(path).click();
    const steps = path.getByRole('listitem');
    await expect(steps).toHaveCount(8);
    const first = button(path, /^Requirements Not started/);
    await expect(first).toBeInViewport({ ratio: 1 });
    await expect(button(studio, 'Define a component type')).toBeVisible();
    const clipped = await steps.evaluateAll(items => items.filter(item => item.getBoundingClientRect().right > document.documentElement.clientWidth).length);
    expect(clipped, 'every step fits the width of the page').toBe(0);
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'design path and start card at 320 px', audit);
    await first.click();
    await expect(studio.getByRole('region', { name: 'Requirements', exact: true })).toBeVisible();
  });

  test('the build bar at 320 px keeps every type reachable in its box without horizontal scroll', async ({ page }) => {
    const studio = await openStudio(page);
    // At 320 px the bar is one Add button, whose sheet leads to the components.
    const add = button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Add');
    await expect(add).toHaveAttribute('aria-expanded', 'false');
    await add.press('Enter');
    await button(studio.getByRole('dialog', { name: 'Add to Architecture', exact: true }), 'Components').press('Enter');
    const reuse = studio.getByRole('dialog', { name: 'Components', exact: true });
    for (const type of ['Receiver', 'Decoder', 'Forwarder', 'Archive', 'AlertReceiver']) {
      await expect(button(reuse, `Add ${type}`)).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'grouped palette open at 320 px', audit);
  });

  test('a step to a part in a box opens its box and focuses the part', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await chooseView(studio, 'Components');
    await (await paletteTool(studio, 'Component type')).press('Enter');
    const path = designPath(studio);
    await openSteps(path);
    await button(path, /^Architecture Not started/).press('Enter');
    // At 320 px the Components box is a level of the Add sheet, with the design's one type first.
    await expect(button(studio.getByRole('dialog', { name: 'Components', exact: true }), 'Add Component1')).toBeFocused();
    await expect(button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Add')).toHaveAttribute('aria-expanded', 'true');
  });
});
