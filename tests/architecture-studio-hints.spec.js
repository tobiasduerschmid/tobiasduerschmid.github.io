// Concept help (js/architecture-studio/editor-hints.mjs, concepts.mjs): a "?" beside a label, heading, group or table
// opens a short explanation of the concept, as a non-modal popover that the pointer, the keyboard and Escape operate.
const { test, expect } = require('@playwright/test');
const {
  chooseView, menuToggle, openMenu, openStudio, showProperties, showText, useDarkMode, viewControl,
} = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const help = (area, name) => button(area, `Explain ${name}`);
/** The open explanation, a group named for its concept. */
const explanation = (page, name) => page.getByRole('group', { name, exact: true });
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

async function selectComponent(studio, name) {
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), name).click();
  return showProperties(studio);
}

async function newScenario(studio) {
  await chooseView(studio, 'Requirements');
  const requirements = studio.getByRole('region', { name: 'Requirements', exact: true });
  await button(requirements, '+ Quality attribute scenario').click();
  await expect(requirements.getByRole('heading', { name: 'New quality attribute scenario', exact: true })).toBeVisible();
  return requirements;
}

test('a concept’s ? opens its explanation by pointer and closes on a second press or a press elsewhere', async ({ page }) => {
  const studio = await openStudio(page);
  const properties = await selectComponent(studio, 'receiver');
  const trigger = help(properties, 'Waiting capacity');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(explanation(page, 'Waiting capacity')).toContainText('rejected as queue full');
  await trigger.click();
  await expect(explanation(page, 'Waiting capacity')).toHaveCount(0);
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.click();
  await properties.getByRole('heading', { name: 'receiver', exact: true }).click();
  await expect(explanation(page, 'Waiting capacity')).toHaveCount(0);
  // Only reading happened: nothing to undo.
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('the keyboard opens an explanation, Tab reaches its reading link, and Escape closes only the explanation', async ({ page }) => {
  const studio = await openStudio(page);
  const properties = await selectComponent(studio, 'receiver');
  const trigger = help(properties, 'Component type');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const shown = explanation(page, 'Component type');
  await expect(shown).toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Tab');
  const link = shown.getByRole('link', { name: /^Read more in the SE Book: Software Architecture: Architectural Views/ });
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('target', '_blank');
  const chapter = await page.request.get(await link.getAttribute('href'));
  expect(chapter.ok()).toBe(true);
  expect(await chapter.text()).toContain('id="architectural-views"');

  await page.keyboard.press('Escape');
  await expect(shown).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  // The Escape went to the explanation, not to the Properties around it.
  await expect(properties.getByLabel('Waiting capacity', { exact: true })).toBeVisible();
});

test('one explanation is open at a time', async ({ page }) => {
  const studio = await openStudio(page);
  const properties = await selectComponent(studio, 'receiver');
  await help(properties, 'Assigned host').click();
  await help(properties, 'Waiting capacity').click();
  await expect(explanation(page, 'Waiting capacity')).toBeVisible();
  await expect(explanation(page, 'Assigned host')).toHaveCount(0);
  await expect(help(properties, 'Assigned host')).toHaveAttribute('aria-expanded', 'false');
});

test('a select’s explanation also explains the option chosen in it', async ({ page }) => {
  const studio = await openStudio(page);
  const requirements = await newScenario(studio);
  const measure = requirements.getByLabel('Response measure', { exact: true });
  await measure.selectOption({ label: 'Throughput' });
  await help(requirements, 'Response measure').click();
  const shown = explanation(page, 'Response measure');
  await expect(shown.getByText('Throughput', { exact: true })).toBeVisible();
  await expect(shown).toContainText('offered rate');
  await page.keyboard.press('Escape');
  await measure.selectOption({ label: 'Mean time to repair' });
  await help(requirements, 'Response measure').click();
  await expect(shown.getByText('Mean time to repair', { exact: true })).toBeVisible();
  await expect(shown).not.toContainText('offered rate');
});

test('an explanation longer than its room scrolls to its last line with the wheel', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 620 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const requirements = studio.getByRole('region', { name: 'Requirements', exact: true });
  await help(requirements, 'Quality attribute scenario').first().click();
  const panel = page.locator('.studio-concept-popover:popover-open');
  await expect(panel).toBeVisible();
  const overflow = () => panel.evaluate(node => node.scrollHeight - node.clientHeight);
  expect(await overflow(), 'the explanation of six parts does not fit this window').toBeGreaterThan(40);
  await panel.hover();
  // Several wheel moves, each followed by a frame, as a person scrolls: every scroll places the explanation again.
  for (let move = 0; move < 12; move += 1) {
    await page.mouse.wheel(0, 120);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  await expect.poll(() => panel.evaluate(node => Math.round(node.scrollHeight - node.clientHeight - node.scrollTop)),
    { message: 'scrolled to the end' }).toBeLessThanOrEqual(1);
  const last = panel.locator('dd').last();
  const [end, box] = [await last.boundingBox(), await panel.boundingBox()];
  expect(end.y + end.height, 'the last line is inside the explanation').toBeLessThanOrEqual(box.y + box.height);
  expect(box.y + box.height, 'and inside the window').toBeLessThanOrEqual(620);
});

test('a scenario’s six parts are explained together, and the form’s labels still name their fields', async ({ page }) => {
  const studio = await openStudio(page);
  const requirements = await newScenario(studio);
  await help(requirements, 'Quality attribute scenario').last().click();
  const parts = explanation(page, 'Quality attribute scenario').getByRole('term');
  await expect(parts).toHaveText(['Source of stimulus', 'Stimulus', 'Environment', 'Affected artifact', 'Expected response', 'Response measure']);
  for (const part of ['Source of stimulus', 'Stimulus', 'Environment', 'Affected artifact', 'Expected response']) {
    await expect(requirements.getByLabel(part, { exact: true })).toBeEditable();
    // One "?" for the group: none beside each part, and none inside a label.
    await expect(help(requirements, part)).toHaveCount(0);
  }
  await expect(requirements.locator('label').getByRole('button')).toHaveCount(0);
  await a11yCheckpoint(page, 'scenario form with its explanation open', audit);
});

for (const { label, viewport, hasTouch } of [
  { label: 'a 1440 × 900 window', viewport: { width: 1440, height: 900 }, hasTouch: false },
  { label: 'a 390 × 844 phone', viewport: { width: 390, height: 844 }, hasTouch: true },
]) {
  for (const dark of [false, true]) {
    test.describe(`${label}${dark ? ', dark mode' : ''}`, () => {
      test.use({ viewport, hasTouch, isMobile: hasTouch });
      test('the longest explanation and a field’s explanation stay inside the screen', async ({ page }) => {
        const studio = await openStudio(page);
        if (dark) await useDarkMode(page);
        const requirements = await newScenario(studio);
        const group = help(requirements, 'Quality attribute scenario').last();
        await group.click();
        await expect(explanation(page, 'Quality attribute scenario')).toBeInViewport({ ratio: 1 });
        await group.click();
        await requirements.getByLabel('Response measure', { exact: true }).scrollIntoViewIfNeeded();
        await help(requirements, 'Response measure').click();
        await expect(explanation(page, 'Response measure')).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
        await expect(explanation(page, 'Response measure')).toHaveCount(0);
      });
    });
  }
}

test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a tap opens an explanation in the Properties sheet and a second tap closes it', async ({ page }) => {
    const studio = await openStudio(page);
    const properties = await selectComponent(studio, 'receiver');
    const trigger = help(properties, 'Waiting capacity');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.tap();
    await expect(explanation(page, 'Waiting capacity')).toBeInViewport({ ratio: 1 });
    await trigger.tap();
    await expect(explanation(page, 'Waiting capacity')).toHaveCount(0);
  });
});

