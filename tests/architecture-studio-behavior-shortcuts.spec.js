const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, newDesign, openStudio, paletteTool } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const designPath = studio => studio.getByRole('navigation', { name: 'Design path', exact: true });
const port = (studio, name, direction, member) => button(canvas(studio), new RegExp(`^${name} .+ ${direction} on ${member}$`));

async function drag(page, source, target) {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
}

function overlapping(boxes) {
  const pairs = [];
  for (const [index, first] of boxes.entries()) {
    for (const second of boxes.slice(index + 1)) {
      const apart = first.x + first.width <= second.x || second.x + second.width <= first.x
        || first.y + first.height <= second.y || second.y + second.height <= first.y;
      if (!apart) pairs.push([first.name, second.name]);
    }
  }
  return pairs;
}

test('a blank design becomes a runnable two-stage design from the palette and Properties, with no behavior view opened', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  const path = designPath(studio);

  // 1, 2: two components; the second stays selected with its type's behavior in Properties.
  await (await paletteTool(studio, 'New component')).click();
  await button(studio, 'Add New component').click();
  const stage = properties(studio).getByRole('group', { name: 'Behavior of Component2', exact: true });
  await expect(stage).toContainText('Only this component uses type Component2.');
  // 3: one processing time, in the rule's sentence.
  const time = stage.getByRole('group', { name: 'Rule for receive', exact: true }).getByLabel('it works for', { exact: true });
  await time.fill('40');
  await time.press('Enter');
  await expect(time).toHaveValue('40');
  // 4: one drag from the first component's output to the second's input.
  await drag(page, port(studio, 'send', 'output', 'component11'), port(studio, 'receive', 'input', 'component21'));
  await expect(button(canvas(studio), /^Queued: component11\.send to component21\.receive/)).toBeVisible();
  // 5, 6: the design path adds the workload and runs it.
  await button(path, 'Add workload, next step').click();
  await button(path, 'Run simulation, next step').click();

  const outcomes = studio.getByRole('region', { name: 'Workload outcomes', exact: true });
  await expect(outcomes).toContainText('8 of 8 observed');
  await expect(outcomes, 'the first stage takes 10 ms and the edited second stage 40 ms').toContainText('Mean 50 ms');
  await expect(studio.getByRole('heading', { name: /behavior$/ })).toHaveCount(0);
});

test('elements added by palette click in a behavior view are laid out without overlapping', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await chooseView(studio, 'Components');
  await (await paletteTool(studio, 'Component type')).click();
  await button(canvas(studio), 'Open Component1 behavior').click();
  await expect(studio.getByRole('heading', { name: 'Component1 behavior', exact: true })).toBeVisible();
  // Start from a type with no ports: take away the starter behavior a new type comes with.
  for (const element of ['Handle receive', 'receive', 'send']) {
    await button(canvas(studio), element).click();
    await button(properties(studio), 'Remove').click();
    await expect(button(canvas(studio), element)).toHaveCount(0);
  }

  await (await paletteTool(studio, 'Input port')).click();
  await expect(button(canvas(studio), 'input1'), 'the new input stays selected').toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Handle input1'), 'the new input comes with its handler').toBeVisible();
  await button(canvas(studio), 'Outcome 1').click();
  await (await paletteTool(studio, 'Output port')).click();
  await expect(button(canvas(studio), /^Emits: Outcome 1\.emit to output1\.emit$/), 'the selected outcome emits the new output').toBeVisible();
  await (await paletteTool(studio, 'Local state')).click();
  await expect(button(canvas(studio), 'state1')).toBeVisible();

  // Each card on the canvas is a [data-diagram-node] element, the surface's own hook for its cards.
  const cards = canvas(studio).locator('[data-diagram-node]');
  await expect(cards).toHaveCount(5);
  const boxes = await cards.evaluateAll(items => items.map(item => {
    const { x, y, width, height } = item.getBoundingClientRect();
    return { name: item.dataset.diagramNode, x, y, width, height };
  }));
  expect(overlapping(boxes), 'no two cards share any area').toEqual([]);
  await a11yCheckpoint(page, 'behavior view built from palette clicks', audit);
});

test('New component type offers the other starting points and places the chosen one, ready to run', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await button(studio.getByRole('group', { name: 'Add to Architecture', exact: true }), 'Components').press('Enter');
  const more = button(studio.getByRole('region', { name: 'Components', exact: true }), 'New component type');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const kinds = studio.getByRole('region', { name: 'New component type', exact: true });
  for (const label of ['New component', 'Sink', 'Splitter', 'Router', 'Request–reply service', 'Load balancer']) {
    await expect(button(kinds, `Add ${label}`)).toBeVisible();
  }
  await expect(button(kinds, 'Add Router')).toHaveAccessibleDescription('Sends each event to one of its two outputs, with equal chance.');
  await a11yCheckpoint(page, 'component kinds open', audit);

  await button(kinds, 'Add Router').press('Enter');
  await expect(button(canvas(studio), 'router11')).toBeFocused();
  const behavior = properties(studio).getByRole('group', { name: 'Behavior of Router1', exact: true });
  // The router's rule has two outcomes of equal share, each read as its own sentence.
  const receive = behavior.getByRole('group', { name: 'Rule for receive', exact: true });
  for (const name of ['Outcome 1', 'Outcome 2']) {
    await expect(receive.getByRole('group', { name, exact: true }).getByLabel('In', { exact: true })).toHaveValue('50');
  }
  await a11yCheckpoint(page, 'component properties with its type behavior', audit);
});

test('Duplicate type copies a library type to reuse, and the original keeps its components', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const shared = properties(studio).getByRole('group', { name: 'Behavior of Decoder', exact: true });
  await expect(shared).toContainText(/^.*Shared by \d+ components of type Decoder\.$/);
  const before = await shared.textContent();

  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Duplicate type').click();
  await expect(button(canvas(studio), 'DecoderCopy')).toBeFocused();
  await expect(studio.getByRole('heading', { name: 'DecoderCopy', exact: true })).toBeVisible();

  await chooseView(studio, 'Architecture');
  await expect(await paletteTool(studio, 'DecoderCopy')).toBeVisible();
  await expect(studio.getByRole('region', { name: 'Components', exact: true })).toBeVisible();
  await button(canvas(studio), 'decoder1').click();
  await expect(properties(studio).getByRole('group', { name: 'Behavior of Decoder', exact: true })).toHaveText(before);
});
