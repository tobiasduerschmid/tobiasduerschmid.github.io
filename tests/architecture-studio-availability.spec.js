// The availability results (spec sections 5 and 6): the Availability and Watchdogs tables, the band "Availability
// over time, first run" with its interval table, the findings and their remedies, the results overlay, the new
// rejection cause, print and 320 px. Each expected value is read from the engine's own result for the same design,
// analyzed here in Node with the same seed, so the tests pin what the page shows against what the engine measured.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, expectDesignName, openMenu, openStudio, showAllMeasurements } = require('./helpers/architecture-studio');
const { contrastOnPaper, paletteOf } = require('./print-helpers');
const { watchedDesign } = require('../scripts/tests/helpers/architecture-studio-watch-models.js');

const engine = import('../js/architecture-studio/analysis.mjs');
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const namedTable = (studio, name) => studio.getByRole('table', { name, exact: true });
const band = studio => studio.getByRole('list', { name: 'Availability over time, first run', exact: true });
const finding = (studio, text) => studio.getByRole('list', { name: 'Risks and nonrisks', exact: true })
  .getByRole('listitem').filter({ hasText: text });
const overlayOn = (studio, element) => canvas(studio).getByRole('group', { name: `Overlays on ${element}`, exact: true });
const viewButton = (studio, name) => studio.getByRole('group', { name: 'Studio views', exact: true, includeHidden: true })
  .getByRole('button', { name, exact: true, includeHidden: true });

// Tables and the overlay read milliseconds to one decimal; tables read shares to one decimal of a percent, the overlay whole ones.
const tenth = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const tablePercent = share => `${tenth.format(Math.round(share * 1000) / 10)}%`;

/** A worker that crashes about every 20 s and starts in 1 s, watched by a ping/echo watchdog, under a periodic workload. */
const crashingWorker = () => watchedDesign({ mttfMs: 20000, startupMs: 1000, workload: true, horizonMs: 120000, seed: 1 });

/** The same worker with no watchdog: nothing restarts it. */
function unwatchedWorker() {
  const design = crashingWorker();
  return {
    ...design, title: 'Unwatched worker',
    types: design.types.filter(type => !type.watch),
    instances: design.instances.filter(instance => instance.id !== 'monitor'),
    connectorTypes: [], connectorInstances: [],
  };
}

async function engineResult(design) {
  const { analyzeArchitecture } = await engine;
  return analyzeArchitecture(design);
}

async function openJson(studio, model) {
  await openMenu(studio);
  await studio.getByLabel('Open JSON design', { exact: true }).setInputFiles({
    name: 'design.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(model)),
  });
  await expectDesignName(studio, model.title);
}

async function run(studio) {
  await button(studio, 'Run simulation').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Simulation complete.' })).toBeVisible();
}

async function openAndRun(page, design) {
  const studio = await openStudio(page);
  await openJson(studio, design);
  await run(studio);
  return studio;
}

async function cell(table, rowName, column) {
  await expect(table).toBeVisible();
  const headings = await table.getByRole('columnheader').allTextContents();
  expect(headings).toContain(column);
  return table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: rowName, exact: true }) })
    .getByRole('cell').nth(headings.indexOf(column) - 1);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
});

test('the Availability and Watchdogs tables show what the engine measured for a crashing worker', async ({ page }) => {
  const design = crashingWorker();
  const result = await engineResult(design);
  const measured = result.simulated.instances.find(instance => instance.id === 'worker').availability;
  const [watch] = result.simulated.watchdogs[0].watches;
  const studio = await openAndRun(page, design);

  await expect(studio.getByRole('heading', { name: 'Availability', exact: true, level: 3 })).toBeVisible();
  const availability = namedTable(studio, 'Availability');
  await expect(await cell(availability, 'worker', 'Uptime')).toHaveText(tablePercent(measured.uptime.mean));
  await expect(await cell(availability, 'worker', 'Failures')).toHaveText(whole.format(measured.failures));
  await expect(await cell(availability, 'worker', 'Mean time to repair (ms)')).toHaveText(tenth.format(measured.repair.meanMs));
  await expect(await cell(availability, 'worker', 'To detect (ms)')).toHaveText(tenth.format(measured.detect.meanMs));
  await expect(await cell(availability, 'worker', 'To start (ms)')).toHaveText(tenth.format(measured.startup.meanMs));
  await expect(await cell(availability, 'worker', 'Watched by')).toHaveText('monitor');

  const watchdogs = namedTable(studio, 'Watchdogs');
  const pair = 'monitor watches worker';
  await expect(await cell(watchdogs, pair, 'Failures detected')).toHaveText(whole.format(watch.detected));
  await expect(await cell(watchdogs, pair, 'Detection time (ms)')).toHaveText(
    `${tenth.format(watch.detection.meanMs)} (${tenth.format(watch.detection.minMs)} to ${tenth.format(watch.detection.maxMs)})`);
  await expect(await cell(watchdogs, pair, 'Computed range (ms)')).toHaveText(
    `${tenth.format(watch.expected.minMs)} to ${tenth.format(watch.expected.maxMs)}`);
  await expect(await cell(watchdogs, pair, 'Checks sent')).toHaveText(whole.format(watch.checksSent));
  await expect(await cell(watchdogs, pair, 'Checks missed')).toHaveText(whole.format(watch.checksMissed));
  await a11yCheckpoint(page, 'availability results', audit);
});

