const { expect, test } = require('@playwright/test');
const { showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const studioPath = '/SEBook/tools/architecture-studio';
const workspaceName = 'Architecture Studio workspace';
const visualAudit = { feature: 'architecture-studio', include: `[aria-label="${workspaceName}"]` };

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const canvasFor = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const propertiesFor = studio => studio.getByRole('region', { name: 'Properties', exact: true });

async function openStudio(page) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: workspaceName, exact: true });
  await expect(canvasFor(studio)).toBeVisible();
  return studio;
}

async function add(studio, item) {
  await button(studio, `Add ${item}`).press('Enter');
}

async function saveFields(studio, fields) {
  const properties = propertiesFor(studio);
  for (const [name, value] of Object.entries(fields)) await properties.getByLabel(name, { exact: true }).fill(String(value));
  await button(properties, 'Save properties').press('Enter');
}

async function connect(canvas, output, input) {
  await button(canvas, output).press('Enter');
  await button(canvas, input).press('Enter');
}

async function buildEcho(studio) {
  const canvas = canvasFor(studio);
  await button(studio, 'Library').press('Enter');
  await add(studio, 'Component type');
  await button(canvas, 'Component1').press('Enter');
  await saveFields(studio, { 'Component type ID': 'Echo' });
  await add(studio, 'Input port');
  await saveFields(studio, { 'Port ID': 'receive', 'Event type': 'Ping' });
  await add(studio, 'Output port');
  await saveFields(studio, { 'Port ID': 'send', 'Event type': 'Ping' });
  await button(canvas, 'Outcome 1').press('Enter');
  await saveFields(studio, { 'Service time (ms)': 2 });
  await connect(canvas, /^Emit event output on Outcome 1$/, /^Emit event input on send$/);
  await expect(button(canvas, /^Emits: Outcome 1\.emit to send\.emit$/)).toBeVisible();
  await button(studio, 'Library').press('Enter');
}

async function buildWrapper(studio) {
  const canvas = canvasFor(studio);
  await add(studio, 'Assembly');
  await button(studio, 'Back to Library').press('Enter');
  await button(canvas, 'Assembly1').press('Enter');
  await saveFields(studio, { 'Definition ID': 'Wrapper' });
  await button(propertiesFor(studio), 'Open assembly').press('Enter');
  await add(studio, 'Echo');
  await add(studio, 'Public input');
  await saveFields(studio, { 'Public port ID': 'in' });
  await add(studio, 'Public output');
  await saveFields(studio, { 'Public port ID': 'out' });
  await expect(button(canvas, /Input binding: in\.in to echo1\.receive/)).toBeVisible();
  await expect(button(canvas, /Output binding: echo1\.send to out\.out/)).toBeVisible();
  await a11yCheckpoint(studio.page(), 'Architecture Studio assembly bindings', visualAudit);
}

async function configurePair(studio) {
  const canvas = canvasFor(studio);
  await button(studio, 'Architecture').press('Enter');
  await add(studio, 'Wrapper');
  await saveFields(studio, { 'Occurrence ID': 'first' });
  await add(studio, 'Wrapper');
  await saveFields(studio, { 'Occurrence ID': 'second' });
  await connect(canvas, 'out Out · Ping, output on first', 'in In · Ping, input on second');
  await saveFields(studio, { 'Transfer delay (ms)': 3 });
  await button(studio, 'Deployment').press('Enter');
  await expect(button(canvas, /processor on Shared.*allocation for first/)).toBeVisible();
  await expect(button(canvas, /processor on Shared.*allocation for second/)).toBeVisible();
}

async function configureExperiment(studio) {
  const canvas = canvasFor(studio);
  await button(studio, 'Workloads').press('Enter');
  await add(studio, 'Workload');
  await expect(propertiesFor(studio).getByLabel('Arrives at', { exact: true })).toHaveValue('first.in');
  await expect(propertiesFor(studio).getByLabel('Completes at', { exact: true })).toHaveValue('second.out');
  await saveFields(studio, { 'Workload ID': 'request', 'Completion deadline (ms)': 7 });
  await button(canvas, 'Experiment').press('Enter');
  await saveFields(studio, { 'Horizon (ms)': 8, Replications: 1 });
}

