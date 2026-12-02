const { test, expect } = require('@playwright/test');
const { showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const studioPath = '/SEBook/tools/architecture-studio';
const featureAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const diagram = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const field = (area, name) => area.getByLabel(name, { exact: true });

function noticeBoard() {
  const event = 'Pulse';
  return {
    version: 1, title: 'Notice board',
    types: [['Publisher', 2], ['Observer', 1]].map(([id, durationMs]) => ({
      id, inputs: [{ id: 'receive', event }], outputs: [{ id: 'send', event }],
      handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs, emit: ['send'] }] }],
    })),
    instances: ['source', 'primary', 'matching', 'unmatched'].map((id, index) => ({
      id, type: index === 0 ? 'Publisher' : 'Observer', queue: 0, host: 'compute',
    })),
    hosts: [{ id: 'compute', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [],
    workloads: [{ id: 'notice', target: 'source.receive', completion: 'primary.send', requestClass: 'alerts',
      schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 6,
      assertions: [{ output: 'matching.send', count: 1 }, { output: 'unmatched.send', count: 0 }] }],
    experiment: { horizonMs: 10, replications: 1, seed: 7 },
  };
}

test('a learner can inspect the museum join and change its transfer timing in the library DSL', async ({ page }) => {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Example design').selectOption('museum-workflow');
  await button(studio, 'Load example').click();
  await button(diagram(studio), 'both-clearances').click();
  await button(properties(studio), 'Inspect executable definition').click();
  for (const step of ['AllApprovals · Join', 'Join protocol', 'join', 'Request-keyed set insertion']) {
    await button(studio, step).click();
  }
  await expect(studio.getByRole('region', { name: 'Definition data' })).toContainText('original request');

  await button(studio, 'Library').click();
  await studio.getByRole('tab', { name: 'DSL', exact: true }).click();
  const source = field(studio, 'DSL source');
  await expect(source).toHaveValue(/Protocol correlated-join;/);
  await source.fill((await source.inputValue()).replace('Protocol correlated-join;', 'Protocol correlated-join; Settings { Delay 2 ms; }'));
  await button(studio, 'Apply text').click();
  await expect(studio.getByText('Text applied.', { exact: true })).toBeVisible();
  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  // The poster arrived at 1 ms and its final approval at 5 ms. Adding 2 ms delivery gives 6 ms offer-relative.
  await expect(await resultCell(latency, 'poster', 'Mean (ms)')).toHaveText('6');
  await expect(await resultCell(latency, 'painting', 'Mean (ms)')).toHaveText('10');
});

async function openModel(page, model) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(button(diagram(studio), 'receiver')).toBeVisible();
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Open JSON design').setInputFiles({
    name: 'notices.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

async function attach(studio, output, input) {
  await button(diagram(studio), output).press('Enter');
  await button(diagram(studio), input).press('Enter');
}

async function resultCell(table, rowName, header) {
  await expect(table).toBeVisible();
  const headings = await table.getByRole('columnheader').allTextContents();
  expect(headings).toContain(header);
  return table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: rowName, exact: true }) })
    .getByRole('cell').nth(headings.indexOf(header) - 1);
}

test('a named publish–subscribe connector delivers one event to each matching attachment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openModel(page, noticeBoard());
  await button(studio, 'Library').click();
  const add = button(studio, 'Add Connector type');
  await expect(add).toBeVisible();
  await add.click();
  const type = properties(studio);
  await field(type, 'Connector type ID').fill('NoticeChannel');
  await field(type, 'Protocol').selectOption('publish-subscribe');
  await field(type, 'Event type').fill('Pulse');
  await field(type, 'Input role ID').fill('publish');
  await field(type, 'Output role ID').fill('deliver');
  await field(type, 'Transfer delay (ms)').fill('3');
  await button(type, 'Save properties').click();
  await expect(button(diagram(studio), 'NoticeChannel')).toBeVisible();

  await button(studio, 'Architecture').click();
  await button(studio, 'Add NoticeChannel').click();
  await expect(button(diagram(studio), 'noticeChannel1')).toBeVisible();
  await attach(studio, /send.*output on source/, /publish.*input on noticeChannel1/);
  for (const member of ['primary', 'matching', 'unmatched']) {
    await attach(studio, /deliver.*output on noticeChannel1/, new RegExp(`receive.*input on ${member}`));
  }
  const filtered = button(diagram(studio), /noticeChannel1\.deliver to unmatched\.receive/);
  await filtered.press('Enter');
  await field(properties(studio), 'Match request class').fill('billing');
  await button(properties(studio), 'Save properties').click();
  await a11yCheckpoint(page, 'named connector attachment properties', featureAudit);

  await button(studio, 'Run simulation').click();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  await expect(latency).toBeVisible();
  await expect(await resultCell(latency, 'notice', 'Mean (ms)')).toHaveText('6');
  const assertions = studio.getByRole('table', { name: 'Output assertions', exact: true });
  await expect(assertions.getByRole('row', { name: /^notice matching\.send 1 Through horizon 1 1 0 0$/ })).toBeVisible();
  await expect(assertions.getByRole('row', { name: /^notice unmatched\.send 0 Through horizon 0 1 0 0$/ })).toBeVisible();
});

