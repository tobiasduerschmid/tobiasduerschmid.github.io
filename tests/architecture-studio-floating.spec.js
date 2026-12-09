const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { canvasTool, chooseView, contrastRatio, menuToggle, newDesign, openMenu, openStudio, paletteTool, setAutoRun, viewButton } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (root, name) => root.getByRole('button', { name, exact: true });
const menuButton = studio => menuToggle(studio);

test('the workspace fills the window below the site bar in the book page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const siteBar = await page.getByRole('navigation', { name: 'Main navigation' }).boundingBox();
  const top = siteBar.y + siteBar.height;

  await expect.poll(() => studio.boundingBox()).toEqual({ x: 0, y: top, width: 1280, height: 800 - top });
  // The page keeps its heading for screen readers and the outline; the design name is the visible title.
  const heading = page.getByRole('heading', { level: 1, name: 'Architecture Studio', exact: true });
  await expect(heading).toBeAttached();
  const box = await heading.boundingBox();
  expect({ width: box.width, height: box.height }).toEqual({ width: 1, height: 1 });
});

test('the Menu holds the project, the analysis views, the forms and the book', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');
  await expect(button(studio, 'Load example')).toBeHidden();

  await openMenu(studio);
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Load example', 'Styles and tactics', 'Model DSL']) await expect(button(studio, name)).toBeVisible();
  await expect(studio.getByText('Book contents', { exact: true })).toBeVisible();
  await expect(studio.getByRole('checkbox', { name: 'Toggle dark mode' })).toBeAttached();
  await expect(studio.getByText('Dark Mode', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio menu', audit);

  await page.keyboard.press('Escape');
  await expect(button(studio, 'Load example')).toBeHidden();
  await expect(menuButton(studio)).toBeFocused();
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');

  await openMenu(studio, 'Styles and tactics');
  await expect(button(studio, 'Load example')).toBeHidden();
  await expect(studio.getByRole('heading', { name: 'Styles and tactics', exact: true })).toBeVisible();
});

test('a press outside the Menu closes it', async ({ page }) => {
  const studio = await openStudio(page);
  await openMenu(studio);
  // The open Menu covers the canvas's start; a press on its far end lands outside the Menu.
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const { width } = await canvas.boundingBox();
  await canvas.click({ position: { x: width - 8, y: 8 } });
  await expect(button(studio, 'Load example')).toBeHidden();
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');
});

/** A floating panel, by the `data-studio-float` name the workspace layout gives it. */
const panel = (studio, name) => studio.locator(`[data-studio-float="${name}"]`);
const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('the status line reports saving and the run while Results is available from the view bar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await setAutoRun(studio, false);
  const statusPanel = panel(studio, 'status');
  const viewResults = button(statusPanel, 'View results');
  await button(studio, 'Run simulation').click();
  await expect(statusPanel.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();

  await chooseView(studio, 'Architecture');
  await expect(viewResults).toHaveCount(0);
  await chooseView(studio, 'Results');
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();

  await chooseView(studio, 'Architecture');
  await (await paletteTool(studio, 'Decoder')).click();
  // Saving and the run share the one live region.
  await expect(studio.getByRole('status').filter({ hasText: 'Draft saved in this browser.' })
    .filter({ hasText: 'Design changed. Run the current design for fresh results.' })).toHaveCount(1);
});

test('the design path is a chip that opens its steps', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const path = studio.getByRole('navigation', { name: 'Design path', exact: true });
  const chip = path.getByText('Step 7 of 8: Simulate', { exact: true });
  const step = name => button(path, new RegExp(`^${name} `));
  const stepNames = ['Requirements', 'Component types', 'Architecture', 'Availability', 'Deployment', 'Workload', 'Simulate', 'Improve'];
  await expect(chip).toBeVisible();
  await expect(button(path, 'Run simulation, next step')).toBeVisible();
  await expect(step('Component types'), 'the steps start closed').toBeHidden();

  await chip.click();
  for (const name of stepNames) await expect(step(name)).toBeVisible();
  const steps = await path.getByRole('list').boundingBox();
  const summary = await chip.boundingBox();
  expect(steps.y + steps.height, 'the steps open above the chip').toBeLessThanOrEqual(summary.y);
  await a11yCheckpoint(page, 'Architecture Studio design path steps', audit);

  await page.keyboard.press('Escape');
  await expect(step('Component types')).toBeHidden();
  await expect(chip).toBeVisible();
});

