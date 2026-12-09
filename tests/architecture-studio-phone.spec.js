// The Studio on a phone (spec section 9): one top bar (Menu, the View menu, Run, Full screen) with the design path
// below it, the canvas between, and the canvas panel at the bottom with Undo, Redo and Fit. Find heads the Menu, the
// parts open from Add as a bottom sheet (architecture-studio-parts.spec.js), and Properties opens on demand.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, closeMenu, menuToggle, openMenu, openStudio, viewControl } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const region = (area, name) => area.getByRole('region', { name, exact: true });
const canvas = studio => region(studio, 'Diagram canvas');
const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The shown floating panels other than the selection toolbar, which rides on the drawing, with their names. */
async function panelBoxes(studio) {
  const boxes = [];
  for (const float of await studio.locator('[data-studio-float]:not([data-studio-float="selection"])').all()) {
    const box = await float.boundingBox();
    if (box && box.width * box.height > 1) boxes.push({ name: await float.getAttribute('data-studio-float'), box });
  }
  return boxes;
}

/**
 * Select the card `name` as a student on a phone reaches it: the relay opens at 100 %, wider than a phone, so the card
 * may lie beyond the screen; Find (at the head of the Menu) selects it and brings it into view.
 */
async function selectCard(studio, name) {
  await openMenu(studio, 'Find');
  const query = studio.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill(name);
  await query.press('Enter');
  await expect(studio.getByRole('group', { name: `${name} actions`, exact: true })).toBeVisible();
}

