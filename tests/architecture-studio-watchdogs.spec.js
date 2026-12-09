// Watchdogs in the editor (spec sections 2 and 3): adding one, connecting it to the components it watches by drag
// and by keyboard, undoing and redoing those edits, and the refusals. Monitoring is shown and edited in the
// Availability view (spec section 6), so each of these tests opens it after opening its design.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, expectDesignName, loadExample, openMenu, openStudio, paletteTool, showProperties, viewButton } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
// The Properties card, or on a phone the Properties sheet (a modal dialog).
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true })
  .or(studio.getByRole('dialog', { name: 'Properties', exact: true }));
const port = (studio, name, direction, member) => canvas(studio)
  .getByRole('button', { name: new RegExp(`^${name} .+ ${direction} on ${member}$`) });
const status = (studio, text) => studio.getByRole('status').filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });

const worker = { id: 'Worker', inputs: [{ id: 'receive', event: 'Job' }], outputs: [{ id: 'send', event: 'Job' }],
  handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs: 10, emit: ['send'] }] }] };
const pingEchoWatchdog = { id: 'PingEchoWatchdog', inputs: [{ id: 'echo', event: 'Echo' }], outputs: [{ id: 'ping', event: 'Ping' }],
  handlers: [], watch: { method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo' } };

/** Two workers and an assembly on one host; with `monitor`, also an unconnected ping/echo watchdog. */
function practiceDesign({ monitor = true } = {}) {
  return {
    version: 1, title: 'Watchdog practice',
    types: [worker, ...(monitor ? [pingEchoWatchdog] : [])],
    instances: [
      { id: 'worker', type: 'Worker', host: 'Machine', queue: 8 },
      { id: 'backup', type: 'Worker', host: 'Machine', queue: 8 },
      ...(monitor ? [{ id: 'monitor', type: 'PingEchoWatchdog', host: 'Machine', queue: 8 }] : []),
    ],
    hosts: [{ id: 'Machine', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [], workloads: [],
    assemblyLibrary: [{ id: 'Pair', kind: 'component', hostRoles: ['processor'], inputs: [], outputs: [], instances: [], connections: [] }],
    assemblies: [{ id: 'pair', definition: 'Pair', hosts: { processor: 'Machine' } }],
    experiment: { horizonMs: 10000, replications: 1, seed: 1 },
  };
}

async function importDesign(studio, model) {
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'watchdogs.arch'));
  await expectDesignName(studio, model.title);
}

const views = studio => studio.getByRole('group', { name: 'Studio views', exact: true });

/** Open the Availability view, where watchdogs, monitoring connectors and the life-cycle fields are shown. */
async function showAvailability(studio) {
  await chooseView(studio, 'Availability');
  await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByRole('heading', { name: 'Availability', exact: true })).toBeVisible();
}

/** Drag with the mouse from a port control to the middle of a target control. */
async function drag(page, from, to) {
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
});

test('a ping/echo watchdog from the Watchdogs palette group watches a component its port is dragged onto', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign({ monitor: false }));
  await showAvailability(studio);
  // The two watchdog kinds are the Availability view's only creation tools, and they sit on the build bar.
  const kinds = studio.getByRole('group', { name: /^Add to .*Availability$/ });
  await expect(kinds.getByRole('button', { name: /^Add / })).toHaveCount(2);
  await expect(button(kinds, 'Add Heartbeat watchdog')).toHaveAccessibleDescription(
    'Expects a heartbeat from every component it watches and restarts one that stays silent too long.');
  await expect(button(kinds, 'Add Ping/echo watchdog')).toHaveAccessibleDescription(
    'Pings the components it watches every interval and restarts one that does not answer in time.');
  await button(kinds, 'Add Ping/echo watchdog').press('Enter');
  const watchdog = canvas(studio).getByRole('button', { name: /^pingEchoWatchdog\d+$/ });
  await expect(watchdog).toBeFocused();
  const name = await watchdog.textContent();

  await drag(page, port(studio, 'ping', 'output', name), button(canvas(studio), 'worker'));

  await expect(status(studio, `${name} now watches worker.`)).toBeVisible();
  await expect(port(studio, 'ping', 'input', 'worker')).toBeVisible();
  await expect(port(studio, 'echo', 'output', 'worker')).toBeVisible();
  await expect(button(properties(studio).getByRole('group', { name: 'Watched components', exact: true }), 'Stop watching worker')).toBeVisible();
  await a11yCheckpoint(page, 'watchdog connected by drag', audit);
});