async function checkResult(studio, tableName, columnName, expected) {
  await showAllMeasurements(studio);
  const table = studio.getByRole('table', { name: tableName, exact: true });
  await expect(table).toBeVisible();
  const headers = await table.getByRole('columnheader').allTextContents();
  const column = headers.indexOf(columnName);
  expect(column).toBeGreaterThan(0);
  const row = table.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name: 'request', exact: true }) });
  await expect(row.getByRole('cell').nth(column - 1)).toHaveText(expected);
}

async function expectLatency(studio, latency, onTime) {
  await button(studio, 'Run simulation').press('Enter');
  await checkResult(studio, 'Observed workload latency', 'Mean (ms)', latency);
  await checkResult(studio, 'Workload deadline results', 'On time', onTime);
}

async function download(studio) {
  const waiting = studio.page().waitForEvent('download');
  await studio.getByText('Project', { exact: true }).click();
  await button(studio, 'Download JSON').press('Enter');
  const stream = await (await waiting).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

test('a visually authored reusable assembly preserves its shared placement and serial timing after export and import', async ({ page, browser }) => {
  const studio = await openStudio(page);
  const canvas = canvasFor(studio);
  await studio.getByText('Project', { exact: true }).click();
  await button(studio, 'New design').press('Enter');
  await expect(studio.getByRole('heading', { name: 'Untitled architecture', exact: true })).toBeVisible();
  await button(studio, 'Deployment').press('Enter');
  await add(studio, 'Host');
  await saveFields(studio, { 'Host ID': 'Shared', 'Processing lanes': 1 });

  await buildEcho(studio);
  await buildWrapper(studio);
  await configurePair(studio);
  await configureExperiment(studio);
  await expectLatency(studio, '7', '1');

  await button(studio, 'Architecture').press('Enter');
  await button(canvas, /first\.out to second\.in/).press('Enter');
  await saveFields(studio, { 'Transfer delay (ms)': 4 });
  await button(studio, 'Results').press('Enter');
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toBeHidden();
  await expect(studio.getByText(/Results are stale/)).toBeVisible();
  await expectLatency(studio, '8', '0');

  const exported = await download(studio);
  const saved = JSON.parse(exported.toString());
  expect(saved.hosts).toMatchObject([{ id: 'Shared', slots: 1 }]);
  expect(saved.assemblies).toMatchObject([
    { id: 'first', definition: 'Wrapper', hosts: { processor: 'Shared' } },
    { id: 'second', definition: 'Wrapper', hosts: { processor: 'Shared' } },
  ]);
  expect(saved.connections).toMatchObject([{ from: 'first.out', to: 'second.in', delayMs: 4 }]);

  const importedContext = await browser.newContext();
  try {
    const importedStudio = await openStudio(await importedContext.newPage());
    await importedStudio.getByText('Project', { exact: true }).click();
    await importedStudio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
      name: 'wrapper.json', mimeType: 'application/json', buffer: exported,
    });
    await expect(button(canvasFor(importedStudio), /first\.out to second\.in/)).toBeVisible();
    await expectLatency(importedStudio, '8', '0');
  } finally {
    await importedContext.close();
  }
});