test.describe('a 320 × 720 phone', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('keeps the editing controls on the first screen, with one top bar and the path below it', async ({ page }) => {
    const studio = await openStudio(page);
    const top = ['Menu', 'View: Architecture', 'Run simulation', 'Full screen'];
    for (const name of [...top, 'Undo', 'Redo', 'Fit diagram', 'Add']) {
      const control = name === 'Menu' ? menuToggle(studio) : button(studio, name);
      await expect(control, `${name} is on the first screen`).toBeInViewport({ ratio: 1 });
    }
    // One row: the four top controls share a line.
    const centres = [];
    for (const name of top) {
      const box = await (name === 'Menu' ? menuToggle(studio) : button(studio, name)).boundingBox();
      centres.push(box.y + box.height / 2);
    }
    expect(Math.max(...centres) - Math.min(...centres), 'the top controls share one row').toBeLessThan(4);
    await expect(button(studio, 'Run simulation')).toHaveText('Run', { useInnerText: true });

    // The design path sits below the bar, above the canvas, which keeps most of the screen.
    const bar = await button(studio, 'Full screen').boundingBox();
    const path = await studio.getByRole('navigation', { name: 'Design path', exact: true }).boundingBox();
    const drawing = await canvas(studio).boundingBox();
    expect(path.y, 'the path is below the top bar').toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(drawing.y, 'the canvas is below the path').toBeGreaterThanOrEqual(path.y + path.height);
    expect(drawing.height, 'the canvas keeps at least half the screen').toBeGreaterThanOrEqual(360);

    // Nothing covers anything else at the first screen, and the page never scrolls sideways.
    const boxes = await panelBoxes(studio);
    for (const [index, first] of boxes.entries()) {
      for (const second of boxes.slice(index + 1)) {
        expect(intersects(first.box, second.box), `${first.name} and ${second.name} overlap`).toBe(false);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await a11yCheckpoint(page, 'Architecture Studio on a phone', audit);
  });

  test('heads the Menu with Find, which returns there when it closes', async ({ page }) => {
    const studio = await openStudio(page);
    await openMenu(studio);
    const menu = studio.locator('[data-studio-menu]');
    await expect(menu.getByRole('button').first()).toHaveAccessibleName('Find');
    await button(menu, 'Find').click();
    const find = page.getByRole('dialog', { name: 'Find in design' });
    await expect(find).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(find).toBeHidden();
    await expect(button(menu, 'Find')).toBeFocused();

    await button(menu, 'Find').click();
    await find.getByRole('searchbox', { name: 'Search design', exact: true }).fill('decoder3');
    await page.keyboard.press('Enter');
    await expect(button(canvas(studio), 'decoder3')).toBeFocused();
    await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
  });

  test('undoes and redoes from the canvas panel, in step with the keyboard', async ({ page }) => {
    const studio = await openStudio(page);
    const undo = button(studio, 'Undo');
    const redo = button(studio, 'Redo');
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await selectCard(studio, 'decoder1');
    await button(studio.getByRole('group', { name: 'decoder1 actions', exact: true }), 'Duplicate').click();
    await expect(button(canvas(studio), 'decoder1-copy1')).toBeVisible();
    await expect(undo).toHaveAttribute('aria-disabled', 'false');
    await undo.click();
    await expect(button(canvas(studio), 'decoder1-copy1')).toHaveCount(0);
    await expect(redo).toHaveAttribute('aria-disabled', 'false');
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await redo.click();
    await expect(button(canvas(studio), 'decoder1-copy1')).toBeVisible();
    await expect(redo).toHaveAttribute('aria-disabled', 'true');
  });

  test('opens Properties on demand from the selection toolbar, as a bottom sheet', async ({ page }) => {
    const studio = await openStudio(page);
    await selectCard(studio, 'decoder1');
    const toolbar = studio.getByRole('group', { name: 'decoder1 actions', exact: true });
    const toggle = button(toolbar, 'Properties');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(studio.getByRole('dialog', { name: 'Properties', exact: true })).toBeHidden();

    await toggle.click();
    const instanceId = studio.getByRole('dialog', { name: 'Properties', exact: true }).getByLabel('Instance ID', { exact: true });
    await expect(instanceId).toHaveValue('decoder1');
    await expect(instanceId).toBeInViewport({ ratio: 1 });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await a11yCheckpoint(page, 'Architecture Studio Properties sheet on a phone', audit);
    await button(studio.getByRole('dialog', { name: 'Properties', exact: true }), 'Close properties').click();
    await expect(studio.getByRole('dialog', { name: 'Properties', exact: true })).toBeHidden();
    await expect(toggle).toBeFocused();

    // A connection has no component actions, but its Properties open the same way. Find left the camera on decoder1,
    // so the line may lie off the canvas: selecting it from the keyboard brings it into view first.
    const line = canvas(studio).getByRole('button', { name: /receiver\.\w+ to decoder1\.\w+/ }).first();
    await line.focus();
    await line.press('Enter');
    const edgeToggle = button(studio.getByRole('group', { name: /actions$/ }), 'Properties');
    await expect(edgeToggle).toBeVisible();
    await edgeToggle.click();
    await expect(studio.getByRole('dialog', { name: 'Properties', exact: true })).toBeVisible();
  });
});

test.describe('a 390 × 800 phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('opens another version from the Version control at the head of the Menu', async ({ page }) => {
    const studio = await openStudio(page);
    const versionSummary = name => studio.getByText(`Version: ${name}`, { exact: true });
    await openMenu(studio);
    await button(studio, 'New version from this one').first().click();
    await studio.getByLabel('Version name', { exact: true }).fill('Second');
    await button(studio, 'Create version').click();

    await openMenu(studio);
    await versionSummary('Second').click();
    const versions = studio.getByRole('group', { name: 'Versions', exact: true });
    await expect(versions, 'the Version control opens inside the Menu').toBeVisible();
    await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'true');
    const first = versions.getByRole('radio').first();
    const firstName = await first.evaluate(radio => radio.labels[0].textContent.trim());
    await first.check();
    await expect(versionSummary(firstName)).toBeVisible();
  });
});

