// The Studio as a game's stage: an embedded Studio with a mission that a page drives step by step. A view revealed
// later opens fitted, the page's ring can be taken away and can sit on a line, a read-only mission looks read-only,
// a mission can open one watchdog field and a warm spare's host, and the page can show its run at a moment.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { canvas, connected, embed, properties, views } = require('./helpers/architecture-studio-embed');
const { gatedDesign } = require('../scripts/tests/helpers/architecture-studio-watch-models.js');

const studioAudit = { feature: 'architecture-studio' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const ring = studio => studio.page().frameLocator('iframe[title="Architecture Studio"]').locator('[data-studio-tour-ring]');

/**
 * A heartbeat-watched worker behind a gate on host Machine, its watchdog on Monitor, and a warm spare of the worker
 * on host Spare, added by a recorded Replicate and distribute; a fourth host, Reserve, is linked to the others.
 */
function spareDesign() {
  const design = gatedDesign({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, mttfMs: null, startupMs: 300, horizonMs: 20000,
    monitorHost: { mttfMs: null, mttrMs: null } });
  design.title = 'Gated worker with a warm spare';
  const idle = id => ({ id, slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  design.hosts.push(idle('Spare'), idle('Reserve'));
  const link = (id, from, to) => ({ id, from, to, latencyMs: 0, bandwidthMbps: 1000, bidirectional: true });
  design.networkLinks.push(link('spare-machine', 'Spare', 'Machine'), link('spare-monitor', 'Spare', 'Monitor'),
    link('reserve-machine', 'Reserve', 'Machine'), link('reserve-monitor', 'Reserve', 'Monitor'));
  design.tacticApplications = [{ id: 'warmSpare', request: {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', replicas: [{ id: 'spare', host: 'Spare', standby: true }],
  } }];
  return design;
}

const zoomText = studio => studio.locator('[data-studio-diagram-zoom]').textContent();

test('a view a step reveals later opens fitted, as the first one does', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    show: { views: ['topology'], zoom: 'fit', menu: false, palette: false, properties: false },
    steps: { where: { show: { views: ['deployment-diagram'] } } },
  } });
  await connected(page);
  await page.evaluate(() => window.handle.reveal('where'));
  expect(await page.evaluate(() => window.handle.openView('deployment-diagram'))).toBe(true);
  await expect(canvas(studio).locator('[data-diagram-node="host:Spare"]')).toBeVisible();
  const opened = await zoomText(studio);
  await button(studio, 'Fit diagram').click();
  await expect.poll(() => zoomText(studio), 'Fit changes nothing: the view opened fitted').toBe(opened);
});

test('the page takes a ring without a note away, and a ring on a connector sits on its line', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: { show: { views: ['topology'], properties: false } } });
  await connected(page);
  await page.evaluate(() => window.handle.highlight({ component: 'gate' }));
  await expect(ring(studio)).toBeVisible();
  await page.evaluate(() => window.handle.clearHighlight());
  await expect(ring(studio)).toBeHidden();

  await page.evaluate(() => window.handle.highlight({ connector: 'handoff' }));
  await expect(ring(studio)).toBeVisible();
  const boxes = await page.frameLocator('iframe[title="Architecture Studio"]').locator('body').evaluate(body => {
    const box = element => { const { left, top, right, bottom } = element.getBoundingClientRect(); return { left, top, right, bottom }; };
    const route = [...body.querySelectorAll('.studio-diagram-route-hit')].find(path => path.dataset.diagramEdge === 'connection:handoff');
    return { ring: box(body.querySelector('[data-studio-tour-ring]')), line: box(route) };
  });
  // The ring takes in the whole line, from the gate to the worker, not only the label at its middle.
  expect(boxes.ring.left).toBeLessThanOrEqual(boxes.line.left);
  expect(boxes.ring.right).toBeGreaterThanOrEqual(boxes.line.right);
  expect(boxes.ring.top).toBeLessThanOrEqual(boxes.line.top);
  expect(boxes.ring.bottom).toBeGreaterThanOrEqual(boxes.line.bottom);
});

const visibleMarks = card => card.locator('.studio-uml-extend:visible');

