const { expect, test } = require('@playwright/test');
const { chooseView, openMenu, paletteTool, setAutoRun, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const field = (root, name) => root.getByLabel(name, { exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const save = studio => button(properties(studio), 'Save properties').press('Enter');
const add = async (studio, name) => (await paletteTool(studio, name)).press('Enter');
const view = (studio, name) => chooseView(studio, name);
const run = studio => button(studio, 'Run simulation').press('Enter');
const port = (studio, member, name, direction) => button(canvas(studio), new RegExp(`^${name} .+ ${direction} on ${member}$`));

async function blankDesign(page) {
  await page.setViewportSize({ width: 1728, height: 1080 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(canvas(studio), 'receiver')).toBeVisible();
  await openMenu(studio);
  await button(studio, 'New design').press('Enter');
  await expect(studio.getByRole('heading', { name: 'Untitled architecture', exact: true })).toBeVisible();
  await expect(canvas(studio).getByRole('button')).toHaveCount(0);
  return studio;
}

async function setText(studio, values) {
  for (const [label, value] of Object.entries(values)) await field(properties(studio), label).fill(String(value));
  await save(studio);
}

async function connect(from, to) {
  await from.press('Enter');
  await to.press('Enter');
}

/**
 * Define a component type in Components, name it and open its behavior with the starter behavior taken away, so the
 * scenario authors every port and handler itself.
 */
async function blankType(studio, type) {
  await view(studio, 'Components');
  await add(studio, 'Component type');
  await setText(studio, { 'Component type ID': type });
  await button(canvas(studio), `Open ${type} behavior`).press('Enter');
  for (const element of ['Handle receive', 'receive', 'send']) {
    await button(canvas(studio), element).press('Enter');
    await button(properties(studio), 'Remove').press('Enter');
    await expect(button(canvas(studio), element)).toHaveCount(0);
  }
}

async function authorComponent(studio, type, inputs, outputs) {
  await blankType(studio, type);
  for (const [direction, ports] of [['Input', inputs], ['Output', outputs]]) {
    for (const [id, event] of Object.entries(ports)) {
      await add(studio, `${direction} port`);
      await setText(studio, { 'Port ID': id, 'Event type': event });
    }
  }
}

async function authorHandler(studio, input, duration, output) {
  const panel = properties(studio);
  // A new input port comes with its handler; edit that handler.
  await button(canvas(studio), `Handle ${input}`).press('Enter');
  await expect(field(panel, 'Trigger input')).toHaveValue(input);
  await panel.getByText('Edit outcomes together', { exact: true }).click();
  const outcome = panel.getByRole('group', { name: 'Outcome 1', exact: true });
  await field(outcome, 'Service time (ms)').fill(String(duration));
  if (output) {
    await outcome.getByText('Emitted outputs', { exact: true }).click();
    await button(outcome, 'Add emission').click();
    await field(outcome, 'Output port to emit').selectOption(output);
  }
  await save(studio);
}

async function placeComponent(studio, type, id, host) {
  await add(studio, type);
  if (host) await field(properties(studio), 'Assigned host').selectOption(host);
  await setText(studio, { 'Instance ID': id });
}

/** A new design uses sites; these scenarios draw their own device links, so they choose explicit links first. */
async function explicitLinks(studio) {
  await button(studio, 'Network settings').press('Enter');
  await field(properties(studio), 'Network model').selectOption('explicit');
  await save(studio);
}

async function devices(studio, ...hosts) {
  await view(studio, 'Deployment');
  await explicitLinks(studio);
  for (const host of hosts) {
    await add(studio, 'Host');
    await setText(studio, { 'Host ID': host, 'Processing lanes': 1 });
  }
}

async function physicalLink(studio, from, to, delay, eventSizes, bidirectional = false) {
  await view(studio, 'Deployment');
  await connect(button(canvas(studio), `Network output on ${from}`), button(canvas(studio), `Network input on ${to}`));
  if (bidirectional) await field(properties(studio), 'Bidirectional (independent lanes)').check();
  await setText(studio, { 'Propagation delay (ms)': delay, 'Bandwidth (Mbps)': 1 });
  await button(studio, 'Network settings').press('Enter');
  await setText(studio, Object.fromEntries(eventSizes.map(event => [`${event} size (bytes)`, 250])));
}

async function once(studio, id, target, completion, deadline, assertion) {
  await view(studio, 'Workloads');
  await add(studio, 'Workload');
  const panel = properties(studio);
  await field(panel, 'Arrives at').selectOption(target);
  await field(panel, 'Completes at').selectOption(completion);
  await field(panel, 'Arrival pattern').selectOption('once');
  await setText(studio, { 'Workload ID': id, 'Completion deadline (ms)': deadline });
  if (assertion) {
    await panel.getByText('Output assertions', { exact: true }).click();
    await button(panel, 'Add output assertion').click();
    await field(panel, 'Assertion output').selectOption(assertion);
    await save(studio);
  }
  await button(canvas(studio), 'Experiment').press('Enter');
  await setText(studio, { 'Horizon (ms)': 60, Replications: 1, Seed: 5 });
}

async function downloadDesign(studio, name) {
  await openMenu(studio);
  const download = studio.page().waitForEvent('download');
  await button(studio, 'Download DSL').press('Enter');
  await (await download).saveAs(test.info().outputPath(name));
}

async function createPorts(studio, type, input, output) {
  await blankType(studio, type);
  await add(studio, 'Input port');
  await setText(studio, { 'Port ID': input, 'Event type': 'Cue' });
  await add(studio, 'Output port');
  await setText(studio, { 'Port ID': output, 'Event type': 'Cue' });
}

/** Give the type's only handler its service time and emission. */
async function handler(studio, output, time) {
  await button(canvas(studio), 'Outcome 1').press('Enter');
  await setText(studio, { 'Service time (ms)': time });
  await connect(button(canvas(studio), 'Emit event output on Outcome 1'), button(canvas(studio), `Emit event input on ${output}`));
}

async function arrival(studio, name, startMs, alarmCount) {
  await add(studio, 'Workload');
  const panel = properties(studio);
  await field(panel, 'Workload ID').fill(name);
  await field(panel, 'Arrives at').selectOption('publisher.offer');
  await field(panel, 'Completes at').selectOption('display.shown');
  await field(panel, 'Completion deadline (ms)').fill('20');
  await panel.getByText('Arrival window and request class', { exact: true }).click();
  await field(panel, 'Request class').fill(name);
  await field(panel, 'Start time (ms)').fill(String(startMs));
  await panel.getByText('Output assertions', { exact: true }).click();
  await button(panel, 'Add output assertion').click();
  await field(panel, 'Assertion output').selectOption('alarm.shown');
  await field(panel, 'Expected occurrences').fill(String(alarmCount));
  await save(studio);
}

async function resultCell(studio, tableName, rowHeader, column) {
  await showAllMeasurements(studio);
  const table = studio.getByRole('table', { name: tableName, exact: true });
  await expect(table).toBeVisible();
  const index = (await table.getByRole('columnheader').allTextContents()).indexOf(column);
  expect(index).toBeGreaterThan(0);
  return table.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name: rowHeader }) })
    .getByRole('cell').nth(index - 1);
}