test('a watchdog watches a component chosen under Watched components with the keyboard, and Undo and Redo take one step each', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await button(canvas(studio), 'monitor').press('Enter');
  const watched = properties(studio).getByRole('group', { name: 'Watched components', exact: true });
  const choice = watched.getByLabel('Component to watch', { exact: true });
  await expect(choice).toBeVisible();
  await a11yCheckpoint(page, 'watchdog properties before watching', audit);

  await choice.focus();
  await page.keyboard.type('backup');
  await expect(choice).toHaveValue('backup');
  await page.keyboard.press('Tab');
  await expect(button(watched, 'Watch')).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(status(studio, 'monitor now watches backup.')).toBeVisible();
  await expect(button(watched, 'Stop watching backup')).toBeVisible();
  await expect(choice, 'focus stays where the next component is chosen').toBeFocused();
  await expect(port(studio, 'ping', 'input', 'backup')).toBeVisible();
  await a11yCheckpoint(page, 'watchdog watching one component', audit);

  await button(studio, 'Undo').click();
  await expect(port(studio, 'ping', 'input', 'backup')).toHaveCount(0);
  await expect(button(canvas(studio), /^pingEcho\d*$/)).toHaveCount(0);
  await button(studio, 'Redo').click();
  await expect(port(studio, 'ping', 'input', 'backup')).toBeVisible();
  await expect(button(canvas(studio), /^pingEcho\d*$/)).toHaveCount(1);
});

test('deleting a watched component or the watchdog leaves a valid design, and Undo restores it', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await button(canvas(studio), 'monitor').press('Enter');
  const watched = properties(studio).getByRole('group', { name: 'Watched components', exact: true });
  for (const member of ['worker', 'backup']) {
    await watched.getByLabel('Component to watch', { exact: true }).selectOption(member);
    await button(watched, 'Watch').click();
    await expect(button(watched, `Stop watching ${member}`)).toBeVisible();
  }
  const problems = studio.getByRole('alert');
  const monitoringConnector = button(canvas(studio), /^pingEcho\d*$/);

  await button(canvas(studio), 'worker').press('Enter');
  await page.keyboard.press('Delete');
  await expect(button(canvas(studio), 'worker')).toHaveCount(0);
  await expect(problems).toBeEmpty();
  await button(canvas(studio), 'monitor').press('Enter');
  await page.keyboard.press('Delete');
  await expect(button(canvas(studio), 'monitor')).toHaveCount(0);
  await expect(monitoringConnector).toHaveCount(0);
  await expect(problems).toBeEmpty();

  await button(studio, 'Undo').click();
  await expect(button(canvas(studio), 'monitor')).toBeVisible();
  await expect(monitoringConnector).toHaveCount(1);
  await expect(problems).toBeEmpty();
  await button(studio, 'Undo').click();
  await expect(button(canvas(studio), 'worker')).toBeVisible();
  await button(canvas(studio), 'monitor').press('Enter');
  await expect(button(watched, 'Stop watching worker')).toBeVisible();
  await expect(problems).toBeEmpty();
  await button(studio, 'Redo').click();
  await button(studio, 'Redo').click();
  await expect(monitoringConnector).toHaveCount(0);
  await expect(problems).toBeEmpty();
  await a11yCheckpoint(page, 'watchdog removed', audit);
});