test('a read-only mission hides the editing parts it names, and a given part shows no way to change it', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    show: { views: ['topology'], menu: false, palette: false, properties: false, guide: false, assistant: false,
      ports: false, history: false, overlays: false, more: false, help: false, banner: false, toasts: false },
  } });
  await connected(page);
  const frame = page.frameLocator('iframe[title="Architecture Studio"]');
  const worker = canvas(studio).locator('[data-diagram-node="instance:worker"]');
  await expect(worker).toBeVisible();
  await expect(visibleMarks(worker)).toHaveCount(0);
  await expect(worker.getByRole('button', { name: /input on worker/ })).toBeDisabled();
  for (const name of ['Undo', 'Redo']) await expect(button(studio, name)).toBeHidden();
  await expect(studio.getByText('Overlays', { exact: true })).toBeHidden();
  await expect(studio.getByRole('group', { name: 'Canvas' }).getByText('More', { exact: true })).toBeHidden();
  await expect(studio.getByRole('button', { name: /^Explain / })).toHaveCount(0);
  await expect(button(studio, 'Fit diagram')).toBeVisible();
  await expect(frame.getByText('SE Book', { exact: true }).first()).toBeHidden();
  // A passing message is still said to a screen reader, but not drawn as a toast.
  await page.evaluate(() => window.handle.run());
  const said = studio.getByRole('status').filter({ hasText: 'Simulation complete.' });
  await expect(said).toHaveCount(1);
  expect((await studio.getByRole('group', { name: 'Status', exact: true }).boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
  await a11yCheckpoint(page, 'embedded Studio, read-only mission', studioAudit);
});

test('a given component shows no port to start a line from, while one the student may change keeps them', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    given: [{ path: 'instances.gate', name: 'the gate' }], show: { views: ['topology'], properties: false },
  } });
  await connected(page);
  const card = id => canvas(studio).locator(`[data-diagram-node="instance:${id}"]`);
  await expect(card('gate')).toBeVisible();
  await expect(visibleMarks(card('gate'))).toHaveCount(0);
  await expect(card('gate').getByRole('button', { name: /output on gate/ })).toBeDisabled();
  await expect(card('worker').getByRole('button', { name: /output on worker/ })).toBeEnabled();
  await expect(visibleMarks(card('worker'))).not.toHaveCount(0);
});

test('a mission that shows a watchdog\'s timeout lets the student change that one field of a given type', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    given: [{ path: 'types', name: 'the component types' }],
    show: { views: ['availability'], palette: false, fields: { instance: ['timeoutMs'] } },
  } });
  await connected(page);
  await button(canvas(studio), 'monitor').click();
  const timeout = properties(studio).getByLabel('Timeout (ms)', { exact: true });
  await expect(timeout).toBeEnabled();
  await expect(properties(studio).getByLabel('Interval (ms)', { exact: true })).toBeHidden();
  await a11yCheckpoint(page, 'embedded Studio, a watchdog timeout to change', studioAudit);
  await timeout.fill('3000');
  await button(properties(studio), 'Save properties').click();
  await expect.poll(() => page.evaluate(() => window.handle.snapshot().model.types.find(type => type.watch)?.watch.timeoutMs)).toBe(3000);

  // Anything else in the type stays as given.
  const changed = await page.evaluate(() => {
    const model = structuredClone(window.handle.snapshot().model);
    model.types.find(type => type.watch).watch.intervalMs = 400;
    return window.handle.apply(model);
  });
  expect(changed).toBe(false);
});

const spareHost = page => page.evaluate(() => window.handle.snapshot().model.tacticApplications[0].request.replicas[0].host);

test('a mission that allows it lets the student select the warm spare and move it to another device', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    show: { views: ['deployment-diagram'], palette: false, fields: { replica: ['host'] } },
  } });
  await connected(page);
  const spare = canvas(studio).locator('[data-diagram-node="replica:spare"]');
  await expect(spare).toContainText('«warm spare»');
  await button(spare, 'spare').click();
  await expect.poll(() => page.evaluate(() => window.calls.events.at(-1))).toEqual({ kind: 'select', target: { kind: 'instance', id: 'spare' } });

  // The keyboard way, as for any occurrence: its host in Properties.
  await properties(studio).getByLabel('Assigned host', { exact: true }).selectOption('Reserve');
  await button(properties(studio), 'Save properties').click();
  await expect.poll(() => spareHost(page)).toBe('Reserve');
  await a11yCheckpoint(page, 'embedded Studio, a warm spare selected', studioAudit);
  await button(studio, 'Undo').click();
  await expect.poll(() => spareHost(page), 'one undoable edit').toBe('Spare');

  // Dragged onto another device.
  const target = canvas(studio).locator('[data-diagram-node="host:Reserve"]');
  await target.scrollIntoViewIfNeeded();
  const from = await button(spare, 'spare').boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 20, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => spareHost(page)).toBe('Reserve');
  await button(studio, 'Undo').click();
  await expect.poll(() => spareHost(page), 'the drag is one undoable edit').toBe('Spare');
});