test('a 120-character design name never overlaps the views', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const name = 'R'.repeat(120);
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill(name);
  await button(studio, 'Save design name').click();
  await menuButton(studio).click();
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');

  // Cut short in the Menu panel, the name shows whole in its tooltip.
  await studio.getByRole('heading', { level: 2, name, exact: true }).hover();
  await expect(page.getByRole('tooltip')).toHaveText(name);
  const boxes = [];
  for (const float of await studio.locator('[data-studio-float]').all()) {
    const box = await float.boundingBox();
    if (box && box.width * box.height > 0) boxes.push({ name: await float.getAttribute('data-studio-float'), box });
  }
  expect(boxes.map(({ name: shown }) => shown)).toEqual(expect.arrayContaining(['menu', 'views', 'run', 'path', 'status']));
  for (const [index, first] of boxes.entries()) {
    for (const second of boxes.slice(index + 1)) {
      expect(intersects(first.box, second.box), `${first.name} and ${second.name} overlap`).toBe(false);
    }
  }
  for (const { name: shown, box } of boxes) {
    expect(box.x, `${shown} starts inside the window`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${shown} ends inside the window`).toBeLessThanOrEqual(1280);
  }
});

test('a view’s description lives in About this view and on an empty canvas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const architecture = 'Architecture shows the runtime components of the design and the connections between their ports.';
  const deployment = 'Deployment places component instances on hosts. Instances on a host share its processing lanes and its failures.';
  await expect(studio.getByText(architecture, { exact: true }), 'no description on a canvas with a design').toBeHidden();
  const menu = studio.locator('[data-studio-menu]');
  await openMenu(studio, 'About this view');
  await expect(menu.getByText(architecture, { exact: true })).toBeVisible();
  await menuButton(studio).click();

  await newDesign(studio);
  await chooseView(studio, 'Deployment');
  await expect(studio.getByRole('heading', { level: 3, name: 'Deployment', exact: true }), 'the empty-canvas card').toBeVisible();
  await expect(studio.getByText(deployment, { exact: true })).toBeVisible();
  // The card sits in the middle of the canvas the panels leave free: between the top row and the bottom row.
  const card = await studio.locator('[data-studio-empty-canvas]').boundingBox();
  const top = Math.max(...await Promise.all(['menu', 'views', 'run'].map(async name => {
    const box = await panel(studio, name).boundingBox();
    return box.y + box.height;
  })));
  const bottom = Math.min(...await Promise.all(['path', 'canvas'].map(async name => (await panel(studio, name).boundingBox()).y)));
  expect(Math.abs(card.y + card.height / 2 - (top + bottom) / 2), 'the card is centred between the rows').toBeLessThan(4);
  await openMenu(studio, 'About this view');
  await expect(menu.getByText(deployment, { exact: true })).toBeVisible();
});

test('the Dark mode button switches the theme and stays in step with the site switch', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const html = page.locator('html');
  const dark = /(^|\s)dark-mode(\s|$)/;
  const theme = button(studio, 'Dark mode');
  await expect(theme).toHaveAttribute('aria-pressed', 'false');

  await theme.click();
  await expect(html).toHaveClass(dark);
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await openMenu(studio);
  const siteSwitch = studio.getByRole('checkbox', { name: 'Toggle dark mode' });
  await expect(siteSwitch).toBeChecked();
  // The site's switch is a styled label around a hidden checkbox: a student presses the label.
  await siteSwitch.locator('xpath=..').click();
  await expect(siteSwitch).not.toBeChecked();
  await expect(html).not.toHaveClass(dark);
  await expect(theme).toHaveAttribute('aria-pressed', 'false');

  await menuButton(studio).click();
  await theme.click();
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  const reloaded = await openStudio(page);
  await expect(html).toHaveClass(dark);
  await expect(button(reloaded, 'Dark mode')).toHaveAttribute('aria-pressed', 'true');
});

test('a problem names its element and shows it, above the status line', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const diagnostics = panel(studio, 'diagnostics');
  const empty = await diagnostics.boundingBox();
  expect(empty === null || empty.width * empty.height === 0, 'no problems, no panel').toBe(true);

  await openMenu(studio, 'Model DSL');
  const source = studio.getByLabel('Model DSL source', { exact: true });
  const model = await studioFiles.readDesign(await source.inputValue());
  model.types.find(type => type.id === 'Decoder').inputs.push({ id: 'input1', event: 'Frame' });
  model.connections.push({ id: 'spare', from: 'receiver.dispatch', to: 'decoder4.input1', mode: 'dispatch', delayMs: 0 });
  await source.fill(await studioFiles.writeDesign(model));
  await button(studio, 'Apply DSL model').click();
  await chooseView(studio, 'Architecture');
  await button(studio, 'Run simulation').click();

  const alert = diagnostics.getByRole('alert');
  await expect(alert).toContainText('decoder4.input1');
  const shown = await diagnostics.boundingBox();
  const status = await panel(studio, 'status').boundingBox();
  expect(shown.y + shown.height, 'the problem sits above the status line').toBeLessThanOrEqual(status.y);
  await button(alert, /^Show /).click();
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, /receiver\.dispatch to decoder4\.input1/i)).toBeFocused();
});

/**
 * The boxes of the shown floating panels, by name. The selection toolbar is left out: it belongs to the selected card
 * and moves with it, so the canvas does not keep its work clear of it (its own tests check it beside its card).
 */
async function panelBoxes(studio) {
  const boxes = [];
  for (const float of await studio.locator('[data-studio-float]:not([data-studio-float="selection"])').all()) {
    const box = await float.boundingBox();
    // A visually hidden live region (1 × 1 px) covers nothing.
    if (box && box.width * box.height > 1) boxes.push({ name: await float.getAttribute('data-studio-float'), box });
  }
  return boxes;
}

test('at 640 × 400 (1280 px at 200 % zoom) the panels never overlap or break a label', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  const studio = await openStudio(page);
  const boxes = await panelBoxes(studio);
  for (const [index, first] of boxes.entries()) {
    for (const second of boxes.slice(index + 1)) {
      expect(intersects(first.box, second.box), `${first.name} and ${second.name} overlap`).toBe(false);
    }
  }
  // At 640 px the phone layout's one top bar holds the Menu, the View menu, Run and Full screen; Find heads the Menu.
  const top = studio.locator('.studio-float-row-top');
  const controls = [menuButton(studio), button(top, 'View: Architecture'), button(top, 'Run simulation'), button(top, 'Full screen')];
  for (const control of controls) {
    const name = await control.evaluate(element => element.getAttribute('aria-label') || element.textContent.trim());
    const lines = await control.evaluate(element => {
      const style = getComputedStyle(element);
      return element.getBoundingClientRect().height / parseFloat(style.lineHeight);
    });
    expect(lines, `${name} keeps its label on one line`).toBeLessThan(2);
    const { x, width } = await control.boundingBox();
    expect(x + width, `${name} stays inside the window`).toBeLessThanOrEqual(640);
  }
  await openMenu(studio);
  await expect(button(studio.locator('[data-studio-menu]'), 'Find')).toBeInViewport({ ratio: 1 });
});

test('on a short window the panels leave the canvas and a focused card in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const card = button(canvas, 'receiver');
  await card.focus();
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  const frame = await studio.boundingBox();
  const shown = await card.boundingBox();
  expect(shown.y, 'the card is inside the Studio frame').toBeGreaterThanOrEqual(frame.y);
  expect(shown.y + shown.height).toBeLessThanOrEqual(frame.y + frame.height);
  for (const { name, box } of await panelBoxes(studio)) {
    expect(intersects(box, shown), `the ${name} panel covers the focused card`).toBe(false);
  }
});

for (const size of [{ width: 700, height: 600 }, { width: 1280, height: 800 }]) {
  test(`at ${size.width} × ${size.height} a focused card comes into view clear of the panels`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
    // Down to decoder4, up to decoder1, then to receiver: each focus brings the card clear of every panel.
    for (const name of ['decoder4', 'decoder1', 'receiver']) {
      const card = button(canvas, name);
      await card.focus();
      await expect(card).toBeFocused();
      await expectClearOfPanels(studio, card, `focused ${name}`);
    }
  });
}

/** The relay's component instances, whose cards the canvas names after them. */
const relayCards = ['receiver', 'decoder1', 'decoder2', 'decoder3', 'decoder4', 'forwarder', 'archive', 'alerts'];

/** Expect `element` to lie inside the window and outside every shown floating panel. */
async function expectClearOfPanels(studio, element, what) {
  const box = await element.boundingBox();
  const viewport = studio.page().viewportSize();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height,
    `${what} is inside the window`).toBe(true);
  for (const { name, box: shown } of await panelBoxes(studio)) {
    expect(intersects(shown, box), `${what} is under the ${name} panel`).toBe(false);
  }
}

test('Fit keeps the diagram clear of every panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await (await canvasTool(studio, 'Fit diagram')).click();
  for (const name of relayCards) await expectClearOfPanels(studio, button(canvas, name), `the ${name} card`);
});

test('keyboard focus, Find and selection never leave an element under a panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const canvasPanel = panel(studio, 'canvas');
  const covered = async () => {
    const shown = await canvasPanel.boundingBox();
    for (const name of relayCards) {
      const box = await button(canvas, name).boundingBox();
      if (box && intersects(box, shown)) return name;
    }
    return undefined;
  };
  // Pan the diagram right and down until a card lies under the canvas panel at the bottom right.
  for (let step = 0; step < 12 && !await covered(); step += 1) {
    await (await canvasTool(studio, step % 2 ? 'Pan up' : 'Pan left')).click();
  }
  const hidden = await covered();
  expect(hidden, 'a card is under the canvas panel').toBeDefined();
  await canvasPanel.getByLabel('More canvas actions', { exact: true }).click();

  // Tab from the canvas to that card: it comes out from under the panel.
  await canvas.focus();
  const target = button(canvas, hidden);
  for (let presses = 0; presses < 120 && !await target.evaluate(card => card === document.activeElement); presses += 1) {
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
  await expectClearOfPanels(studio, target, `the tabbed-to ${hidden} card`);

  // Find shows its element clear of the panels too.
  await (await canvasTool(studio, 'Pan left')).click();
  await canvasPanel.getByLabel('More canvas actions', { exact: true }).click();
  await button(studio, 'Find').click();
  const query = studio.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill('alerts');
  await query.press('Enter');
  const alerts = button(canvas, 'alerts');
  await expect(alerts).toBeFocused();
  await expectClearOfPanels(studio, alerts, 'the found alerts card');
});

test('Hide panels shows the bare canvas and Show panels brings them back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const before = (await panelBoxes(studio)).map(({ name }) => name);
  expect(before).toEqual(expect.arrayContaining(['menu', 'views', 'run', 'path', 'canvas']));

  await (await canvasTool(studio, 'Hide panels')).click();
  const show = button(studio, 'Show panels');
  await expect(show).toBeFocused();
  await expect.poll(async () => (await panelBoxes(studio)).map(({ name }) => name)).toEqual(['show-panels']);
  await expect(button(studio, 'Run simulation')).toBeHidden();

  await page.keyboard.press('ControlOrMeta+Backslash');
  await expect(show).toBeHidden();
  await expect.poll(async () => (await panelBoxes(studio)).map(({ name }) => name)).toEqual(before);
  await expect(button(studio, 'Hide panels'), 'focus returns to the control that hid them').toBeFocused();

  // In a text field the shortcut types; on the canvas it hides the panels again.
  await openMenu(studio);
  const name = studio.getByLabel('Design name', { exact: true });
  await name.press('ControlOrMeta+Backslash');
  await expect(button(studio, 'Run simulation')).toBeVisible();
  await page.keyboard.press('Escape');
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'receiver').press('ControlOrMeta+Backslash');
  await expect(show).toBeFocused();
  await expect(button(studio, 'Run simulation')).toBeHidden();
  await show.click();
  await expect(button(studio, 'Run simulation')).toBeVisible();
});

test('resizing the window keeps Fit and focus clear of the panels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder2').click();
  await openMenu(studio);

  await page.setViewportSize({ width: 1024, height: 768 });
  // The keyboard leaves the Menu open, as a press outside it would not.
  await (await canvasTool(studio, 'Fit diagram')).press('Enter');
  for (const name of relayCards) await expectClearOfPanels(studio, button(canvas, name), `the ${name} card`);
  await expect(button(studio, 'Load example'), 'the Menu stays open').toBeVisible();
  const menu = await studio.locator('[data-studio-menu]').boundingBox();
  expect(menu.x + menu.width <= 1024 && menu.y + menu.height <= 768, 'the Menu stays inside the window').toBe(true);
  await button(canvas, 'decoder2').focus();
  await expectClearOfPanels(studio, button(canvas, 'decoder2'), 'the focused decoder2 card');
});

test('inside a behavior the scope panel leads back along a breadcrumb', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const scope = panel(studio, 'scope');
  await expect(scope.getByRole('navigation', { name: 'Scope', exact: true }), 'no breadcrumb at the top level').toHaveCount(0);

  await button(canvas, 'decoder1').click();
  await button(studio.getByRole('region', { name: 'Properties', exact: true }), 'Open behavior').click();
  const crumbs = scope.getByRole('navigation', { name: 'Scope', exact: true });
  await expect(button(crumbs, 'Back to Architecture')).toBeVisible();
  const title = crumbs.getByRole('heading', { level: 2 });
  await expect(title).toBeVisible();
  const [back, current] = [await button(crumbs, 'Back to Architecture').boundingBox(), await title.boundingBox()];
  expect(back.x + back.width, 'the parent crumb comes first').toBeLessThanOrEqual(current.x);
  await button(crumbs, 'Back to Architecture').click();
  await expect(scope.getByRole('navigation', { name: 'Scope', exact: true })).toHaveCount(0);
});

test('the views fold into a View menu when the top panels have no room', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openStudio(page);
  const views = studio.getByRole('group', { name: 'Studio views', exact: true });
  const fold = button(studio, 'View: Architecture');
  for (const name of ['Architecture', 'Availability', 'Deployment', 'Workloads', 'Components', 'Results']) {
    await expect(button(views, name)).toBeVisible();
  }
  await expect(fold).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(fold).toBeVisible();
  await expect(button(views, 'Deployment')).toBeHidden();
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await button(views, 'Deployment').click();
  await expect(button(studio, 'View: Deployment')).toBeVisible();
  await expect(button(views, 'Deployment')).toBeHidden();
  await expect(button(studio, 'View: Deployment')).toHaveAttribute('aria-expanded', 'false');
  await chooseView(studio, 'Architecture');
  await expect(fold).toBeVisible();
});

// Fix round 1.

/** Break the relay so a run reports a problem in the diagnostics panel above the status line. */
async function showAProblem(studio) {
  await openMenu(studio, 'Model DSL');
  const source = studio.getByLabel('Model DSL source', { exact: true });
  const model = await studioFiles.readDesign(await source.inputValue());
  model.types.find(type => type.id === 'Decoder').inputs.push({ id: 'input1', event: 'Frame' });
  model.connections.push({ id: 'spare', from: 'receiver.dispatch', to: 'decoder4.input1', mode: 'dispatch', delayMs: 0 });
  await source.fill(await studioFiles.writeDesign(model));
  await button(studio, 'Apply DSL model').click();
  await chooseView(studio, 'Architecture');
  await button(studio, 'Run simulation').click();
  await expect(panel(studio, 'diagnostics').getByRole('alert')).toContainText('decoder4.input1');
}

test('when the top row grows in place the panels below it are measured where they end up', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  // The run panel grows taller without anything else changing: the row's inset grows, and the scope panel and the
  // build bar move down below it without resizing.
  await page.addStyleTag({ content: '.architecture-studio [data-studio-float="run"] { padding-block: 3em !important; }' });
  await expect.poll(async () => (await panel(studio, 'run').boundingBox()).height).toBeGreaterThan(100);
  await (await canvasTool(studio, 'Fit diagram')).click();
  const covers = await Promise.all(['scope', 'build', 'notation'].map(name => panel(studio, name).boundingBox()));
  for (const name of relayCards) {
    const box = await button(canvas, name).boundingBox();
    for (const cover of covers.filter(shown => shown && shown.width * shown.height > 1)) {
      expect(intersects(cover, box), `the ${name} card is under a panel that moved`).toBe(false);
    }
  }
});

test('a first look at the relay shows it at 100 %, its start clear of the panels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(studio.getByRole('status', { name: 'Diagram zoom', exact: true })).toHaveText('100%');
  // The drawing's top-left card starts whole and clear of every panel.
  await expectClearOfPanels(studio, button(canvas, 'receiver'), 'the receiver card');
  // The free area's extent: right of the build bar, below the top row, above the bottom row. A card wholly inside it
  // lies under no panel (the Properties card is closed); a card beyond it is reached by panning, Find or Fit.
  await expect.poll(async () => {
    const panels = await panelBoxes(studio);
    const edge = (name, side) => panels.filter(({ name: shown }) => shown === name).map(({ box }) => side(box));
    const viewport = page.viewportSize();
    const free = {
      left: Math.max(...edge('build', box => box.x + box.width)),
      top: Math.max(...['menu', 'views', 'run'].flatMap(name => edge(name, box => box.y + box.height))),
      right: viewport.width,
      bottom: Math.min(...['path', 'status', 'canvas'].flatMap(name => edge(name, box => box.y))),
    };
    const covered = [];
    for (const name of relayCards) {
      const box = await button(canvas, name).boundingBox();
      const inside = box.x >= free.left && box.y >= free.top && box.x + box.width <= free.right && box.y + box.height <= free.bottom;
      if (inside && panels.some(({ box: shown }) => intersects(shown, box))) covered.push(name);
    }
    return covered;
  }, { message: 'no card inside the free area starts under a panel' }).toEqual([]);
});

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`at ${size.width} × ${size.height} the first view is at 100 %, every diagram control at least 24 px`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    // On a phone the zoom readout folds away with the zoom buttons; it still tells the camera's zoom.
    await expect(studio.getByRole('status', { name: 'Diagram zoom', exact: true, includeHidden: true })).toHaveText('100%');
    // The WCAG audit's target-size rule (2.5.8) over the canvas's controls, wherever the camera leaves them.
    const small = await studio.getByRole('region', { name: 'Diagram canvas', exact: true }).evaluate(canvas => [...canvas.querySelectorAll(
      'a[href], button, input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])',
    )].filter(element => {
      if (element.closest('[disabled], [aria-disabled="true"], [aria-hidden="true"]')) return false;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
        && (rect.width < 24 || rect.height < 24);
    }).map(element => `${element.className} ${element.getAttribute('aria-label') ?? element.textContent.trim()}`));
    expect(small).toEqual([]);
  });
}

test('the views unfold again when the window widens, ahead of the long Run label', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const views = studio.getByRole('group', { name: 'Studio views', exact: true });
  await expect(button(studio, 'View: Architecture')).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const name of ['Architecture', 'Availability', 'Deployment', 'Workloads', 'Components', 'Results']) {
    await expect(button(views, name)).toBeVisible();
  }
  await page.setViewportSize({ width: 1500, height: 900 });
  for (const name of ['Architecture', 'Results']) await expect(button(views, name)).toBeVisible();
  await expect(button(studio, 'View: Architecture')).toBeHidden();
});

test('narrowing the window from 1600 to 800 px folds the views or keeps them whole', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openStudio(page);
  await page.setViewportSize({ width: 800, height: 600 });
  const fold = button(studio, 'View: Architecture');
  await expect.poll(async () => {
    if (await fold.isVisible()) return 'folded';
    const box = await panel(studio, 'views').boundingBox();
    for (const name of ['Architecture', 'Availability', 'Deployment', 'Workloads', 'Components', 'Results']) {
      const view = await button(studio.getByRole('group', { name: 'Studio views', exact: true }), name).boundingBox();
      if (!view || view.x < box.x || view.x + view.width > box.x + box.width) return `${name} is cut off`;
    }
    return 'whole';
  }, { message: 'no view button is cut off' }).toMatch(/^(folded|whole)$/);
});

test('with the panels hidden the status line still speaks and problems still show', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await (await canvasTool(studio, 'Hide panels')).click();
  await button(canvas, /forwarder\.alert to alerts\.notify/).press('Enter');
  await page.keyboard.press('Delete');
  await expect(panel(studio, 'status').getByRole('status')).toContainText('Draft saved in this browser.');
  const gesture = studio.locator('[data-studio-diagram-status]');
  await expect(gesture).toHaveAttribute('role', 'status');
  expect(await gesture.evaluate(element => getComputedStyle(element).display), 'the gesture live region stays rendered').not.toBe('none');
  await button(studio, 'Show panels').click();
  await showAProblem(studio);
  await button(canvas, 'receiver').press('ControlOrMeta+Backslash');
  await expect(button(studio, 'Show panels')).toBeVisible();
  await expect(panel(studio, 'diagnostics').getByRole('alert'), 'a problem shows with the panels hidden').toBeVisible();
});

test('the top panels sit close to the top, with the style chip beside the design name', async ({ page }) => {
  await page.setViewportSize({ width: 1760, height: 900 });
  const studio = await openStudio(page);
  const frame = await studio.boundingBox();
  const menu = await panel(studio, 'menu').boundingBox();
  expect(menu.y - frame.y, 'the top row sits about 6 px below the site bar').toBeLessThanOrEqual(8);
  const chip = await button(studio, 'Style: none declared').boundingBox();
  expect(chip.x >= menu.x && chip.x + chip.width <= menu.x + menu.width && chip.y >= menu.y && chip.y + chip.height <= menu.y + menu.height,
    'the style chip is in the menu panel').toBe(true);
  const top = Math.max(...await Promise.all(['menu', 'views', 'run'].map(async name => {
    const box = await panel(studio, name).boundingBox();
    return box.y + box.height;
  })));
  const bar = await panel(studio, 'build').boundingBox();
  expect(bar.y - top, 'the build bar starts right under the top row').toBeLessThanOrEqual(8);

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(button(studio, 'Style: none declared'), 'without room the chip waits in the Menu').toBeHidden();
  await openMenu(studio);
  await expect(studio.locator('[data-studio-menu]').getByRole('button', { name: 'Style: none declared', exact: true })).toBeVisible();
});

test('Back to request stays on the canvas after a jump from the results', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  const sequences = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  await button(sequences, 'Next execution').click();
  await button(sequences, 'Show on diagram for receiver.dispatch to decoder2.decode').click();
  const back = button(studio, 'Back to request');
  await expect(back, 'the return link shows without opening the Menu').toBeVisible();
  await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
});

test('view controls waiting in the Menu are counted on the Menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const studio = await openStudio(page);
  const menu = button(studio, 'Menu, 1 view control inside');
  await expect(menu).toBeVisible();
  await expect(menu.locator('[data-studio-menu-count]')).toHaveText('1');
  await menu.click();
  const popover = studio.locator('[data-studio-menu]');
  await expect(popover.getByRole('heading', { level: 2 }).first(), 'This view comes first in the Menu').toHaveText('This view');
  await expect(button(popover, 'Style: none declared')).toBeVisible();

  await page.setViewportSize({ width: 1760, height: 900 });
  await expect(button(studio, 'Menu'), 'with room the chip is beside the name, and nothing is counted').toBeVisible();
});

test('at 1440 × 900 every view of the relay keeps all seven view buttons on the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const views = studio.getByRole('group', { name: 'Studio views', exact: true });
  const names = ['Requirements', 'Components', 'Architecture', 'Availability', 'Deployment', 'Workloads', 'Results'];
  for (const name of names) {
    await chooseView(studio, name);
    await expect(viewButton(studio, name)).toHaveAttribute('aria-pressed', 'true');
    for (const other of names) await expect(button(views, other), `${other} is on the bar in ${name}`).toBeVisible();
  }
});

test('at 1440 × 900 a new blank design keeps all seven view buttons on the bar, Undo and Redo in the canvas panel', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await newDesign(studio);
  await expect(studio.getByRole('group', { name: 'Studio views', exact: true }).getByRole('button')).toHaveCount(7);
  await expect(button(studio.getByRole('group', { name: 'Canvas', exact: true }), 'Undo'), 'Undo stays at hand').toBeVisible();
});

test('a view keeps as many controls beside the name as fit, before the long labels', async ({ page }) => {
  // The widths leave room for the seven view names (Components took the place of the shorter Types).
  await page.setViewportSize({ width: 1650, height: 900 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  const settings = await button(studio, 'Network settings').boundingBox();
  const menuPanel = await panel(studio, 'menu').boundingBox();
  expect(settings.x >= menuPanel.x && settings.x + settings.width <= menuPanel.x + menuPanel.width,
    'Network settings sits beside the design name').toBe(true);

  // Narrower, the views keep their row and a control waits in the Menu: Run keeps its short label.
  await page.setViewportSize({ width: 1550, height: 900 });
  await expect(button(studio, 'Menu, 1 view control inside')).toBeVisible();
  await expect(button(studio.getByRole('group', { name: 'Studio views', exact: true }), 'Deployment')).toBeVisible();
  expect(await button(studio, 'Run simulation').innerText(), 'no long label while a control waits in the Menu').toBe('Run');
});

/**
 * Watch the idle top row for five frames: its state (views folded, controls counted in the Menu) in each frame, how
 * often its panels resized, and the "ResizeObserver loop" errors the window reported meanwhile.
 */
const idleTopRow = page => page.evaluate(async () => {
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const row = document.querySelector('.studio-float-row-top');
  const state = () => {
    const folded = row.querySelector('[data-studio-float="views"]').classList.contains('studio-views-folded');
    return `${folded ? 'folded' : 'unfolded'}, ${row.querySelector('[data-studio-menu-count]').textContent || 0} in the Menu`;
  };
  let loopErrors = 0;
  const countLoopError = event => { if (/ResizeObserver loop/.test(event.message)) loopErrors += 1; };
  window.addEventListener('error', countLoopError);
  // Settle: two frames for the resize that brought the row here.
  await frame();
  await frame();
  let resizes = -1; // A new observer reports each panel's size once on its own.
  const panels = [...row.querySelectorAll('[data-studio-float]')];
  const watcher = new ResizeObserver(() => { resizes += 1; });
  for (const element of panels) watcher.observe(element);
  await frame();
  resizes = 0;
  const states = [];
  for (let index = 0; index < 5; index += 1) {
    await frame();
    states.push(state());
  }
  watcher.disconnect();
  window.removeEventListener('error', countLoopError);
  return { states: [...new Set(states)], resizes, loopErrors };
});

test('the top row settles at every window width, whatever the design name', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openStudio(page);
  const sweep = async nameLength => {
    for (let width = 1100; width <= 1700; width += 10) {
      await page.setViewportSize({ width, height: 900 });
      const { states, resizes, loopErrors } = await idleTopRow(page);
      const at = `${width} px wide, a ${nameLength}-character name`;
      expect(states, `${at}: one state across five frames`).toHaveLength(1);
      expect(resizes, `${at}: the idle panels keep their size`).toBe(0);
      expect(loopErrors, `${at}: no ResizeObserver loop`).toBe(0);
    }
  };
  await sweep(await studio.locator('[data-studio-title]').innerText().then(name => name.length));

  const longer = 'Telemetry relay with redundant decoders';
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill(longer);
  await button(studio, 'Save design name').click();
  await menuButton(studio).click();
  await sweep(longer.length);
});

test('a focused control that moves into the closed Menu hands focus to the Menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1760, height: 900 });
  const studio = await openStudio(page);
  const chip = button(studio, 'Style: none declared');
  await chip.focus();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(chip).toBeHidden();
  await expect(menuToggle(studio)).toBeFocused();
});

/**
 * Where the canvas paints its grid and the `receiver` card, in client px: the grid's origin and dot spacing, and the
 * card's position measured in grid cells from that origin. A card that rides on the grid keeps the same cell.
 */
async function gridAndCard(canvas) {
  const card = await button(canvas, 'receiver').boundingBox();
  const grid = await canvas.evaluate(element => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    // The dots are the first background layer; the paper colour beneath them has no position.
    const first = value => Number.parseFloat(value.split(',')[0]);
    return {
      x: box.left + element.clientLeft + first(style.backgroundPositionX),
      y: box.top + element.clientTop + first(style.backgroundPositionY),
      size: first(style.backgroundSize),
    };
  });
  return { grid, card, cell: { x: (card.x - grid.x) / grid.size, y: (card.y - grid.y) / grid.size } };
}

test('the grid moves with the diagram when panning and zooming', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const zoom = studio.getByRole('status', { name: 'Diagram zoom', exact: true });
  const before = await gridAndCard(canvas);

  await (await canvasTool(studio, 'Pan right')).click();
  await expect.poll(async () => (await gridAndCard(canvas)).card.x).not.toBeCloseTo(before.card.x, 0);
  const panned = await gridAndCard(canvas);
  expect(panned.grid.x - before.grid.x, 'the grid moves as far as the card').toBeCloseTo(panned.card.x - before.card.x, 0);
  expect(panned.grid.y - before.grid.y).toBeCloseTo(panned.card.y - before.card.y, 0);

  const start = Number.parseFloat(await zoom.textContent());
  await (await canvasTool(studio, 'Zoom in')).click();
  await expect.poll(async () => Number.parseFloat(await zoom.textContent())).not.toBe(start);
  const zoomed = await gridAndCard(canvas);
  const scale = Number.parseFloat(await zoom.textContent()) / 100;
  expect(Math.abs(zoomed.grid.size - 20 * scale), 'the dot spacing follows the zoom').toBeLessThanOrEqual(0.5);
  expect(zoomed.cell.x, 'the card stays on the same grid cell').toBeCloseTo(before.cell.x, 1);
  expect(zoomed.cell.y).toBeCloseTo(before.cell.y, 1);
});

test('the grid moves with the diagram when the empty canvas is dragged', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const before = await gridAndCard(canvas);
  // A point where the press lands on the bare canvas, not on a card, a line or a panel.
  const empty = await canvas.evaluate(element => {
    const box = element.getBoundingClientRect();
    for (let y = box.top + box.height * 0.3; y < box.bottom - 80; y += 17) {
      for (let x = box.left + box.width * 0.2; x < box.right - 120; x += 23) {
        if (document.elementFromPoint(x, y) === element && document.elementFromPoint(x + 70, y + 45) === element) {
          return { x, y };
        }
      }
    }
    return null;
  });
  expect(empty, 'the canvas has a bare spot to drag').not.toBeNull();
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  await page.mouse.move(empty.x + 70, empty.y + 45, { steps: 8 });
  await page.mouse.up();
  const dragged = await gridAndCard(canvas);
  expect(dragged.card.x - before.card.x, 'the drag pans the diagram').toBeCloseTo(70, 0);
  expect(dragged.grid.x - before.grid.x, 'the grid moves as far as the card').toBeCloseTo(70, 0);
  expect(dragged.grid.y - before.grid.y).toBeCloseTo(dragged.card.y - before.card.y, 0);
});

const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const selectionToolbar = (studio, name) => studio.getByRole('group', { name: `${name} actions`, exact: true });

test('selecting a component opens its Properties card and a toolbar beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const card = button(canvas, 'decoder2');
  await card.click();
  await expect(properties(studio)).toBeVisible();
  await expect(properties(studio).getByLabel('Instance ID', { exact: true })).toHaveValue('decoder2');
  const toolbar = selectionToolbar(studio, 'decoder2');
  for (const name of ['Open behavior', 'Duplicate', 'Delete', 'Actions for decoder2']) await expect(button(toolbar, name)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio selection toolbar and Properties card', audit);

  // The card floats at the right; the selected card ends clear of it, with its toolbar just above it.
  const sheet = await properties(studio).boundingBox();
  expect(1280 - (sheet.x + sheet.width), 'Properties floats at the right edge').toBeLessThan(24);
  await expect.poll(async () => intersects(await card.boundingBox(), await properties(studio).boundingBox()),
    'decoder2 ends clear of the Properties card').toBe(false);
  await expect.poll(async () => {
    const [shown, bar] = [await card.boundingBox(), await toolbar.boundingBox()];
    return !intersects(shown, bar) && bar.x < shown.x + shown.width && shown.x < bar.x + bar.width;
  }, 'the toolbar sits beside decoder2 without covering it').toBe(true);

  // The toolbar follows the card when the camera moves.
  const before = await toolbar.boundingBox();
  await (await canvasTool(studio, 'Pan right')).click();
  await expect.poll(async () => (await toolbar.boundingBox()).x - before.x).toBeLessThan(-100);

  // An edge has no toolbar.
  await canvas.getByRole('button', { name: /receiver\.\w+ to decoder2\.\w+/ }).first().click();
  await expect(studio.getByRole('group', { name: /actions$/ })).toHaveCount(0);
});

test('Duplicate and Delete in the selection toolbar act on the selected component', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder2').click();
  await button(selectionToolbar(studio, 'decoder2'), 'Duplicate').click();
  const copy = button(canvas, 'decoder2-copy1');
  await expect(copy).toBeFocused();
  await expect(properties(studio).getByLabel('Instance ID', { exact: true })).toHaveValue('decoder2-copy1');

  await button(selectionToolbar(studio, 'decoder2-copy1'), 'Delete').click();
  await expect(copy).toHaveCount(0);
  await expect(canvas).toBeFocused();
  await button(studio, 'Undo').click();
  await expect(copy).toBeVisible();
});

test('the selection toolbar opens the behavior, as the card’s open control does', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'decoder1').click();
  await button(selectionToolbar(studio, 'decoder1'), 'Open behavior').click();
  await expect(button(panel(studio, 'scope'), 'Back to Architecture')).toBeVisible();
  await expect(studio.getByRole('group', { name: /actions$/ })).toHaveCount(0);
});

test('collapsing the Properties card keeps its heading', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'decoder2').click();
  const collapse = button(properties(studio), 'Collapse properties');
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  await collapse.click();
  await expect(collapse).toHaveAttribute('aria-expanded', 'false');
  await expect(properties(studio).getByLabel('Instance ID', { exact: true })).toBeHidden();
  await expect(properties(studio).getByRole('heading', { name: 'Properties', exact: true })).toBeVisible();
  await collapse.click();
  await expect(properties(studio).getByLabel('Instance ID', { exact: true })).toBeVisible();

  await button(properties(studio), 'Close properties').click();
  await expect(properties(studio)).toBeHidden();
  await expect(studio.getByRole('group', { name: /actions$/ })).toHaveCount(0);
});

test('at 1024 × 640 the open notation key leaves the build bar and its box uncovered', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  const studio = await openStudio(page);
  const build = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  await button(build, 'Connectors').click();
  const box = studio.getByRole('region', { name: 'Connectors', exact: true });
  await expect(box).toBeVisible();
  await studio.getByText('Diagram notation', { exact: true }).filter({ visible: true }).click();
  const key = panel(studio, 'notation');
  await expect(key.locator('p')).toBeVisible();
  await expect.poll(async () => {
    const shown = await key.boundingBox();
    return intersects(shown, await build.boundingBox()) || intersects(shown, await box.boundingBox());
  }, 'the open key covers neither the bar nor its box').toBe(false);
});

/**
 * Select the card `name` from the keyboard (a card under a panel takes no press) and expect its selection toolbar
 * clear of every panel, its Actions button uncovered.
 */
async function expectToolbarClear(studio, name) {
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), name).press('Enter');
  const toolbar = selectionToolbar(studio, name);
  await expect(toolbar).toBeVisible();
  await expect.poll(async () => {
    const shown = await toolbar.boundingBox();
    const covering = [];
    for (const { name, box } of await panelBoxes(studio)) if (intersects(shown, box)) covering.push(name);
    return covering;
  }, 'no panel overlaps the toolbar').toEqual([]);
  const actions = button(toolbar, `Actions for ${name}`);
  await actions.focus();
  expect(await actions.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  }), 'the focused Actions button is uncovered at its centre').toBe(true);
}

test('the selection toolbar of a card beside the Properties card stays clear of every panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // archive sits beside the Properties card.
  await expectToolbarClear(await openStudio(page), 'archive');
});

test('after the page scrolls the selection toolbar still dodges the panels where they are now', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  // The book page is taller than the window: the workspace and its panels scroll together. Scrolled by the page itself,
  // as a wheel over the canvas would pan the diagram instead.
  const scrollBy = async distance => {
    const before = await studio.boundingBox();
    await page.evaluate(by => window.scrollBy(0, by), distance);
    await expect.poll(async () => before.y - (await studio.boundingBox()).y).toBe(distance);
  };
  await scrollBy(200);
  // The Properties card opens with the page scrolled, so the panels are measured there.
  await button(canvas, 'receiver').press('Enter');
  await expect(properties(studio)).toBeVisible();
  await scrollBy(-200);
  // decoder1's toolbar goes above it, where the top row is now; the open card is not measured again.
  await expectToolbarClear(studio, 'decoder1');
});

test('collapsing the Properties card frees a card it covered for the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder2').click();
  const archive = button(canvas, 'archive');
  const topmostAt = locator => locator.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const hit = element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2);
    return hit?.closest('[data-studio-float]')?.dataset.studioFloat ?? (element.contains(hit) ? 'itself' : 'other');
  });
  await expect.poll(() => topmostAt(archive), 'the open card covers archive').toBe('properties');
  const collapse = button(properties(studio), 'Collapse properties');
  await collapse.click();
  await expect.poll(() => topmostAt(archive)).toBe('itself');
  await archive.click();
  await collapse.click();
  await expect(properties(studio).getByLabel('Instance ID', { exact: true })).toHaveValue('archive');
});

test('at 820 × 640 the open notation key ends before the Properties card', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 640 });
  const studio = await openStudio(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'decoder1').click();
  await expect(properties(studio)).toBeVisible();
  await studio.getByText('Diagram notation', { exact: true }).filter({ visible: true }).click();
  const key = panel(studio, 'notation');
  await expect(key.locator('p')).toBeVisible();
  await expect.poll(async () => intersects(await key.boundingBox(), await properties(studio).boundingBox()),
    'the key and the card do not overlap').toBe(false);
});

test('at 700 × 600 every selection toolbar control is uncovered, wrapping where the room is narrow', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const uncovered = control => control.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2));
  });
  for (const name of relayCards) {
    await button(canvas, name).press('Enter');
    const toolbar = selectionToolbar(studio, name);
    await expect(toolbar, `${name} has its toolbar`).toBeVisible();
    for (const control of await toolbar.getByRole('button').all()) {
      const label = await control.getAttribute('aria-label') ?? await control.textContent();
      await expect.poll(() => uncovered(control), `${label} for ${name} is uncovered at its centre`).toBe(true);
    }
  }
});

test('the panels float under the same media query in the stylesheet and in the script', async ({ page }) => {
  await openStudio(page);
  const { script, sheets } = await page.evaluate(async () => {
    const { floatingQuery } = await import('/js/architecture-studio/editor-panels.mjs');
    const media = [...document.styleSheets]
      .filter(sheet => /architecture-studio-(workspace|parts)\.css/.test(sheet.href ?? ''))
      .flatMap(sheet => [...sheet.cssRules].filter(rule => rule instanceof CSSMediaRule && /680px/.test(rule.media.mediaText)
        && /height/.test(rule.media.mediaText) && /:not\(\.studio-panels-in-flow\)/.test(rule.cssText))
        .map(rule => rule.media.mediaText));
    return { script: floatingQuery, sheets: media };
  });
  expect(sheets.length, 'the floating blocks of both stylesheets').toBeGreaterThanOrEqual(2);
  for (const text of sheets) expect(text).toBe(script);
});

/** The edges a sheet keeps between: the lowest bottom of the top row's panels and the highest top of the bottom row's. */
async function sheetRoom(studio) {
  let top = 0;
  let bottom = Infinity;
  for (const row of ['top', 'bottom']) {
    for (const float of await studio.locator(`.studio-float-row-${row} [data-studio-float]`).all()) {
      const box = await float.boundingBox();
      if (!box || box.width * box.height <= 1) continue;
      if (row === 'top') top = Math.max(top, box.y + box.height);
      else bottom = Math.min(bottom, box.y);
    }
  }
  return { top, bottom };
}

/** Whether the diagram takes keyboard focus: behind a sheet it is inert, so its cards cannot. */
async function canvasTakesFocus(studio) {
  const card = button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'receiver');
  await card.focus();
  return card.evaluate(element => element === document.activeElement);
}

test('Results opens as a sheet between the panels and returns to the diagram', async ({ page }) => {
  // Wide enough for the six view buttons, unfolded.
  const width = 1600;
  await page.setViewportSize({ width, height: 900 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  await expect(button(studio, 'Run simulation'), 'Run keeps focus').toBeFocused();
  const sheet = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(sheet.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(panel(studio, 'canvas'), 'the canvas controls step aside').toBeHidden();
  await expect(panel(studio, 'build'), 'the build bar steps aside').toBeHidden();
  await expect(panel(studio, 'status')).toBeVisible();

  const { top, bottom } = await sheetRoom(studio);
  const box = await sheet.boundingBox();
  expect(box.y, 'the sheet starts below the top panels').toBeGreaterThanOrEqual(top);
  expect(box.y + box.height, 'the sheet ends above the bottom panels').toBeLessThanOrEqual(bottom);
  expect(Math.round(box.x), 'the sheet keeps 12 px from the start').toBe(12);
  expect(Math.round(box.x + box.width), 'the sheet keeps 12 px from the end').toBe(width - 12);
  expect(await canvasTakesFocus(studio), 'the diagram behind the sheet is inert').toBe(false);
  await a11yCheckpoint(page, 'Architecture Studio Results sheet', audit);

  await button(sheet, 'Back to the diagram').click();
  await expect(sheet).toBeHidden();
  await expect(viewButtonNamed(studio, 'Architecture')).toBeFocused();
  await expect(viewButtonNamed(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  expect(await canvasTakesFocus(studio)).toBe(true);
  // Back to the diagram is a navigation like any other: the view Back button leads to the sheet again.
  await expect(studio.locator('[data-studio-view-back]')).toHaveAccessibleName('Back to Results');
});

test('Show on the diagram turns on the Results overlay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  const sheet = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await button(sheet, 'Show on the diagram').click();
  await expect(sheet).toBeHidden();
  // At 1280 px the views wait in the View menu, whose button takes focus.
  await expect(studio.getByRole('button', { name: 'View: Architecture', exact: true })).toBeFocused();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await panel(studio, 'canvas').getByText('Overlays', { exact: true }).click();
  await expect(studio.getByRole('checkbox', { name: 'Results', exact: true })).toBeChecked();
});

test('the canvas behind a sheet cannot be reached with Tab', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press('Tab');
    await expect(canvas.locator(':focus'), `Tab ${press + 1} stays off the canvas`).toHaveCount(0);
  }
});

test('Text shows the design as text and back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const text = button(studio, 'Text');
  const source = studio.getByRole('textbox', { name: 'DSL source', exact: true });
  await expect(studio.getByRole('tab')).toHaveCount(0);
  await text.click();
  await expect(source).toBeVisible();
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  await expect(text, 'focus stays on Text').toBeFocused();
  const { top, bottom } = await sheetRoom(studio);
  const box = await studio.getByRole('region', { name: 'Text', exact: true }).boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(top);
  expect(box.y + box.height).toBeLessThanOrEqual(bottom);
  expect(await canvasTakesFocus(studio), 'the diagram behind the text is inert').toBe(false);
  await a11yCheckpoint(page, 'Architecture Studio text sheet', audit);

  await text.click();
  await expect(source).toBeHidden();
  await expect(text).toHaveAttribute('aria-pressed', 'false');
  expect(await canvasTakesFocus(studio)).toBe(true);

  await text.click();
  await button(studio.getByRole('region', { name: 'Text', exact: true }), 'Back to the diagram').click();
  await expect(source).toBeHidden();
  await expect(text).toHaveAttribute('aria-pressed', 'false');
  await expect(text).toBeFocused();
});

test('a sheet opened from the Menu focuses its heading, one from the views keeps focus on its button', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openStudio(page);
  await openMenu(studio, 'Model DSL');
  await expect(studio.getByRole('heading', { name: 'Model DSL', exact: true })).toBeFocused();
  await button(studio.getByRole('region', { name: 'Model DSL', exact: true }), 'Back to the diagram').click();
  await chooseView(studio, 'Results');
  await expect(viewButtonNamed(studio, 'Results')).toBeFocused();
});

test('on a phone a sheet sits in the page flow, and its way back is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  const sheet = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(sheet.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  const back = button(sheet, 'Back to the diagram');
  await back.scrollIntoViewIfNeeded();
  await expect(back).toBeInViewport();
  await back.click();
  await expect(sheet).toBeHidden();
  expect(await canvasTakesFocus(studio)).toBe(true);
});

const viewButtonNamed = (studio, name) => studio.getByRole('group', { name: 'Studio views', exact: true }).getByRole('button', { name, exact: true });

test('at 200 % text in a 1280 × 800 window the top panels never overlap and every control is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await page.addStyleTag({ content: '.architecture-studio { font-size: 200% !important; }' });
  const top = studio.locator('.studio-float-row-top');
  // Measured after the panels settle at the new size: the rows may leave the canvas and sit in the flow (Task 7).
  await expect.poll(async () => (await panelBoxes(studio)).length).toBeGreaterThan(3);
  const boxes = await panelBoxes(studio);
  for (const [index, first] of boxes.entries()) {
    for (const second of boxes.slice(index + 1)) {
      expect(intersects(first.box, second.box), `${first.name} and ${second.name} overlap`).toBe(false);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  const controls = await top.locator('button:visible, summary:visible').all();
  expect(controls.length).toBeGreaterThan(4);
  for (const control of controls) {
    await control.focus();
    await expect(control).toBeFocused();
    const name = (await control.getAttribute('aria-label')) || (await control.textContent()).trim();
    await expect(control, `${name} can be scrolled into view`).toBeInViewport({ ratio: 1 });
    // No clipping: the label fits its control.
    expect(await control.evaluate(element => element.scrollWidth <= element.clientWidth + 1), `${name} shows its whole label`).toBe(true);
  }
});

test('between 760 and 1000 px the design name keeps room to be read', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  const studio = await openStudio(page);
  const name = 'Interplanetary relay with a long descriptive name';
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill(name);
  await button(studio, 'Save design name').click();
  await menuButton(studio).click();
  const title = studio.getByRole('heading', { level: 2, name, exact: true });
  for (let width = 760; width <= 1000; width += 20) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(async () => title.evaluate(element => {
      const em = parseFloat(getComputedStyle(element).fontSize);
      return element.getBoundingClientRect().width / em;
    }), `at ${width} px the name keeps at least 6em`).toBeGreaterThanOrEqual(6);
    for (const control of ['Undo', 'Redo']) await expect(button(studio, control), `${control} at ${width} px`).toBeVisible();
  }
});

test('Show on the diagram waits for a result', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Results');
  const sheet = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(sheet.getByRole('heading', { name: 'Results', exact: true })).toBeVisible();
  await expect(button(sheet, 'Show on the diagram'), 'nothing to show before a run').toBeHidden();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
  await expect(button(sheet, 'Show on the diagram')).toBeVisible();
});

test('Skip to canvas comes first in the workspace and moves focus past the panels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const skip = studio.getByRole('link', { name: 'Skip to canvas', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const shown = async () => (await skip.boundingBox())?.width > 1;
  expect(await shown(), 'the link stays out of sight until it has focus').toBe(false);

  // The link sits just before the first panel: Shift+Tab from the Menu button lands on it.
  await menuButton(studio).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(skip).toBeFocused();
  await expect.poll(shown, 'the focused link shows').toBe(true);
  await expect(skip).toBeInViewport({ ratio: 1 });
  await a11yCheckpoint(page, 'Architecture Studio skip link', audit);

  await page.keyboard.press('Enter');
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(canvas.locator(':focus'), 'the next Tab reaches the diagram').toHaveCount(1);
});

test('each panel is a named group a screen reader can find', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  for (const name of ['Design and menu', 'Views', 'Run', 'Add to Architecture', 'Canvas']) {
    await expect(studio.getByRole('group', { name, exact: true }), name).toBeVisible();
  }
  // The status line shows once it has something to say; its panel is named all along.
  await expect(studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status')).toBeAttached();
  // At 1280 px the views wait folded behind View: Architecture, inside the Views panel.
  await expect(button(studio.getByRole('group', { name: 'Views', exact: true }), 'View: Architecture')).toBeVisible();
  await expect(studio.getByRole('navigation', { name: 'Design path', exact: true })).toBeVisible();
  await expect(studio.getByRole('region', { name: 'Diagram canvas', exact: true })).toBeVisible();
});

/** Leave the browser without element full screen, so Full screen covers the window and Escape is the Studio's. */
const withoutFullscreenApi = page => page.addInitScript(() => {
  delete Element.prototype.requestFullscreen;
  Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
});

test('Esc closes the innermost thing first, full screen last', async ({ page }) => {
  await withoutFullscreenApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const exit = button(studio, 'Exit full screen');
  const enterFullScreen = async () => {
    await button(studio, 'Full screen').click();
    await expect(exit).toBeVisible();
  };
  const escapeLeavesFullScreen = async () => {
    await expect(exit, 'full screen stays while something inside was open').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(studio, 'Full screen')).toBeVisible();
  };
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });

  // The parts boxes: the nested box, then its parent, each returning focus to its opener.
  await enterFullScreen();
  const connectors = button(bar, 'Connectors');
  await connectors.click();
  const catalog = button(studio.getByRole('region', { name: 'Connectors', exact: true }), 'Connector catalog');
  await catalog.click();
  await expect(studio.getByRole('region', { name: 'Connector catalog', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('region', { name: 'Connector catalog', exact: true })).toBeHidden();
  await expect(catalog).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('region', { name: 'Connectors', exact: true })).toBeHidden();
  await expect(connectors).toBeFocused();
  await escapeLeavesFullScreen();

  // A box left open while focus is on a part just placed from it still closes before the full screen.
  await enterFullScreen();
  await button(bar, 'Components').click();
  const types = studio.getByRole('region', { name: 'Components', exact: true });
  await button(types, 'Add Decoder').click();
  await expect(studio.getByRole('region', { name: 'Diagram canvas', exact: true }).locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(types).toBeHidden();
  await escapeLeavesFullScreen();

  // The Menu.
  await enterFullScreen();
  await openMenu(studio);
  await page.keyboard.press('Escape');
  await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');
  await expect(menuButton(studio)).toBeFocused();
  await escapeLeavesFullScreen();

  // A popover: the run readiness list.
  await enterFullScreen();
  const readinessGroup = studio.getByRole('group', { name: 'Run readiness', exact: true });
  await readinessGroup.click();
  await expect(readinessGroup).toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(readinessGroup).not.toHaveAttribute('open', '');
  await escapeLeavesFullScreen();

  // The design path's steps.
  await enterFullScreen();
  const path = studio.getByRole('navigation', { name: 'Design path', exact: true });
  await path.getByText(/^Step \d of 8: /).click();
  await expect(path.getByRole('list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(path.getByRole('list')).toBeHidden();
  await escapeLeavesFullScreen();
});

/** Expect `dialog` shown above everything at its centre, with Tab and Shift+Tab kept inside it. */
async function expectTopmostModal(page, dialog) {
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const centre = [box.x + box.width / 2, box.y + box.height / 2];
  expect(await dialog.evaluate((element, [x, y]) => element.contains(element.ownerDocument.elementFromPoint(x, y)), centre),
    'nothing covers the dialog at its centre').toBe(true);
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect(dialog.locator(':focus'), `${key} keeps focus inside the dialog`).toHaveCount(1);
  }
}

for (const fullScreen of [false, true]) {
  test(`dialogs sit above the panels and close first${fullScreen ? ' in full screen' : ''}`, async ({ page }) => {
    await withoutFullscreenApi(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const studio = await openStudio(page);
    if (fullScreen) await button(studio, 'Full screen').click();
    const exit = button(studio, 'Exit full screen');
    const panelsAsTheyWere = async () => {
      await expect(exit).toBeVisible({ visible: fullScreen });
      for (const name of ['Design and menu', 'Run', 'Canvas']) await expect(studio.getByRole('group', { name, exact: true })).toBeVisible();
    };

    // Replace design, asked after an edit.
    await (await paletteTool(studio, 'Decoder')).click();
    await openMenu(studio, 'New design');
    const replace = page.getByRole('dialog', { name: 'Replace the open design?' });
    await expectTopmostModal(page, replace);
    await page.keyboard.press('Escape');
    await expect(replace).toBeHidden();
    await expect(button(studio, 'New design'), 'focus returns to the Menu item that asked').toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menuButton(studio)).toHaveAttribute('aria-expanded', 'false');
    await panelsAsTheyWere();

    // Find.
    await button(studio.getByRole('group', { name: 'Run', exact: true }), 'Find').click();
    const find = page.getByRole('dialog', { name: 'Find in design' });
    await studio.getByRole('searchbox', { name: 'Search design', exact: true }).fill('decoder');
    await expectTopmostModal(page, find);
    await page.keyboard.press('Escape');
    await expect(find).toBeHidden();
    await panelsAsTheyWere();
  });
}

/**
 * The lines the design name renders on, read from the layout: each line's text, and whether the name is cut short
 * (its text runs past its box) — measured with a Range over each character.
 */
async function renderedNameLines(title) {
  return title.evaluate(element => {
    const text = element.firstChild;
    const lines = [];
    let top;
    for (let index = 0; index < text.length; index += 1) {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      const rect = range.getClientRects()[0];
      if (!rect) continue;
      if (top === undefined || Math.abs(rect.top - top) > 2) {
        lines.push('');
        top = rect.top;
      }
      lines[lines.length - 1] += text.data[index];
    }
    const style = getComputedStyle(element);
    return { lines: lines.map(line => line.trim()), cut: element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight, ellipsis: style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none' };
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 860, height: 700 }]) {
  test(`at ${size.width} × ${size.height} the design name wraps only between words, else ends in an ellipsis`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    const title = studio.getByRole('heading', { level: 2, name: 'Interplanetary Relay', exact: true });
    await expect(title).toBeVisible();
    // The whole name stays in its tooltip (the site keeps a title's text in data-original-title).
    await expect.poll(() => title.evaluate(element => element.title || element.dataset.originalTitle)).toBe('Interplanetary Relay');
    const words = ['Interplanetary', 'Relay'];
    const { lines, cut, ellipsis } = await renderedNameLines(title);
    // Every line but a cut last one holds whole words only; a cut name says so with an ellipsis.
    const whole = lines.slice(0, cut ? -1 : undefined);
    for (const line of whole) for (const word of line.split(/\s+/)) expect(words, `"${line}" breaks inside a word`).toContain(word);
    if (cut) {
      expect(ellipsis, 'a cut name ends in an ellipsis').toBe(true);
      const last = lines.at(-1).split(/\s+/);
      // The cut line starts at a word's start: the first word on it, cut or whole, begins a word of the name.
      expect(words.some(word => word.startsWith(last[0])), `"${lines.at(-1)}" starts inside a word`).toBe(true);
    }
  });
}

/** How far `panel` reaches past its shown controls, at each inline end, in CSS px (padding and border included). */
const slack = panel => panel.evaluate(element => {
  const style = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  const shown = [...element.children].map(child => child.getBoundingClientRect()).filter(rect => rect.width > 0);
  const start = Math.min(...shown.map(rect => rect.left)) - box.left - parseFloat(style.paddingInlineStart) - parseFloat(style.borderInlineStartWidth);
  const end = box.right - Math.max(...shown.map(rect => rect.right)) - parseFloat(style.paddingInlineEnd) - parseFloat(style.borderInlineEndWidth);
  return Math.round(start + end);
});

test('at 1280 × 800 the Run and Menu panels hug their controls, with no empty strip', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const run = studio.getByRole('group', { name: 'Run', exact: true });
  await expect(button(run, 'Run simulation')).toBeVisible();
  await expect.poll(() => slack(run), 'the Run panel is as wide as its controls').toBeLessThanOrEqual(2);
  // The room the Run panel gave up goes to the design name only as far as the name reaches, never to an empty strip.
  await expect.poll(() => slack(studio.getByRole('group', { name: 'Design and menu', exact: true }))).toBeLessThanOrEqual(2);
});

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 720 }]) {
  test(`at ${size.width} × ${size.height} the first view starts at the drawing's top-left, inside the canvas`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
    // On a phone the zoom readout folds away with the zoom buttons; it still tells the camera's zoom.
    await expect(studio.getByRole('status', { name: 'Diagram zoom', exact: true, includeHidden: true })).toHaveText('100%');
    const frame = await canvas.boundingBox();
    const cards = [];
    for (const name of relayCards) cards.push(await button(canvas, name).evaluate(label => label.closest('[data-diagram-node]').getBoundingClientRect().toJSON()));
    expect(Math.min(...cards.map(card => card.top)), 'the topmost card starts inside the canvas').toBeGreaterThanOrEqual(frame.y);
    expect(Math.min(...cards.map(card => card.left)), 'the leftmost card starts inside the canvas').toBeGreaterThanOrEqual(frame.x);
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`at ${size.width} × ${size.height} Skip to canvas keeps the page's address and scroll`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    const skip = studio.getByRole('link', { name: 'Skip to canvas', exact: true });
    const before = { url: page.url(), history: await page.evaluate(() => history.length), scroll: await page.evaluate(() => scrollY) };
    await menuButton(studio).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(studio.getByRole('region', { name: 'Diagram canvas', exact: true })).toBeFocused();
    // The site's handler for in-page links would push the address at once and start a smooth scroll; read the page
    // after two animation frames, by which the scroll has moved.
    const after = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
      resolve({ url: location.href, history: history.length, scroll: scrollY })))));
    expect(after).toEqual(before);
  });
}

