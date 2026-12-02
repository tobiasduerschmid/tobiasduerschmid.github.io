const { expect, test } = require('@playwright/test');
const { showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const studioPath = '/SEBook/tools/architecture-studio';
const workspaceName = 'Architecture Studio workspace';
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const wire = (canvas, caption, from, to) => button(canvas, `${caption}: ${from} to ${to}`);
const port = (canvas, member, name, direction) => button(canvas, new RegExp(`^${name} .+ ${direction} on ${member}$`));
const grip = (canvas, end) => button(canvas, `Move ${end}`);

async function open(page, model) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: workspaceName, exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(button(canvas, 'receiver')).toBeVisible();
  if (model) {
    await studio.getByText('Project', { exact: true }).click();
    await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
      name: 'rewire.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
    });
    await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  }
  return { studio, canvas };
}

async function example(id) {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  return structuredClone(studioExamples.find(item => item.id === id).model);
}

const relayPositions = {
  'receiver': [24, 84], 'decoder1': [380, 24], 'decoder2': [380, 158], 'decoder3': [380, 292],
  'decoder4': [380, 426], 'spare': [790, 158], 'forwarder': [760, 292], 'archive': [1130, 292], 'alerts': [1130, 434],
};

async function relayWithSpare(type = 'Decoder') {
  const relay = await example('relay');
  relay.title = 'Relay with spare';
  relay.instances.push({ id: 'spare', type, host: 'Compute', queue: 8 });
  relay.diagramLayout = { topology: Object.fromEntries(Object.entries(relayPositions)
    .map(([name, [x, y]]) => [`instance:${name}`, { x, y }])) };
  return relay;
}

async function drag(page, handle, toward) {
  await expect(handle).toBeInViewport();
  const start = await handle.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(toward.x, toward.y, { steps: 12 });
  await page.mouse.up();
}

