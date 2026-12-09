const { test, expect } = require('@playwright/test');
const { chooseView, openMenu, paletteTool, showAllMeasurements, showText } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const path = '/SEBook/tools/architecture-studio';
const featureAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

async function open(page) {
  await page.goto(path);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(studio.getByRole('button', { name: 'receiver', exact: true })).toBeVisible();
  return studio;
}

const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const source = studio => studio.getByLabel('DSL source', { exact: true });
// The text sheet is named Text, and in the Components view Components as text.
const textSheet = studio => studio.getByRole('region', { name: /^(Text|Components as text)$/ });
const textAction = (studio, name) => textSheet(studio).getByRole('button', { name, exact: true });

async function apply(studio, view, text) {
  await chooseView(studio, view);
  await showText(studio);
  await source(studio).fill(text);
  await textAction(studio, 'Apply text').click();
  await expect(studio.getByText('Text applied.', { exact: true })).toBeVisible();
}

async function expectMean(studio, value) {
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(latency).toBeVisible();
  const headers = await latency.getByRole('columnheader').allTextContents();
  await expect(latency.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name: 'pulse', exact: true }) })
    .getByRole('cell').nth(headers.indexOf('Mean (ms)') - 1)).toHaveText(String(value));
}

test('create an executable design in scoped text views, edit the diagram, and reload the result', async ({ page }) => {
  const studio = await open(page);
  await openMenu(studio);
  await studio.getByRole('button', { name: 'New design', exact: true }).click();
  await apply(studio, 'Components', `Library {
  ComponentType Echo {
    Port in Input Pulse;
    Port out Output Pulse;
    On in { Outcome { Probability 1; Duration 2 ms; Emit out; } }
  }
}`);
  await apply(studio, 'Deployment', `Deployment {
  Host Machine {
    Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W;
  }
}`);
  await apply(studio, 'Architecture', `System "Escaped \\"Relay\\" design" {
  Component first : Echo { Host Machine; WaitingCapacity 0; }
  Component second : Echo { Host Machine; WaitingCapacity 0; }
  Connector wire {
    Role source; Role destination; Mode queue; Delay 3 ms;
    Attachment first.out To wire.source;
    Attachment second.in To wire.destination;
  }
}`);
  await apply(studio, 'Workloads', `Workloads {
  Workload pulse {
    Target first.in; Completion second.out; Schedule once;
    Start 0 ms; Interval none; Until none; Deadline 7 ms;
    Assert second.out { Count 1; Within 9 ms; }
  }
  Experiment { Horizon 9 ms; Replications 1; Seed 7; }
}`);
  await expectMean(studio, 7);
  await chooseView(studio, 'Architecture');
  await showText(studio, false);
  await canvas(studio).getByRole('button', { name: /first\.out to second\.in/ }).click();
  await properties(studio).getByLabel('Transfer delay (ms)', { exact: true }).fill('4');
  await properties(studio).getByRole('button', { name: 'Save properties', exact: true }).click();
  const second = canvas(studio).getByRole('button', { name: 'second', exact: true });
  await second.scrollIntoViewIfNeeded();
  const before = await second.boundingBox();
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y, { steps: 9 });
  await page.mouse.up();
  await expect.poll(async () => (await second.boundingBox()).x).toBeGreaterThan(before.x + 25);
  // The saved diagram position (drawing coordinates), whatever zoom the reloaded canvas opens at.
  const position = () => second.evaluate(label => label.closest('[data-diagram-node]')?.offsetLeft ?? 0);
  const moved = await position();
  await showText(studio);
  await expect(source(studio)).toHaveValue(/Delay 4 ms;/);
  await page.reload();
  await expect(studio.getByRole('heading', { name: 'Escaped "Relay" design', exact: true })).toBeVisible();
  await expect.poll(position).toBe(moved);
  await expectMean(studio, 8);
  const deadline = studio.getByRole('table', { name: 'Workload deadline results', exact: true });
  const headers = await deadline.getByRole('columnheader').allTextContents();
  await expect(deadline.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'pulse', exact: true }) })
    .getByRole('cell').nth(headers.indexOf('On time') - 1)).toHaveText('0');

  await chooseView(studio, 'Architecture');
  await canvas(studio).getByRole('button', { name: 'Open first behavior', exact: true }).click();
  await showText(studio);
  const behavior = await source(studio).inputValue();
  expect(behavior).toMatch(/^Behavior Echo\s*\{/);
  await source(studio).fill(behavior.replace('Duration 2 ms;', 'Duration 1.5 ms;'));
  await textAction(studio, 'Apply text').click();
  await expect(studio.getByText('Text applied.', { exact: true })).toBeVisible();
  await expectMean(studio, 7);
});

test('invalid source and a conflicting diagram edit both remain recoverable', async ({ page }) => {
  const studio = await open(page);
  // Text is a toggle button: the keyboard presses it, and focus stays on it.
  const text = studio.getByRole('button', { name: 'Text', exact: true });
  await text.press('Enter');
  await expect(text).toBeFocused();
  await expect(text).toHaveAttribute('aria-pressed', 'true');
  const original = await source(studio).inputValue();
  const incomplete = `${original.trim()}\nConnector unfinished`;
  await source(studio).fill(incomplete);
  await textAction(studio, 'Apply text').click();
  await expect(studio.getByRole('region', { name: 'Text', exact: true }).getByRole('alert')).toContainText(/line \d+, column \d+/i);
  await expect(source(studio)).toHaveAttribute('aria-invalid', 'true');
  await a11yCheckpoint(page, 'Architecture Studio invalid DSL', featureAudit);

  await chooseView(studio, 'Deployment');
  await showText(studio);
  await expect(source(studio)).toHaveValue(/^Deployment\s*\{/);
  await chooseView(studio, 'Architecture');
  await expect(source(studio)).toHaveValue(incomplete);

  await showText(studio, false);
  await canvas(studio).getByRole('button', { name: 'receiver', exact: true }).click();
  await properties(studio).getByLabel('Waiting capacity', { exact: true }).fill('23');
  await properties(studio).getByRole('button', { name: 'Save properties', exact: true }).click();
  await showText(studio);
  await expect(source(studio)).toHaveValue(incomplete);
  await expect(textAction(studio, 'Apply text')).toBeDisabled();
  await expect(studio.getByText(/this view changed while you were editing/i)).toBeVisible();
  await textAction(studio, 'Discard text edits').click();
  await expect(source(studio)).toHaveValue(/WaitingCapacity 23;/);
  await expect(source(studio)).not.toHaveAttribute('aria-invalid', 'true');
});

test('a System draft with an embedded Library protects an intervening library edit', async ({ page }) => {
  const studio = await open(page);
  await chooseView(studio, 'Components');
  await showText(studio);
  const library = await source(studio).inputValue();

  await chooseView(studio, 'Architecture');
  await showText(studio);
  const topology = await source(studio).inputValue();
  const combined = topology.replace(/}\s*$/, `${library}\n}`);
  await source(studio).fill(combined);

  await chooseView(studio, 'Components');
  await showText(studio, false);
  await (await paletteTool(studio, 'Component type')).click();
  await chooseView(studio, 'Architecture');

  await expect(source(studio)).toHaveValue(combined);
  await expect(textAction(studio, 'Apply text')).toBeDisabled();
  await expect(studio.getByText(/this view changed while you were editing/i)).toBeVisible();
  await textAction(studio, 'Discard text edits').click();
});