test('moving one named connector attachment preserves its filter and other arms', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = noticeBoard();
  model.connectorTypes = [{ id: 'NoticeChannel', kind: 'publish-subscribe', roles: [
    { id: 'publish', direction: 'input', event: 'Pulse' }, { id: 'deliver', direction: 'output', event: 'Pulse' },
  ] }];
  model.connectorInstances = [{ id: 'announcements', type: 'NoticeChannel', attachments: [
    { role: 'publish', endpoint: 'source.send' }, { role: 'deliver', endpoint: 'primary.receive' },
    { role: 'deliver', endpoint: 'unmatched.receive', match: 'billing' },
  ] }];
  const studio = await openModel(page, model);
  const original = button(diagram(studio), /Match billing: announcements\.deliver to unmatched\.receive/);
  await expect(original).toBeVisible();
  await original.press('Enter');
  await button(properties(studio), 'Move destination').press('Enter');
  await button(diagram(studio), /receive.*input on matching/).press('Enter');

  const moved = button(diagram(studio), /Match billing: announcements\.deliver to matching\.receive/);
  await expect(moved).toBeVisible();
  await expect(original).toHaveCount(0);
  await expect(button(diagram(studio), /announcements\.deliver to primary\.receive/)).toBeVisible();
  await expect(button(diagram(studio), /source\.send to announcements\.publish/)).toBeVisible();
  await button(studio, 'Undo').click();
  await expect(original).toBeVisible();
  await expect(moved).toHaveCount(0);
});

test('a connector type keeps its attachments when a role is renamed and the change is undone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = noticeBoard();
  model.connectorTypes = [{ id: 'NoticeChannel', kind: 'broadcast', roles: [
    { id: 'broadcast', direction: 'input', event: 'Pulse' }, { id: 'deliver', direction: 'output', event: 'Pulse' },
  ] }];
  model.connectorInstances = [{ id: 'announcements', type: 'NoticeChannel', attachments: [
    { role: 'broadcast', endpoint: 'source.send' }, { role: 'deliver', endpoint: 'primary.receive' },
  ] }];
  const studio = await openModel(page, model);
  const arm = role => button(diagram(studio), new RegExp(`announcements\\.${role} to primary\\.receive`));
  await expect(arm('deliver')).toBeVisible();
  await button(studio, 'Library').click();
  await button(diagram(studio), 'NoticeChannel').click();
  await field(properties(studio), 'Output role ID').fill('deliverNotice');
  await button(properties(studio), 'Save properties').click();
  await button(studio, 'Architecture').click();
  await expect(arm('deliverNotice')).toBeVisible();
  await expect(arm('deliver')).toHaveCount(0);

  await button(studio, 'Undo').click();
  await expect(arm('deliver')).toBeVisible();
  await button(studio, 'Redo').click();
  await expect(arm('deliverNotice')).toBeVisible();
  await page.reload();
  await expect(arm('deliverNotice')).toBeVisible();
  await button(diagram(studio), 'announcements').click();
  await button(properties(studio), 'Inspect executable definition').click();
  const data = studio.getByRole('region', { name: 'Definition data', exact: true });
  await expect(data).toContainText('announcements');
  await expect(data).toContainText('NoticeChannel');
});