test('Esc with focus outside the Studio leaves focus where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const glossary = page.getByRole('contentinfo').getByRole('link', { name: 'Glossary', exact: true });
  await expect(glossary).toBeAttached();
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });

  // An open parts box.
  await button(bar, 'Components').click();
  await expect(studio.getByRole('region', { name: 'Components', exact: true })).toBeVisible();
  await glossary.focus();
  await page.keyboard.press('Escape');
  await expect(glossary, 'a parts box does not pull focus into the Studio').toBeFocused();
  await button(studio.getByRole('region', { name: 'Components', exact: true }), 'Close Components').click();

  // An open popover.
  const readiness = studio.getByRole('group', { name: 'Run readiness', exact: true });
  await readiness.click();
  await expect(readiness).toHaveAttribute('open', '');
  await glossary.focus();
  await page.keyboard.press('Escape');
  await expect(glossary, 'a popover does not pull focus into the Studio').toBeFocused();
});

test('with a parts box and a popover open, Esc closes the one that holds focus first', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  const types = button(bar, 'Components');
  await types.click();
  const box = studio.getByRole('region', { name: 'Components', exact: true });
  await expect(box).toBeVisible();
  const readiness = studio.getByRole('group', { name: 'Run readiness', exact: true });
  await readiness.click();
  await expect(readiness).toHaveAttribute('open', '');
  // Focus inside the popover (its summary): Esc closes the popover, focus stays on its opener, the box stays open.
  const summary = readiness.locator('summary');
  await summary.focus();
  await page.keyboard.press('Escape');
  await expect(readiness).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await expect(box).toBeVisible();
  // Then the spec's order: the box.
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(types).toBeFocused();
});

