const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, menuToggle, openMenu, setAutoRun, showAllMeasurements, viewButton } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const studioPath = '/SEBook/tools/architecture-studio';
const studioName = 'Architecture Studio workspace';
const featureAudit = { feature: 'architecture-studio', include: `[aria-label="${studioName}"]` };

function workspace(page) {
  return page.getByRole('region', { name: studioName, exact: true });
}

function view(studio, label) {
  return studio.getByRole('button', { name: label, exact: true });
}

async function showView(studio, label) {
  const control = view(studio, label);
  if (!await control.isVisible()) await openMenu(studio);
  await control.click();
}

/**
 * Open a model form from the Menu. The Menu is searched alone, since *Components* also names the build bar's group in
 * Architecture.
 */
async function showModelForm(studio, label) {
  await openMenu(studio);
  await studio.locator('#architecture-studio-menu').getByRole('button', { name: label, exact: true }).click();
}

async function openProject(studio) {
  if (!await studio.getByRole('button', { name: 'Download DSL', exact: true }).isVisible()) {
    await menuToggle(studio).press('Enter');
  }
}

function timingDesign(title) {
  return {
    version: 1,
    title,
    types: [{
      id: 'Worker',
      inputs: [{ id: 'execute', event: 'Request' }],
      outputs: [{ id: 'completed', event: 'Request' }],
      handlers: [{ input: 'execute', outcomes: [{ probability: 1, durationMs: 10, emit: ['completed'] }] }],
    }],
    hosts: [{ id: 'Server', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [{ id: 'worker', type: 'Worker', host: 'Server', queue: 0 }],
    connections: [],
    workloads: [{
      id: 'request', target: 'worker.execute', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, completion: 'worker.completed', deadlineMs: 20,
    }],
    experiment: { horizonMs: 100, replications: 1, seed: 7 },
  };
}

async function uploadDesign(studio, design) {
  await openProject(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(design, 'timing.arch'));
}

async function downloadDesign(studio) {
  await openProject(studio);
  const downloaded = studio.page().waitForEvent('download');
  await studio.getByRole('button', { name: 'Download DSL', exact: true }).click();
  const stream = await (await downloaded).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return studioFiles.readDesign(Buffer.concat(chunks).toString());
}

async function openStudio(page) {
  await page.goto(studioPath);
  const studio = workspace(page);
  await expect(studio.getByRole('region', { name: 'Diagram canvas', exact: true })
    .getByRole('button', { name: 'receiver', exact: true })).toBeVisible();
  return studio;
}

async function openTimingDesign(page, title) {
  const studio = await openStudio(page);
  await uploadDesign(studio, timingDesign(title));
  await expect(studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return studio;
}

async function openExample(page, label) {
  const studio = await openStudio(page);
  await openProject(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption({ label });
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: label, exact: true })).toBeVisible();
  return studio;
}

function latencyTable(studio) {
  return studio.getByRole('table', { name: 'Observed workload latency', exact: true });
}

async function expectMetric(table, rowLabel, metricLabel, expected) {
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: metricLabel, exact: true })).toBeVisible();
  const headers = await table.getByRole('columnheader').allTextContents();
  const column = headers.indexOf(metricLabel);
  const rowHeader = table.page().getByRole('rowheader', { name: rowLabel, exact: true });
  const row = table.getByRole('row').filter({ has: rowHeader });
  // The row header occupies the first table column and has its own semantic role.
  await expect(row.getByRole('cell').nth(column - 1)).toHaveText(expected);
}

async function runSimulation(studio) {
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await chooseView(studio, 'Results');
  await showAllMeasurements(studio);
  await expect(latencyTable(studio)).toBeVisible();
}