async function center(target) {
  await expect(target).toBeInViewport();
  const box = await target.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function inspectJson(studio) {
  const project = studio.getByText('Project', { exact: true });
  await project.click();
  const pending = studio.page().waitForEvent('download');
  await button(studio, 'Download JSON').click();
  const chunks = [];
  for await (const chunk of await (await pending).createReadStream()) chunks.push(chunk);
  await project.click();
  return JSON.parse(Buffer.concat(chunks).toString());
}

function typedPipe() {
  const type = { id: 'Device', inputs: [{ id: 'receive', event: 'Event' }, { id: 'reset', event: 'Reset' }],
    outputs: [{ id: 'sent', event: 'Event' }],
    handlers: ['receive', 'reset'].map(input => ({ input, outcomes: [{ probability: 1, durationMs: 1, emit: ['sent'] }] })) };
  return { version: 1, title: 'Two possible recorders', types: [type],
    instances: ['source', 'recorder', 'backup'].map(id => ({ id, type: 'Device', host: 'Board', queue: 0 })),
    hosts: [{ id: 'Board', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [], connectorTypes: [{ id: 'Stream', kind: 'pipe', roles: [
      { id: 'writer', direction: 'input', event: 'Event' }, { id: 'reader', direction: 'output', event: 'Event' },
    ] }],
    connectorInstances: [{ id: 'rawPipe', type: 'Stream', attachments: [
      { role: 'writer', endpoint: 'source.sent' }, { role: 'reader', endpoint: 'recorder.receive' },
    ] }], workloads: [{ id: 'pulse', target: 'source.receive', completion: 'recorder.sent', schedule: 'once',
      startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 4 }], experiment: { horizonMs: 8, replications: 1, seed: 5 } };
}

for (const invalid of [{ id: 'sent', direction: 'output', event: 'Event' }, { id: 'reset', direction: 'input', event: 'Reset' }]) {
  test(`a rejected pipe destination names the role and focuses recorder.${invalid.id}, then accepts a compatible retry`, async ({ page }) => {
    await page.setViewportSize({ width: 1560, height: 1000 });
    const model = typedPipe();
    const { studio, canvas } = await open(page, model);
    const original = wire(canvas, 'Attachment', 'rawPipe.reader', 'recorder.receive');
    const mistaken = port(canvas, 'recorder', invalid.id, invalid.direction);
    await original.press('Enter');
    if (invalid.id === 'reset') {
      await button(studio, 'Fit diagram').click();
      await drag(page, grip(canvas, 'destination'), await center(mistaken));
    } else {
      await grip(canvas, 'destination').press('Enter');
      await mistaken.press('Enter');
    }
    const error = studio.getByRole('alert').getByRole('button', { name: /rawPipe\.reader/ });
    await expect(error).toBeVisible();
    await expect(error).toContainText('recorder.receive');
    await expect(error).toContainText(/input.*event type Event/);
    await expect(error).toContainText(new RegExp(`recorder\\.${invalid.id}.*${invalid.direction}.*${invalid.event}`));
    await expect(mistaken).toBeFocused();
    await expect(original).toBeVisible();
    await expect(button(studio, 'Undo')).toBeDisabled();
    await error.press('Enter');
    await expect(mistaken).toBeFocused();
    await port(canvas, 'backup', 'receive', 'input').press('Enter');
    await expect(wire(canvas, 'Attachment', 'rawPipe.reader', 'backup.receive')).toBeVisible();
    await expect(studio.getByRole('alert')).toBeEmpty();
    const edited = await inspectJson(studio);
    expect(edited.connectorInstances[0].attachments).toEqual([
      model.connectorInstances[0].attachments[0], { role: 'reader', endpoint: 'backup.receive' },
    ]);
    await button(studio, 'Undo').press('Enter');
    await expect(original).toBeVisible();
  });
}

test('inspecting a rejected new attachment leaves wiring idle until the learner explicitly retries', async ({ page }) => {
  const model = typedPipe();
  model.connectorTypes[0].kind = 'broadcast';
  const { studio, canvas } = await open(page, model);
  const wrongPort = port(canvas, 'recorder', 'reset', 'input');
  const origin = port(canvas, 'rawPipe', 'reader', 'output');
  await origin.press('Enter');
  await wrongPort.press('Enter');
  await expect(origin).toHaveAttribute('aria-pressed', 'false');
  const problems = studio.getByRole('alert');
  const error = problems.getByRole('button', { name: /requires an input.*recorder\.reset/ });
  await expect(error).toContainText(/input.*event type Event/);
  await expect(error).toContainText(/recorder\.reset.*input.*Reset/);
  await a11yCheckpoint(page, 'Rejected new attachment and explicit retry', {
    feature: 'architecture-studio', include: `[aria-label="${workspaceName}"]`,
  });
  await error.press('Enter');
  await expect(wrongPort).toBeFocused();
  await expect(origin).toHaveAttribute('aria-pressed', 'false');
  await expect(button(studio, 'Undo')).toBeDisabled();
  await button(problems, 'Retry from rawPipe.reader').press('Enter');
  await expect(origin).toBeFocused();
  await expect(origin).toHaveAttribute('aria-pressed', 'true');
  await port(canvas, 'backup', 'receive', 'input').press('Enter');
  await expect(wire(canvas, 'Attachment', 'rawPipe.reader', 'backup.receive')).toBeVisible();
  expect((await inspectJson(studio)).connectorInstances[0].attachments).toEqual([
    ...model.connectorInstances[0].attachments, { role: 'reader', endpoint: 'backup.receive' },
  ]);
});

test('an attachment with no other valid destination still explains an attempted port and can be canceled', async ({ page }) => {
  const model = typedPipe();
  model.instances = model.instances.filter(item => item.id !== 'backup');
  model.types.push({ id: 'Emitter', inputs: [{ id: 'start', event: 'Start' }], outputs: [{ id: 'sent', event: 'Event' }],
    handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs: 1, emit: ['sent'] }] }] });
  model.instances.find(item => item.id === 'source').type = 'Emitter';
  model.workloads[0].target = 'source.start';
  const { studio, canvas } = await open(page, model);
  const original = wire(canvas, 'Attachment', 'rawPipe.reader', 'recorder.receive');
  await original.press('Enter');
  const movingEnd = grip(canvas, 'destination');
  await movingEnd.press('Enter');
  await port(canvas, 'recorder', 'reset', 'input').press('Enter');
  await expect(studio.getByRole('alert')).toContainText(/rawPipe\.reader.*recorder\.reset/);
  await expect(studio.getByRole('alert')).toContainText(/no other compatible input/i);
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('alert')).toBeEmpty();
  await expect(movingEnd).toBeFocused();
  await expect(original).toHaveAttribute('aria-pressed', 'true');
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('dragging a dispatch destination preserves the selected branch weight, delay and connection order', async ({ page }) => {
  await page.setViewportSize({ width: 1560, height: 1000 });
  const relay = await relayWithSpare();
  for (const link of relay.connections.filter(item => item.mode === 'dispatch')) link.delayMs = 11;
  relay.connections.find(item => item.id === 'dispatch2').weight = 3;
  const { studio, canvas } = await open(page, relay);
  const original = wire(canvas, 'Dispatch', 'receiver.dispatch', 'decoder2.decode');
  await original.click();
  await drag(page, grip(canvas, 'destination'), await center(port(canvas, 'spare', 'decode', 'input')));
  await expect(wire(canvas, 'Dispatch', 'receiver.dispatch', 'spare.decode')).toHaveAttribute('aria-pressed', 'true');
  const changed = await inspectJson(studio);
  expect(changed.connections).toEqual(relay.connections.map(connection =>
    connection.id === 'dispatch2' ? { id: 'dispatch2', from: 'receiver.dispatch', to: 'spare.decode', mode: 'dispatch', delayMs: 11, weight: 3 } : connection));
  await studio.getByRole('tab', { name: 'DSL', exact: true }).click();
  await expect(studio.getByLabel('DSL source', { exact: true })).toHaveValue(/Attachment spare\.decode To dispatch2\.destination;/);
});