/** An element's painted edge colour and fill, as the browser computes them. */
const edgeOf = locator => locator.evaluate(element => {
  const style = getComputedStyle(element);
  return { edge: style.borderTopColor, width: Number.parseFloat(style.borderTopWidth), fill: style.backgroundColor };
});

test('panels and cards have a visible edge in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const bar = studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  const box = studio.getByRole('region', { name: 'Components', exact: true });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });

  async function expectVisibleEdges(themeName) {
    await button(canvas, 'decoder1').click();
    await expect(properties).toBeVisible();
    if (!await box.isVisible()) await button(bar, 'Components').click();
    await expect(box).toBeVisible();
    // Every floating surface sits over the canvas; a card sits on it.
    const paper = await canvas.evaluate(element => getComputedStyle(element).backgroundColor);
    const surfaces = {
      'the Menu panel': panel(studio, 'menu'),
      'a parts box': box,
      'the Properties card': properties,
      'a diagram card': button(canvas, 'receiver').locator('xpath=ancestor::*[@data-diagram-node][1]'),
    };
    for (const [what, surface] of Object.entries(surfaces)) {
      const { edge, width, fill } = await edgeOf(surface);
      expect(width, `${themeName}: ${what} draws an edge`).toBeGreaterThanOrEqual(1);
      for (const [against, colour] of [['its own fill', fill], ['the canvas', paper]]) {
        expect(contrastRatio(edge, colour), `${themeName}: ${what}'s edge ${edge} against ${against} ${colour}`)
          .toBeGreaterThanOrEqual(3);
      }
    }
  }

  await expectVisibleEdges('light');
  await page.keyboard.press('Escape');
  await button(studio, 'Dark mode').click();
  await expect(page.locator('html')).toHaveClass(/(^|\s)dark-mode(\s|$)/);
  await expectVisibleEdges('dark');
});

