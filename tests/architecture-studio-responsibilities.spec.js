// What a component type is responsible for (type-first flow, Task 6), as Responsibility-Driven Design writes it on a CRC
// card: in the Components view a type's card shows its purpose, its responsibilities led by their kind and the types it
// works with; its Properties edit them, each action one undo step; a component's Properties show them read-only.
const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const {
  chooseView, openMenu, openStudio, showProperties, viewButton, studioAudit, typeCard, useDarkMode,
} = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = studioAudit;
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const group = (area, name) => area.getByRole('group', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const duties = (area, type) => group(area, `Responsibilities of ${type}`);
const card = typeCard;
const text = (area, words) => area.getByText(words, { exact: true });

/** The relay example, as `change` leaves it, under its own name. */
async function relayWith(change) {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Relay with responsibilities';
  change(model, id => model.types.find(type => type.id === id));
  return model;
}

async function openDesign(page, model) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'responsibilities.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

/**
 * Open the Components view and select the type's card, with the keyboard where Properties may cover it; returns its
 * Responsibilities group in Properties.
 */
async function selectType(studio, type, { keyboard = false } = {}) {
  await chooseView(studio, 'Components');
  const title = button(canvas(studio), type);
  if (keyboard) await title.press('Enter');
  else await title.click();
  const group = duties(properties(studio), type);
  await expect(group).toBeVisible();
  return group;
}

/** Expect the kind word to lead the line of `words` on the card: left of it, on the same line. */
async function expectLedBy(area, kind, words) {
  const rest = await text(area, words).boundingBox();
  const leads = await text(area, kind).evaluateAll((elements, { x, y }) => elements.some(element => {
    const box = element.getBoundingClientRect();
    return box.right <= x && Math.abs(box.top - y) < 2;
  }), rest);
  expect(leads, `${kind} leads “${words}”`).toBe(true);
}

const forwarderDuties = [['knows', 'which frames carry alerts'], ['does', 'has every decoded frame archived'],
  ['decides', 'whether a frame needs the attention of operations']];

test('a type card reads like a CRC card: purpose, responsibilities led by their kind, and the types it works with', async ({ page }) => {
  const studio = await openDesign(page, await relayWith((model, type) => {
    type('Forwarder').responsibilities = forwarderDuties.map(([kind, words]) => ({ kind, text: words }));
  }));
  await chooseView(studio, 'Components');
  const forwarder = card(studio, 'Forwarder');
  const lines = ['Sends each decoded frame where it is needed.', ...forwarderDuties.map(([, words]) => words),
    'Works with AlertReceiver, Archive, Decoder', 'forward : Frame'];
  for (const line of lines) await expect(text(forwarder, line)).toBeVisible();
  await expectLedBy(forwarder, 'Knows', 'which frames carry alerts');
  await expectLedBy(forwarder, 'Does', 'has every decoded frame archived');
  await expectLedBy(forwarder, 'Decides', 'whether a frame needs the attention of operations');
  // Between the kind line and the ports, in the order of a CRC card.
  const tops = await Promise.all(lines.map(line => text(forwarder, line).boundingBox().then(box => box.y)));
  expect(tops, 'purpose, responsibilities, Works with, then the ports').toEqual([...tops].sort((a, b) => a - b));
});

test('a card lists four responsibilities, then how many more', async ({ page }) => {
  const studio = await openDesign(page, await relayWith((model, type) => {
    type('Forwarder').responsibilities = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']
      .map(word => ({ kind: 'does', text: `the ${word} duty` }));
  }));
  await chooseView(studio, 'Components');
  const forwarder = card(studio, 'Forwarder');
  for (const line of ['the first duty', 'the fourth duty', '+ 2 more']) await expect(text(forwarder, line)).toBeVisible();
  await expect(text(forwarder, 'the fifth duty')).toHaveCount(0);
  const box = await forwarder.boundingBox();
  const last = await text(forwarder, 'Used by 1 component').boundingBox();
  expect(last.y + last.height, 'the card grows to hold every line').toBeLessThanOrEqual(box.y + box.height);
});

test('a type without purpose and responsibilities shows none of them on its card', async ({ page }) => {
  const studio = await openDesign(page, await relayWith((model, type) => {
    delete type('Archive').purpose;
    delete type('Archive').responsibilities;
  }));
  await chooseView(studio, 'Components');
  const archive = card(studio, 'Archive');
  await expect(text(archive, 'write : Frame')).toBeVisible();
  await expect(archive.getByText(/^(Works with|Knows|Does|Decides)\b/)).toHaveCount(0);
  await expect(button(canvas(studio), 'Archive')).toHaveAccessibleDescription(
    'Receives write (Frame). Sends written (Frame). write → 10 ms → written. Used by 1 component.');
});

test('a card’s description leads with the purpose, the responsibilities and the types it works with', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await expect(button(canvas(studio), 'Decoder')).toHaveAccessibleDescription(
    'Turns a raw frame from deep space into readable telemetry. Knows the coding scheme of the spacecraft. ' +
    'Does recovers the telemetry each frame carries. Works with Forwarder, Receiver. ' +
    'Receives decode (Frame). Sends decoded (Frame). decode → 820 ms → decoded. Used by 4 components.');
});