test('without that, the warm spare is drawn but stays as the tactic placed it', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: { show: { views: ['deployment-diagram'] } } });
  await connected(page);
  const spare = canvas(studio).locator('[data-diagram-node="replica:spare"]');
  await expect(spare).toContainText('Stands by for worker');
  await expect(spare.getByRole('button')).toHaveCount(0);
});

test('the page shows its run at a moment: what has no power, what stopped, and who is on duty', async ({ page }) => {
  const design = spareDesign();
  // Machine, which runs the gate and the worker, loses power from 5 s to 15 s; the spare on Spare takes over.
  design.hosts.find(item => item.id === 'Machine').outages = [{ atMs: 5000, forMs: 10000 }];
  const studio = await embed(page, { design, mission: { show: { views: ['deployment-diagram', 'availability'], palette: false } } });
  await connected(page);
  await page.evaluate(() => window.handle.run());
  await page.evaluate(() => window.handle.openView('deployment-diagram'));
  const card = id => canvas(studio).locator(`[data-diagram-node="${id}"]`);
  // The words an element carries itself, not those of the cards it contains.
  const own = id => card(id).evaluate((element, node) => [...element.querySelectorAll('.studio-run-moment')]
    .filter(badge => badge.closest('[data-diagram-node]').dataset.diagramNode === node).map(badge => badge.textContent), id);

  expect(await page.evaluate(() => window.handle.showMoment(4000))).toBe(true);
  await expect(card('instance:worker')).toContainText('On duty');
  await expect(card('replica:spare')).toContainText('Standing by');
  expect(await own('host:Machine')).toEqual([]);

  await page.evaluate(() => window.handle.showMoment(10000));
  for (const id of ['host:Machine', 'instance:worker', 'instance:gate']) await expect.poll(() => own(id)).toEqual(['No power']);
  await expect(card('replica:spare')).toContainText('On duty');
  await expect(card('instance:monitor')).not.toContainText('No power');
  await a11yCheckpoint(page, 'embedded Studio, a run shown at a moment', studioAudit);

  // The moment stays shown in another view the page opens.
  await page.evaluate(() => window.handle.openView('availability'));
  await expect(card('instance:worker')).toContainText('No power');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await card('instance:worker').evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s');

  await page.evaluate(() => window.handle.showMoment(null));
  await expect(canvas(studio).getByText('No power')).toHaveCount(0);
});

/** Whether `locator`'s element is drawn at all: a visually hidden one is at most 1 px across. */
const drawn = async locator => ((await locator.boundingBox())?.width ?? 0) > 1;

test('without link labels a network link is drawn as a line, and its numbers stay for a screen reader and in Properties', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: { show: { views: ['deployment-diagram'], palette: false, linkLabels: false } } });
  await connected(page);
  const link = canvas(studio).getByRole('button', { name: /^0 ms · 1000 Mbps: Spare\.network-out to Machine\.network-in/ });
  await expect(link).toHaveCount(1);
  expect(await drawn(link)).toBe(false);
  await link.press('Enter');
  await expect(properties(studio).getByLabel('Propagation delay (ms)', { exact: true })).toHaveValue('0');
  await a11yCheckpoint(page, 'embedded Studio, links without labels', studioAudit);
});

test('without the key a network link keeps its label', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: { show: { views: ['deployment-diagram'], palette: false } } });
  await connected(page);
  const link = canvas(studio).getByRole('button', { name: /^0 ms · 1000 Mbps: Spare\.network-out to Machine\.network-in/ });
  expect(await drawn(link)).toBe(true);
});