/** The opacity of the canvas grid's dots: the alpha of the dot colour in the canvas's first background layer. */
const gridDotAlpha = canvas => canvas.evaluate(element => {
  const dot = /radial-gradient\(circle,\s*((?:color|rgba?)\([^)]*\))/.exec(getComputedStyle(element).backgroundImage)[1];
  const alpha = /\/\s*([\d.]+)\)$/.exec(dot) ?? /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(dot);
  return alpha ? Number(alpha[1]) : 1;
});

test('the grid fades out as the diagram zooms far out, so the cards stand out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const zoom = studio.getByRole('status', { name: 'Diagram zoom', exact: true });
  await expect(zoom).toHaveText('100%');
  expect(await gridDotAlpha(canvas), 'at 100 % the dots are drawn in full').toBe(1);

  const zoomOut = await canvasTool(studio, 'Zoom out');
  while (Number.parseFloat(await zoom.textContent()) > 30) {
    const shown = await zoom.textContent();
    await zoomOut.click();
    await expect(zoom).not.toHaveText(shown);
  }
  await expect.poll(() => gridDotAlpha(canvas), 'at 30 % and less the dots are gone').toBe(0);
});

/** A point on bare canvas: no card, port, connector, label or panel under it. */
async function bareCanvasPoint(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-studio-viewport]').getBoundingClientRect();
    for (let y = canvas.top + 40; y < canvas.bottom - 40; y += 24) {
      for (let x = canvas.left + 40; x < canvas.right - 40; x += 24) {
        const hit = document.elementFromPoint(x, y);
        if (hit?.closest('[data-studio-viewport]') && !hit.closest('button, a, [data-diagram-node], [data-diagram-edge], [data-diagram-port], [data-diagram-link], [data-studio-float], details, input, select, textarea')) {
          return { x, y };
        }
      }
    }
    return null;
  });
}

