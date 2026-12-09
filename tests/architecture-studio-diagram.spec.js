const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { canvasTool, chooseView, closeMenu, openMenu, paletteTool, showAllMeasurements } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const studioPath = '/SEBook/tools/architecture-studio';
const workspaceName = 'Architecture Studio workspace';
const studioAudit = { feature: 'architecture-studio', include: `[aria-label="${workspaceName}"]` };

async function openStudio(page) {
  await page.goto(studioPath);
  const studio = page.getByRole('region', { name: workspaceName, exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await expect(canvas).toBeVisible();
  return { studio, canvas };
}

async function drag(page, source, target) {
  const from = await source.boundingBox();
  expect(from).toBeTruthy();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 12 });
  await page.mouse.up();
}

async function readExport(studio) {
  const downloader = studio.page().waitForEvent('download');
  await openMenu(studio);
  await studio.getByRole('button', { name: 'Download DSL', exact: true }).click();
  const stream = await (await downloader).createReadStream();
  const buffers = [];
  for await (const chunk of stream) buffers.push(chunk);
  await closeMenu(studio);
  return studioFiles.readDesign(Buffer.concat(buffers).toString());
}

function port(canvas, portName, direction, node) {
  return canvas.getByRole('button', { name: new RegExp(`^${portName} .+ ${direction} on ${node}$`, 'i') });
}

function connection(canvas, endpoint) {
  return canvas.getByRole('button', { name: new RegExp(`receiver\\.dispatch to ${endpoint}\\.decode`, 'i') });
}

async function gapFromInput(canvas, wire, input) {
  const id = await wire.getAttribute('data-diagram-edge');
  const end = await canvas.locator(`path[data-diagram-edge="${id}"]`).evaluate(path => {
    const point = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
    return { x: point.x, y: point.y };
  });
  const pin = await input.locator('.studio-uml-pin').boundingBox();
  return Math.hypot(end.x - pin.x - pin.width / 2, end.y - pin.y - pin.height / 2);
}

test('the first screen supports dragging a library Decoder, wiring its typed port, and returning from its behavior', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { studio, canvas } = await openStudio(page);
  await expect(canvas.getByRole('button', { name: 'receiver', exact: true })).toBeVisible();
  await expect(studio.getByLabel('Component type to edit', { exact: true })).toBeHidden();
  const tool = await paletteTool(studio, 'Decoder');
  const frame = await canvas.boundingBox();
  // Onto open canvas below the open Components box, which a drop onto would refuse.
  const box = await studio.getByRole('region', { name: 'Components', exact: true }).boundingBox();
  await drag(page, tool, { x: frame.x + 232, y: box.y + box.height + 90 });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  const actorId = properties.getByLabel('Instance ID', { exact: true });
  await expect(actorId).toHaveValue(/^decoder/i);
  const name = await actorId.inputValue();
  expect(['decoder1', 'decoder2', 'decoder3', 'decoder4']).not.toContain(name);
  const actor = canvas.getByRole('button', { name, exact: true });

  const output = port(canvas, 'dispatch', 'output', 'receiver');
  const input = port(canvas, 'decode', 'input', name);
  await output.scrollIntoViewIfNeeded();
  const end = await input.boundingBox();
  expect(end).toBeTruthy();
  await drag(page, output, { x: end.x + end.width / 2, y: end.y + end.height / 2 });
  const edge = connection(canvas, name);
  await expect(edge).toBeVisible();
  await edge.click();
  await properties.getByText('Connection properties', { exact: true }).click();
  await properties.getByLabel('Connection weight', { exact: true }).fill('7');
  await properties.getByRole('button', { name: 'Save properties', exact: true }).click();
  await properties.getByLabel('Transfer delay (ms)', { exact: true }).fill('5');
  await properties.getByRole('button', { name: 'Save properties', exact: true }).click();

  const beforeMove = await actor.boundingBox();
  await expect.poll(() => gapFromInput(canvas, edge, input)).toBeLessThan(2);
  await drag(page, actor, { x: beforeMove.x + beforeMove.width / 2 + 46, y: beforeMove.y + beforeMove.height / 2 + 34 });
  await expect.poll(async () => (await actor.boundingBox()).y).toBeGreaterThan(beforeMove.y + 20);
  await expect.poll(() => gapFromInput(canvas, edge, input)).toBeLessThan(2);

  // The first screen fits the relay into the free canvas; Zoom in enlarges it by a fifth from there.
  const zoom = studio.getByRole('status', { name: 'Diagram zoom', exact: true });
  const start = Number.parseFloat(await zoom.textContent());
  await studio.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(async () => Number.parseFloat(await zoom.textContent())).toBeCloseTo(start * 1.2, -0.5);
  await studio.getByRole('button', { name: 'Fit diagram', exact: true }).click();
  await actor.click();
  await properties.getByRole('button', { name: 'Open behavior', exact: true }).click();
  await expect(canvas.getByRole('button', { name: 'decode', exact: true })).toBeVisible();
  await studio.getByRole('navigation', { name: 'Scope', exact: true }).getByRole('button', { name: 'Back to Architecture', exact: true }).click();
  const movedDesign = await readExport(studio);
  expect(movedDesign.instances.find(item => item.id === name)?.type).toBe('Decoder');
  expect(movedDesign.connections.find(item => item.to === `${name}.decode`)).toMatchObject({ from: 'receiver.dispatch', mode: 'dispatch', delayMs: 5, weight: 7 });
  expect(movedDesign.connections.filter(item => item.from === 'receiver.dispatch').every(item => item.delayMs === 5)).toBe(true);

  await page.reload();
  await expect(connection(canvas, name)).toBeVisible();
  const restoredDesign = await readExport(studio);
  expect(restoredDesign.diagramLayout).toEqual(movedDesign.diagramLayout);
  expect(restoredDesign.connections).toEqual(movedDesign.connections);
  await a11yCheckpoint(page, 'Architecture Studio direct architecture editor', studioAudit);
});