test('the Connector type field of a monitoring connector refuses a change and keeps its value', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await button(canvas(studio), 'monitor').press('Enter');
  const watched = properties(studio).getByRole('group', { name: 'Watched components', exact: true });
  await watched.getByLabel('Component to watch', { exact: true }).selectOption('worker');
  await button(watched, 'Watch').click();
  await button(canvas(studio), /^pingEcho\d*$/).press('Enter');
  const field = properties(studio).getByLabel('Connector type', { exact: true });
  await expect(field).toHaveValue('PingEcho');

  await field.focus();
  await page.keyboard.type('Que');

  const refusal = 'A monitoring connector belongs to its watchdog. Connect or disconnect the watchdog instead.';
  await expect(studio.getByRole('alert').filter({ hasText: refusal })).toBeVisible();
  await expect(field).toHaveValue('PingEcho');
  await expect(port(studio, 'ping', 'input', 'worker')).toBeVisible();
  await a11yCheckpoint(page, 'monitoring connector type refused', audit);
});

test('dropping a watchdog port on an assembly is refused with its sentence', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await drag(page, port(studio, 'ping', 'output', 'monitor'), button(canvas(studio), 'pair'));
  const refusal = 'Open the assembly and watch its parts. A watchdog watches components, not assemblies.';
  await expect(studio.getByRole('alert').filter({ hasText: refusal })).toBeVisible();
  await expect(button(canvas(studio), /^pingEcho\d*$/)).toHaveCount(0);
  await a11yCheckpoint(page, 'watch on an assembly refused', audit);
});

// Properties and notation (spec sections 1, 2 and 6): the Watch and Failure and startup fields, the tagged values they
// put on the cards, the derived sentences, the monitoring connector's Reply, and the Behavior view's Heartbeat routine.