test('a press on bare canvas ends the selection, its glow, its toolbar and its Actions menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const card = button(canvas, 'decoder2');
  await card.click();
  const toolbar = selectionToolbar(studio, 'decoder2');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await button(toolbar, 'Actions for decoder2').click();
  const actions = studio.getByRole('menu', { name: /decoder2/ });
  await expect(actions).toBeVisible();

  const spot = await bareCanvasPoint(page);
  expect(spot, 'the relay leaves some bare canvas at 1280 × 800').not.toBeNull();
  await page.mouse.click(spot.x, spot.y);

  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await expect(card.locator('xpath=ancestor-or-self::*[contains(concat(" ", normalize-space(@class), " "), " is-selected ")]')).toHaveCount(0);
  await expect(toolbar).toBeHidden();
  await expect(actions).toBeHidden();
  await expect(properties(studio)).toBeHidden();
});

test('dragging the canvas to pan keeps the selection', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const card = button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'decoder2');
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  const spot = await bareCanvasPoint(page);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x + 60, spot.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(selectionToolbar(studio, 'decoder2')).toBeVisible();
});

/** The status line's live region; a faded message leaves it in place, unseen (a box no wider than 1 px). */
const statusLine = studio => studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status');
const seen = async locator => ((await locator.boundingBox())?.width ?? 0) > 1;