test('native controls offer a no-drag connection and layout-only undo keeps the last simulation', async ({ page }) => {
  const { studio, canvas } = await openStudio(page);
  await (await paletteTool(studio, 'Decoder')).press('Enter');
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  const name = await properties.getByLabel('Instance ID', { exact: true }).inputValue();
  await port(canvas, 'dispatch', 'output', 'receiver').press('Enter');
  await port(canvas, 'decode', 'input', name).press('Enter');
  await expect(connection(canvas, name)).toBeVisible();

  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toBeVisible();
  await chooseView(studio, 'Architecture');
  const actor = canvas.getByRole('button', { name, exact: true });
  await actor.press('Enter');
  const before = await actor.boundingBox();
  await properties.getByText('Layout', { exact: true }).click();
  await properties.getByRole('button', { name: 'Move right', exact: true }).press('Enter');
  await expect.poll(async () => (await actor.boundingBox()).x).toBeGreaterThan(before.x);
  await studio.getByRole('button', { name: 'Undo', exact: true }).press('Enter');
  await expect.poll(async () => Math.round((await actor.boundingBox()).x)).toBe(Math.round(before.x));
  await chooseView(studio, 'Results');
  await showAllMeasurements(studio);
  await expect(studio.getByRole('table', { name: 'Observed workload latency', exact: true })).toBeVisible();
  await expect(studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
});

test('the Relay layout balances the decoder branches and keeps their wires clear of captions', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { canvas } = await openStudio(page);
  await expect(canvas.getByText('receiver : Receiver', { exact: true })).toBeVisible();
  const captions = canvas.getByText(/^(Dispatch|Queued)$/).filter({ visible: true });
  await expect(canvas.getByText('Dispatch', { exact: true }).filter({ visible: true })).toHaveCount(1);
  const labelBoxes = await Promise.all((await captions.all()).map(label => label.boundingBox()));

  const wires = await Promise.all([1, 2, 3, 4].flatMap(id => [
    connection(canvas, `decoder${id}`),
    canvas.getByRole('button', { name: new RegExp(`decoder${id}\\.decoded to forwarder\\.forward`) }),
  ]).map(async wire => {
    const id = await wire.getAttribute('data-diagram-edge');
    return canvas.locator(`path[data-diagram-edge="${id}"]`).evaluate(path => {
      const transform = path.getScreenCTM();
      const length = path.getTotalLength();
      return Array.from({ length: 101 }, (_, index) => {
        const { x, y } = path.getPointAtLength(length * index / 100).matrixTransform(transform);
        return { x, y };
      });
    });
  }));
  const incoming = wires.filter((_, index) => (index % 2) === 0);
  const outgoing = wires.filter((_, index) => (index % 2) === 1);
  const midway = points => (Math.min(...points) + Math.max(...points)) / 2;
  const receiverY = incoming[0][0].y;
  const forwarderY = outgoing[0].at(-1).y;
  const decoderPitch = incoming[1].at(-1).y - incoming[0].at(-1).y;
  expect(Math.abs(receiverY - midway(incoming.map(wire => wire.at(-1).y)))).toBeLessThan(decoderPitch / 2);
  expect(Math.abs(forwarderY - midway(outgoing.map(wire => wire[0].y)))).toBeLessThan(decoderPitch / 2);
  expect(wires.some(wire => wire.some(({ x, y }) => labelBoxes.some(box => box &&
    x > box.x + 1 && x < box.x + box.width - 1 && y > box.y + 1 && y < box.y + box.height - 1)))).toBe(false);
});

