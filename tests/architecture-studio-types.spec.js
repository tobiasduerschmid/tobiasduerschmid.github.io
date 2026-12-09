// The Components view (type-first flow, spec section 2): every component type is a card that shows its ports, its rules as
// lines and how many components use it, so a student reads what each type receives, does and sends at a glance.
const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const {
  chooseView, loadExample, newDesign, openMenu, openStudio, paletteTool, viewButton, viewControl, studioAudit, typeCard, useDarkMode,
} = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = studioAudit;
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const card = typeCard;

/** The relay example with one more type, Sorter, whose six inputs each have a rule. */
async function relayWithSixRuleType() {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Relay with a sorter';
  const inputs = ['a', 'b', 'c', 'd', 'e', 'f'];
  model.types.push({
    id: 'Sorter',
    inputs: inputs.map(id => ({ id, event: 'Item' })),
    outputs: [{ id: 'sorted', event: 'Item' }],
    handlers: inputs.map((input, index) => ({ input, outcomes: [{ probability: 1, durationMs: 10 * (index + 1), emit: ['sorted'] }] })),
  });
  return model;
}

async function openTypes(page) {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  return studio;
}

/** The boxes of every card on the canvas, as the student sees them. */
async function cardBoxes(studio) {
  return canvas(studio).locator('[data-diagram-node]').evaluateAll(cards => cards.map(item => {
    const { x, y, width, height } = item.getBoundingClientRect();
    return { id: item.dataset.diagramNode, x, y, width, height };
  }));
}

/** The pairs of cards that overlap, as 'first / second'. */
function overlapping(boxes) {
  return boxes.flatMap((first, index) => boxes.slice(index + 1).filter(second =>
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x) > 0
    && Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y) > 0)
    .map(second => `${first.id} / ${second.id}`));
}

/** No two cards overlap, once the layout has settled after the cards measured their height. */
async function expectApart(studio) {
  await expect.poll(async () => overlapping(await cardBoxes(studio)), { message: 'no two cards overlap' }).toEqual([]);
}

async function openDesign(studio, model, name) {
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, name));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
}

test('a type card shows its ports, its rules and its use', async ({ page }) => {
  const studio = await openTypes(page);
  const decoder = card(studio, 'Decoder');
  for (const text of ['decode : Frame', 'decoded : Frame', 'decode → 820 ms → decoded', 'Used by 4 components']) {
    await expect(decoder.getByText(text, { exact: true })).toBeVisible();
  }
  await expectApart(studio);
  await a11yCheckpoint(page, 'Components view with type cards', audit);
});

test('a card’s description reads its ports and rules after its responsibilities', async ({ page }) => {
  const studio = await openTypes(page);
  const decoder = button(canvas(studio), 'Decoder');
  await expect(decoder).toHaveAccessibleDescription(
    /\. Receives decode \(Frame\)\. Sends decoded \(Frame\)\. decode → 820 ms → decoded\. Used by 4 components\.$/);
});

test('ports on a type card cannot be connected', async ({ page }) => {
  const studio = await openTypes(page);
  await expect(card(studio, 'Decoder').getByText('decode : Frame', { exact: true })).toBeVisible();
  await expect(card(studio, 'Decoder').getByRole('button', { name: /^Connect/ })).toHaveCount(0);
  await expect(card(studio, 'Decoder').getByRole('button')).toHaveCount(2);
  await expect(button(card(studio, 'Decoder'), 'Open Decoder behavior')).toBeVisible();
  // Find offers no port of a type card either, since there is nothing to reveal there.
  await button(studio, 'Find').click();
  const query = studio.getByRole('searchbox', { name: 'Search design', exact: true });
  await query.fill('Decoder.decode');
  await expect(studio.getByRole('dialog').getByRole('status')).toHaveText('No matching elements.');
});

