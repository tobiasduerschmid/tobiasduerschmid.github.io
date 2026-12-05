const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { expectDesignName, openMenu } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

function branchingPipeline() {
  const port = id => ({ id, event: 'Frame' });
  const outcome = (probability, durationMs, output) => ({ probability, durationMs, emit: [output] });
  const type = (id, outputs, ...outcomes) => ({ id, inputs: [port('take')], outputs: outputs.map(port),
    handlers: [{ input: 'take', outcomes }] });
  const instance = (id, type, host) => ({ id, type, host, queue: 1 });
  const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  return {
    version: 1, title: 'Branching recording',
    types: [type('Source', ['send'], outcome(1, 2, 'send')),
      type('Gate', ['forward', 'discard'], outcome(.5, 4, 'forward'), outcome(.5, 1, 'discard')),
      type('Archive', ['write'], outcome(1, 3, 'write'))],
    instances: [instance('source', 'Source', 'Edge'), instance('gate', 'Gate', 'Core'), instance('archive', 'Archive', 'Core')],
    hosts: ['Edge', 'Core'].map(host),
    connections: [{ id: 'store', from: 'gate.forward', to: 'archive.take', mode: 'queue', delayMs: 1 }],
    connectorTypes: [{ id: 'Pipe', kind: 'pipe', roles: [
      { ...port('writer'), direction: 'input' }, { ...port('reader'), direction: 'output' },
    ], settings: { delayMs: 1 } }],
    connectorInstances: [{ id: 'radio-intake', type: 'Pipe', attachments: [
      { role: 'writer', endpoint: 'source.send' }, { role: 'reader', endpoint: 'gate.take' },
    ] }],
    networkLinks: [{ id: 'radio', from: 'Edge', to: 'Core', latencyMs: 4, bandwidthMbps: 1 }],
    eventSizes: { Frame: 250 },
    workloads: [{ id: 'capture', target: 'source.take', completion: 'archive.write', schedule: 'once',
      startMs: 10, intervalMs: null, untilMs: null, deadlineMs: 20 }],
    experiment: { horizonMs: 40, replications: 8, seed: 5 },
  };
}

test('a reader can inspect real sampled branches and their device lanes with a keyboard and in print', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/SEBook/tools/architecture-studio');
  const studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
  await expect(page.locator('html')).toHaveClass(/dark-mode/);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(branchingPipeline(), 'branching-recording.arch'));
  await expectDesignName(studio, 'Branching recording');
  await studio.getByRole('button', { name: 'Run simulation', exact: true }).click();
  const panel = studio.getByRole('region', { name: 'Execution sequences', exact: true });
  const picker = panel.getByLabel('Execution sample', { exact: true });
  const graphic = panel.getByRole('img', { name: /Recorded sequence for capture:1/ });
  const timeline = panel.getByRole('list', { name: 'Message timeline', exact: true });
  const previous = panel.getByRole('button', { name: 'Previous execution', exact: true });
  const next = panel.getByRole('button', { name: 'Next execution', exact: true });
  await expect(panel.getByRole('status')).toHaveText(/Execution 1 of 8.*Started at 10 ms/);
  await expect(previous).toBeDisabled();
  await expect(graphic).toContainText(/leg\s*7\s*ms/);
  await expect(graphic).toContainText('radio-intake');
  await expect(graphic).toContainText(/unbound output/i);
  await expect(graphic).toContainText('Edge');
  await expect(graphic).toContainText('Core');
  await expect(graphic).toContainText(/gate:\s*Gate/);
  // 2 ms execution before sending and 1 + 4 + 2 ms on the first leg.
  await expect(timeline.getByRole('listitem').nth(1)).toContainText(/\+9 ms.*source\.send → gate\.take · leg 7 ms · via radio-intake/);

  await next.press('Enter');
  await expect(picker).toHaveValue('1');
  await expect(next).toBeFocused();
  await previous.press('Enter');
  await expect(picker).toHaveValue('0');

  const endpoints = new Set();
  for (let index = 0; index < 8; index += 1) {
    await picker.selectOption({ index });
    const emission = timeline.getByRole('listitem').last();
    if ((await emission.innerText()).includes('archive.write')) {
      // Handoff at 9 ms, gate 4 ms, local handoff 1 ms, archive 3 ms.
      await expect(emission).toContainText(/\+17 ms.*archive\.write/);
      endpoints.add('archive');
    } else {
      // Handoff at 9 ms, gate 1 ms, then the unbound discard.
      await expect(emission).toContainText(/\+10 ms.*gate\.discard/);
      endpoints.add('discard');
    }
  }
  expect(endpoints).toEqual(new Set(['archive', 'discard']));
  await expect(next).toBeDisabled();

  const viewport = panel.getByRole('region', { name: 'Recorded sequence diagram', exact: true });
  await expect(viewport).toHaveAttribute('tabindex', '0');
  expect(await viewport.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await viewport.press('ArrowRight');
  await expect.poll(() => viewport.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  await a11yCheckpoint(page, 'recorded execution sequence at 320 px in dark mode', {
    feature: 'architecture-studio', include: '.studio-sequences',
  });

  await page.emulateMedia({ media: 'print' });
  await expect(picker).toBeHidden();
  await expect(graphic).toBeHidden();
  await expect(timeline).toBeVisible();
});
