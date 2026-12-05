const { test, expect } = require('@playwright/test');
const { chooseView, menuToggle, openMenu, showText, viewControl } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const advice = page => page.getByRole('tooltip');
const path = '/SEBook/tools/architecture-studio';

async function open(page) {
  await page.goto(path);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(studio, 'receiver')).toBeVisible();
  return studio;
}

test('diagram and simulation help can be read by keyboard and pointer without starting an edit or run', async ({ page }) => {
  const studio = await open(page);
  const run = button(studio, 'Run simulation');
  const runHelp = button(studio, 'Help with simulation');
  await run.focus();
  await page.keyboard.press('Tab');
  await expect(runHelp).toBeFocused();
  await expect(advice(page)).toContainText(/seed/i);
  await expect(runHelp).toHaveAccessibleDescription(/seed/i);
  await runHelp.press('Escape');
  await expect(advice(page)).toHaveCount(0);
  await expect(runHelp).toBeFocused();

  const wiringHelp = button(studio, 'Help with diagram connections');
  await wiringHelp.hover();
  await expect(advice(page)).toContainText(/compatible.*port/i);
  await advice(page).hover();
  await run.focus();
  await expect(advice(page)).toBeVisible();
  await a11yCheckpoint(page, 'diagram connection help', { feature: 'architecture-studio', include: '[role="tooltip"]' });
  await page.keyboard.press('Escape');
  await expect(advice(page)).toHaveCount(0);
  await expect(button(studio, 'Undo')).toBeDisabled();
  await expect(studio.getByRole('table', { name: 'Observed workload latency' })).toHaveCount(0);
});

test('workload, source and analysis help explain the choices next to their controls', async ({ page }) => {
  const studio = await open(page);
  async function read(name, content) {
    const trigger = button(studio, name);
    await trigger.click();
    await expect(advice(page)).toContainText(content);
    await trigger.press('Escape');
    await expect(advice(page)).toHaveCount(0);
  }
  await chooseView(studio, 'Workloads');
  await button(studio, 'contact').click();
  await read('Help with completion deadlines', /horizon/i);
  await showText(studio);
  await read('Help with DSL suggestions', /Apply text/i);
  await openMenu(studio);
  await button(studio, 'Styles and tactics').click();
  await read('Help with style checks', /roles/i);
  await read('Help with tactic experiments', /before.*after/i);
  await openMenu(studio);
  await button(studio, 'Compare versions').click();
  await read('Help with comparing versions', /reference version’s run settings/i);
  await openMenu(studio);
  await button(studio, 'Architecture review').click();
  await read('Help with architecture review records', /stakeholder.*measured output/i);
});

test.describe('touchscreen help', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 720 } });
  test('the first toolbar hint stays readable on screen after a tap, scrolling and a width change', async ({ page }) => {
    const studio = await open(page);
    // On a phone the simulation help heads the Menu, beside Run readiness.
    await menuToggle(studio).tap();
    const trigger = button(studio, 'Help with simulation');
    await trigger.tap();
    const hint = advice(page);
    await expect(hint).toContainText(/seed/i);
    await expect(hint).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollBy(0, 55));
    await page.setViewportSize({ width: 390, height: 640 });
    await expect(hint).toBeInViewport({ ratio: 1 });
    await trigger.tap();
    await expect(hint).toHaveCount(0);
  });
  test('physical link help fits a narrow screen and dismisses by tap, including in dark mode', async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
    const studio = await open(page);
    await menuToggle(studio).tap();
    await studio.getByLabel('Example design', { exact: true }).selectOption('network');
    await button(studio, 'Load example').tap();
    await chooseView(studio, 'Deployment');
    // On a phone the view's controls wait in the Menu; the settings open their Properties sheet.
    await (await viewControl(studio, 'Network settings')).tap();
    const trigger = button(studio, 'Help with physical link timing');
    await trigger.tap();
    await expect(advice(page)).toContainText(/1,000 bytes.*1 Mbps.*8 ms/i);
    await expect(advice(page)).toContainText(/propagation/i);
    await expect(advice(page)).toBeInViewport({ ratio: 1 });
    await a11yCheckpoint(page, 'physical link help at 320px dark', { feature: 'architecture-studio', include: '[role="tooltip"]' });
    await trigger.tap();
    await expect(advice(page)).toHaveCount(0);
    await trigger.tap();
    await expect(advice(page)).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(advice(page)).toHaveCount(0);
    await expect(trigger).toBeHidden();
  });
});