test('dragging a queued source changes the next simulation in one undoable edit', async ({ page }) => {
  await page.setViewportSize({ width: 1560, height: 1000 });
  const pipeline = await example('pipeline');
  pipeline.title = 'Switchable inspection';
  pipeline.instances.push({ id: 'reserve', type: 'Stage', host: 'Line', queue: 8 });
  pipeline.diagramLayout = { topology: {
    'instance:inspect': { x: 32, y: 60 }, 'instance:reserve': { x: 32, y: 234 }, 'instance:pack': { x: 430, y: 130 },
  } };
  const { studio, canvas } = await open(page, pipeline);
  await button(studio, 'Run simulation').click();
  await expect(studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
  await button(studio, 'Architecture').click();
  const original = wire(canvas, 'Queued', 'inspect.done', 'pack.take');
  const moved = wire(canvas, 'Queued', 'reserve.done', 'pack.take');
  await original.click();
  await drag(page, grip(canvas, 'source'), await center(port(canvas, 'reserve', 'done', 'output')));
  await expect(moved).toBeVisible();
  await expect(studio.getByText(/Design changed.*fresh results/)).toBeVisible();
  await button(studio, 'Run simulation').click();
  await expect(studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  const result = latency.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'items', exact: true }) });
  const headers = await latency.getByRole('columnheader').allTextContents();
  await expect(result.getByRole('cell').nth(headers.indexOf('Observations') - 1)).toHaveText('0');
  await button(studio, 'Architecture').click();
  await button(studio, 'Undo').click();
  await expect(original).toBeVisible();
  await expect(button(studio, 'Undo')).toBeDisabled();
  await button(studio, 'Redo').click();
  await expect(moved).toBeVisible();
});

