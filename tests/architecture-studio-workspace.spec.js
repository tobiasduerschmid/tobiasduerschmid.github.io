const { expect, test } = require('@playwright/test');
const { chooseView, openMenu, showText, viewButton } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });

async function openStudio(page) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  return studio;
}

async function loadExample(studio, id, title) {
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption(id);
  await button(studio, 'Load example').click();
  await expect(studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

test('Find brings an off-screen instance into view and follows it to its device and back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const studio = await openStudio(page);
  await button(studio, 'Find').click();
  const dialog = studio.getByRole('dialog', { name: 'Find in design', exact: true });
  const query = dialog.getByRole('searchbox', { name: 'Search design', exact: true });
  await expect(query).toBeFocused();
  await query.fill('decoder4');
  await a11yCheckpoint(page, 'Architecture Studio Find dialog', audit);
  await query.press('Enter');
  const decoder = button(canvas(studio), 'decoder4');
  await expect(decoder).toBeFocused();
  await expect(decoder).toBeInViewport();
  await expect(decoder).toHaveAttribute('aria-pressed', 'true');
  await chooseView(studio, 'Deployment');
  await expect(decoder).toBeFocused();
  await expect(properties(studio).getByLabel('Assigned host', { exact: true })).toHaveValue('Compute');
  await button(properties(studio), 'Reveal in Architecture').click();
  await expect(decoder).toBeFocused();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('Find names nested scopes and opens the matching port or device', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'nested', 'Nested processing links');
  const find = button(studio, 'Find');
  await find.click();
  const dialog = studio.getByRole('dialog', { name: 'Find in design', exact: true });
  const query = dialog.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill('no match for this query');
  await expect(dialog.getByRole('status')).toHaveText('No matching elements.');
  await query.press('Escape');
  await expect(find).toBeFocused();

  await find.press('Control+k');
  await expect(query).toBeFocused();
  await query.fill('work.take');
  await button(dialog, /^work\.take Port.*Parcel verification/).click();
  await expect(studio.getByRole('heading', { name: 'Parcel verification', exact: true })).toBeVisible();
  await expect(button(canvas(studio), /take .*input on work/)).toBeFocused();
  await button(properties(studio), 'Reveal in Deployment').click();
  await expect(studio.getByRole('heading', { name: 'Deployment roles for Parcel verification', exact: true })).toBeVisible();
  await expect(button(canvas(studio), 'work')).toBeFocused();

  await find.click();
  await query.fill('physical');
  await button(dialog, /^physical.*Device/).click();
  await expect(button(canvas(studio), 'physical')).toBeFocused();
});

test('Results leads with workload outcomes and opens the intended recorded execution', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'show-cue-call', 'Concert cues · call–return');
  await button(studio, 'Run simulation').click();
  const summary = studio.getByRole('region', { name: 'Workload outcomes', exact: true });
  await expect(summary).toBeVisible();
  const operator = summary.getByRole('article', { name: 'operator-notes', exact: true });
  await expect(operator).toContainText('3 of 3 observed at archive.recorded');
  await expect(operator).toContainText(/On time/);
  await expect(operator, 'three requests are too few for a 95th percentile').not.toContainText(/95% within/);
  const stageCues = summary.getByRole('article', { name: 'stage-cues', exact: true });
  await expect(stageCues.getByRole('list', { name: 'Output milestones' })).toContainText(/display.*1 of 3 on time.*80 ms/);
  await expect(operator.getByRole('list', { name: 'Output milestones' })).toContainText(/display.*Not applicable/);
  const resultPanel = studio.getByRole('region', { name: 'Results', exact: true });
  const headings = await resultPanel.getByRole('heading', { level: 3 }).allTextContents();
  expect(headings[0]).toBe('Workload outcomes');
  await button(operator, 'View execution for operator-notes').click();
  const sequences = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  await expect(sequences.getByRole('heading', { name: 'Execution sequences' })).toBeFocused();
  await expect(sequences.getByRole('status')).toContainText('Workload operator-notes');
});

test('Run readiness guides a blank design to the editors that unblock its first run', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  await button(studio, 'New design').click();
  await expect(studio.getByRole('heading', { name: 'Untitled architecture', exact: true })).toBeVisible();

  const readiness = studio.getByRole('group', { name: 'Run readiness', exact: true });
  await readiness.getByText('Run readiness', { exact: true }).click();
  await button(readiness, 'Place a component').click();
  const addComponent = button(studio, 'Add New component');
  await expect(addComponent).toBeFocused();
  await addComponent.press('Enter');

  await readiness.getByText('Run readiness', { exact: true }).click();
  await button(readiness, /add at least one workload/i).click();
  const addArrival = button(studio, 'Add Workload');
  await expect(addArrival).toBeFocused();
  await addArrival.press('Enter');
  await expect(readiness).toContainText('Ready to run');
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('region', { name: 'Workload outcomes', exact: true })).toContainText('8 of 8 observed');
});

test.describe('the view order follows the method', () => {
  const order = ['Requirements', 'Components', 'Architecture', 'Availability', 'Deployment', 'Workloads', 'Results'];
  const viewNames = studio => studio.getByRole('group', { name: 'Studio views', exact: true }).getByRole('button').allInnerTexts();

  test('the views read Requirements, Components, Architecture, Availability, Deployment, Workloads, Results', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    const studio = await openStudio(page);
    expect(await viewNames(studio)).toEqual(order);
  });

  for (const [where, viewport] of [['the folded View list', { width: 1024, height: 768 }], ['the phone View list', { width: 320, height: 720 }]]) {
    test(`${where} has the same order`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const studio = await openStudio(page);
      const fold = button(studio, 'View: Architecture');
      await fold.click();
      await expect(fold).toHaveAttribute('aria-expanded', 'true');
      expect(await viewNames(studio)).toEqual(order);
    });
  }

  test('the Components view is titled Components and its diagrams lead back to it', async ({ page }) => {
    const studio = await openStudio(page);
    await chooseView(studio, 'Components');
    await expect(studio.getByRole('heading', { level: 2, name: 'Components', exact: true })).toBeVisible();
    await showText(studio);
    await expect(studio.getByRole('region', { name: 'Components as text', exact: true })).toBeVisible();
    await showText(studio, false);
    await button(canvas(studio), 'Open Decoder behavior').press('Enter');
    await expect(button(canvas(studio), 'decode'), 'the type’s behavior shows its input').toBeVisible();
    await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Components').press('Enter');
    await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
    await expect(studio.getByRole('heading', { level: 2, name: 'Components', exact: true })).toBeVisible();
  });

  test('the Menu’s form of the components is Component forms, beside Deployment forms and Workload forms', async ({ page }) => {
    const studio = await openStudio(page);
    await openMenu(studio);
    const forms = studio.getByRole('group', { name: 'Model forms', exact: true });
    await expect(forms.getByRole('button')).toHaveText(['Component forms', 'Connections', 'Deployment forms', 'Workload forms', 'Model DSL']);
    await button(forms, 'Component forms').click();
    await expect(studio.getByRole('heading', { level: 2, name: 'Component forms', exact: true })).toBeVisible();
  });
});