test('compact cards leave out what only matters for editing the structure, and a screen reader still hears it', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: {
    show: { views: ['deployment-diagram', 'availability'], palette: false, ports: false, cards: 'compact' },
  } });
  await connected(page);
  await page.evaluate(() => window.handle.openView('deployment-diagram'));
  const card = id => canvas(studio).locator(`[data-diagram-node="${id}"]`);
  const machine = card('host:Machine');
  await expect(machine.getByText('4 processing lanes', { exact: true })).toHaveCount(1);
  expect(await drawn(machine.getByText('4 processing lanes', { exact: true }))).toBe(false);
  for (const port of await machine.locator('.studio-diagram-port-name').all()) expect(await drawn(port)).toBe(false);
  for (const row of await card('instance:worker').getByRole('button', { name: /^Runs on|^Allocation/ }).all()) expect(await drawn(row)).toBe(false);
  // Names, stereotypes and a tactic's note stay.
  for (const text of ['Machine', 'worker', '«warm spare»', '«watchdog»']) await expect(canvas(studio).getByText(text, { exact: true }).first()).toBeVisible();
  await expect(card('instance:worker').getByText('tactic warmSpare')).toBeVisible();
  // Each link still ends at its devices' network handles, which keep their place.
  const gaps = await canvas(studio).evaluate(viewport => {
    const route = [...viewport.querySelectorAll('.studio-diagram-route-hit')].find(path => path.dataset.diagramEdge.includes('spare-machine'));
    const matrix = route.getScreenCTM();
    const point = length => new DOMPoint(route.getPointAtLength(length).x, route.getPointAtLength(length).y).matrixTransform(matrix);
    const pins = host => [...viewport.querySelector(`[data-diagram-node="host:${host}"]`).querySelectorAll(':scope .studio-uml-pin')]
      .filter(pin => pin.closest('[data-diagram-node]').dataset.diagramNode === `host:${host}`).map(pin => pin.getBoundingClientRect());
    const gap = (end, boxes) => Math.min(...boxes.map(box => Math.hypot(end.x - (box.left + box.width / 2), end.y - (box.top + box.height / 2))));
    const ends = [point(0), point(route.getTotalLength())];
    return [gap(ends[0], pins('Spare')), gap(ends[1], pins('Machine'))];
  });
  for (const gap of gaps) expect(gap).toBeLessThanOrEqual(12);
  await a11yCheckpoint(page, 'embedded Studio, compact Deployment cards', studioAudit);

  await page.evaluate(() => window.handle.openView('availability'));
  const event = card('instance:worker').locator('.studio-diagram-port-event').first();
  await expect(event).toHaveCount(1);
  expect(await drawn(event)).toBe(false);
  await expect(card('instance:worker').getByRole('button', { name: /^receive/ })).toBeVisible();
  await a11yCheckpoint(page, 'embedded Studio, compact Availability cards', studioAudit);
});

test('a filling mission gives the canvas the whole frame, with the zoom row over its corner', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), frame: { width: 950, height: 460 }, mission: {
    show: { views: ['deployment-diagram'], palette: false, guide: false, fill: true },
  } });
  await connected(page);
  const viewport = await canvas(studio).boundingBox();
  const frame = await page.locator('iframe[title="Architecture Studio"]').boundingBox();
  const zoom = await studio.getByRole('group', { name: 'Canvas', exact: true }).boundingBox();
  expect(viewport.y + viewport.height, 'the canvas reaches the frame\'s bottom').toBeGreaterThanOrEqual(frame.y + frame.height - 16);
  expect(zoom.y + zoom.height, 'the zoom row is inside the frame').toBeLessThanOrEqual(frame.y + frame.height);
  expect(zoom.y, 'and over the canvas').toBeGreaterThan(viewport.y);
  await expect(button(studio, 'Fit diagram')).toBeVisible();
  await a11yCheckpoint(page, 'embedded Studio, a canvas that fills a small frame', studioAudit);
});

test('the page shows a moment of a run it made itself, from the timeline it passes', async ({ page }) => {
  const studio = await embed(page, { design: spareDesign(), mission: { show: { views: ['deployment-diagram'], palette: false } } });
  await connected(page);
  const timeline = { horizonMs: 1000, rows: [
    { id: 'worker', role: 'component', intervals: [{ state: 'serving', fromMs: 0, toMs: 400 }, { state: 'failed', fromMs: 400, toMs: 1000 }] },
  ] };
  expect(await page.evaluate(timeline => window.handle.showMoment(500, { timeline }), timeline)).toBe(true);
  await expect(canvas(studio).locator('[data-diagram-node="instance:worker"]')).toContainText('Stopped');
  expect(await page.evaluate(timeline => window.handle.showMoment(100, { timeline }), timeline)).toBe(true);
  await expect(canvas(studio).locator('[data-diagram-node="instance:worker"]')).not.toContainText('Stopped');
});
