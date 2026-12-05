const { expect, test } = require('@playwright/test');
const { openMenu, showAllMeasurements } = require('./helpers/architecture-studio');

function dispatchDesign() {
  return {
    version: 1,
    title: 'Weighted dispatch design',
    types: [
      {
        id: 'Router', inputs: [{ id: 'offer', event: 'Job' }], outputs: [{ id: 'send', event: 'Job' }],
        handlers: [{ input: 'offer', outcomes: [{ probability: 1, durationMs: 0, emit: ['send'] }] }],
        routes: [{ output: 'send', policy: 'round-robin', telemetry: { kind: 'blind' } }],
      },
      {
        id: 'Worker', inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
        handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 3, emit: ['done'] }] }],
      },
    ],
    hosts: [{ id: 'machine', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [
      { id: 'router', type: 'Router', host: 'machine', queue: 0 },
      { id: 'workerA', type: 'Worker', host: 'machine', queue: 0 },
      { id: 'workerB', type: 'Worker', host: 'machine', queue: 0 },
    ],
    connections: [
      { id: 'toA', from: 'router.send', to: 'workerA.take', mode: 'dispatch', delayMs: 0 },
      { id: 'toB', from: 'router.send', to: 'workerB.take', mode: 'dispatch', delayMs: 0 },
    ],
    workloads: [{
      id: 'job', target: 'router.offer', completion: 'workerB.done', schedule: 'once',
      startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 20,
    }],
    experiment: { horizonMs: 30, replications: 1, seed: 2 },
  };
}

async function openDesign(page, design) {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace' });
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'design.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(design)),
  });
  await expect(studio.getByRole('heading', { name: design.title, exact: true })).toBeVisible();
  return studio;
}

async function openBehavior(studio, member) {
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  await canvas.getByRole('button', { name: member, exact: true }).click();
  await properties.getByRole('button', { name: 'Open behavior', exact: true }).click();
  return { properties, canvas };
}

async function expectLatency(studio, name, value) {
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  await showAllMeasurements(studio);
  const latency = studio.getByRole('table', { name: 'Observed workload latency', exact: true });
  const job = latency.getByRole('row').filter({ has: studio.page().getByRole('rowheader', { name, exact: true }) });
  await expect(latency.getByRole('columnheader', { name: 'Mean (ms)', exact: true })).toBeVisible();
  const column = (await latency.getByRole('columnheader').allTextContents()).indexOf('Mean (ms)');
  await expect(job.getByRole('cell').nth(column - 1)).toHaveText(value);
}

test('an authored routing score and destination weights send the job to the lower-weight worker', async ({ page }) => {
  const studio = await openDesign(page, dispatchDesign());
  const { properties, canvas } = await openBehavior(studio, 'router');
  await canvas.getByRole('button', { name: 'Route send', exact: true }).click();
  await properties.getByLabel('Routing policy', { exact: true }).selectOption({ label: 'Custom steps and actions' });
  await properties.getByRole('button', { name: 'Add routing step', exact: true }).click();
  const newStep = properties.getByRole('group', { name: 'Routing step 3' });
  await newStep.getByLabel('Operation', { exact: true }).selectOption({ label: 'Minimize a score' });
  await newStep.getByLabel('Score', { exact: true }).selectOption({ label: 'Target weight' });
  await properties.getByText('Destination weights', { exact: true }).click();
  const addWeight = properties.getByRole('button', { name: 'Add destination weight', exact: true });
  await addWeight.click();
  const first = properties.getByRole('group', { name: 'Destination weight 1' });
  await first.getByLabel('Destination input', { exact: true }).fill('workerA.take');
  await first.getByLabel('Weight', { exact: true }).fill('10');
  await addWeight.click();
  const second = properties.getByRole('group', { name: 'Destination weight 2' });
  await second.getByLabel('Destination input', { exact: true }).fill('workerB.take');
  await second.getByLabel('Weight', { exact: true }).fill('1');
  await properties.getByRole('button', { name: 'Save properties', exact: true }).click();

  await expectLatency(studio, 'job', '3');
});

test('a timer authored on an outcome reaches the guarded handler and completes the original request', async ({ page }) => {
  const studio = await openDesign(page, {
    version: 1,
    title: 'Guarded timer design',
    types: [{
      id: 'Worker', states: ['Idle', 'Busy'], initialState: 'Idle',
      inputs: [{ id: 'take', event: 'Job' }, { id: 'wake', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
      handlers: [
        { input: 'take', state: 'Idle', outcomes: [{ probability: 1, durationMs: 3, emit: [], nextState: 'Busy' }] },
        { input: 'wake', state: 'Busy', requestClass: 'Urgent', outcomes: [{ probability: 1, durationMs: 7, emit: ['done'] }] },
      ],
    }],
    hosts: [{ id: 'machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [{ id: 'worker', type: 'Worker', host: 'machine', queue: 0 }], connections: [],
    workloads: [{
      id: 'job', target: 'worker.take', completion: 'worker.done', schedule: 'once', requestClass: 'Urgent',
      startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 25,
    }],
    experiment: { horizonMs: 30, replications: 1, seed: 2 },
  });
  const { properties, canvas } = await openBehavior(studio, 'worker');
  await canvas.getByRole('button', { name: 'Handle take', exact: true }).click();
  await properties.getByText('Edit outcomes together', { exact: true }).click();
  const outcome = properties.getByRole('group', { name: 'Outcome 1', exact: true });
  await outcome.getByText('Scheduled inputs', { exact: true }).click();
  await outcome.getByRole('button', { name: 'Add timer', exact: true }).click();
  const timer = outcome.getByRole('group', { name: 'Timer 1', exact: true });
  await timer.getByLabel('Timed input port', { exact: true }).selectOption('wake');
  await timer.getByLabel('Timer delay (ms)', { exact: true }).fill('12');
  await properties.getByRole('button', { name: 'Save properties', exact: true }).click();

  await expectLatency(studio, 'job', '22');
});

test('rewiring a shared connector definition changes the path through both of its occurrences', async ({ page }) => {
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption({ label: 'Nested processing links' });
  await studio.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(studio.getByRole('heading', { name: 'Nested processing links', exact: true })).toBeVisible();

  const canvas = studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  const properties = studio.getByRole('region', { name: 'Properties', exact: true });
  await canvas.getByRole('button', { name: 'left', exact: true }).click();
  await properties.getByRole('button', { name: 'Open assembly', exact: true }).click();
  await canvas.getByRole('button', { name: /^Input binding:.*to inner\.start$/ }).click();
  await properties.getByLabel('Bound input', { exact: true }).selectOption('marker.take');
  await properties.getByRole('button', { name: 'Save properties', exact: true }).click();
  await expect(canvas.getByRole('button', { name: /^Input binding:.*to marker\.take$/ })).toBeVisible();
  await studio.getByRole('navigation', { name: 'Scope', exact: true }).getByRole('button', { name: 'Back to Architecture', exact: true }).click();

  // Both occurrences now bypass verification. Each stamped parcel takes 2 ms at each occurrence.
  await expectLatency(studio, 'parcels', '4');
});