test('the band has one row per timeline row, marks each restart, and its table lists the same intervals', async ({ page }) => {
  const design = crashingWorker();
  const { availabilityTimeline: timeline } = await engineResult(design);
  const studio = await openAndRun(page, design);

  await expect(band(studio).getByRole('listitem')).toHaveCount(timeline.rows.length);
  for (const row of timeline.rows) await expect(band(studio).getByRole('listitem').filter({ hasText: row.id })).toHaveCount(1);
  const restarts = timeline.marks.filter(mark => mark.kind === 'restart');
  expect(restarts.length, 'the design crashes and is restarted').toBeGreaterThan(0);
  for (const mark of restarts) {
    await expect(band(studio).getByRole('img', { name: `Restart of ${mark.component} by ${mark.watchdog} at ${tenth.format(mark.timeMs)} ms`, exact: true }))
      .toHaveCount(1);
  }
  const legend = studio.getByRole('list', { name: 'Legend', exact: true });
  for (const word of ['Serving', 'Failed, not yet detected', 'Starting', 'Host down', 'Restart', 'Unnecessary restart']) {
    await expect(legend.getByRole('listitem').filter({ hasText: new RegExp(`^${word}$`) })).toHaveCount(1);
  }

  const intervals = namedTable(studio, 'Availability intervals, first run');
  const listed = timeline.rows.reduce((total, row) => total + row.intervals.length, 0);
  await expect(intervals.getByRole('row')).toHaveCount(listed + 1);
  const [firstFailure] = timeline.rows.find(row => row.id === 'worker').intervals.filter(interval => interval.state === 'failed');
  const failureRow = intervals.getByRole('row').filter({ hasText: 'Failed, not yet detected' }).first();
  await expect(failureRow.getByRole('rowheader')).toHaveText('worker');
  await expect(failureRow.getByRole('cell')).toHaveText(['Failed, not yet detected', tenth.format(firstFailure.fromMs), tenth.format(firstFailure.toMs)]);
  await expect(studio.getByText(/later intervals? (are|is) not shown/)).toHaveCount(0);
  await a11yCheckpoint(page, 'availability band', audit);
});

test('a timeout no check can meet restarts a serving worker, and the band says how many intervals it leaves out', async ({ page }) => {
  // Ping/echo with a 200 ms timeout over a link with 600 ms latency (Review Focus 2).
  const design = watchedDesign({ link: { latencyMs: 600 }, startupMs: 100, horizonMs: 120000, seed: 1 });
  const { availabilityTimeline: timeline } = await engineResult(design);
  const studio = await openAndRun(page, design);

  const cut = timeline.rows.reduce((total, row) => total + Math.max(0, row.intervals.length - 60), 0) + timeline.omitted;
  expect(cut, 'the run has more intervals than the band shows').toBeGreaterThan(0);
  await expect(studio.getByText(`${whole.format(cut)} later intervals are not shown.`, { exact: true })).toBeVisible();
  const shown = timeline.rows.reduce((total, row) => total + Math.min(60, row.intervals.length), 0);
  await expect(namedTable(studio, 'Availability intervals, first run').getByRole('row')).toHaveCount(shown + 1);
  const [first] = timeline.marks.filter(mark => mark.kind === 'unnecessary-restart');
  await expect(band(studio).getByRole('img', { name: `Unnecessary restart of worker by monitor at ${tenth.format(first.timeMs)} ms`, exact: true }))
    .toHaveCount(1);

  const restarted = finding(studio, 'while it was serving. Its timeout is 200 ms.');
  await expect(restarted).toContainText(/^Risk/);
  await button(restarted, 'Set the timeout of monitor').click();
  await expect(properties(studio).getByLabel('Timeout (ms)', { exact: true })).toBeFocused();
  await a11yCheckpoint(page, 'availability band cut off', audit);
});

test('the repair-time finding shows the worker, and its remedy focuses the watchdog interval', async ({ page }) => {
  const studio = await openAndRun(page, crashingWorker());
  const repair = finding(studio, /^Sensitivity point worker takes .* to repair/);
  await expect(repair).toContainText("Detection depends on monitor's interval and timeout.");
  await button(repair, 'Show on diagram').click();
  await expect(viewButton(studio, 'Availability'), 'an availability finding opens the Availability view').toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'worker')).toBeFocused();

  await chooseView(studio, 'Results');
  await button(repair, 'Set the interval of monitor').click();
  await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'monitor')).toHaveAttribute('aria-pressed', 'true');
  await expect(properties(studio).getByLabel('Interval (ms)', { exact: true })).toBeFocused();
});