test('fitting Relay deployment keeps the three physical hosts readable side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 1000 });
  const { studio, canvas } = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await studio.getByRole('button', { name: 'Fit diagram', exact: true }).click();
  const hosts = await Promise.all(['Antenna', 'Compute', 'Operations'].map(async name => {
    const host = canvas.getByRole('button', { name, exact: true });
    await expect(host).toBeInViewport({ ratio: 0.98 });
    return host.boundingBox();
  }));
  expect(hosts.map(host => Math.round(host.y))).toEqual(Array(3).fill(Math.round(hosts[0].y)));
  expect(hosts[0].x).toBeLessThan(hosts[1].x);
  expect(hosts[1].x).toBeLessThan(hosts[2].x);
  const zoom = await studio.getByRole('status', { name: 'Diagram zoom', exact: true }).textContent();
  // Fit uses the canvas the panels leave free: right of the build bar, about 1600 of the 1728 px (90 %).
  expect(Number.parseInt(zoom, 10)).toBeGreaterThanOrEqual(90);
});

test('Forwarder activity keeps the save-only outcome distinct from the alert outcome', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { canvas } = await openStudio(page);
  await canvas.getByRole('button', { name: 'Open forwarder behavior', exact: true }).click();
  const tracks = await Promise.all([/Emits: Outcome 1\.emit to save\.emit/, /Emits: Outcome 2\.emit to save\.emit/,
    /Emits: Outcome 2\.emit to alert\.emit/].map(async name => {
    const id = await canvas.getByRole('button', { name }).getAttribute('data-diagram-edge');
    return canvas.locator(`path[data-diagram-edge="${id}"]`).evaluate(path => {
      const transform = path.getScreenCTM();
      const length = path.getTotalLength();
      const vertical = [];
      let previous = path.getPointAtLength(0).matrixTransform(transform);
      for (let step = 1; step <= length; step++) {
        const point = path.getPointAtLength(step).matrixTransform(transform);
        if (Math.abs(point.x - previous.x) < .05 && Math.abs(point.y - previous.y) > .9) {
          vertical.push(Math.round(point.x));
        }
        previous = point;
      }
      return vertical;
    });
  }));
  expect(tracks[1].length).toBeGreaterThan(20);
  const connectingTrack = new Set(tracks[1]);
  expect(tracks[0].concat(tracks[2]).some(x => connectingTrack.has(x))).toBe(false);
});

test('the concert return attachments have distinct tracks on both sides of each call connector', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { studio, canvas } = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption('show-cue-call');
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: 'Concert cues · call–return', exact: true })).toBeVisible();

  async function track(name) {
    const id = await canvas.getByRole('button', { name }).getAttribute('data-diagram-edge');
    return canvas.locator(`path[data-diagram-edge="${id}"]`).evaluate(path => {
      const length = path.getTotalLength();
      return Array.from({ length: Math.floor(length / 2) }, (_, index) => {
        const { x, y } = path.getPointAtLength(index * 2);
        return { x, y };
      });
    });
  }

  for (const side of ['display', 'archive']) {
    const output = side === 'display' ? 'displayed' : 'recorded';
    const [incoming, returning] = await Promise.all([
      track(new RegExp(`${side}\\.${output} to ${side}-call\\.reply$`)),
      track(new RegExp(`${side}-call\\.return to desk\\.${side}Reply$`)),
    ]);
    expect(incoming.length).toBeGreaterThan(20);
    expect(returning.length).toBeGreaterThan(20);
    const coincident = incoming.filter(point => returning.some(other => Math.hypot(point.x - other.x, point.y - other.y) < 1.1));
    expect(coincident.length).toBeLessThan(6);
  }
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 800 }]) {
  test(`the ${viewport.width}px workspace opens with the build bar and the diagram in view`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { studio, canvas } = await openStudio(page);
    await expect(studio.getByRole('group', { name: 'Add to Architecture', exact: true }).getByRole('button').first()).toBeInViewport();
    await expect(canvas.getByRole('button', { name: 'receiver', exact: true })).toBeInViewport();
    // Whole. At 1280×800 the first view fits the drawing at a fractional zoom (0.84), and for the scaled port, measured
    // wholly inside the viewport (x 299–387, y 367–409), IntersectionObserver reports a ratio of 0.9999999.
    await expect(port(canvas, 'dispatch', 'output', 'receiver')).toBeInViewport({ ratio: .999 });
    // Below 680 px the closed design path keeps one row between the view tabs and the canvas.
    const visibleCanvas = viewport.width < 680 ? 230 : 280;
    expect(viewport.height - (await canvas.boundingBox()).y).toBeGreaterThanOrEqual(visibleCanvas);
    await openMenu(studio);
    await studio.getByText('Book contents', { exact: true }).press('Enter');
    await expect(studio.getByRole('navigation', { name: 'SE Book table of contents' })).toBeInViewport();
    await expect(studio.getByText('Dark Mode', { exact: true })).toBeInViewport();
    if (viewport.width < 680) {
      await closeMenu(studio);
      await expect(await canvasTool(studio, 'Fit diagram')).toBeInViewport();
    }
  });
}