const heartbeatWatchdog = { id: 'HeartbeatWatchdog', inputs: [{ id: 'heartbeat', event: 'Heartbeat' }], outputs: [], handlers: [],
  watch: { method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart', input: 'heartbeat' } };
const card = (studio, member) => button(canvas(studio), member);
const watchFields = studio => properties(studio).getByRole('group', { name: 'Watch', exact: true });
const pingEchoSentence = maxMs => `monitor pings 1 component every 1000 ms. A crash is detected at most ${maxMs} ms after it happens.`;

/** Select `monitor` and let it watch `member` through Watched components. */
async function watchFromProperties(studio, member) {
  await card(studio, 'monitor').press('Enter');
  await showProperties(studio);
  const watched = properties(studio).getByRole('group', { name: 'Watched components', exact: true });
  await watched.getByLabel('Component to watch', { exact: true }).selectOption(member);
  await button(watched, 'Watch').click();
  await expect(button(watched, `Stop watching ${member}`)).toBeVisible();
}

async function inDarkMode(page) {
  await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
}

test('a watchdog’s Timeout changes its card’s tagged value, the sentence under its fields and its connector’s Reply', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await watchFromProperties(studio, 'worker');
  await expect(canvas(studio).getByText('«watchdog»', { exact: true })).toBeVisible();
  await expect(card(studio, 'monitor')).toHaveAccessibleDescription('interval = 1000 ms, timeout = 200 ms');
  const timeout = watchFields(studio).getByLabel('Timeout (ms)', { exact: true });
  await expect(timeout).toHaveAccessibleDescription(pingEchoSentence(1200));

  await timeout.fill('350');

  await expect(card(studio, 'monitor')).toHaveAccessibleDescription('interval = 1000 ms, timeout = 350 ms');
  await expect(canvas(studio).getByText('interval = 1000 ms, timeout = 350 ms', { exact: true })).toBeVisible();
  await expect(watchFields(studio).getByText(pingEchoSentence(1350), { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'watchdog Watch fields and tagged values', audit);
  await inDarkMode(page);
  await a11yCheckpoint(page, 'watchdog Watch fields and tagged values in dark mode', audit);

  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Open PingEcho connector').press('Enter');
  await expect(studio.getByText('The watchdog continues without waiting. Each watched component answers on its own, '
    + 'and an answer that is later than the watchdog’s timeout counts as missed.', { exact: true })).toBeVisible();
  await expect(button(studio, 'Customize')).toBeHidden();
  await button(canvas(studio), 'Reply · timeout 350 ms · caller continues').press('Enter');
  await expect(properties(studio).getByText('Timeout: 350 ms, set by watchdog monitor.', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'monitoring connector Reply in dark mode', audit);
});

test('a ping/echo timeout as long as the interval is refused with its reason, and the field keeps the attempt', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await card(studio, 'monitor').press('Enter');
  const timeout = watchFields(studio).getByLabel('Timeout (ms)', { exact: true });

  await timeout.fill('1000');

  await expect(studio.getByRole('alert').filter({ hasText: 'For ping/echo, enter a timeout shorter than the interval.' })).toBeVisible();
  await expect(timeout).toHaveValue('1000');
  await expect(card(studio, 'monitor')).toHaveAccessibleDescription('interval = 1000 ms, timeout = 200 ms');
  await a11yCheckpoint(page, 'watchdog timeout refused', audit);
});

test('a component’s startup time shows as a tagged value on its card', async ({ page }) => {
  const studio = await openStudio(page);
  await importDesign(studio, practiceDesign());
  await showAvailability(studio);
  await expect(card(studio, 'worker')).not.toHaveAccessibleDescription(/startup/);
  await card(studio, 'worker').press('Enter');
  const lifecycle = properties(studio).getByRole('group', { name: 'Failure and startup', exact: true });
  await expect(lifecycle.getByLabel('Mean time to failure (ms)', { exact: true })).toHaveValue('');

  await lifecycle.getByLabel('Startup time (ms)', { exact: true }).fill('1000');

  await expect(card(studio, 'worker')).toHaveAccessibleDescription('startup = 1000 ms');
  await expect(canvas(studio).getByText('startup = 1000 ms', { exact: true })).toBeVisible();
});

test('the behavior of a type a heartbeat watchdog watches shows its Heartbeat routine, kept while it is attached', async ({ page }) => {
  const studio = await openStudio(page);
  const design = practiceDesign({ monitor: false });
  design.types.push(heartbeatWatchdog);
  design.instances.push({ id: 'monitor', type: 'HeartbeatWatchdog', host: 'Machine', queue: 8 });
  await importDesign(studio, design);
  await showAvailability(studio);
  await watchFromProperties(studio, 'worker');

  await button(canvas(studio), 'Open worker behavior').press('Enter');

  await button(canvas(studio), 'Heartbeat routine').press('Enter');
  await expect(properties(studio).getByText(/^While the component serves, this routine sends a heartbeat on heartbeat /)).toBeVisible();
  await expect(button(properties(studio), /^Remove/)).toHaveCount(0);
  await a11yCheckpoint(page, 'Heartbeat routine in the behavior view', audit);
  await inDarkMode(page);
  await a11yCheckpoint(page, 'Heartbeat routine in the behavior view in dark mode', audit);
});

test.describe('at 320 CSS pixels', () => {
  test('a watchdog’s Watch fields reflow without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const studio = await openStudio(page);
    await importDesign(studio, practiceDesign());
    await showAvailability(studio);
    await watchFromProperties(studio, 'worker');
    await expect(watchFields(studio).getByText(pingEchoSentence(1200), { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await a11yCheckpoint(page, 'watchdog Watch fields at 320 px', audit);
  });
});

// The Availability view (spec section 6): Architecture hides monitoring, Availability shows it at the same places,
// Deployment always shows a watchdog on its host, and whatever leads to monitoring opens Availability.

/** `practiceDesign` with `monitor` already watching `worker`, a life cycle on `worker`, and a second host `Spare`. */
function watchedPractice() {
  const design = practiceDesign();
  design.title = 'Watched practice';
  design.types[0] = {
    ...worker, inputs: [...worker.inputs, { id: 'ping', event: 'Ping' }], outputs: [...worker.outputs, { id: 'echo', event: 'Echo' }],
    handlers: [...worker.handlers, { input: 'ping', outcomes: [{ probability: 1, durationMs: 0, emit: ['echo'] }] }],
  };
  design.instances[0] = { ...design.instances[0], mttfMs: 60000, startupMs: 1000 };
  design.hosts.push({ ...design.hosts[0], id: 'Spare' });
  design.eventSizes = { Ping: 128, Echo: 128 };
  design.connectorTypes = [{ id: 'PingEcho', kind: 'ping-echo', roles: [
    { id: 'watchdog', direction: 'input', event: 'Ping', phase: 'request' },
    { id: 'monitored', direction: 'output', event: 'Ping', phase: 'request' },
    { id: 'answer', direction: 'input', event: 'Echo', phase: 'reply' },
    { id: 'report', direction: 'output', event: 'Echo', phase: 'reply' },
  ] }];
  design.connectorInstances = [{ id: 'watch', type: 'PingEcho', attachments: [
    { role: 'watchdog', endpoint: 'monitor.ping' }, { role: 'monitored', endpoint: 'worker.ping' },
    { role: 'answer', endpoint: 'worker.echo' }, { role: 'report', endpoint: 'monitor.echo' },
  ] }];
  return design;
}

const showView = async (studio, name) => {
  await chooseView(studio, name);
  await expect(viewButton(studio, name)).toHaveAttribute('aria-pressed', 'true');
};

test.describe('the Availability view', () => {
  test('Architecture shows a watched design without its monitoring', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');

    await expect(card(studio, 'worker')).toBeVisible();
    await expect(card(studio, 'monitor')).toHaveCount(0);
    await expect(card(studio, 'watch')).toHaveCount(0);
    for (const member of ['worker', 'backup']) {
      await expect(port(studio, 'ping', 'input', member)).toHaveCount(0);
      await expect(port(studio, 'echo', 'output', member)).toHaveCount(0);
    }
    await expect(card(studio, 'worker')).not.toHaveAccessibleDescription(/startup|failure/);
    await expect(await paletteTool(studio, 'Load balancer')).toBeVisible();
    const kinds = studio.getByRole('region', { name: 'New component type', exact: true });
    await expect(button(kinds, /watchdog/)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await card(studio, 'worker').press('Enter');
    await expect(properties(studio).getByLabel('Waiting capacity', { exact: true })).toBeVisible();
    await expect(properties(studio).getByRole('group', { name: 'Failure and startup', exact: true })).toHaveCount(0);
    await a11yCheckpoint(page, 'Architecture without monitoring', audit);
  });

  test('Availability shows the monitoring and the life cycle, and is where they are edited', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await card(studio, 'worker').press('Enter');
    await showAvailability(studio);

    await expect(card(studio, 'worker'), 'the selection follows into Availability').toHaveAttribute('aria-pressed', 'true');
    // The view's description is in the Menu's About this view, off the canvas.
    await openMenu(studio, 'About this view');
    await expect(studio.locator('[data-studio-menu]').getByText('Availability shows the Architecture diagram with what concerns '
      + 'availability: failure and startup times, watchdogs, and their Ping/echo or Heartbeat connectors. Add a watchdog from the '
      + 'palette, then drag from its port onto a component.', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card(studio, 'monitor')).toHaveAccessibleDescription('interval = 1000 ms, timeout = 200 ms');
    await expect(card(studio, 'watch')).toBeVisible();
    await expect(card(studio, 'worker')).toHaveAccessibleDescription('mean failure = 60000 ms, startup = 1000 ms');
    await expect(port(studio, 'ping', 'input', 'worker')).toBeVisible();
    const lifecycle = properties(studio).getByRole('group', { name: 'Failure and startup', exact: true });
    await lifecycle.getByLabel('Startup time (ms)', { exact: true }).fill('1500');
    await expect(card(studio, 'worker')).toHaveAccessibleDescription('mean failure = 60000 ms, startup = 1500 ms');
    await a11yCheckpoint(page, 'Availability view', audit);
    await inDarkMode(page);
    await a11yCheckpoint(page, 'Availability view in dark mode', audit);
  });

  test('an element sits at the same place in both views', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await showAvailability(studio);
    /**
     * A point of open canvas where a card dropped there lies clear of every card and panel, in the left three
     * quarters of the canvas, which Properties (opening at the right once the card is selected) leaves visible.
     */
    const openSpot = () => canvas(studio).evaluate(viewport => {
      const bounds = viewport.getBoundingClientRect();
      const onCanvas = (x, y) => {
        const hit = viewport.ownerDocument.elementFromPoint(x, y);
        return hit === viewport || (hit?.closest('[data-studio-viewport]') === viewport
          && !hit.closest('[data-diagram-node], button, [data-diagram-edge]'));
      };
      const clear = (x, y) => [-80, 0, 80, 160].every(dx => [-40, 0, 40, 80].every(dy => onCanvas(x + dx, y + dy)));
      for (let y = bounds.top + 140; y < bounds.bottom - 140; y += 20) {
        for (let x = bounds.left + 120; x < bounds.left + bounds.width * .7; x += 20) {
          if (clear(x, y)) return { x, y };
        }
      }
      return null;
    });
    /** Drag a card by its label to open canvas, where no card of either view sits. */
    async function moveCard(name) {
      const target = await openSpot();
      expect(target, 'some canvas is open').not.toBeNull();
      const before = await card(studio, name).boundingBox();
      await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 12 });
      await page.mouse.up();
      await expect.poll(async () => {
        const after = await card(studio, name).boundingBox();
        return Math.hypot(after.x + after.width / 2 - target.x, after.y + after.height / 2 - target.y);
      }, { message: `${name} moved to the open spot` }).toBeLessThan(40);
    }
    // Revealing a selection may pan the canvas, so places are compared as the offset between two moved cards.
    const offset = async () => {
      const [backup, pair] = [await card(studio, 'backup').boundingBox(), await card(studio, 'pair').boundingBox()];
      return [Math.round(pair.x - backup.x), Math.round(pair.y - backup.y)];
    };
    // Pair first: it sits at the right, where Properties opens once a card is selected.
    await moveCard('pair');
    await moveCard('backup');
    const inAvailability = await offset();

    await showView(studio, 'Architecture');
    await expect.poll(offset).toEqual(inAvailability);
  });

  test('removing a watched component in Architecture says what else went, and leaves a valid design', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await card(studio, 'worker').press('Enter');
    await page.keyboard.press('Delete');

    await expect(studio.getByRole('status').filter({ hasText: 'Removed worker and its monitoring by monitor.' }).first()).toBeVisible();
    await expect(studio.getByRole('alert')).toBeEmpty();
    await showAvailability(studio);
    await card(studio, 'monitor').press('Enter');
    const watched = properties(studio).getByRole('group', { name: 'Watched components', exact: true });
    await expect(watched.getByText('monitor watches no component yet.', { exact: true })).toBeVisible();
    await a11yCheckpoint(page, 'watched component removed in Architecture', audit);
  });

  test('an assembly’s Architecture hides its monitoring and its Availability shows it', async ({ page }) => {
    const studio = await openStudio(page);
    const design = watchedPractice();
    const [pair] = design.assemblyLibrary;
    pair.instances = [{ id: 'part', type: 'Worker', host: 'processor', queue: 8 }, { id: 'guard', type: 'PingEchoWatchdog', host: 'processor', queue: 8 }];
    pair.connectorInstances = [{ id: 'innerWatch', type: 'PingEcho', attachments: [
      { role: 'watchdog', endpoint: 'guard.ping' }, { role: 'monitored', endpoint: 'part.ping' },
      { role: 'answer', endpoint: 'part.echo' }, { role: 'report', endpoint: 'guard.echo' },
    ] }];
    await importDesign(studio, design);

    await button(canvas(studio), 'Open pair assembly').press('Enter');
    await expect(studio.getByRole('heading', { name: 'Pair', exact: true })).toBeVisible();
    await expect(card(studio, 'part')).toBeVisible();
    await expect(card(studio, 'guard')).toHaveCount(0);
    await expect(port(studio, 'ping', 'input', 'part')).toHaveCount(0);

    await showAvailability(studio);
    await button(canvas(studio), 'Open pair assembly').press('Enter');
    await expect(studio.getByRole('heading', { name: 'Pair · Availability', exact: true })).toBeVisible();
    await expect(card(studio, 'guard')).toHaveAccessibleDescription('interval = 1000 ms, timeout = 200 ms');
    await expect(card(studio, 'innerWatch')).toBeVisible();
    await expect(port(studio, 'ping', 'input', 'part')).toBeVisible();
    await a11yCheckpoint(page, 'assembly Availability view', audit);
  });

  test('Deployment always shows a watchdog on its host, and moving it there is saved', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await expect(card(studio, 'monitor')).toHaveCount(0);

    await showView(studio, 'Deployment');
    await card(studio, 'monitor').press('Enter');
    const host = properties(studio).getByLabel('Assigned host', { exact: true });
    await expect(host).toHaveValue('Machine');
    await host.selectOption('Spare');
    await expect(status(studio, 'Properties saved.')).toBeVisible();
    await card(studio, 'worker').press('Enter');
    await card(studio, 'monitor').press('Enter');
    await expect(properties(studio).getByLabel('Assigned host', { exact: true })).toHaveValue('Spare');

    await button(properties(studio), 'Reveal in Availability').click();
    await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(studio, 'monitor')).toHaveAttribute('aria-pressed', 'true');
    await a11yCheckpoint(page, 'watchdog revealed from Deployment', audit);
  });

  test('Find opens a watchdog in Availability', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await button(studio, 'Find').click();
    await studio.getByRole('searchbox', { name: 'Search design', exact: true }).fill('monitor');
    await studio.getByRole('dialog').getByRole('button', { name: /^monitor\s?Component · Availability/ }).first().click();
    await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(studio, 'monitor')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('the Availability view at 320 CSS pixels', () => {
  test('reflows without horizontal page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await showAvailability(studio);
    await expect(card(studio, 'monitor')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await a11yCheckpoint(page, 'Availability view at 320 px', audit);
  });
});

// The ways that lead to a watchdog (spec section 6): the tactic catalog's cards, Watch with a watchdog on a component,
// the Deployment card, and the example design.
test.describe('the ways to a watchdog', () => {
  const tactics = studio => properties(studio).getByRole('group', { name: 'Tactics', exact: true });
  const watchWith = studio => tactics(studio).getByLabel('Watch with a watchdog', { exact: true });

  async function openDetectFaults(studio) {
    await openMenu(studio);
    await button(studio, 'Styles and tactics').click();
    await studio.getByText('Tactic catalog', { exact: true }).click();
    const detect = studio.locator('summary').filter({ hasText: /^Detect faults · \d+ tactics$/ });
    if (!await detect.evaluate(summary => summary.parentElement.open)) await detect.click();
  }

  test('the Ping/echo card adds a watchdog on the selected component’s host that watches it, in the Availability view', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, practiceDesign({ monitor: false }));
    await card(studio, 'worker').press('Enter');
    await openDetectFaults(studio);
    const pingEcho = studio.getByRole('listitem', { name: 'Ping/echo', exact: true });
    await expect(pingEcho).toContainText('A ping/echo watchdog pings the components it watches and restarts one that does not answer in time.');
    const monitor = studio.getByRole('listitem', { name: 'Monitor', exact: true });
    await expect(button(monitor, 'Add a ping/echo watchdog: Monitor')).toBeVisible();
    await expect(button(monitor, 'Add a heartbeat watchdog: Monitor')).toBeVisible();
    await a11yCheckpoint(page, 'watchdog tactic cards', audit);

    await button(pingEcho, 'Add a ping/echo watchdog: Ping/echo').click();

    await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
    const watchdog = canvas(studio).getByRole('button', { name: /^pingEchoWatchdog\d+$/ });
    await expect(watchdog).toBeFocused();
    const name = await watchdog.textContent();
    await expect(status(studio, `${name} now watches worker.`)).toBeVisible();
    await expect(button(properties(studio).getByRole('group', { name: 'Watched components', exact: true }), 'Stop watching worker')).toBeVisible();
    await expect(properties(studio).getByLabel('Assigned host', { exact: true })).toHaveValue('Machine');
    await expect(port(studio, 'ping', 'input', 'worker')).toBeVisible();
    await a11yCheckpoint(page, 'watchdog added from the catalog', audit);
  });

  test('Watch with a watchdog… in the Architecture opens the field in the Availability view, where a new watchdog is chosen', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, practiceDesign());
    await card(studio, 'worker').press('Enter');
    await expect(watchWith(studio), 'the Architecture offers a button, not the field').toHaveCount(0);

    await button(tactics(studio), 'Watch with a watchdog…').click();

    await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(studio, 'worker')).toHaveAttribute('aria-pressed', 'true');
    await expect(watchWith(studio)).toBeFocused();
    await expect(watchWith(studio).getByRole('option')).toHaveText(['Choose a watchdog', 'monitor', 'New ping/echo watchdog', 'New heartbeat watchdog']);
    await a11yCheckpoint(page, 'Watch with a watchdog field', audit);

    await watchWith(studio).selectOption({ label: 'New heartbeat watchdog' });
    await button(tactics(studio), 'Watch').click();
    await expect(studio.getByRole('status').filter({ hasText: /^heartbeatWatchdog\d+ now watches worker\.$/ })).toBeVisible();
    await expect(watchWith(studio), 'focus stays where the next watchdog is chosen').toBeFocused();
    await expect(card(studio, 'worker')).toHaveAttribute('aria-pressed', 'true');
    await expect(port(studio, 'heartbeat', 'output', 'worker')).toBeVisible();
  });

  test('the context menu’s Watch with a watchdog… opens the same field', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, practiceDesign());
    await card(studio, 'backup').click({ button: 'right' });
    const menu = studio.getByRole('menu', { name: 'Actions for backup', exact: true });
    await menu.getByRole('menuitem', { name: 'Watch with a watchdog…', exact: true }).click();
    await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(studio, 'backup')).toHaveAttribute('aria-pressed', 'true');
    await expect(watchWith(studio)).toBeFocused();
    await a11yCheckpoint(page, 'Watch with a watchdog from the context menu', audit);
  });

  test('a watchdog’s Deployment card shows the watchdog stereotype', async ({ page }) => {
    const studio = await openStudio(page);
    await importDesign(studio, watchedPractice());
    await showView(studio, 'Deployment');
    await expect(card(studio, 'monitor')).toBeVisible();
    await expect(canvas(studio).getByText('«watchdog»', { exact: true })).toHaveCount(1);
    await a11yCheckpoint(page, 'watchdog in Deployment', audit);
  });

  test('the watched-worker example runs and its watchdog detects the worker’s failures', async ({ page }) => {
    const studio = await openStudio(page);
    await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
    await button(studio, 'Run simulation').click();
    await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
    const watchdogs = studio.getByRole('table', { name: 'Watchdogs', exact: true });
    const headings = await watchdogs.getByRole('columnheader').allTextContents();
    const detected = watchdogs.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'monitor watches worker', exact: true }) })
      .getByRole('cell').nth(headings.indexOf('Failures detected') - 1);
    await expect(detected).toHaveText(/^[1-9][\d,]*$/);
    await a11yCheckpoint(page, 'watched-worker example results', audit);
  });
});