test('the blank-design run error leads to an actionable Workloads prerequisite', async ({ page }) => {
  const studio = await blankDesign(page);
  await run(studio);
  const error = button(studio.getByRole('alert'), /Add (?:at least one|an) (?:workload|arrival stream)/i);
  await error.press('Enter');
  await expect(button(studio, 'Add Workload')).toBeDisabled();
  const architecture = button(studio, 'Open Architecture');
  await expect(architecture).toBeFocused();
  await architecture.press('Enter');
  await expect(button(studio, 'Add New component')).toBeFocused();
  await expect(canvas(studio).getByRole('button')).toHaveCount(0);
});

test('selecting a duplicate milestone error opens its exact draft field', async ({ page }) => {
  const studio = await blankDesign(page);
  await add(studio, 'New component');
  await view(studio, 'Workloads');
  await add(studio, 'Workload');
  const panel = properties(studio);
  await panel.getByText('Output milestones', { exact: true }).click();
  await button(panel, 'Add milestone').click();
  await save(studio);
  await button(panel, 'Add milestone').click();
  const second = field(panel.getByRole('group', { name: 'Milestone 2', exact: true }), 'Milestone ID');
  await second.fill('milestone1');
  await save(studio);
  await button(studio.getByRole('alert'), /identifier milestone1 is already in use/i).click();
  await expect(second).toBeFocused();
  await second.fill('finished');
  await save(studio);
  await expect(studio.getByRole('alert')).toBeEmpty();

  await second.fill('milestone1');
  await save(studio);
  await expect(studio.getByRole('alert')).toContainText('milestone1 is already in use');
  await second.fill('finished');
  await save(studio);
  await expect(studio.getByRole('alert')).toBeEmpty();
  await expect(studio.getByText('Edit rejected. Correct the reported issue to save the edit.', { exact: true })).toHaveCount(0);
});