test('Add responsibility saves a new one of kind Does on Enter, and one Undo takes it back', async ({ page }) => {
  const studio = await openStudio(page);
  const list = await selectType(studio, 'Decoder');
  await button(list, 'Add responsibility').click();
  const added = group(list, 'New responsibility');
  await expect(field(added, 'Responsibility')).toBeFocused();
  await expect(field(added, 'Kind')).toHaveValue('does');
  await field(added, 'Responsibility').fill('reports a frame it cannot decode');
  await field(added, 'Responsibility').press('Enter');
  const third = group(list, 'Responsibility 3');
  await expect(field(third, 'Responsibility')).toHaveValue('reports a frame it cannot decode');
  await expect(field(third, 'Responsibility'), 'focus stays in the text just saved').toBeFocused();
  await expectLedBy(card(studio, 'Decoder'), 'Does', 'reports a frame it cannot decode');
  await button(studio, 'Undo').click();
  await expect(group(list, 'Responsibility 3')).toHaveCount(0);
  await expect(text(card(studio, 'Decoder'), 'reports a frame it cannot decode')).toHaveCount(0);
});

test('a new responsibility takes the Kind chosen in its row and is saved when focus leaves the row', async ({ page }) => {
  const studio = await openStudio(page);
  const list = await selectType(studio, 'Decoder');
  await button(list, 'Add responsibility').click();
  const added = group(list, 'New responsibility');
  await field(added, 'Responsibility').fill('which frames failed to decode');
  await field(added, 'Kind').selectOption({ label: 'Knows' });
  await expect(group(list, 'Responsibility 3'), 'choosing the Kind saves nothing yet').toHaveCount(0);
  await field(list, 'Purpose').click();
  await expect(field(group(list, 'Responsibility 3'), 'Kind')).toHaveValue('knows');
  await expectLedBy(card(studio, 'Decoder'), 'Knows', 'which frames failed to decode');
});

test('an empty new responsibility closes when focus leaves it, and Cancel discards one with text', async ({ page }) => {
  const studio = await openStudio(page);
  const list = await selectType(studio, 'Decoder');
  await button(list, 'Add responsibility').click();
  await field(list, 'Purpose').click();
  await expect(group(list, 'New responsibility')).toBeHidden();
  await button(list, 'Add responsibility').click();
  await field(group(list, 'New responsibility'), 'Responsibility').fill('not wanted');
  await button(group(list, 'New responsibility'), 'Cancel').click();
  await expect(group(list, 'New responsibility')).toBeHidden();
  await expect(button(list, 'Add responsibility')).toBeFocused();
  await expect(group(list, 'Responsibility 3')).toHaveCount(0);
  await expect(button(studio, 'Undo'), 'nothing was saved').toBeDisabled();
});

test('changing a kind, a text or the purpose and removing a responsibility are one undo step each', async ({ page }) => {
  const studio = await openStudio(page);
  const list = await selectType(studio, 'Decoder');
  const decoder = card(studio, 'Decoder');
  const first = group(list, 'Responsibility 1');

  await field(first, 'Kind').selectOption({ label: 'Decides' });
  await expectLedBy(decoder, 'Decides', 'the coding scheme of the spacecraft');
  await expect(field(first, 'Kind'), 'focus stays on the Kind used').toBeFocused();
  await button(studio, 'Undo').click();
  await expect(field(first, 'Kind')).toHaveValue('knows');
  await expectLedBy(decoder, 'Knows', 'the coding scheme of the spacecraft');

  const second = group(list, 'Responsibility 2');
  await field(second, 'Responsibility').fill('decodes frames in the order they arrive');
  await field(second, 'Responsibility').press('Enter');
  await expect(text(decoder, 'decodes frames in the order they arrive')).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(field(second, 'Responsibility')).toHaveValue('recovers the telemetry each frame carries');

  await field(list, 'Purpose').fill('Makes telemetry readable');
  await field(list, 'Purpose').press('Enter');
  await expect(text(decoder, 'Makes telemetry readable')).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(text(decoder, 'Turns a raw frame from deep space into readable telemetry.')).toBeVisible();

  await button(first, 'Remove responsibility').click();
  await expect(group(list, 'Responsibility 2')).toHaveCount(0);
  await expect(text(decoder, 'the coding scheme of the spacecraft')).toHaveCount(0);
  await button(studio, 'Undo').click();
  await expect(group(list, 'Responsibility 2')).toBeVisible();
  await expectLedBy(decoder, 'Knows', 'the coding scheme of the spacecraft');
});