for (const variant of [
  { viewport: { width: 320, height: 800 }, touch: false },
  { viewport: { width: 390, height: 844 }, touch: true },
]) {
  test.describe(`build bar at ${variant.viewport.width}px`, () => {
    test.use({ viewport: variant.viewport, hasTouch: variant.touch, isMobile: variant.touch });

    test(`exposes the last type for ${variant.touch ? 'touch' : 'keyboard'} placement`, async ({ page }) => {
      const { studio } = await openStudio(page);
      // On a phone the bar is one Add button, whose sheet leads to the components.
      const add = studio.getByRole('group', { name: 'Add to Architecture', exact: true }).getByRole('button', { name: 'Add', exact: true });
      const types = studio.getByRole('dialog', { name: 'Add to Architecture', exact: true }).getByRole('button', { name: 'Components', exact: true });
      const alertReceiver = studio.getByRole('dialog', { name: 'Components', exact: true })
        .getByRole('button', { name: 'Add AlertReceiver', exact: true });
      await expect(add).toBeInViewport();

      const activate = control => variant.touch ? control.tap() : control.press('Enter');
      await activate(add);
      await expect(add).toHaveAttribute('aria-expanded', 'true');
      await activate(types);
      await alertReceiver.scrollIntoViewIfNeeded();
      await expect(alertReceiver).toBeInViewport({ ratio: 1 });
      if (variant.touch) await a11yCheckpoint(page, 'Architecture Studio build bar on a phone', studioAudit);

      await activate(alertReceiver);
      // Properties opens on demand from the selection toolbar.
      await activate(studio.getByRole('group', { name: /actions$/ }).getByRole('button', { name: 'Properties', exact: true }));
      await expect(studio.getByRole('dialog', { name: 'Properties', exact: true })
        .getByLabel('Component type', { exact: true })).toHaveValue('AlertReceiver');
    });
  });
}

test('an applied tactic can be created, revised, and removed with typed controls', async ({ page }) => {
  const { studio } = await openStudio(page);
  await openMenu(studio);
  await studio.getByRole('button', { name: 'Styles and tactics', exact: true }).click();
  const tactics = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await tactics.getByLabel('Target instance', { exact: true }).selectOption('decoder1');
  await tactics.getByLabel('Tactic application ID', { exact: true }).fill('tunedQueue');
  const capacity = tactics.getByLabel('Waiting capacity', { exact: true });
  const preview = tactics.getByRole('button', { name: 'Preview tactic', exact: true });
  const apply = tactics.getByRole('button', { name: 'Apply tactic', exact: true });
  await capacity.fill('21');
  await preview.click();
  await apply.click();
  await tactics.getByRole('button', { name: 'Edit tunedQueue', exact: true }).click();
  await expect(capacity).toHaveValue('21');
  await capacity.fill('25');
  await preview.click();
  await apply.click();
  const changed = await readExport(studio);
  expect(changed.tacticApplications).toMatchObject([{ id: 'tunedQueue', request: { instanceId: 'decoder1', capacity: 25 } }]);
  await tactics.getByRole('button', { name: 'Remove tunedQueue', exact: true }).click();
  const removed = await readExport(studio);
  expect(removed.tacticApplications ?? []).toHaveLength(0);
  expect(removed.instances.find(instance => instance.id === 'decoder1').queue).toBe(16);
  await studio.getByRole('button', { name: 'Undo', exact: true }).click();
  await tactics.getByRole('button', { name: 'Edit tunedQueue', exact: true }).click();
  await expect(capacity).toHaveValue('25');
  await studio.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(tactics.getByRole('button', { name: 'Edit tunedQueue', exact: true })).toHaveCount(0);
});