test('a new graphical publish–subscribe design can be repaired, deployed and run across two devices', async ({ page }) => {
  test.setTimeout(90_000);
  const studio = await blankDesign(page);
  await setAutoRun(studio, false);
  const drawing = canvas(studio);
  const panel = properties(studio);
  const problems = studio.getByRole('alert');
  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });

  await view(studio, 'Deployment');
  await explicitLinks(studio);
  await add(studio, 'Host');
  await setText(studio, { 'Host ID': 'Desk', 'Processing lanes': 1 });
  await add(studio, 'Host');
  await setText(studio, { 'Host ID': 'Stage', 'Processing lanes': 2 });

  await createPorts(studio, 'CueDesk', 'offer', 'sent');
  await handler(studio, 'sent', 2);
  await createPorts(studio, 'Listener', 'receive', 'shown');
  await add(studio, 'Input port');
  await setText(studio, { 'Port ID': 'control', 'Event type': 'Control' });
  // Leave both inputs without a handler, so that the run reports the missing one on the wired input.
  for (const input of ['receive', 'control']) {
    await button(canvas(studio), `Handle ${input}`).press('Enter');
    await button(properties(studio), 'Remove').press('Enter');
  }

  await view(studio, 'Components');
  await add(studio, 'Connector type');
  await field(panel, 'Connector type ID').fill('CueChannel');
  await field(panel, 'Protocol').selectOption({ label: 'Publish–subscribe' });
  await setText(studio, { 'Event type': 'Cue', 'Input role ID': 'publish', 'Output role ID': 'deliver', 'Transfer delay (ms)': 1 });

  await view(studio, 'Architecture');
  await add(studio, 'Listener');
  await field(panel, 'Assigned host').selectOption('Stage');
  await setText(studio, { 'Instance ID': 'display' });
  await add(studio, 'Listener');
  await expect(field(panel, 'Assigned host')).toHaveValue('Stage');
  await setText(studio, { 'Instance ID': 'alarm' });
  await add(studio, 'CueDesk');
  await expect(field(panel, 'Assigned host')).toHaveValue('Desk');
  await setText(studio, { 'Instance ID': 'publisher' });
  await add(studio, 'CueChannel');
  await setText(studio, { 'Connector instance ID': 'bus' });
  await connect(port(studio, 'publisher', 'sent', 'output'), port(studio, 'bus', 'publish', 'input'));

  await view(studio, 'Workloads');
  await arrival(studio, 'routine', 0, 0);
  await arrival(studio, 'urgent', 30, 1);
  await button(drawing, 'Experiment').press('Enter');
  await setText(studio, { 'Horizon (ms)': 80, Replications: 1, Seed: 5 });

  await run(studio);
  await button(problems, /deliver.*(?:attach|connect)|(?:attach|connect).*deliver/i).click();
  const deliver = port(studio, 'bus', 'deliver', 'output');
  await expect(deliver).toBeFocused();
  const wrongPort = port(studio, 'display', 'control', 'input');
  await connect(deliver, wrongPort);
  const wrongAttachment = button(problems, /deliver.*Cue.*display\.control.*Control/i);
  await expect(wrongAttachment).toBeVisible();
  await wrongAttachment.press('Enter');
  await expect(wrongPort).toBeFocused();
  await expect(deliver).toHaveAttribute('aria-pressed', 'false');
  // An output attaches to one connector: drawing from the publisher again subscribes the new receiver to bus.
  await connect(port(studio, 'publisher', 'sent', 'output'), port(studio, 'display', 'receive', 'input'));
  await expect(button(drawing, /bus\.deliver to display\.receive/)).toBeVisible();
  await expect(port(studio, 'publisher', 'sent', 'output')).toHaveAttribute('aria-pressed', 'false');
  await connect(deliver, port(studio, 'alarm', 'receive', 'input'));

  await run(studio);
  const handlerError = button(problems, /display\.receive accepts Cue events.*no handler/i);
  await expect(handlerError).toBeVisible();
  await a11yCheckpoint(page, 'Missing handler in a visually authored design', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
  await handlerError.click();
  const receive = button(drawing, 'receive');
  await expect(receive).toBeFocused();
  await expect(receive).toHaveAttribute('aria-pressed', 'true');
  await add(studio, 'Handler');
  await handler(studio, 'shown', 3);

  await receive.press('Enter');
  await field(panel, 'Event type').fill('Notification');
  await save(studio);
  await expect(studio.getByText('Edit rejected. Correct the reported issue to save the edit.', { exact: true })).toBeVisible();
  await expect(field(panel, 'Event type')).toHaveValue('Notification');
  await button(problems, /bus\.deliver requires.*Cue.*display\.receive.*carrying Notification/i).click();
  await expect(button(drawing, /bus\.deliver to display\.receive/)).toBeFocused();
  await button(drawing, 'Open display behavior').press('Enter');
  await button(drawing, 'receive').press('Enter');
  await expect(field(panel, 'Event type')).toHaveValue('Cue');

  await run(studio);
  await button(problems, /no physical network path carries Cue from Desk to Stage/i).click();
  const transmit = button(drawing, 'Network output on Desk');
  await expect(transmit).toBeFocused();
  await connect(transmit, button(drawing, 'Network input on Stage'));
  await setText(studio, { 'Propagation delay (ms)': 4, 'Bandwidth (Mbps)': 1 });
  await button(studio, 'Network settings').press('Enter');
  await setText(studio, { 'Cue size (bytes)': 500 });
  await expect(problems).toBeEmpty();

  await view(studio, 'Workloads');
  await add(studio, 'Workload');
  await expect(field(panel, 'Arrives at')).toHaveValue('publisher.offer');
  await expect(field(panel, 'Completes at')).toHaveValue('display.shown');
  await button(studio, 'Undo').press('Enter');

  await button(drawing, 'routine').press('Enter');
  await field(panel, 'Arrives at').selectOption('display.receive');
  await field(panel, 'Completes at').selectOption('publisher.sent');
  await run(studio);
  await expect(await resultCell(studio, 'Simulated workloads', 'routine', 'Unobserved')).toHaveText('1');
  await button(studio, /no modeled path.*display\.receive to publisher\.sent/i).click();
  await expect(button(drawing, 'routine')).toBeFocused();
  await field(panel, 'Arrives at').selectOption('publisher.offer');
  await field(panel, 'Completes at').selectOption('display.shown');

  await button(drawing, 'Experiment').press('Enter');
  await setText(studio, { 'Horizon (ms)': 10 });
  await run(studio);
  await expect(await resultCell(studio, 'Simulated workloads', 'routine', 'Unobserved')).toHaveText('1');
  await expect(button(studio, /no modeled path/i)).toHaveCount(0);
  await view(studio, 'Workloads');
  await button(drawing, 'Experiment').press('Enter');
  await setText(studio, { 'Horizon (ms)': 80 });

  await view(studio, 'Architecture');
  const alarmBinding = button(drawing, /bus\.deliver to alarm\.receive/);
  await alarmBinding.press('Enter');
  await expect(field(panel, 'Match request class')).toHaveAccessibleDescription(/routine, urgent/);
  await setText(studio, { 'Match request class': 'urgentt' });
  await run(studio);
  await expect(problems).toBeEmpty();
  const assertions = studio.getByRole('table', { name: 'Output assertions', exact: true });
  await expect(assertions.getByRole('row', { name: /^urgent alarm\.shown 1 Through horizon 0 0 1 0$/ })).toBeVisible();
  await studio.getByText('View first replication trace', { exact: true }).click();
  await field(studio, 'Original request').selectOption('urgent:1');
  await expect(trace.getByRole('row').filter({ hasText: /urgent.*matched 1 of 2.*alarm\.receive.*urgentt/i })).toBeVisible();
  await button(studio, /alarm\.receive.*No configured workload uses.*urgentt/i).click();
  await expect(alarmBinding).toBeFocused();
  await expect(field(panel, 'Match request class')).toHaveValue('urgentt');
  await setText(studio, { 'Match request class': 'urgent' });

  await view(studio, 'Results');
  await expect(studio.getByText(/Results are stale/)).toBeVisible();
  await expect(assertions).toHaveCount(0);
  await run(studio);
  await expect(assertions.getByRole('row', { name: /^routine alarm\.shown 0 Through horizon 0 1 0 0$/ })).toBeVisible();
  await expect(assertions.getByRole('row', { name: /^urgent alarm\.shown 1 Through horizon 1 1 0 0$/ })).toBeVisible();
  await expect(await resultCell(studio, 'Observed workload latency', 'routine', 'Mean (ms)')).toHaveText('14');
  await expect(await resultCell(studio, 'Physical network links', /Desk → Stage/, 'Frames delivered')).toHaveText('3');

  await page.reload();
  await alarmBinding.press('Enter');
  await expect(field(panel, 'Match request class')).toHaveValue('urgent');
  await view(studio, 'Deployment');
  await expect(button(drawing, /4 ms · 1 Mbps.*Desk.*to Stage/)).toBeVisible();
  await run(studio);
  await showAllMeasurements(studio);
  await expect(assertions.getByRole('row', { name: /^urgent alarm\.shown 1 Through horizon 1 1 0 0$/ })).toBeVisible();
  await openMenu(studio);
  const downloading = page.waitForEvent('download');
  await button(studio, 'Download DSL').press('Enter');
  await (await downloading).saveAs(test.info().outputPath('cue-channel-visual-build.arch'));
});

