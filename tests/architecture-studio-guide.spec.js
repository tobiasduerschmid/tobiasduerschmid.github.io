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

test('the design path takes a blank design from Requirements through Components to the first result', async ({ page }) => {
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
  await expect(chip(path)).toHaveText('Step 2 of 8: Components');
  await openSteps(path);
  await expect(button(path, /^Requirements Done/)).toBeVisible();
  await expect(button(path, /^Components Not started/)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('Escape');
  await nextAction(path, 'Add component').press('Enter');
  await expect(startCard(studio)).toBeHidden();
  await expect(button(canvas(studio), 'component11'), 'focus moves to the new component').toBeFocused();
  await expect(chip(path)).toHaveText('Step 6 of 8: Workload');
  await nextAction(path, 'Add workload').click();
  await expect(chip(path)).toHaveText('Step 7 of 8: Simulate');
  await nextAction(path, 'Run simulation').click();

  await expect(studio.getByRole('region', { name: 'Workload outcomes', exact: true })).toContainText('8 of 8 observed');
  await expect(chip(path)).toHaveText('Step 4 of 8: Behavior');
  await expect(nextAction(path, 'Open Component1 behavior')).toBeVisible();
  await openSteps(path);
  await expect(button(path, /^Behavior Uses defaults/)).toHaveAttribute('aria-current', 'step');
  await expect(path.getByText(/^Component1 still uses the starter behavior/)).toBeVisible();
  await a11yCheckpoint(page, 'design path after the first run', audit);
});

test('the start card offers requirements first and keeps the direct route to modeling', async ({ page }) => {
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
  await button(studio, 'Add first component').click();
  await expect(nextAction(path, 'Add workload')).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(chip(path)).toHaveText('Step 1 of 8: Requirements');
});

test('the start card leads to the example designs and the tutorial', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await expect(studio.getByRole('link', { name: 'Watch the tutorial', exact: true }))
    .toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-lesson$/);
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
  await expect(button(path, /^Components Done/), 'choosing a step closes the steps').toBeHidden();

  await openSteps(path);
  await button(path, /^Workload Done/).press('Enter');
  await expect(viewButton(studio, 'Workloads')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'contact')).toBeVisible();

  await openSteps(path);
  await chip(path).click();
  await expect(button(path, /^Components Done/)).toBeHidden();
  await expect(nextAction(path, 'Run simulation'), 'the next action stays in view').toBeVisible();
  await chip(path).press('Enter');
  await expect(button(path, /^Components Done/)).toBeVisible();
});

test('an edit after a run sends the path back to Simulate, and a new design starts it over', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await nextAction(path, 'Run simulation').click();
  await openSteps(path);
  await expect(button(path, /^Simulate Done/)).toBeVisible();
  await expect(button(path, /^Improve Open/)).toHaveAttribute('aria-current', 'step');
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

test('the Architecture build bar keeps a new component apart from the types it can reuse', async ({ page }) => {
  const studio = await openStudio(page);
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  await button(bar, 'New').click();
  await expect(button(studio.getByRole('region', { name: 'New', exact: true }), 'Add New component')).toBeVisible();
  await button(bar, 'Types').click();
  const reuse = studio.getByRole('region', { name: 'Reuse a type', exact: true });
  await expect(button(reuse, 'Add Decoder')).toBeVisible();
  await expect(button(reuse, 'Add New component')).toHaveCount(0);
});

test.describe('at 320 CSS pixels', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('the design path reflows at 320 px without horizontal scroll', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    const path = designPath(studio);
    await expect(button(path, /^Components Not started/), 'the steps start closed').toBeHidden();
    await expect(nextAction(path, 'Define requirements')).toBeVisible();
    await chip(path).click();
    const steps = path.getByRole('listitem');
    await expect(steps).toHaveCount(8);
    const first = button(path, /^Requirements Not started/);
    await expect(first).toBeInViewport({ ratio: 1 });
    await expect(button(studio, 'Add first component')).toBeVisible();
    const clipped = await steps.evaluateAll(items => items.filter(item => item.getBoundingClientRect().right > document.documentElement.clientWidth).length);
    expect(clipped, 'every step fits the width of the page').toBe(0);
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'design path and start card at 320 px', audit);
    await first.click();
    await expect(studio.getByRole('region', { name: 'Requirements', exact: true })).toBeVisible();
  });

  test('the build bar at 320 px keeps every type reachable in its box without horizontal scroll', async ({ page }) => {
    const studio = await openStudio(page);
    // At 320 px the bar is one Add button, whose sheet leads to the types.
    const add = button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Add');
    await expect(add).toHaveAttribute('aria-expanded', 'false');
    await add.press('Enter');
    await button(studio.getByRole('dialog', { name: 'Add to Architecture', exact: true }), 'Types').press('Enter');
    const reuse = studio.getByRole('dialog', { name: 'Reuse a type', exact: true });
    for (const type of ['Receiver', 'Decoder', 'Forwarder', 'Archive', 'AlertReceiver']) {
      await expect(button(reuse, `Add ${type}`)).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'grouped palette open at 320 px', audit);
  });

  test('a step to a part in a box opens its box and focuses the part', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await chooseView(studio, 'Library');
    await (await paletteTool(studio, 'Component type')).press('Enter');
    const path = designPath(studio);
    await openSteps(path);
    await button(path, /^Components Not started/).press('Enter');
    await expect(button(studio.getByRole('dialog', { name: 'New', exact: true }), 'Add New component')).toBeFocused();
    // At 320 px the box is the Add sheet, opened at the New category.
    await expect(button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Add')).toHaveAttribute('aria-expanded', 'true');
  });
});