test('a status message fades after five seconds, stays for a screen reader, and stays while hovered', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder2').click();
  await button(selectionToolbar(studio, 'decoder2'), 'Duplicate').click();
  const line = statusLine(studio);
  await expect(line).toContainText('saved');
  expect(await seen(line), 'a new message shows').toBe(true);

  await page.clock.runFor(4000);
  expect(await seen(line), 'still shown before five seconds').toBe(true);
  await page.clock.runFor(1500);
  await expect.poll(() => seen(line), 'faded after five seconds').toBe(false);
  await expect(line, 'the live region keeps the message').toContainText('saved');

  // A new message shows again; hovering it holds it until the pointer leaves.
  await button(studio, 'Undo').click();
  await expect.poll(() => seen(line), 'the next message shows').toBe(true);
  await studio.getByRole('group', { name: 'Status', exact: true }).hover();
  await page.clock.runFor(8000);
  expect(await seen(line), 'hovered, it stays').toBe(true);
  await page.mouse.move(5, 400);
  await page.clock.runFor(5500);
  await expect.poll(() => seen(line), 'it fades once the pointer leaves').toBe(false);
});

test('an instruction for a gesture in progress does not fade', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  await studio.locator('[data-diagram-port]').first().click();
  const cancel = button(studio, 'Cancel gesture');
  await expect(cancel).toBeVisible();
  const instruction = studio.locator('[data-studio-diagram-status]');
  await expect(instruction).toContainText('Choose');
  await page.clock.runFor(10000);
  expect(await seen(instruction), 'the instruction stays while the gesture lasts').toBe(true);
  await cancel.click();
});

test('the Results sheet starts one panel gap below the top row', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  const heading = studio.getByRole('heading', { name: 'Results', exact: true });
  await expect(heading).toBeVisible();
  const sheet = heading.locator('xpath=ancestor::*[@data-studio-panel][1]');
  const rowBottom = Math.max(...await Promise.all(['menu', 'views', 'run'].map(async name =>
    { const box = await studio.locator(`[data-studio-float="${name}"]`).boundingBox(); return box.y + box.height; })));
  await expect.poll(async () => (await sheet.boundingBox()).y - rowBottom).toBeLessThanOrEqual(8);
});

test('the Diagram notation key sits in the bottom row just right of the design path, with its label inside', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const key = studio.locator('[data-studio-float="notation"]');
  const label = key.getByText('Diagram notation', { exact: true });
  await expect(label).toBeVisible();
  const path = studio.locator('[data-studio-float="path"]');
  await expect.poll(async () => {
    const [box, chip] = [await key.boundingBox(), await path.boundingBox()];
    const gap = box.x - (chip.x + chip.width);
    return [gap >= 0 && gap <= 12, Math.abs((box.y + box.height) - (chip.y + chip.height)) <= 8];
  }, 'right of the path chip, on the bottom row').toEqual([true, true]);
  for (const { name, box: shown } of await panelBoxes(studio)) {
    if (name !== 'notation') expect(intersects(shown, await key.boundingBox()), `the key covers the ${name} panel`).toBe(false);
  }
  const [box, text] = [await key.boundingBox(), await label.boundingBox()];
  expect(text.y, 'label fully inside the pill (top)').toBeGreaterThanOrEqual(box.y);
  expect(text.y + text.height, 'label fully inside the pill (bottom)').toBeLessThanOrEqual(box.y + box.height);
});

test('a long component name keeps the colon on its own last line, never on a line alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder2').click();
  const id = properties(studio).getByLabel('Instance ID', { exact: true });
  await id.fill('pingEchoWatchdog11decoder');
  await id.press('Enter');
  const title = canvas.locator('.studio-uml-instance-title').filter({ hasText: 'pingEchoWatchdog11decoder' });
  await expect(title).toBeVisible();
  // The colon is drawn at the end of the name; the name's last line must hold more than the colon.
  const sameLine = await title.evaluate(element => {
    const label = element.querySelector('.studio-diagram-node-label');
    const range = document.createRange();
    range.selectNodeContents(label);
    const lines = [...range.getClientRects()].filter(rect => rect.width > 0);
    const style = window.getComputedStyle(label, '::after');
    return style.content.includes(':') && lines.at(-1).width > 3 * parseFloat(window.getComputedStyle(label).fontSize) * .5;
  });
  await expect(title).toContainText('pingEchoWatchdog11decoder : Decoder');
  expect(sameLine, 'the colon shares a line with the end of the name').toBe(true);
});