test('from a blank canvas a pipeline can be debugged through its actual receiving attachment', async ({ page }) => {
  test.setTimeout(120_000);
  const studio = await blankDesign(page);
  const drawing = canvas(studio);
  const panel = properties(studio);
  await devices(studio, 'Edge', 'Core');
  await authorComponent(studio, 'Reader', { start: 'Frame' }, { frame: 'Frame' });
  await authorHandler(studio, 'start', 2, 'frame');
  await authorComponent(studio, 'Normalize', { receive: 'Frame', discard: 'Frame' }, { clean: 'Frame' });
  await authorHandler(studio, 'receive', 4, 'clean');
  await authorHandler(studio, 'discard', 1);
  await authorComponent(studio, 'Collector', { take: 'Frame' }, { done: 'Frame' });
  await authorHandler(studio, 'take', 3, 'done');

  await view(studio, 'Components');
  await add(studio, 'Connector type');
  await field(panel, 'Protocol').selectOption({ label: 'Pipe' });
  await setText(studio, { 'Connector type ID': 'FramePipe', 'Event type': 'Frame', 'Transfer delay (ms)': 1 });

  await view(studio, 'Architecture');
  await placeComponent(studio, 'Reader', 'source', 'Edge');
  await placeComponent(studio, 'Normalize', 'filter', 'Core');
  await placeComponent(studio, 'Collector', 'sink', 'Core');
  for (const id of ['intake', 'finish']) {
    await add(studio, 'FramePipe');
    await setText(studio, { 'Connector instance ID': id });
  }
  await connect(port(studio, 'source', 'frame', 'output'), port(studio, 'intake', 'writer', 'input'));
  await connect(port(studio, 'intake', 'reader', 'output'), port(studio, 'filter', 'discard', 'input'));
  await connect(port(studio, 'filter', 'clean', 'output'), port(studio, 'finish', 'writer', 'input'));
  await connect(port(studio, 'finish', 'reader', 'output'), port(studio, 'sink', 'take', 'input'));
  await physicalLink(studio, 'Edge', 'Core', 4, ['Frame']);
  await once(studio, 'job', 'source.start', 'sink.done', 20, 'filter.clean');

  await run(studio);
  await expect(await resultCell(studio, 'Simulated workloads', 'job', 'Unobserved')).toHaveText('1');
  const stalledPath = button(studio, /reached.*filter\.discard/i);
  await expect(stalledPath).toBeVisible();
  await stalledPath.press('Enter');
  await expect(button(drawing, /intake\.reader to filter\.discard/)).toBeFocused();
  await button(panel, 'Move destination').press('Enter');
  // Same event type, but this bypasses normalization. The completion alone would pass.
  await port(studio, 'sink', 'take', 'input').press('Enter');
  await run(studio);
  await expect(await resultCell(studio, 'Observed workload latency', 'job', 'Mean (ms)')).toHaveText('12');
  await expect(studio.getByRole('table', { name: 'Output assertions', exact: true })
    .getByRole('row', { name: /^job filter\.clean 1 Through horizon 0 0 1 0$/ })).toBeVisible();
  await button(studio, /assertion.*filter\.clean.*reached.*sink\.take/i).click();
  await expect(button(drawing, /intake\.reader to sink\.take/)).toBeFocused();
  await button(panel, 'Move destination').press('Enter');
  await port(studio, 'filter', 'receive', 'input').press('Enter');

  await run(studio);
  await expect(await resultCell(studio, 'Observed workload latency', 'job', 'Mean (ms)')).toHaveText('17');
  await expect(studio.getByRole('table', { name: 'Output assertions', exact: true })
    .getByRole('row', { name: /^job filter\.clean 1 Through horizon 1 1 0 0$/ })).toBeVisible();
  await expect(await resultCell(studio, 'Physical network links', /Edge → Core/, 'Frames delivered')).toHaveText('1');
  const sequence = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  const graphic = sequence.getByRole('img', { name: /Recorded sequence for job:1/ });
  await expect(graphic).toContainText(/leg\s*7\s*ms/);
  await expect(graphic).toContainText('Edge');
  await expect(graphic).toContainText('Core');
  await expect(graphic).toContainText(/\+17\s*ms/);
  await graphic.screenshot({ path: test.info().outputPath('pipeline-sequence.png') });
  await studio.getByText('View first replication trace', { exact: true }).click();
  await expect(studio.getByRole('table', { name: 'First replication trace', exact: true })
    .getByRole('row', { name: /14 Connector delivery sink\.take job:1/ })).toBeVisible();
  await downloadDesign(studio, 'pipeline-visual-build.arch');
});