test('removing a selected style claim preserves the other claim', async ({ page }) => {
  const { studio } = await openStudio(page);
  await openMenu(studio);
  await studio.getByRole('button', { name: 'Styles and tactics', exact: true }).click();
  const panel = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  const saved = panel.getByLabel('Saved style claim', { exact: true });
  const name = panel.getByLabel('Claim name', { exact: true });
  const save = panel.getByRole('button', { name: 'Save style claim', exact: true });
  const remove = panel.getByRole('button', { name: 'Remove selected claim', exact: true });
  await expect(remove).toBeDisabled();
  for (const claim of ['firstReview', 'secondReview']) {
    await saved.selectOption('');
    await name.fill(claim);
    await panel.getByLabel('Filter role', { exact: true }).selectOption('receiver');
    await panel.getByLabel('Sink role', { exact: true }).selectOption('archive');
    await save.click();
    await expect(saved).toHaveValue(claim);
  }
  await remove.click();
  await expect(remove).toBeDisabled();
  await expect(saved.getByRole('option', { name: 'firstReview', exact: true })).toHaveCount(1);
  await expect(saved.getByRole('option', { name: 'secondReview', exact: true })).toHaveCount(0);
  const exported = await readExport(studio);
  expect(exported.styleClaims.map(claim => claim.id)).toEqual(['firstReview']);
});

test('editing a scoped style claim preserves generated role assignments and scope intent', async ({ page }) => {
  const { studio } = await openStudio(page);
  const member = id => ({ id, type: 'Step', host: 'cpu', queue: 1 });
  const claim = (id, scope) => ({ id, profile: 'pipes-and-filters', inAssembly: 'left',
    roles: { filter: ['replica'], sink: ['worker'] }, ...(scope && { scope }) });
  const design = {
    version: 1, title: 'Scoped style editing', types: [{ id: 'Step',
      inputs: [{ id: 'in', event: 'Pulse' }], outputs: [{ id: 'out', event: 'Pulse' }],
      handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] }],
    }],
    hosts: [{ id: 'machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [], connections: [], workloads: [], experiment: { horizonMs: 8, replications: 1, seed: 1 },
    assemblyLibrary: [{ id: 'Pair', kind: 'component', hostRoles: ['cpu'], inputs: [], outputs: [],
      instances: ['sender', 'worker'].map(member), connections: [{ id: 'ingress', from: 'sender.out', to: 'worker.in', mode: 'queue', delayMs: 0 }] }],
    assemblies: ['left', 'right'].map(id => ({ id, definition: 'Pair', hosts: { cpu: 'machine' } })),
    tacticApplications: [{ id: 'spread', request: { id: 'replicate-and-distribute', instanceId: 'left/worker',
      ingressConnectionId: 'left/ingress', replicas: [{ id: 'replica', host: 'machine' }], requireDistinctHosts: false } }],
    styleClaims: [claim('implicit'), claim('empty', { instances: [], boundary: 'closed' })],
  };
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(design, 'scope.arch'));
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  await openMenu(studio);
  await studio.getByRole('button', { name: 'Styles and tactics', exact: true }).click();
  const panel = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  const saved = panel.getByLabel('Saved style claim', { exact: true });
  const filter = panel.getByLabel('Filter role', { exact: true });
  for (const [id, membership] of [['implicit', 'roles'], ['empty', 'explicit']]) {
    await saved.selectOption(id);
    await expect(filter).toHaveValues(['replica']);
    await expect(panel.getByLabel('Scope membership', { exact: true })).toHaveValue(membership);
    await panel.getByLabel('Claim name', { exact: true }).fill(`${id}Review`);
    await panel.getByRole('button', { name: 'Save style claim', exact: true }).click();
    await expect(saved).toHaveValue(`${id}Review`);
  }
  const exported = await readExport(studio);
  expect(exported.styleClaims.find(item => item.id === 'implicitReview')).not.toHaveProperty('scope');
  expect(exported.styleClaims.find(item => item.id === 'emptyReview').scope).toEqual({ instances: [], boundary: 'closed' });
  expect(exported.styleClaims.map(item => item.roles.filter)).toEqual([['replica'], ['replica']]);
});