function statefulDesign() {
  return {
    version: 1, title: 'Pulse response',
    types: [{
      id: 'Pulse', inputs: [{ id: 'take', event: 'PulseEvent' }], outputs: [{ id: 'done', event: 'PulseEvent' }],
      states: ['Ready', 'Busy'], initialState: 'Ready',
      handlers: [
        { input: 'take', state: 'Ready', requestClass: 'burst', outcomes: [{ probability: 1, durationMs: 2, emit: ['done'], nextState: 'Busy' }] },
        { input: 'take', state: 'Busy', outcomes: [{ probability: 1, durationMs: 3, emit: ['done'] }] },
      ],
    }],
    hosts: [{ id: 'Machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [{ id: 'pulse', type: 'Pulse', host: 'Machine', queue: 0 }], connections: [],
    workloads: [{
      id: 'request', target: 'pulse.take', completion: 'pulse.done', requestClass: 'burst', schedule: 'once',
      startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 4,
    }],
    experiment: { horizonMs: 8, replications: 1, seed: 2 },
  };
}

test('a UML state transition exposes its trigger, guard and effects and edits the simulated behavior', async ({ page }) => {
  const studio = await openStudio(page);
  const canvas = canvasFor(studio);
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'pulse.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(statefulDesign())),
  });
  await button(canvas, 'Open pulse behavior').press('Enter');
  await button(studio, 'State machine').press('Enter');
  await expect(studio.getByRole('heading', { name: 'Pulse state machine', exact: true })).toBeVisible();
  await expect(canvas.getByRole('img', { name: 'Initial pseudostate', exact: true })).toHaveAccessibleDescription('Initial pseudostate enters Ready.');
  const external = button(canvas, /take\(PulseEvent\) \[request class = burst\] \/ service 2 ms, emit done/);
  await expect(external).toBeVisible();
  await expect(button(canvas, /take\(PulseEvent\) \/ service 3 ms, emit done/)).toBeVisible();
  await external.press('Enter');
  await propertiesFor(studio).getByLabel('Service time (ms)', { exact: true }).fill('5');
  await button(studio, 'Activity').press('Enter');
  await expect(button(canvas, 'Handle take')).toHaveCount(2);
  await button(studio, 'State machine').press('Enter');
  await expect(button(canvas, /\[request class = burst\] \/ service 5 ms/)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio guarded state transition', visualAudit);
  await button(studio, 'Back to Architecture').press('Enter');
  await expectLatency(studio, '5', '0');
});

test('dropping a loose typed port creates its element and connector in a single history step', async ({ page }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  const decoder = model.types.find(item => item.id === 'Decoder');
  decoder.inputs.push({ id: 'verify', event: 'Frame' });
  decoder.handlers.push({ input: 'verify', outcomes: [{ probability: 1, durationMs: 10, emit: ['decoded'] }] });

  const studio = await openStudio(page);
  const canvas = canvasFor(studio);
  await studio.getByText('Project', { exact: true }).click();
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'relay-verification.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  const source = button(canvas, 'dispatch Out · Frame, output on receiver');
  await source.scrollIntoViewIfNeeded();
  const start = await source.boundingBox();
  const frame = await canvas.boundingBox();
  const top = Math.max(0, frame.y);
  const bottom = Math.min(page.viewportSize().height, frame.y + frame.height);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(frame.x + 10, top + (bottom - top) * 0.65, { steps: 10 });
  await page.mouse.up();

  const chooser = page.getByRole('dialog', { name: 'Add and connect element', exact: true });
  const options = chooser.getByRole('combobox', { name: 'Element and port', exact: true });
  await expect(chooser).toBeVisible();
  await expect(options.getByRole('option', { name: 'Decoder · decode (Frame)', exact: true })).toHaveCount(1);
  await expect(options.getByRole('option', { name: 'Decoder · verify (Frame)', exact: true })).toHaveCount(1);
  await a11yCheckpoint(page, 'Architecture Studio create and connect chooser', { ...visualAudit, include: 'dialog[open]' });
  await button(chooser, 'Cancel').press('Enter');
  await expect(chooser).toBeHidden();
  await expect(button(canvas, 'decoder5')).toHaveCount(0);

  await source.press('Enter');
  await button(studio, 'Create connected element').press('Enter');
  await options.selectOption({ label: 'Decoder · verify (Frame)' });
  await button(chooser, 'Create and connect').press('Enter');
  const attached = button(canvas, /receiver\.dispatch to decoder5\.verify/);
  await expect(attached).toBeVisible();
  const exported = JSON.parse((await download(studio)).toString());
  expect(exported.instances.find(item => item.id === 'decoder5')?.type).toBe('Decoder');
  expect(exported.connections.find(item => item.to === 'decoder5.verify')).toMatchObject({ from: 'receiver.dispatch', mode: 'dispatch' });
  await studio.getByText('Project', { exact: true }).click();
  await button(studio, 'Undo').press('Enter');
  await expect(attached).toHaveCount(0);
  await expect(button(canvas, 'decoder5')).toHaveCount(0);
  await button(studio, 'Redo').press('Enter');
  await expect(attached).toBeVisible();
  await expect(button(canvas, 'decoder5')).toBeVisible();
});