test('with twelve responsibilities, Add responsibility is reached by the keyboard and says why it adds nothing', async ({ page }) => {
  const studio = await openDesign(page, await relayWith((model, type) => {
    type('Decoder').responsibilities = Array.from({ length: 12 }, (_, index) => ({ kind: 'does', text: `duty ${index + 1}` }));
  }));
  const list = await selectType(studio, 'Decoder');
  const add = button(list, 'Add responsibility');
  await add.focus();
  await expect(add).toBeFocused();
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await expect(add).toHaveAccessibleDescription('A component type lists at most 12 responsibilities.');
  await add.press('Enter');
  await expect(group(list, 'New responsibility')).toBeHidden();
});

test('Works with names the connected types, or says the type is not connected yet', async ({ page }) => {
  const studio = await openDesign(page, await relayWith(model => {
    // First, so its card is the first on the canvas.
    model.types.unshift({ id: 'Spare', purpose: 'Stands by', inputs: [{ id: 'take', event: 'Item' }], outputs: [],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 5, emit: [] }] }] });
  }));
  const spare = await selectType(studio, 'Spare');
  await expect(text(spare, 'Not connected to another component type yet.')).toBeVisible();
  await expect(spare.getByText(/^Works with/)).toHaveCount(0);
  await expect(text(spare, 'Derived from the connectors in Architecture.')).toHaveCount(0);
  const decoder = await selectType(studio, 'Decoder', { keyboard: true });
  await expect(text(decoder, 'Works with Forwarder, Receiver')).toBeVisible();
  await expect(text(decoder, 'Derived from the connectors in Architecture.')).toBeVisible();
});

test('a component shows its type’s responsibilities read-only, and Edit in Components opens the type there', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const summary = duties(properties(studio), 'Decoder');
  await expect(text(summary, 'Turns a raw frame from deep space into readable telemetry.')).toBeVisible();
  await expect(summary.getByRole('listitem')).toHaveText(['Knows the coding scheme of the spacecraft', 'Does recovers the telemetry each frame carries']);
  await expect(summary.getByRole('textbox')).toHaveCount(0);
  await button(summary, 'Edit in Components').click();
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Decoder')).toHaveAttribute('aria-pressed', 'true');
  await expect(field(duties(properties(studio), 'Decoder'), 'Purpose'))
    .toHaveValue('Turns a raw frame from deep space into readable telemetry.');
});

test('Component types reads Uses defaults for a type without responsibilities and opens it to edit', async ({ page }) => {
  const studio = await openDesign(page, await relayWith((model, type) => {
    delete type('Archive').purpose;
    delete type('Archive').responsibilities;
  }));
  const path = studio.getByRole('navigation', { name: 'Design path', exact: true });
  await path.getByText(/^Step \d of 8: /).click();
  const step = button(path, 'Component types Uses defaults, 1 type without responsibilities');
  await expect(step).toBeVisible();
  await step.click();
  await expect(viewButton(studio, 'Components')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'Archive')).toHaveAttribute('aria-pressed', 'true');
  await expect(field(duties(properties(studio), 'Archive'), 'Purpose')).toHaveValue('');
});

test('the responsibilities work in the phone Properties sheet at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Forwarder').click();
  const sheet = await showProperties(studio);
  const list = duties(sheet, 'Forwarder');
  await button(list, 'Add responsibility').click();
  await expect(field(group(list, 'New responsibility'), 'Responsibility')).toBeFocused();
  const overflow = await sheet.evaluate(element => [element, ...element.querySelectorAll('*')]
    .filter(item => item.scrollWidth > item.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(item).overflowX))
    .map(item => item.className || item.tagName));
  expect(overflow, 'nothing in the sheet scrolls sideways').toEqual([]);
  const [outer, inner] = [await sheet.boundingBox(), await list.boundingBox()];
  expect(inner.x + inner.width, 'the responsibilities fit the sheet').toBeLessThanOrEqual(outer.x + outer.width);
  const small = await list.evaluate(element => [...element.querySelectorAll('button, input, select, textarea')]
    .filter(item => item.offsetParent)
    .map(item => ({ name: item.getAttribute('aria-label') ?? item.textContent.trim(), box: item.getBoundingClientRect() }))
    .filter(({ box }) => box.width < 24 || box.height < 24).map(({ name }) => name));
  expect(small, 'every control is at least 24 by 24').toEqual([]);
});

test('a type with responsibilities passes the accessibility checkpoint in light and dark mode', async ({ page }) => {
  const studio = await openStudio(page);
  const list = await selectType(studio, 'Decoder');
  await button(list, 'Add responsibility').click();
  await a11yCheckpoint(page, 'a type’s responsibilities in Properties', audit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'a type’s responsibilities in Properties, dark mode', audit);
});

test('a component’s read-only responsibilities pass the accessibility checkpoint in light and dark mode', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await expect(duties(properties(studio), 'Decoder')).toBeVisible();
  await a11yCheckpoint(page, 'a component’s responsibilities in Properties', audit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'a component’s responsibilities in Properties, dark mode', audit);
});