test('invalid and blank drops, or Escape after choosing an end, leave the wire in place', async ({ page }) => {
  await page.setViewportSize({ width: 1560, height: 1000 });
  const { studio, canvas } = await open(page, await relayWithSpare('AlertReceiver'));
  const original = wire(canvas, 'Dispatch', 'receiver.dispatch', 'decoder2.decode');
  await original.click();
  const destination = grip(canvas, 'destination');
  await drag(page, destination, await center(port(canvas, 'spare', 'notify', 'input')));
  await expect(studio.getByText(/event type|carries Frame/i).filter({ visible: true })).toHaveCount(1);
  await expect(original).toBeVisible();
  const frame = await canvas.boundingBox();
  await drag(page, destination, { x: frame.x + 110, y: frame.y + 340 });
  await expect(original).toBeVisible();
  await destination.press('Enter');
  await page.keyboard.press('Escape');
  await expect(destination).toBeFocused();
  await expect(original).toHaveAttribute('aria-pressed', 'true');
  await expect(button(studio, 'Undo')).toBeDisabled();
});

test('keyboard reconnection in an assembly preserves the public delegation port', async ({ page }) => {
  await page.setViewportSize({ width: 1560, height: 1000 });
  const model = await example('nested');
  model.title = 'Nested alternate binding';
  const definition = model.assemblyLibrary.find(item => item.id === 'Link');
  definition.instances.push({ id: 'spare', type: 'Stamp', host: 'processor', queue: 0 });
  const { studio, canvas } = await open(page, model);
  await button(canvas, 'Open left assembly').press('Enter');
  await wire(canvas, 'Output binding', 'marker.done', 'exit.exit').press('Enter');
  await expect(grip(canvas, 'destination')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(grip(canvas, 'source')).toBeFocused();
  await page.keyboard.press('Enter');
  const candidate = port(canvas, 'spare', 'done', 'output');
  await expect(candidate).toHaveAttribute('aria-description', /compatible source/i);
  await candidate.press('Enter');
  await expect(wire(canvas, 'Output binding', 'spare.done', 'exit.exit')).toBeVisible();
  await studio.getByRole('tab', { name: 'DSL', exact: true }).click();
  await expect(studio.getByLabel('DSL source', { exact: true })).toHaveValue(/Boundary exit Output Parcel From spare\.done;/);
  await expect(studio.getByLabel('DSL source', { exact: true })).toHaveValue(/Attachment marker\.take To mark-verified\.destination;/);
});

test.describe('touch reconnection', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('tapping a selected wire grip and a highlighted port moves that end', async ({ page }) => {
    const model = await example('pipeline');
    model.title = 'Touch inspection';
    model.instances.push({ id: 'reserve', type: 'Stage', host: 'Line', queue: 1 });
    model.diagramLayout = { topology: {
      'instance:inspect': { x: 24, y: 24 }, 'instance:pack': { x: 24, y: 200 }, 'instance:reserve': { x: 24, y: 372 },
    } };
    const { studio, canvas } = await open(page, model);
    await wire(canvas, 'Queued', 'inspect.done', 'pack.take').press('Enter');
    // Fit both ends and the alternative to the narrow viewport before using the visual grips.
    const tools = studio.getByText('Tools', { exact: true });
    await tools.tap();
    await button(studio, 'Fit diagram').tap();
    await tools.tap();
    await grip(canvas, 'source').tap();
    const candidate = port(canvas, 'reserve', 'done', 'output');
    await expect(candidate).toHaveAttribute('aria-description', /compatible source/i);
    await a11yCheckpoint(page, 'Architecture Studio choosing a compatible port', {
      feature: 'architecture-studio', include: `[aria-label="${workspaceName}"]`,
    });
    await candidate.tap();
    await expect(wire(canvas, 'Queued', 'reserve.done', 'pack.take')).toBeVisible();
  });
});