test('the Tools index leads to an interactive architecture design', async ({ page }) => {
  const scriptErrors = [];
  page.on('pageerror', error => scriptErrors.push(error.message));
  await page.goto('/SEBook/tools/');
  await page.getByRole('main').getByRole('link', { name: 'Architecture Studio', exact: true }).click();

  await expect(page).toHaveURL(/\/SEBook\/tools\/architecture-studio\/?$/);
  const studio = workspace(page);
  await expect(studio.getByRole('region', { name: 'Diagram canvas', exact: true })
    .getByRole('button', { name: 'receiver', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio editor', featureAudit);
  expect(scriptErrors).toEqual([]);
});

test('editing handler duration invalidates the existing run and changes the simulated latency', async ({ page }) => {
  const studio = await openTimingDesign(page, 'Timing experiment');
  await setAutoRun(studio, false);
  await runSimulation(studio);
  await expectMetric(latencyTable(studio), 'request', 'Mean (ms)', '10');

  await showModelForm(studio, 'Component forms');
  await studio.getByText('Behavior for execute', { exact: true }).click();
  await studio.getByLabel('Service time (ms)', { exact: true }).fill('35');
  await studio.getByRole('button', { name: 'Save component type', exact: true }).click();
  await chooseView(studio, 'Results');

  await expect(latencyTable(studio)).toBeHidden();
  await expect(studio.getByRole('status').filter({ hasText: 'Design changed. Run the current design for fresh results.' })).toBeVisible();
  await runSimulation(studio);
  await expectMetric(latencyTable(studio), 'request', 'Mean (ms)', '35');
  await expectMetric(studio.getByRole('table', { name: 'Workload deadline results', exact: true }), 'request', 'On time', '0');
  await a11yCheckpoint(page, 'Architecture Studio simulation results', featureAudit);
});

test('an imported model and its edits survive reload and export as valid design data', async ({ page }) => {
  const studio = await openTimingDesign(page, 'Imported model');
  await openProject(studio);
  await studio.getByRole('textbox', { name: 'Design name', exact: true }).fill('Reviewed model');
  await studio.getByRole('button', { name: 'Save design name', exact: true }).click();
  await expect(studio.getByRole('heading', { name: 'Reviewed model', exact: true })).toBeVisible();

  await page.reload();

  await openProject(studio);
  await expect(studio.getByRole('textbox', { name: 'Design name', exact: true })).toHaveValue('Reviewed model');
  await showModelForm(studio, 'Component forms');
  await expect(studio.getByLabel('Component type to edit', { exact: true })).toHaveValue('Worker');
  const model = await downloadDesign(studio);
  expect(model.title).toBe('Reviewed model');
  expect(model.workloads.find(workload => workload.id === 'request').completion).toBe('worker.completed');
});

test('a rejected import preserves the working design and its saved copy', async ({ page }) => {
  const studio = await openTimingDesign(page, 'Keep this model');

  const invalid = timingDesign('Invalid replacement');
  invalid.workloads[0].target = 'missing.execute';
  await uploadDesign(studio, invalid);

  await expect(studio.getByRole('alert')).toContainText(/line \d+, column \d+:.*existing instance input port/i);
  await expect(studio.getByRole('heading', { name: 'Keep this model', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio rejected import', featureAudit);
  await page.reload();
  await openProject(studio);
  await expect(studio.getByRole('textbox', { name: 'Design name', exact: true })).toHaveValue('Keep this model');
});

test('the studio views and design name can be operated with the keyboard', async ({ page }) => {
  // Wide enough that the views stay a row of buttons rather than folding into the View menu.
  await page.setViewportSize({ width: 1600, height: 900 });
  const studio = await openTimingDesign(page, 'Accessible model');
  await openProject(studio);
  const field = studio.getByRole('textbox', { name: 'Design name', exact: true });

  await field.focus();
  await field.press('End');
  await page.keyboard.type(' review');
  await field.press('Enter');
  await expect(studio.getByRole('heading', { name: 'Accessible model review', exact: true })).toBeVisible();
  await view(studio, 'Architecture').focus();
  await page.keyboard.press('Tab');
  await expect(view(studio, 'Availability')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(view(studio, 'Deployment')).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(viewButton(studio, 'Deployment')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('region', { name: 'Deployment', exact: true })).toBeVisible();
});

test('a DSL source edit is reflected in the component view and the next run', async ({ page }) => {
  const studio = await openTimingDesign(page, 'Shared model');
  const design = timingDesign('Changed in source');
  design.types[0].handlers[0].outcomes[0].durationMs = 42;

  await showView(studio, 'Model DSL');
  await studio.getByLabel('Model DSL source', { exact: true }).fill(await studioFiles.writeDesign(design));
  await studio.getByRole('button', { name: 'Apply DSL model', exact: true }).click();
  await showModelForm(studio, 'Component forms');
  await studio.getByText('Behavior for execute', { exact: true }).click();

  await expect(studio.getByLabel('Service time (ms)', { exact: true })).toHaveValue('42');
  await runSimulation(studio);
  await expectMetric(latencyTable(studio), 'request', 'Mean (ms)', '42');
});

test('definition links trace a nested input to its deployed host and queue rule', async ({ page }) => {
  const studio = await openExample(page, 'Nested processing links');
  await showView(studio, 'Definitions');
  const panel = studio.getByRole('region', { name: 'Definitions', exact: true });
  await panel.getByLabel('Definition to inspect', { exact: true }).selectOption({ label: 'left · Verify and stamp' });

  await panel.getByRole('button', { name: 'left/inner · Parcel verification', exact: true }).click();
  await panel.getByRole('button', { name: 'start · Parcel', exact: true }).click();
  const definition = panel.getByRole('region', { name: 'Definition data', exact: true });
  await expect(definition).toContainText(/"address": "[^"\n]+\.take"/);
  await panel.getByRole('button', { name: /left.*work$/ }).click();
  await expect(definition).toContainText('"host": "physical"');
  await panel.getByRole('button', { name: 'physical host', exact: true }).click();
  await panel.getByRole('button', { name: 'Finite queue admission', exact: true }).click();

  await expect(panel.getByRole('heading', { name: 'Finite queue admission', exact: true })).toBeFocused();
  await expect(definition).toContainText(/oldest|earliest eligible queued job/i);
  await panel.getByRole('button', { name: 'Back to definition', exact: true }).click();
  await expect(panel.getByRole('heading', { name: 'physical host', exact: true })).toBeFocused();
  await a11yCheckpoint(page, 'Architecture Studio definition traversal', featureAudit);
});

test('a load balancer is reusable as a typed component with its selected routing program', async ({ page }) => {
  const studio = await openStudio(page);
  await showModelForm(studio, 'Component forms');
  await studio.getByText('Types of this design', { exact: true }).click();
  const library = studio.getByRole('form', { name: 'Load balancer component', exact: true });
  await library.getByLabel('Load balancer type ID', { exact: true }).fill('ParcelBalancer');
  await library.getByLabel('Port event type', { exact: true }).fill('Parcel');
  await library.getByLabel('Load balancer policy', { exact: true }).selectOption('least-outstanding');

  await library.getByRole('button', { name: 'Add load balancer type', exact: true }).click();

  await expect(studio.getByLabel('Component type to edit', { exact: true })).toHaveValue('ParcelBalancer');
  await expect(studio.getByLabel('Routing policy', { exact: true })).toHaveValue('least-outstanding');
  await expect(studio.getByRole('group', { name: 'Input port 1', exact: true }).getByLabel('Event type', { exact: true })).toHaveValue('Parcel');
  await expect(studio.getByRole('group', { name: 'Output port 1', exact: true }).getByLabel('Event type', { exact: true })).toHaveValue('Parcel');
});

test('a retained routing decision identifies the selected endpoint and the decision operands', async ({ page }) => {
  const studio = await openStudio(page);
  await runSimulation(studio);
  await studio.getByText('View first replication trace', { exact: true }).click();
  const trace = studio.getByRole('table', { name: 'First replication trace', exact: true });
  const decision = trace.getByRole('row')
    .filter({ has: page.getByRole('cell', { name: 'Routing decision', exact: true }) })
    .filter({ has: page.getByRole('cell', { name: 'contact:1', exact: true }) });

  await decision.getByText('Routing decision evidence', { exact: true }).click();

  await expect(decision.getByText('Selected destination', { exact: true })).toBeVisible();
  await expect(decision.getByText('Candidate count', { exact: true })).toBeVisible();
  await expect(decision.getByText('Age (ms)', { exact: true })).toHaveCount(4);
  await expect(decision).toContainText('decoder1.decode');
  await expect(decision.getByText('rotate', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio routing evidence', featureAudit);
});

test('pipes and filters conformance uses the declared roles and detects the wrong pipe direction', async ({ page }) => {
  const studio = await openExample(page, 'Inspection pipeline');
  await showView(studio, 'Styles and tactics');
  const panel = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await panel.getByLabel('Style profile', { exact: true }).selectOption({ label: 'Pipes and filters' });
  const filter = panel.getByLabel('Filter role', { exact: true });
  const sink = panel.getByLabel('Sink role', { exact: true });
  const check = panel.getByRole('button', { name: 'Check style', exact: true });

  await filter.selectOption('inspect');
  await sink.selectOption('pack');
  await check.click();
  await expect(panel.getByText('No style violations.', { exact: true })).toBeVisible();

  await filter.selectOption('pack');
  await sink.selectOption('inspect');
  await check.click();

  await expect(panel.getByText('No style violations.', { exact: true })).toBeHidden();
  await expect(panel.getByText(/typed-pipe/)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio style diagnostics', featureAudit);
});

test('a capacity tactic preview measures more completed work on the same burst', async ({ page }) => {
  const studio = await openStudio(page);
  const design = timingDesign('Burst experiment');
  Object.assign(design.workloads[0], { schedule: 'periodic', intervalMs: 1, untilMs: 3, deadlineMs: 40 });
  await uploadDesign(studio, design);
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  await showView(studio, 'Styles and tactics');
  const panel = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await panel.getByLabel('Tactic', { exact: true }).selectOption({ label: 'Increase waiting capacity' });
  await panel.getByLabel('Target instance', { exact: true }).selectOption('worker');
  await panel.getByLabel('Waiting capacity', { exact: true }).fill('2');

  await panel.getByRole('button', { name: 'Preview tactic', exact: true }).click();
  await panel.getByRole('button', { name: 'Compare tactic', exact: true }).click();

  const edits = panel.getByRole('table', { name: 'Proposed tactic edits', exact: true });
  await expectMetric(edits, 'instances · worker · queue', 'Before', '0');
  await expectMetric(edits, 'instances · worker · queue', 'After', '2');
  const comparison = panel.getByRole('table', { name: 'Tactic comparison', exact: true });
  await expectMetric(comparison, 'Rejections · worker', 'Before', '2');
  await expectMetric(comparison, 'Rejections · worker', 'After', '0');
  await expectMetric(comparison, 'On-time fraction · request', 'After', /^100%/);
  await a11yCheckpoint(page, 'Architecture Studio tactic evidence', featureAudit);
});

function sharedCapacityDesign() {
  const design = timingDesign('Two workers on a shared host');
  const [worker] = design.instances;
  const [request] = design.workloads;
  return {
    ...design, instances: [],
    assemblyLibrary: [{
      id: 'WorkerAssembly', label: 'Worker assembly', kind: 'component', hostRoles: ['cpu'],
      inputs: [{ id: 'enter', event: 'Request', to: 'worker.execute' }],
      outputs: [{ id: 'leave', event: 'Request', from: 'worker.completed' }],
      instances: [{ ...worker, host: 'cpu' }], connections: [],
    }],
    assemblies: ['left', 'right'].map(id => ({ id, definition: 'WorkerAssembly', hosts: { cpu: 'Server' } })),
    workloads: ['left', 'right'].map((id, index) => ({
      ...request, id, target: `${id}.enter`, completion: `${id}.leave`,
      schedule: 'periodic', intervalMs: 5, startMs: index * 30, untilMs: index * 30 + 10,
    })),
  };
}

async function applyLeftCapacity(studio, target) {
  await showView(studio, 'Styles and tactics');
  const panel = studio.getByRole('region', { name: 'Styles and tactics', exact: true });
  await panel.getByLabel('Tactic', { exact: true }).selectOption({ label: 'Increase waiting capacity' });
  await panel.getByLabel('Target instance', { exact: true }).selectOption(target);
  await panel.getByLabel('Waiting capacity', { exact: true }).fill('1');
  await panel.getByRole('button', { name: 'Preview tactic', exact: true }).click();
  await panel.getByRole('button', { name: 'Apply tactic', exact: true }).click();
  await expect(studio.page().getByRole('dialog', { name: /apply tactic to the expanded design/i })).toHaveCount(0);
  return panel;
}

test('an applied tactic keeps a shared library through browser reload and DSL round-trip', async ({ page, browser, baseURL }) => {
  const design = sharedCapacityDesign();
  const studio = await openStudio(page);
  await uploadDesign(studio, design);
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  const tactics = await applyLeftCapacity(studio, 'left/worker');
  await tactics.getByRole('button', { name: /applied increase waiting capacity/i }).click();
  const definitions = studio.getByRole('region', { name: 'Definitions', exact: true });
  await expect(definitions.getByRole('heading', { name: /applied increase waiting capacity/i })).toBeFocused();
  await definitions.getByRole('button', { name: 'left--worker', exact: true }).click();
  await definitions.getByRole('button', { name: 'left · Worker assembly', exact: true }).click();
  await definitions.getByRole('button', { name: 'Library definition · Worker assembly', exact: true }).click();
  await expect(definitions.getByRole('heading', { name: 'Library definition · Worker assembly', exact: true })).toBeFocused();
  await a11yCheckpoint(page, 'Architecture Studio applied tactic and library', featureAudit);

  await page.reload();
  await runSimulation(studio);
  await expectMetric(latencyTable(studio), 'left', 'Observations', '2');
  await expectMetric(latencyTable(studio), 'right', 'Observations', '1');
  const exported = await downloadDesign(studio);
  expect(exported.assemblyLibrary).toEqual(design.assemblyLibrary);
  expect(exported.assemblies).toEqual(design.assemblies);

  const independent = await browser.newContext({ baseURL });
  try {
    const imported = await openStudio(await independent.newPage());
    await uploadDesign(imported, exported);
    await expect(imported.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
    await runSimulation(imported);
    await expectMetric(latencyTable(imported), 'left', 'Observations', '2');
    await expectMetric(latencyTable(imported), 'right', 'Observations', '1');
    await showView(imported, 'Definitions');
    await imported.getByLabel('Definition to inspect', { exact: true }).selectOption({ label: 'right · Worker assembly' });
    await expect(imported.getByRole('button', { name: 'Library definition · Worker assembly', exact: true })).toBeVisible();
  } finally {
    await independent.close();
  }
});

test('a broken tactic reference in Model DSL leaves the valid draft saved', async ({ page }) => {
  const design = sharedCapacityDesign();
  const studio = await openStudio(page);
  await uploadDesign(studio, design);
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  await applyLeftCapacity(studio, 'left/worker');

  await showView(studio, 'Model DSL');
  const source = studio.getByLabel('Model DSL source', { exact: true });
  const edit = await studioFiles.readDesign(await source.inputValue());
  edit.title = 'Invalid replacement';
  edit.assemblies.shift();
  edit.workloads.shift();
  await source.fill(await studioFiles.writeDesign(edit));
  await studio.getByRole('button', { name: 'Apply DSL model', exact: true }).click();
  await expect(source).toHaveAttribute('aria-invalid', 'true');
  await expect(studio.getByRole('status').filter({ hasText: /line \d+, column \d+:.*left\/worker/i })).toBeVisible();
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();

  await page.reload();
  await runSimulation(studio);
  await expectMetric(latencyTable(studio), 'left', 'Observations', '2');
});

test('the Checkout sweep estimates periodic throughput and latency for each deployment', async ({ page }) => {
  const studio = await openExample(page, 'Checkout microservices');
  await showView(studio, 'Scalability');
  const panel = studio.getByRole('region', { name: 'Scalability', exact: true });
  await panel.getByLabel('Workload to vary', { exact: true }).selectOption('customers');
  await panel.getByLabel('Arrival pattern', { exact: true }).selectOption({ label: 'Periodic (steady rate)' });
  await panel.getByLabel('Replica counts', { exact: true }).fill('1, 2');
  await panel.getByLabel('Offered rates (requests/s)', { exact: true }).fill('10');
  await panel.getByLabel('Replica template', { exact: true }).selectOption('checkout');
  await panel.getByLabel('Replica ingress connection', { exact: true }).selectOption('checkout-ingress');
  await panel.getByLabel('Additional replica hosts', { exact: true }).fill('CheckoutHost2');
  await panel.getByLabel('Minimum on-time fraction', { exact: true }).fill('0.99');
  await panel.getByLabel('Maximum 95th percentile (ms)', { exact: true }).fill('150');
  await panel.getByLabel('Minimum completion rate fraction', { exact: true }).fill('0.99');

  await panel.getByRole('button', { name: 'Run scalability sweep', exact: true }).click();

  const table = panel.getByRole('table', { name: 'Scalability sweep results', exact: true });
  for (const replicaCount of ['1', '2']) {
    await expectMetric(table, replicaCount, 'Completion throughput (requests/s)', '10');
    // 80 ms CPU + six two-hop 1000-byte messages (1.2 ms) + four two-hop terminal frames (0.16 ms).
    await expectMetric(table, replicaCount, '95th percentile (ms)', '81.36');
    await expectMetric(table, replicaCount, 'Target result', 'Meets targets');
  }
  await expectMetric(panel.getByRole('table', { name: 'Observed envelope', exact: true }), '2', 'Largest measured rate meeting targets (requests/s)', '10');
  await a11yCheckpoint(page, 'Architecture Studio scalability results', featureAudit);
});

test('printing from a saved dark theme includes the design and results on a light surface', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  const studio = await openTimingDesign(page, 'Printable model');
  await runSimulation(studio);
  await expect(studio).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');

  await page.emulateMedia({ media: 'print' });

  await expect.poll(() => studio.evaluate(section => {
    for (let surface = section; surface; surface = surface.parentElement) {
      const color = getComputedStyle(surface).backgroundColor;
      if (color !== 'rgba(0, 0, 0, 0)') return color;
    }
    return 'rgb(255, 255, 255)';
  }), { message: 'the print workspace should have a light paper background' }).toBe('rgb(255, 255, 255)');
  await expect(studio.getByRole('heading', { name: 'Printable model', exact: true })).toBeVisible();
  await expect(latencyTable(studio)).toBeVisible();
  await expect(studio.getByRole('button', { name: 'Run simulation', exact: true })).toBeHidden();
});