test.describe('a touch phone', () => {
  test.use({ viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true });

  /** Every shown button and disclosure in `area` is a finger wide and tall (WCAG 2.5.8; 44 px, spec section 8). */
  async function expectTouchTargets(area, where) {
    const small = await area.locator('button, summary, select').evaluateAll(controls => controls
      .filter(control => !control.closest('[data-studio-viewport]') && control.getClientRects().length > 0)
      .map(control => ({ control, box: control.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 43.5 || box.height < 43.5))
      .map(({ control, box }) => `${control.getAttribute('aria-label') || control.textContent.trim() || control.title} ${Math.round(box.width)}×${Math.round(box.height)}`));
    expect(small, `controls under 44 × 44 px ${where}`).toEqual([]);
  }

  test('makes every control a finger wide', async ({ page }) => {
    const studio = await openStudio(page);
    await expectTouchTargets(studio, 'on the first screen');
    await button(canvas(studio), 'receiver').tap();
    await expectTouchTargets(studio.getByRole('group', { name: 'receiver actions', exact: true }), 'in the selection toolbar');
    await button(studio, 'Add').tap();
    await expectTouchTargets(studio.getByRole('dialog', { name: 'Add to Architecture', exact: true }), 'in the Add sheet');
    await page.keyboard.press('Escape');
    await studio.getByLabel('More canvas actions', { exact: true }).tap();
    await expectTouchTargets(studio.locator('[data-studio-float="canvas"]'), 'under More canvas actions');
    await studio.getByLabel('More canvas actions', { exact: true }).tap();
    await menuToggle(studio).tap();
    await expectTouchTargets(studio.locator('[data-studio-float="menu"]'), 'at the head of the Menu');
    await closeMenu(studio);
  });
});

test('the phone layout follows one media query in the stylesheet and in the script', async ({ page }) => {
  await openStudio(page);
  const { script, sheets } = await page.evaluate(async () => {
    const { phoneQuery } = await import('/js/architecture-studio/editor-panels.mjs');
    const media = [...document.styleSheets]
      .filter(sheet => /architecture-studio-phone\.css/.test(sheet.href ?? ''))
      .flatMap(sheet => [...sheet.cssRules].filter(rule => rule instanceof CSSMediaRule && /680px/.test(rule.media.mediaText)
        && !/height/.test(rule.media.mediaText)).map(rule => rule.media.mediaText));
    return { script: phoneQuery, sheets: media };
  });
  expect(sheets.length, 'the phone block of the stylesheet').toBeGreaterThanOrEqual(1);
  for (const text of sheets) expect(text).toBe(script);
});

/** Expect focus on a control laid out on the screen, never lost to the page. */
async function expectVisibleFocus(page, where) {
  const focused = await page.evaluate(() => {
    const active = document.activeElement;
    return active && active !== document.body && active.getClientRects().length > 0
      ? (active.getAttribute('aria-label') || active.textContent.trim()) : null;
  });
  expect(focused, `focus stays on a visible control ${where}`).not.toBeNull();
  return focused;
}

for (const touch of [false, true]) {
  test.describe(`a 320 × 720 phone${touch ? ' with touch' : ''}`, () => {
    test.use({ viewport: { width: 320, height: 720 }, hasTouch: touch, isMobile: touch });

    test('keeps the top bar controls apart after every view change', async ({ page }) => {
      const studio = await openStudio(page);
      for (const view of ['Availability', 'Deployment', 'Workloads']) {
        await chooseView(studio, view);
        await expect(button(studio, `View: ${view}`)).toBeVisible();
        const controls = [
          ['Menu', menuToggle(studio)], ['Back', studio.locator('[data-studio-view-back]')],
          ['View', button(studio, `View: ${view}`)], ['Run', button(studio, 'Run simulation')], ['Full screen', button(studio, 'Full screen')],
        ];
        const boxes = [];
        for (const [name, control] of controls) {
          await expect(control, `${name} shows after choosing ${view}`).toBeVisible();
          const box = await control.boundingBox();
          expect(box.x, `${name} starts inside the window`).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, `${name} ends inside the window`).toBeLessThanOrEqual(320);
          boxes.push({ name, box });
        }
        for (const [index, first] of boxes.entries()) {
          for (const second of boxes.slice(index + 1)) {
            expect(intersects(first.box, second.box), `${first.name} and ${second.name} overlap after ${view}`).toBe(false);
          }
        }
      }
    });
  });
}

