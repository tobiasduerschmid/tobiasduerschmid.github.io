// A port's height on its card follows the card's text, while cards are placed on the 10-unit layout grid. A
// component's port and a connector's port must still meet on one straight wire when the two cards are placed in a
// row, on the grid lines nearest to each other.
const { expect, test } = require('@playwright/test');
const { loadExample, openStudio } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const grid = 10;

async function exportedDesign(studio) {
  const project = studio.getByText('Project', { exact: true });
  await project.click();
  const pending = studio.page().waitForEvent('download');
  await button(studio, 'Download JSON').click();
  const pieces = [];
  for await (const piece of await (await pending).createReadStream()) pieces.push(piece);
  await project.click();
  return JSON.parse(Buffer.concat(pieces).toString());
}

/** Open a JSON design; pass replace when a draft is open, to confirm the replacement. */
async function openDesign(studio, design, { replace = false } = {}) {
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'design.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(design)),
  });
  if (replace) await button(studio.page(), 'Replace design').click();
  await expect(studio.getByRole('status').first()).toHaveText(/^JSON design opened\./);
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
}

/** How far below its card's top a card's first port sits, in drawing units at the canvas zoom of 1. */
async function portDepth(card) {
  return card.evaluate(element => {
    const node = element.closest('.studio-diagram-node');
    const pin = node.querySelector('.studio-uml-pin').getBoundingClientRect();
    return pin.top + pin.height / 2 - node.getBoundingClientRect().top;
  });
}

/** The wire's path in drawing coordinates; a straight wire is one horizontal run. */
const wirePath = (studio, id) => canvas(studio).locator(`path.studio-diagram-route-hit[data-diagram-edge="${id}"]`);

test('a component and a publish–subscribe connector placed in a row on the grid meet on straight wires', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  const component = await portDepth(button(canvas(studio), 'publisher'));
  const connector = await portDepth(button(canvas(studio), 'notifications'));
  // The grid line for the channel that brings its port nearest to the components' ports, as a student would drop it.
  const channelY = 200 + Math.round((component - connector) / grid) * grid;
  expect(Math.abs(200 + component - channelY - connector), 'no grid line lines the ports up by itself').toBeGreaterThan(.5);

  const design = await exportedDesign(studio);
  design.diagramLayout = { topology: {
    'instance:publisher': { x: 40, y: 200 },
    'connector-instance:notifications': { x: 420, y: channelY },
    'instance:console': { x: 900, y: 200 },
    'instance:alerts': { x: 900, y: 420 },
    'instance:digest': { x: 900, y: 620 },
  } };
  await openDesign(studio, design, { replace: true });

  for (const id of ['connector-attachment:notifications:0', 'connector-attachment:notifications:1']) {
    await expect(wirePath(studio, id), `${id} runs straight across`).toHaveAttribute('d', /^M\S+ \S+ H\S+$/);
  }
});

test('the Move buttons step one grid line, so a keyboard user reaches every place a drag can', async ({ page }) => {
  const studio = await openStudio(page);
  const design = await exportedDesign(studio);
  design.diagramLayout = { topology: { 'instance:receiver': { x: 40, y: 200 } } };
  await openDesign(studio, design);
  await button(canvas(studio), 'receiver').click();
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await properties.getByText('Layout', { exact: true }).click();
  await button(properties, 'Move down').click();
  await expect.poll(async () => (await exportedDesign(studio)).diagramLayout.topology['instance:receiver'])
    .toEqual({ x: 40, y: 200 + grid });
});