test('an unwatched crash leads to the worker, and an arrival lost to it is counted as component down', async ({ page }) => {
  const design = unwatchedWorker();
  const result = await engineResult(design);
  const { rejectedBy } = result.simulated.instances.find(instance => instance.id === 'worker');
  expect(rejectedBy.componentDown, 'the crashed worker rejects arrivals').toBeGreaterThan(0);
  const studio = await openAndRun(page, design);

  await expect(namedTable(studio, 'Watchdogs')).toHaveCount(0);
  await expect(await cell(namedTable(studio, 'Availability'), 'worker', 'Watched by')).toHaveText('Not watched');
  await expect(await cell(namedTable(studio, 'Components and connectors'), 'worker', 'Rejected or lost'))
    .toContainText(`component down ${whole.format(rejectedBy.componentDown)}`);
  await showAllMeasurements(studio);
  await expect(await cell(namedTable(studio, 'Rejected arrivals by cause'), 'worker', 'Component down'))
    .toHaveText(whole.format(rejectedBy.componentDown));
  await expect(await cell(namedTable(studio, 'Exact service readiness laws'), 'jobs', 'Calculation status'))
    .toHaveText('Unavailable: exact laws cover host failures only');

  const crashed = finding(studio, 'worker crashed and stayed down, because no watchdog watches it.');
  await expect(crashed).toContainText(/^Risk/);
  await button(crashed, 'Watch with a watchdog…').click();
  await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'worker')).toHaveAttribute('aria-pressed', 'true');
  await expect(properties(studio).getByLabel('Watch with a watchdog', { exact: true }), 'the remedy opens the field where a watchdog is chosen')
    .toBeFocused();
});

test('the results overlay shows the worker uptime and repair time, and the watchdog detections', async ({ page }) => {
  const design = crashingWorker();
  const result = await engineResult(design);
  const measured = result.simulated.instances.find(instance => instance.id === 'worker').availability;
  const [watch] = result.simulated.watchdogs[0].watches;
  const studio = await openAndRun(page, design);

  await button(finding(studio, /^Sensitivity point worker takes/), 'Show on diagram').click();
  await expect(overlayOn(studio, 'worker')).toContainText(
    ` · up ${Math.round(measured.uptime.mean * 100)}% · repaired in ${tenth.format(measured.repair.meanMs)} ms`);
  await expect(overlayOn(studio, 'monitor')).toHaveText(`${whole.format(watch.detected)} detected · 0 unnecessary restarts`);

  await chooseView(studio, 'Architecture');
  await expect(overlayOn(studio, 'worker'), 'the Architecture shows what it shows without availability').toHaveText(/ served/);
  await expect(overlayOn(studio, 'worker')).not.toContainText(' · up ');
  await expect(button(canvas(studio), 'monitor')).toHaveCount(0);
});

test('a design where nothing can fail has no Availability section', async ({ page }) => {
  const steady = { ...unwatchedWorker(), title: 'Steady worker' };
  steady.instances = steady.instances.map(({ mttfMs, startupMs, ...instance }) => instance);
  expect(steady.hosts.every(host => host.mttfMs === null), 'the host never fails').toBe(true);
  const studio = await openAndRun(page, steady);
  await expect(studio.getByRole('heading', { name: 'Where the time goes', exact: true })).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Availability', exact: true })).toHaveCount(0);
  await expect(band(studio)).toHaveCount(0);
});

test('the availability section prints in the light palette with its patterns', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  const studio = await openAndRun(page, crashingWorker());
  await expect(page.locator('html')).toHaveClass(/\bdark-mode\b/);
  await a11yCheckpoint(page, 'availability results in dark mode', audit);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('html')).not.toHaveClass(/\bdark-mode\b/);
  await expect(band(studio)).toBeVisible();
  expect((await paletteOf(band(studio))).fillPrints, 'the band keeps its fills and patterns on paper').toBe(true);
  // The legend's sample beside each word is painted as the band's intervals are: the failed state stays striped.
  const failed = studio.getByRole('list', { name: 'Legend', exact: true }).getByRole('listitem').filter({ hasText: /^Failed, not yet detected$/ });
  expect(await failed.evaluate(item => getComputedStyle(item.firstElementChild).backgroundImage), 'the pattern survives the print reset')
    .toContain('repeating-linear-gradient');
  const [mark] = await band(studio).getByRole('img').all();
  expect(await contrastOnPaper(mark), 'a restart mark is dark on paper').toBeGreaterThanOrEqual(3);
  expect(await contrastOnPaper(band(studio).getByRole('listitem').filter({ hasText: 'worker' })), 'band names read on paper')
    .toBeGreaterThanOrEqual(4.5);
  await expect(namedTable(studio, 'Availability intervals, first run')).toBeVisible();
});

test.describe('at 320 CSS pixels', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('the availability section reflows without horizontal page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const studio = await openAndRun(page, crashingWorker());
    await band(studio).scrollIntoViewIfNeeded();
    await expect(band(studio)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: 'the page must not scroll sideways' }).toBeLessThanOrEqual(0);
    await a11yCheckpoint(page, 'availability results at 320 px', audit);
  });
});