test('from a blank canvas a call-return pair names the wrong return and executes a real round trip after repair', async ({ page }) => {
  test.setTimeout(120_000);
  const studio = await blankDesign(page);
  const drawing = canvas(studio);
  const panel = properties(studio);
  await devices(studio, 'Console', 'Lab');
  await authorComponent(studio, 'Caller', { start: 'Request', received: 'Reply', receiptOnly: 'Reply' }, { request: 'Request', confirmed: 'Reply' });
  await authorHandler(studio, 'start', 1, 'request');
  await authorHandler(studio, 'received', 2, 'confirmed');
  await authorHandler(studio, 'receiptOnly', 1);
  await authorComponent(studio, 'Service', { query: 'Request', spare: 'Reply' }, { answer: 'Reply' });
  await authorHandler(studio, 'query', 5, 'answer');
  await authorHandler(studio, 'spare', 1);

  await view(studio, 'Components');
  await add(studio, 'Connector type');
  await field(panel, 'Protocol').selectOption({ label: 'Call–return' });
  await setText(studio, { 'Connector type ID': 'StatusRPC', 'Request delay (ms)': 1, 'Reply delay (ms)': 2, 'Reply timeout (ms)': 45 });
  await view(studio, 'Architecture');
  await placeComponent(studio, 'Caller', 'client', 'Console');
  await placeComponent(studio, 'Service', 'server', 'Lab');
  await add(studio, 'StatusRPC');
  await setText(studio, { 'Connector instance ID': 'rpc' });
  await connect(port(studio, 'client', 'request', 'output'), port(studio, 'rpc', 'caller', 'input'));
  await connect(port(studio, 'rpc', 'callee', 'output'), port(studio, 'server', 'query', 'input'));
  await connect(port(studio, 'server', 'answer', 'output'), port(studio, 'rpc', 'response', 'input'));
  await connect(port(studio, 'rpc', 'return', 'output'), port(studio, 'server', 'spare', 'input'));
  await physicalLink(studio, 'Console', 'Lab', 3, ['Request', 'Reply'], true);
  await once(studio, 'inquiry', 'client.start', 'client.confirmed', 25);

  await run(studio);
  const wrongReturn = button(studio.getByRole('alert'), /rpc\.return.*server\.spare.*client\.request.*client/i);
  await expect(wrongReturn).toBeVisible();
  await expect(studio.getByRole('table', { name: 'Observed workload latency' })).toHaveCount(0);
  await wrongReturn.press('Enter');
  await expect(button(drawing, /rpc\.return to server\.spare/)).toBeFocused();
  await expect(field(panel, 'Member port')).toHaveValue('server.spare');
  await button(panel, 'Move destination').press('Enter');
  await port(studio, 'client', 'receiptOnly', 'input').press('Enter');

  // The right member can still receive the reply on the wrong input.
  await run(studio);
  await expect(await resultCell(studio, 'Simulated workloads', 'inquiry', 'Unobserved')).toHaveText('1');
  await studio.getByText('View first replication trace', { exact: true }).click();
  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  await expect(trace.getByRole('row', { name: /19 Connector return client\.receiptOnly inquiry:1 .*Reply matched the originating call/ })).toBeVisible();
  await button(studio, /no modeled path.*client\.confirmed.*reached client\.receiptOnly/i).press('Enter');
  await expect(button(drawing, /rpc\.return to client\.receiptOnly/)).toBeFocused();
  await button(panel, 'Move destination').press('Enter');
  await port(studio, 'client', 'received', 'input').press('Enter');
  await expect(button(drawing, /rpc\.return to client\.received/)).toBeVisible();

  await run(studio);
  await expect(await resultCell(studio, 'Observed workload latency', 'inquiry', 'Mean (ms)')).toHaveText('21');
  for (const direction of [/Console → Lab/, /Lab → Console/]) {
    await expect(await resultCell(studio, 'Physical network links', direction, 'Frames delivered')).toHaveText('1');
  }
  const sequence = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  const graphic = sequence.getByRole('img', { name: /Recorded sequence for inquiry:1/ });
  await expect(graphic).toContainText('Console');
  await expect(graphic).toContainText('Lab');
  await expect(graphic).toContainText(/\+21\s*ms/);
  const messages = sequence.getByRole('list', { name: 'Message timeline', exact: true });
  await expect(messages.getByRole('listitem').filter({ hasText: 'server.answer' }))
    .toContainText(/\+19 ms.*Return.*server\.answer → client\.received.*leg 7 ms/);
  await graphic.screenshot({ path: test.info().outputPath('call-return-sequence.png') });
  await studio.getByText('View first replication trace', { exact: true }).click();
  await expect(trace.getByRole('row', { name: /19 Connector return client\.received inquiry:1 .*Reply matched the originating call/ })).toBeVisible();
  await downloadDesign(studio, 'call-return-visual-build.arch');
});
