const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { newDesign, openStudio } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const designPath = studio => studio.getByRole('navigation', { name: 'Design path', exact: true });
const startCard = studio => studio.getByRole('heading', { name: 'Start your architecture', exact: true });
const nextAction = (path, label) => button(path, `${label}, next step`);

async function expectNoHorizontalScroll(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    { message: 'the page must not scroll sideways' }).toBeLessThanOrEqual(0);
}

test('the design path takes a blank design to its first result in three actions', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  const path = designPath(studio);
  await expect(startCard(studio)).toBeVisible();
  await expect(canvas(studio).getByRole('button')).toHaveCount(0);
  await expect(button(path, /^Components Not started/)).toHaveAttribute('aria-current', 'step');
  await a11yCheckpoint(page, 'design path and start card on a blank design', audit);

  await button(studio, 'Add first component').press('Enter');
  await expect(startCard(studio)).toBeHidden();
  await expect(button(canvas(studio), 'component11'), 'focus moves to the new component').toBeFocused();
  await expect(button(path, /^Workload Not started/)).toHaveAttribute('aria-current', 'step');
  await nextAction(path, 'Add workload').click();
  await expect(button(path, /^Simulate Not started/)).toHaveAttribute('aria-current', 'step');
  await nextAction(path, 'Run simulation').click();

  await expect(studio.getByRole('region', { name: 'Workload outcomes', exact: true })).toContainText('8 of 8 observed');
  await expect(button(path, /^Behavior Uses defaults/)).toHaveAttribute('aria-current', 'step');
  await expect(path.getByText(/^Component1 still uses the starter behavior/)).toBeVisible();
  await expect(nextAction(path, 'Open Component1 behavior')).toBeVisible();
  await a11yCheckpoint(page, 'design path after the first run', audit);
});

test('the start card leads to the example designs and the tutorial', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await expect(studio.getByRole('link', { name: 'Watch the tutorial', exact: true }))
    .toHaveAttribute('href', /\/SEBook\/tools\/architecture-studio-lesson$/);
  await button(studio, 'Open an example').press('Enter');
  await expect(studio.getByLabel('Example design', { exact: true })).toBeFocused();
});

test('a step opens its view and the path can be collapsed', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await button(path, /^Deployment Done/).click();
  await expect(button(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Compute')).toBeVisible();

  await button(path, /^Workload Done/).press('Enter');
  await expect(button(studio, 'Workloads')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'contact')).toBeVisible();

  const summary = path.getByText('Design path', { exact: true });
  await summary.click();
  await expect(button(path, /^Components Done/)).toBeHidden();
  await expect(nextAction(path, 'Run simulation'), 'the next action stays in view').toBeVisible();
  await summary.press('Enter');
  await expect(button(path, /^Components Done/)).toBeVisible();
});

test('an edit after a run sends the path back to Simulate, and a new design starts it over', async ({ page }) => {
  const studio = await openStudio(page);
  const path = designPath(studio);
  await nextAction(path, 'Run simulation').click();
  await expect(button(path, /^Simulate Done/)).toBeVisible();
  await expect(button(path, /^Improve Open/)).toHaveAttribute('aria-current', 'step');

  await button(studio, 'Architecture').click();
  await button(studio, 'Add Decoder').click();
  await expect(button(path, /^Simulate Needs attention/)).toHaveAttribute('aria-current', 'step');
  await expect(path.getByText('The design changed after the last run.', { exact: true })).toBeVisible();

  await newDesign(studio, { replace: true });
  await expect(button(path, /^Simulate Not started/)).toBeVisible();
  await expect(button(path, /^Improve After the first run/)).toBeVisible();
  await expect(button(path, /^Components Not started/)).toHaveAttribute('aria-current', 'step');
});

test('the Architecture palette groups a new component apart from the types it can reuse', async ({ page }) => {
  const studio = await openStudio(page);
  await expect(button(studio.getByRole('group', { name: 'New', exact: true }), 'Add New component')).toBeVisible();
  await expect(button(studio.getByRole('group', { name: 'Reuse a type', exact: true }), 'Add Decoder')).toBeVisible();
});

test.describe('at 320 CSS pixels', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('the design path reflows at 320 px without horizontal scroll', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    const path = designPath(studio);
    await expect(button(path, /^Components Not started/), 'the step overview starts closed on a narrow screen').toBeHidden();
    await expect(nextAction(path, 'Add component')).toBeVisible();
    await path.getByText('Design path', { exact: true }).click();
    const steps = path.getByRole('listitem');
    await expect(steps).toHaveCount(7);
    await expect(button(studio, 'Add first component')).toBeVisible();
    const clipped = await steps.evaluateAll(items => items.filter(item => item.getBoundingClientRect().right > document.documentElement.clientWidth).length);
    expect(clipped, 'every step fits the width of the page').toBe(0);
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'design path and start card at 320 px', audit);
  });

  test('the palette at 320 px keeps every tool reachable behind the Add elements toggle', async ({ page }) => {
    const studio = await openStudio(page);
    const toggle = button(studio, 'Add elements');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(button(studio, 'Add New component')).toBeVisible();
    await expect(button(studio, 'Add Decoder')).toBeHidden();
    await toggle.press('Enter');
    const reuse = studio.getByRole('group', { name: 'Reuse a type', exact: true });
    for (const type of ['Receiver', 'Decoder', 'Forwarder', 'Archive', 'AlertReceiver']) {
      await expect(button(reuse, `Add ${type}`)).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
    await a11yCheckpoint(page, 'grouped palette open at 320 px', audit);
  });

  test('a step to the first palette tool focuses it and leaves the compact palette closed', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await button(studio, 'Library').press('Enter');
    await button(studio, 'Add Component type').press('Enter');
    const path = designPath(studio);
    await path.getByText('Design path', { exact: true }).click();
    await button(path, /^Components Not started/).press('Enter');
    await expect(button(studio, 'Add New component')).toBeFocused();
    await expect(button(studio, 'Add elements')).toHaveAttribute('aria-expanded', 'false');
  });
});