test('the named channel carries a publish–subscribe style claim in the GUI', async ({ page }) => {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Example design').selectOption({ label: 'Notification channel' });
  await button(studio, 'Load example').click();
  await expect(studio.getByRole('heading', { name: 'Notification channel', exact: true })).toBeVisible();
  await studio.getByText('Analysis', { exact: true }).click();
  await button(studio, 'Styles and tactics').click();
  const styles = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await field(styles, 'Style profile').selectOption('publish-subscribe');
  await field(styles, 'Publisher role').selectOption('publisher');
  await field(styles, 'Channel role').selectOption('notifications');
  await field(styles, 'Subscriber role').selectOption(['console', 'alerts', 'digest']);
  await button(styles, 'Check style').click();
  await expect(styles.getByText('No style violations.', { exact: true })).toBeVisible();
});

test('subscriber-filter captions sit alongside their own attachment and leave the other arms clear', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await studio.getByText('Project', { exact: true }).click();
  await field(studio, 'Example design').selectOption({ label: 'Notification channel' });
  await button(studio, 'Load example').click();
  const canvas = diagram(studio);
  const arms = await Promise.all(['console', 'alerts', 'digest'].map(async member => {
    const control = button(canvas, new RegExp(`notifications\\.deliver to ${member}\\.receive`));
    await expect(control).toBeVisible();
    const id = await control.getAttribute('data-diagram-edge');
    const route = await canvas.locator(`path[data-diagram-edge="${id}"]`).evaluate(path => {
      const transform = path.getScreenCTM();
      const length = path.getTotalLength();
      return Array.from({ length: 201 }, (_, index) => {
        const { x, y } = path.getPointAtLength(length * index / 200).matrixTransform(transform);
        return { x, y };
      });
    });
    return route;
  }));
  for (const [index, matchingClass] of [[1, 'urgent'], [2, 'daily']]) {
    const caption = canvas.getByText(`Match ${matchingClass}`, { exact: true });
    const { x, y, width, height } = await caption.boundingBox();
    const nearCenter = arms[index].find(point => Math.abs(point.x - (x + width / 2)) < 3 &&
      Math.abs(point.y - arms[index].at(-1).y) < 2);
    expect(nearCenter).toBeDefined();
    expect(Math.max(y - nearCenter.y, nearCenter.y - (y + height))).toBeLessThan(14);
    expect(arms.some((arm, armIndex) => armIndex !== index && arm.some(point =>
      point.x > x && point.x < x + width && point.y > y && point.y < y + height))).toBe(false);
  }
});

test('a shared assembly exposes its authored connector and typed attachment', async ({ page }) => {
  const model = noticeBoard();
  const members = model.instances.slice(0, 2).map(item => ({ ...item, host: 'local' }));
  model.instances = [];
  model.connectorTypes = [{ id: 'NoticePipe', kind: 'pipe', roles: [
    { id: 'push', direction: 'input', event: 'Pulse' }, { id: 'pull', direction: 'output', event: 'Pulse' },
  ] }];
  model.assemblyLibrary = [{ id: 'Station', kind: 'component', hostRoles: ['local'],
    inputs: [{ id: 'post', event: 'Pulse', to: 'source.receive' }], outputs: [{ id: 'shown', event: 'Pulse', from: 'primary.send' }],
    instances: members, connections: [], connectorInstances: [{ id: 'noticePipe', type: 'NoticePipe', attachments: [
      { role: 'push', endpoint: 'source.send' }, { role: 'pull', endpoint: 'primary.receive' },
    ] }],
  }];
  model.assemblies = [{ id: 'station', definition: 'Station', hosts: { local: 'compute' } }];
  model.workloads = [{ ...model.workloads[0], target: 'station.post', completion: 'station.shown', assertions: [] }];
  const studio = await openModel(page, model);
  await button(diagram(studio), 'Open station assembly').click();
  await button(diagram(studio), 'noticePipe').press('Enter');
  await button(properties(studio), 'pull to primary.receive').click();
  await expect(field(properties(studio), 'Member port')).toHaveValue('primary.receive');
  await expect(field(properties(studio), 'Connector role')).toHaveValue('pull');
  await button(properties(studio), 'Inspect executable definition').click();
  const data = studio.getByRole('region', { name: 'Definition data', exact: true });
  await expect(data).toContainText('primary.receive');
  await expect(data).toContainText('pull');
});