test('every ? is a target of at least 24 by 24 pixels, and print leaves the ? and explanations out', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Workloads');
  await button(studio, 'contact').click();
  const properties = await showProperties(studio);
  const triggers = properties.getByRole('button', { name: /^Explain / });
  expect(await triggers.count()).toBeGreaterThan(5);
  for (const trigger of await triggers.all()) {
    if (!await trigger.isVisible()) continue;
    const box = await trigger.boundingBox();
    expect(box.width, await trigger.getAttribute('aria-label')).toBeGreaterThanOrEqual(24);
    expect(box.height, await trigger.getAttribute('aria-label')).toBeGreaterThanOrEqual(24);
  }
  await help(properties, 'Arrival pattern').click();
  await expect(explanation(page, 'Arrival pattern')).toBeVisible();
  await a11yCheckpoint(page, 'workload properties with an explanation open', audit);
  await page.emulateMedia({ media: 'print' });
  await expect(help(properties, 'Arrival pattern')).toBeHidden();
  await expect(explanation(page, 'Arrival pattern')).toBeHidden();
});

test('a connector’s type, roles and delay are explained in its Properties', async ({ page }) => {
  const studio = await openStudio(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'Dispatch: receiver.dispatch to decoder1.decode').click();
  const properties = await showProperties(studio);
  await expect(help(properties, 'Transfer delay (ms)')).toBeVisible();
  await expect(help(properties, 'Roles and attachments').first()).toBeVisible();
  await help(properties, 'Connector type').click();
  const shown = explanation(page, 'Connector type');
  await expect(shown.getByText('Dispatch', { exact: true })).toBeVisible();
  await expect(shown).toContainText('routing policy');
  await a11yCheckpoint(page, 'connector properties with an explanation open', audit);
});