/** Record the next contextmenu event's outcome on the page, once every handler has run. */
async function watchContextMenu(page) {
  await page.evaluate(() => {
    window.studioContextMenuPrevented = undefined;
    window.addEventListener('contextmenu', event => {
      setTimeout(() => { window.studioContextMenuPrevented = event.defaultPrevented; });
    }, { once: true });
  });
}

/** Whether the recorded contextmenu event was prevented, that is, the browser's own menu did not open. */
async function contextMenuPrevented(page) {
  await expect.poll(() => page.evaluate(() => window.studioContextMenuPrevented)).not.toBeUndefined();
  return page.evaluate(() => window.studioContextMenuPrevented);
}

/** Right-click `target` and report whether the page kept the browser's own menu (the event was not prevented). */
async function rightClick(page, target) {
  const box = await target.boundingBox();
  await watchContextMenu(page);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  return contextMenuPrevented(page);
}

test('a connector, a port and an element of another view open the Studio’s own menu on right-click', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });

  // A connector.
  const connector = button(canvas, 'Queued: decoder2.decoded to forwarder.forward');
  expect(await rightClick(page, connector), 'no browser menu on a connector').toBe(true);
  let menu = studio.getByRole('menu', { name: /Queued: decoder2\.decoded to forwarder\.forward/ });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Delete', exact: true })).toBeVisible();
  // The Properties card already shows the connector, so the menu does not offer it again.
  await expect(properties(studio)).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Show properties', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // A port opens its own menu.
  const port = button(canvas, 'decoded Out · Frame, output on decoder2');
  expect(await rightClick(page, port), 'no browser menu on a port').toBe(true);
  await expect(studio.getByRole('menu', { name: 'Actions for port decoded' })
    .getByRole('menuitem', { name: 'Rename', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  // An element of another view, and bare canvas there.
  await chooseView(studio, 'Deployment');
  const host = canvas.locator('[data-diagram-node]').first();
  await expect(host).toBeVisible();
  const name = (await host.locator('[data-diagram-select-node]').first().textContent()).trim();
  expect(await rightClick(page, host.locator('[data-diagram-select-node]').first()), 'no browser menu on a host').toBe(true);
  menu = studio.getByRole('menu', { name: `Actions for ${name}` });
  await expect(menu).toBeVisible();
  await expect(properties(studio)).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Show properties', exact: true }), 'already shown').toHaveCount(0);
  await page.keyboard.press('Escape');

  // Collapsed, the card no longer shows the fields, so the menu offers them.
  await button(properties(studio), 'Collapse properties').click();
  await rightClick(page, host.locator('[data-diagram-select-node]').first());
  await menu.getByRole('menuitem', { name: 'Show properties', exact: true }).click();
  await expect(button(properties(studio), 'Collapse properties')).toHaveAttribute('aria-expanded', 'true');
});

test('Rename on a port renames the port, not its component', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await rightClick(page, button(canvas, 'decoded Out · Frame, output on decoder2'));
  await studio.getByRole('menu', { name: 'Actions for port decoded' }).getByRole('menuitem', { name: 'Rename', exact: true }).click();
  const field = studio.getByRole('textbox', { name: 'New name for port decoded', exact: true });
  await expect(field).toHaveValue('decoded');
  await field.fill('framed');
  await field.press('Enter');
  // Every decoder shares the type, so each shows the renamed port; the component keeps its name.
  await expect(button(canvas, 'framed Out · Frame, output on decoder2')).toBeVisible();
  await expect(button(canvas, 'framed Out · Frame, output on decoder1')).toBeVisible();
  await expect(button(canvas, 'decoder2')).toBeVisible();
  await expect(button(canvas, 'decoded Out · Frame, output on decoder2')).toHaveCount(0);

  // F2 on a focused port too.
  await button(canvas, 'framed Out · Frame, output on decoder2').focus();
  await page.keyboard.press('F2');
  await expect(studio.getByRole('textbox', { name: 'New name for port framed', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await button(studio, 'Undo').click();
  await expect(button(canvas, 'decoded Out · Frame, output on decoder2')).toBeVisible();
});

test('bare canvas in any view opens Canvas actions, never the browser menu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  const spot = await bareCanvasPoint(page);
  await watchContextMenu(page);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  expect(await contextMenuPrevented(page)).toBe(true);
  await expect(studio.getByRole('menu', { name: 'Canvas actions' })).toBeVisible();
});

test('Rename in the context menu, or F2, renames an element in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await rightClick(page, button(canvas, 'decoder2'));
  await studio.getByRole('menu', { name: 'Actions for decoder2' }).getByRole('menuitem', { name: 'Rename', exact: true }).click();
  const field = studio.getByRole('textbox', { name: 'New name for decoder2', exact: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('decoder2');
  await field.fill('framer');
  await field.press('Enter');
  await expect(button(canvas, 'framer')).toBeVisible();
  await expect(button(canvas, 'decoder2')).toHaveCount(0);
  await expect(button(canvas, 'framer')).toBeFocused();

  // F2 on a focused element; Esc keeps the old name.
  await button(canvas, 'framer').press('F2');
  const again = studio.getByRole('textbox', { name: 'New name for framer', exact: true });
  await again.fill('ignored');
  await again.press('Escape');
  await expect(button(canvas, 'framer')).toBeVisible();
  await expect(again).toHaveCount(0);

  // One Undo restores the name.
  await button(studio, 'Undo').click();
  await expect(button(canvas, 'decoder2')).toBeVisible();
});

for (const size of [{ width: 1280, height: 800 }, { width: 1600, height: 1000 }]) {
  test(`at ${size.width} × ${size.height} the Text and Model DSL editors fill their sheets`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    const fills = async (sheet, editor, after) => {
      const [box, field, below] = await Promise.all([sheet.boundingBox(), editor.boundingBox(), after.boundingBox()]);
      // The editor reaches down to its buttons, which sit near the sheet's bottom; it is taller than its 16 rows.
      expect(below.y - (field.y + field.height), 'the buttons follow the editor').toBeLessThan(40);
      expect(box.y + box.height - (below.y + below.height), 'little room left below the buttons').toBeLessThan(120);
    };
    await button(studio, 'Text').click();
    const text = studio.getByRole('region', { name: 'Text', exact: true });
    await fills(text, studio.getByRole('textbox', { name: 'DSL source', exact: true }), button(text, 'Apply text'));
    await button(text, 'Back to the diagram').click();
    await openMenu(studio, 'Model DSL');
    const model = studio.getByRole('region', { name: 'Model DSL', exact: true });
    await fills(model, studio.getByRole('textbox', { name: 'Model DSL source', exact: true }), button(model, 'Apply DSL model'));
  });
}

test('double-clicking the design name edits it in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const title = studio.getByRole('heading', { level: 2, name: 'Interplanetary Relay', exact: true });
  await title.dblclick();
  const field = studio.getByRole('textbox', { name: 'Design name', exact: true }).and(studio.locator('.studio-inline-rename'));
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Interplanetary Relay');
  await field.fill('Deep Space Relay');
  await field.press('Enter');
  await expect(studio.getByRole('heading', { level: 2, name: 'Deep Space Relay', exact: true })).toBeVisible();
  await expect(field).toHaveCount(0);

  // Esc keeps the name.
  await studio.getByRole('heading', { level: 2, name: 'Deep Space Relay', exact: true }).dblclick();
  await field.fill('Ignored');
  await field.press('Escape');
  await expect(studio.getByRole('heading', { level: 2, name: 'Deep Space Relay', exact: true })).toBeVisible();
});

test('double-clicking a name on the canvas renames it in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await button(canvas, 'decoder3').dblclick();
  const field = studio.getByRole('textbox', { name: 'New name for decoder3', exact: true });
  await expect(field).toBeFocused();
  await field.fill('framer3');
  await field.press('Enter');
  await expect(button(canvas, 'framer3')).toBeVisible();
  await button(canvas, 'decoded Out · Frame, output on decoder1').dblclick();
  await expect(studio.getByRole('textbox', { name: 'New name for port decoded', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
});

test('the selection toolbar follows a dragged card and never covers it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const card = button(canvas, 'decoder3');
  await card.click();
  const toolbar = selectionToolbar(studio, 'decoder3');
  await expect(toolbar).toBeVisible();
  // Drag the card up toward the top of the canvas, where the room above it is under the top row.
  const label = await card.boundingBox();
  await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
  await page.mouse.down();
  await page.mouse.move(label.x + label.width / 2, label.y - 140, { steps: 12 });
  await page.mouse.up();
  const node = card.locator('xpath=ancestor::*[@data-diagram-node][1]');
  await expect.poll(async () => intersects(await node.boundingBox(), await toolbar.boundingBox()),
    'the toolbar is clear of its card').toBe(false);
});

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 1024, height: 768 }]) {
  test(`at ${size.width} × ${size.height} a newly added component is never behind its selection toolbar`, async ({ page }) => {
    await page.setViewportSize(size);
    const studio = await openStudio(page);
    await newDesign(studio);
    const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
    for (let added = 1; added <= 3; added += 1) {
      await (await paletteTool(studio, 'New component')).click();
      const card = canvas.locator('[data-diagram-node].is-selected');
      await expect(card).toHaveCount(1);
      const toolbar = studio.locator('[data-studio-selection-toolbar]');
      await expect.poll(async () => {
        if (await toolbar.isHidden()) return false;
        return intersects(await card.boundingBox(), await toolbar.boundingBox());
      }, `component ${added} is clear of its toolbar`).toBe(false);
    }
  });
}

test('dragging a component moves it without selecting it or opening its properties', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const card = button(canvas, 'decoder3');
  const node = card.locator('xpath=ancestor::*[@data-diagram-node][1]');
  const before = await node.boundingBox();
  const label = await card.boundingBox();
  await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
  await page.mouse.down();
  await page.mouse.move(label.x + label.width / 2 + 90, label.y + label.height / 2 + 60, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await node.boundingBox()).x - before.x, 'the card moved').toBeGreaterThan(40);
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await expect(properties(studio)).toBeHidden();
  await expect(selectionToolbar(studio, 'decoder3')).toBeHidden();
  // A plain click still selects it.
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(properties(studio)).toBeVisible();
});
