const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, loadExample, openStudio } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const port = (studio, name) => canvas(studio).getByRole('button', { name, exact: true });
const card = (studio, id) => canvas(studio).locator(`[data-diagram-node="instance:${id}"]`);

test('Availability shows the work quietly: no data port labels, gray data connectors', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Availability');
  const decode = port(studio, 'decode In · Frame, input on decoder1');
  await expect(decode, 'the port stays, with its full name').toBeVisible();
  await expect(decode.getByText('decode', { exact: true }), 'its name is not drawn').toBeHidden();
  await expect(decode.getByText('In · Frame', { exact: true }), 'nor its type').toBeHidden();
  const line = canvas(studio).getByRole('button', { name: /^Queued: decoder2\.decoded to forwarder\.forward/ });
  await expect(line).toHaveClass(/is-muted/);
  // Architecture keeps every label.
  await chooseView(studio, 'Architecture');
  await expect(port(studio, 'decode In · Frame, input on decoder1').getByText('decode', { exact: true })).toBeVisible();
  await expect(canvas(studio).getByRole('button', { name: /^Queued: decoder2\.decoded to forwarder\.forward/ })).not.toHaveClass(/is-muted/);
});

test('Availability keeps the watchdog, its connector and its ports labelled, glowing in gold', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  await chooseView(studio, 'Availability');
  const ping = port(studio, 'ping In · Ping, input on worker');
  await expect(ping.getByText('ping', { exact: true }), 'a monitored port keeps its name').toBeVisible();
  await expect(port(studio, 'receive In · Job, input on worker').getByText('receive', { exact: true }), 'a work port does not').toBeHidden();
  const glow = await card(studio, 'monitor').evaluate(element => getComputedStyle(element).boxShadow);
  // UCLA Gold, #ffd100, however the browser writes the mixed color.
  expect(glow, 'the watchdog glows').toMatch(/255, 209, 0|srgb 1 0\.8196/);
  const plain = await card(studio, 'worker').evaluate(element => getComputedStyle(element).boxShadow);
  expect(plain, 'the watched worker itself does not').not.toMatch(/255, 209, 0|srgb 1 0\.8196/);
  await a11yCheckpoint(page, 'Architecture Studio availability focus', audit);
});