test('the open view is explained beside the views, and Results explain their sections and tables', async ({ page }) => {
  const studio = await openStudio(page);
  // The ? beside the views explains the open one.
  await chooseView(studio, 'Deployment');
  await help(studio, 'the open view').click();
  await expect(explanation(page, 'the open view').getByText('Deployment', { exact: true })).toBeVisible();
  await expect(explanation(page, 'the open view')).toContainText('allocation view');
  await page.keyboard.press('Escape');
  await button(studio, 'Run simulation').click();
  await chooseView(studio, 'Results');
  const results = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(results.getByRole('heading', { name: 'Workload outcomes', exact: true })).toBeVisible();
  // A table's ? stands beside it and leaves its name alone.
  await expect(results.getByRole('table', { name: 'Host utilization', exact: true })).toBeVisible();
  await help(results, 'Host utilization').click();
  await expect(explanation(page, 'Host utilization').getByRole('term')).toHaveText(['Utilization', 'Availability in this run', 'Long-run availability']);
  await page.keyboard.press('Escape');
  await help(results, 'Risks and nonrisks').click();
  await expect(explanation(page, 'Risks and nonrisks').getByRole('term')).toHaveText(['Risk', 'Nonrisk', 'Sensitivity point', 'Tradeoff point']);
  await a11yCheckpoint(page, 'results with an explanation open', audit);
});

test('in the Studio’s full screen, Escape closes the explanation and keeps the full screen', async ({ page }) => {
  const studio = await openStudio(page);
  await button(studio, 'Full screen').click();
  const exit = button(studio, 'Exit full screen');
  await expect(exit).toBeVisible();
  const properties = await selectComponent(studio, 'receiver');
  await help(properties, 'Waiting capacity').click();
  await expect(explanation(page, 'Waiting capacity')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(explanation(page, 'Waiting capacity')).toHaveCount(0);
  await expect(exit).toBeVisible();
});

test('the toolbar, text, style, tactic, comparison and review help keep their explanations', async ({ page }) => {
  const studio = await openStudio(page);
  async function read(name, content) {
    const trigger = help(studio, name);
    await trigger.click();
    await expect(explanation(page, name)).toContainText(content);
    await page.keyboard.press('Escape');
    await expect(explanation(page, name)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  await read('simulation', /seed/i);
  await read('diagram connections', /compatible input port/i);
  await chooseView(studio, 'Workloads');
  await button(studio, 'contact').click();
  await read('completion deadlines', /horizon/i);
  await showText(studio);
  await read('DSL suggestions', /Apply text/i);
  await openMenu(studio);
  await button(studio, 'Styles and tactics').click();
  await read('style checks', /roles/i);
  await read('tactic experiments', /before and after/i);
  await openMenu(studio);
  await button(studio, 'Compare versions').click();
  await read('comparing versions', /reference version’s run settings/i);
  await openMenu(studio);
  await button(studio, 'Architecture review').click();
  await read('architecture review records', /stakeholder.*measured output/i);
});

test.describe('touchscreen help', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 720 } });
  test('physical link help fits a narrow screen and dismisses by tap, including in dark mode', async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
    const studio = await openStudio(page);
    await menuToggle(studio).tap();
    await studio.getByLabel('Example design', { exact: true }).selectOption('network');
    await button(studio, 'Load example').tap();
    await chooseView(studio, 'Deployment');
    await (await viewControl(studio, 'Network settings')).tap();
    const trigger = help(studio, 'physical link timing').first();
    await trigger.tap();
    const shown = explanation(page, 'physical link timing');
    await expect(shown).toContainText(/1,000 bytes.*1 Mbps.*8 ms/i);
    await expect(shown).toBeInViewport({ ratio: 1 });
    await a11yCheckpoint(page, 'physical link help at 320px dark', audit);
    await trigger.tap();
    await expect(shown).toHaveCount(0);
  });
});