test.describe('turning a phone', () => {
  test('keeps Auto-run reachable from the Menu when the Run panel folds', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const studio = await openStudio(page);
    const autoRun = button(studio, 'Auto-run simulation');
    await autoRun.focus();
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(menuToggle(studio)).toBeFocused();
    await openMenu(studio);
    await autoRun.click();
    await expect(autoRun).toHaveAttribute('aria-pressed', 'false');
    await a11yCheckpoint(page, 'Auto-run in the phone Menu', audit);
    await page.setViewportSize({ width: 1440, height: 900 });
    const switchInRun = button(studio.getByRole('group', { name: 'Run', exact: true }), 'Auto-run simulation');
    await expect(switchInRun).toBeFocused();
    await expect(switchInRun).toHaveAttribute('aria-pressed', 'false');
  });

  test('with the Add sheet open hands focus to the same category on the wider bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const studio = await openStudio(page);
    await button(studio, 'Add').click();
    await button(studio.getByRole('dialog', { name: 'Add to Architecture', exact: true }), 'Components').click();
    await expect(studio.getByRole('dialog', { name: 'Components', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Components')).toBeFocused();
  });

  test('with focus on Find in the Menu hands it to the run panel’s Find', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const studio = await openStudio(page);
    await openMenu(studio);
    await button(studio.locator('[data-studio-menu]'), 'Find').focus();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(button(studio.locator('[data-studio-float="run"]'), 'Find')).toBeFocused();
  });

  test('with focus on Undo in the canvas panel keeps it on a visible Undo', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const studio = await openStudio(page);
    await button(studio, 'Undo').focus();
    for (const size of [{ width: 720, height: 320 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      expect(await expectVisibleFocus(page, `at ${size.width} px`)).toBe('Undo');
    }
  });
});

test.describe('phone sheets', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  /** Tab and Shift+Tab, `count` times each, keep focus inside `sheet`. */
  async function expectTabStaysIn(page, sheet, count = 12) {
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let press = 0; press < count; press += 1) {
        await page.keyboard.press(key);
        expect(await sheet.evaluate(element => element.contains(document.activeElement)), `${key} ${press + 1} stays in the sheet`).toBe(true);
      }
    }
  }

  test('the Add sheet is a modal dialog that keeps Tab inside and closes with Esc onto Add', async ({ page }) => {
    const studio = await openStudio(page);
    await button(studio, 'Add').click();
    const sheet = studio.getByRole('dialog', { name: 'Add to Architecture', exact: true });
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await expectTabStaysIn(page, sheet);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(button(studio, 'Add')).toBeFocused();
  });

  test('the Properties sheet is a modal dialog that keeps Tab inside, and Esc closes only it', async ({ page }) => {
    const studio = await openStudio(page);
    await selectCard(studio, 'decoder1');
    const toggle = button(studio.getByRole('group', { name: 'decoder1 actions', exact: true }), 'Properties');
    await toggle.click();
    const sheet = studio.getByRole('dialog', { name: 'Properties', exact: true });
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await expect(sheet.getByRole('heading', { name: 'Properties', exact: true })).toBeFocused();
    await expectTabStaysIn(page, sheet);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(toggle).toBeFocused();
    // The selection stays: Esc closed only the sheet.
    await expect(toggle).toBeVisible();
  });

  test('Network settings chosen from the Menu closes the Menu and focuses its Properties', async ({ page }) => {
    const studio = await openStudio(page);
    await openMenu(studio);
    await studio.getByLabel('Example design', { exact: true }).selectOption('network');
    await button(studio, 'Load example').click();
    await chooseView(studio, 'Deployment');
    await (await viewControl(studio, 'Network settings')).click();
    await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
    const sheet = studio.getByRole('dialog', { name: 'Properties', exact: true });
    await expect(sheet.getByRole('heading', { name: 'Properties', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
  });
});

test('crossing the phone boundary again and again puts each moved control back in its place', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  const studio = await openStudio(page);
  const place = () => page.evaluate(() => {
    const root = document.querySelector('[data-architecture-studio]');
    const where = selector => {
      const element = root.querySelector(selector);
      if (element.closest('[data-studio-menu-head]')) return 'menu head';
      if (element.closest('[data-studio-float="menu"]')) return 'menu panel';
      if (element.closest('[data-studio-float="run"]')) return 'run panel';
      if (element.closest('.studio-float-row-bottom')) return 'bottom row';
      if (element.parentElement === root.querySelector('[data-studio-workspace]')) return 'below the top bar';
      return 'elsewhere';
    };
    return {
      title: where('[data-studio-title]'), version: where('[data-studio-version]'), readiness: where('[data-studio-readiness]'),
      hint: where('[data-studio-hint="run"]'), path: where('[data-studio-guide]'),
    };
  });
  const wide = { title: 'menu panel', version: 'menu panel', readiness: 'run panel', hint: 'run panel', path: 'bottom row' };
  const phone = { title: 'menu head', version: 'menu head', readiness: 'menu head', hint: 'menu head', path: 'below the top bar' };
  expect(await place()).toEqual(wide);
  for (let round = 0; round < 4; round += 1) {
    await page.setViewportSize({ width: 660, height: 800 });
    await expect.poll(place, `phone, round ${round + 1}`).toEqual(phone);
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(place, `wide, round ${round + 1}`).toEqual(wide);
  }
  // The moved controls keep their order in the Menu head.
  await page.setViewportSize({ width: 660, height: 800 });
  await openMenu(studio);
  const head = studio.locator('[data-studio-menu-head]');
  await expect(head.locator(':scope > *').first()).toHaveAttribute('data-studio-title', '');
});