test('Component type adds a starter type, selects it and puts focus in its name', async ({ page }) => {
  const studio = await openTypes(page);
  await (await paletteTool(studio, 'Component type')).press('Enter');
  const added = card(studio, 'Component1');
  for (const text of ['receive : Event', 'send : Event', 'receive → 10 ms → send', 'Not placed yet']) {
    await expect(added.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(button(canvas(studio), 'Component1')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('region', { name: 'Properties', exact: true })
    .getByLabel('Component type ID', { exact: true })).toBeFocused();
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
});

test('a watchdog type shows its Watch line', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  await chooseView(studio, 'Components');
  await expect(card(studio, 'PingEchoWatchdog').getByText(/^Watch · /)).toBeVisible();
  await expectApart(studio);
});

test('long cards stay readable', async ({ page }) => {
  const studio = await openStudio(page);
  await openDesign(studio, await relayWithSixRuleType(), 'sorter.arch');
  await chooseView(studio, 'Components');
  const sorter = card(studio, 'Sorter');
  const lines = ['a → 10 ms → sorted', 'b → 20 ms → sorted', 'c → 30 ms → sorted', 'd → 40 ms → sorted', '+ 2 more'];
  for (const text of lines) await expect(sorter.getByText(text, { exact: true })).toBeVisible();
  await expect(sorter.getByText('e → 50 ms → sorted', { exact: true })).toHaveCount(0);
  // Every line sits inside its card: the card grows rather than clipping.
  const box = await sorter.boundingBox();
  for (const text of [...lines, 'Not placed yet']) {
    const line = await sorter.getByText(text, { exact: true }).boundingBox();
    expect(line.y + line.height, `${text} is inside the card`).toBeLessThanOrEqual(box.y + box.height);
    expect(line.x + line.width, `${text} is inside the card`).toBeLessThanOrEqual(box.x + box.width);
  }
  await expectApart(studio);
});

test('cards saved one short card apart in the Components view are kept apart, the first where the layout put it', async ({ page }) => {
  const studio = await openStudio(page);
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Relay with saved type positions';
  // Before the cards showed ports and rules, a type card was about 80 px tall: Decoder sat just below Receiver.
  model.diagramLayout = { library: {
    'type:Receiver': { x: 24, y: 24 }, 'type:Decoder': { x: 24, y: 120 }, 'type:Forwarder': { x: 424, y: 24 },
  } };
  await openDesign(studio, model, 'saved-types.arch');
  await chooseView(studio, 'Components');
  await expect(card(studio, 'Decoder').getByText('Used by 4 components', { exact: true })).toBeVisible();
  await expectApart(studio);
  const receiver = await card(studio, 'Receiver').boundingBox();
  const decoder = await card(studio, 'Decoder').boundingBox();
  const forwarder = await card(studio, 'Forwarder').boundingBox();
  // Nothing sits above Receiver and Forwarder, so both stay on their saved row; Decoder moves straight down.
  expect(Math.abs(receiver.y - forwarder.y)).toBeLessThan(1);
  expect(Math.abs(decoder.x - receiver.x)).toBeLessThan(1);
  expect(decoder.y).toBeGreaterThanOrEqual(receiver.y + receiver.height);
});

test('the Components view passes the accessibility checkpoint in light and dark mode', async ({ page }) => {
  const studio = await openTypes(page);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Components view in light mode', audit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'Components view in dark mode', audit);
});

// Adding components in Architecture (spec section 4): the build bar offers the design's own types first.
test.describe('adding components in Architecture', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const bar = studio => studio.getByRole('group', { name: 'Add to Architecture', exact: true });
  const box = (studio, name) => studio.getByRole('region', { name, exact: true });
  const statusLine = studio => studio.getByRole('group', { name: 'Status', exact: true }).getByRole('status');
  /** The empty Architecture's start card, by its documented hook (diagram-empty-canvas.mjs): it has no role of its own. */
  const startCard = studio => studio.locator('[data-studio-empty-canvas]');

  test('the Architecture build bar offers the design’s types first', async ({ page }) => {
    const studio = await openStudio(page);
    await expect(bar(studio).getByRole('button')).toHaveText(['Components', 'Connectors', 'Search', 'Text']);
    await button(bar(studio), 'Components').click();
    const components = box(studio, 'Components');
    await expect(components.getByRole('button', { name: /^(Add |New component type$)/ })).toHaveText(
      ['Receiver', 'Decoder', 'Forwarder', 'Archive', 'AlertReceiver', /^New component type/]);
    await button(components, 'Add Decoder').click();
    const placed = button(canvas(studio), 'decoder5');
    await expect(placed).toBeFocused();
    await expect(studio.getByRole('region', { name: 'Properties', exact: true })
      .getByLabel('Component type', { exact: true })).toHaveValue('Decoder');
  });

  test('New component still creates a type and a component, and says so', async ({ page }) => {
    const studio = await openStudio(page);
    await button(bar(studio), 'Components').click();
    await button(box(studio, 'Components'), 'New component type').click();
    await button(box(studio, 'New component type'), 'Add New component').click();
    const placed = canvas(studio).getByRole('button', { name: /^component1\d*$/ });
    await expect(placed).toBeFocused();
    const id = (await placed.textContent()).trim();
    await expect(placed).toHaveAccessibleName(id);
    await expect(statusLine(studio)).toContainText(`Created type Component1 and placed ${id}.`);
  });

  test('a design without types says so', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await button(bar(studio), 'Components').click();
    const components = box(studio, 'Components');
    const note = components.getByText('No component types yet.', { exact: true });
    const newType = button(components, 'New component type');
    await expect(note).toBeVisible();
    await expect(components.getByRole('button', { name: /^Add / })).toHaveCount(0);
    // The note is text, not a control: it has no role of a control and Tab passes over it.
    await expect(note).not.toHaveAttribute('tabindex', /.*/);
    await expect(components.getByRole('button', { name: 'No component types yet.' })).toHaveCount(0);
    await button(components, 'Close Components').focus();
    await page.keyboard.press('Tab');
    await expect(newType).toBeFocused();
    expect((await note.boundingBox()).y, 'the note stands above New component type').toBeLessThan((await newType.boundingBox()).y);
    await a11yCheckpoint(page, 'Architecture Components box without types', audit);
  });

  test('the start card leads to a first type', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await expect(startCard(studio).getByRole('button')).toHaveText(['Define requirements', 'Define a component type', 'Open an example']);
    await button(startCard(studio), 'Define a component type').click();
    await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(canvas(studio), 'Component1')).toHaveAttribute('aria-pressed', 'true');
    await expect(studio.getByRole('region', { name: 'Properties', exact: true })
      .getByLabel('Component type ID', { exact: true })).toBeFocused();

    await chooseView(studio, 'Architecture');
    await expect(startCard(studio).getByRole('button')).toHaveText(['Define requirements', 'Place a component', 'Open an example']);
    // The same action as the design path's Place a component: one component of the first type, with focus on it.
    await button(startCard(studio), 'Place a component').click();
    const placed = canvas(studio).getByRole('button', { name: /^component1\d*$/ });
    await expect(placed).toBeFocused();
    await expect(canvas(studio).locator('[data-diagram-node]'), 'one component is placed').toHaveCount(1);
    await expect(studio.getByRole('region', { name: 'Properties', exact: true })
      .getByLabel('Component type', { exact: true })).toHaveValue('Component1');
    await expect(startCard(studio)).toBeHidden();
  });

  test('the empty Availability canvas describes the view without the start actions', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await chooseView(studio, 'Availability');
    await expect(startCard(studio)).toBeVisible();
    await expect(startCard(studio).getByText(/^Availability shows the Architecture diagram/)).toBeVisible();
    await expect(startCard(studio).getByRole('button')).toHaveCount(0);
    await expect(startCard(studio).getByRole('link')).toHaveCount(0);
  });

  test('Open Architecture from Workloads focuses the first type to place, or New component without types', async ({ page }) => {
    const studio = await openStudio(page);
    await newDesign(studio);
    await chooseView(studio, 'Workloads');
    // The readiness action sits in the top row, or in the Menu when the view buttons leave it no room.
    await (await viewControl(studio, 'Open Architecture')).click();
    await expect(button(box(studio, 'New component type'), 'Add New component')).toBeFocused();

    await chooseView(studio, 'Components');
    await (await paletteTool(studio, 'Component type')).press('Enter');
    await chooseView(studio, 'Workloads');
    await (await viewControl(studio, 'Open Architecture')).click();
    await expect(button(box(studio, 'Components'), 'Add Component1')).toBeFocused();
    await expect(canvas(studio).locator('[data-diagram-node]'), 'nothing is placed yet').toHaveCount(0);
  });

  test('at 760 px the nested box opens clear of the build bar', async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 900 });
    const studio = await openStudio(page);
    await button(bar(studio), 'Components').click();
    await button(box(studio, 'Components'), 'New component type').click();
    const nested = box(studio, 'New component type');
    await expect(nested).toBeVisible();
    const barBox = await bar(studio).boundingBox();
    const nestedBox = await nested.boundingBox();
    expect(nestedBox.x, 'the nested box starts at or right of the bar\'s right edge').toBeGreaterThanOrEqual(barBox.x + barBox.width);
  });

  test('Search still finds every part', async ({ page }) => {
    const studio = await openStudio(page);
    await button(bar(studio), 'Search').click();
    const search = box(studio, 'Search');
    await search.getByRole('searchbox', { name: 'Search parts', exact: true }).fill('sink');
    await expect(button(search, 'Add Sink')).toBeVisible();
  });
});
