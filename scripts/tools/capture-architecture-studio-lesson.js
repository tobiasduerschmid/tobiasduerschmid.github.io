const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../chromium-launch-options');
const {
  canvasTool, chooseView, closeMenu, loadExample, openMenu, openVersion, renameOpenVersion, showAllMeasurements,
  showProperties,
} = require('../../tests/helpers/architecture-studio');

// A 16:9 browser view: a whole-view screenshot is one frame of the walkthrough.
const viewport = { width: 1440, height: 810 };
// Tables are recorded in a narrower view, so that their excerpts stay legible in the 960 × 540 frame.
const tableViewport = { width: 1056, height: 1050 };
const call = { id: 'show-cue-call', title: 'Concert cues · call–return', version: 'call-return' };
const events = { id: 'show-cue-events', title: 'Concert cues · publish–subscribe', version: 'publish-subscribe' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, name) => area.getByLabel(name, { exact: true });
const dataUrl = image => `data:image/png;base64,${image.toString('base64')}`;

class Recording {
  constructor(page, directory) {
    this.page = page;
    this.directory = directory;
    this.studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
    this.canvas = this.studio.getByRole('region', { name: 'Diagram canvas', exact: true });
  }

  /** The whole browser view, once `target` (when given) is scrolled into it. */
  async screenshot(name, target) {
    if (target) await target.scrollIntoViewIfNeeded();
    await this.page.mouse.move(0, 0);
    await this.page.evaluate(() => document.fonts.ready);
    await this.page.screenshot({ path: path.join(this.directory, `${name}.png`), caret: 'hide', animations: 'disabled' });
    console.log(`Captured ${name} (Studio at ${viewport.width}×${viewport.height})`);
  }

  async open(base) {
    await this.page.goto(new URL('/SEBook/tools/architecture-studio', base).href);
    await expect(button(this.canvas, 'receiver')).toBeVisible();
  }

  async loadExample({ id, title }, options) {
    await loadExample(this.studio, id, title, options);
    await closeMenu(this.studio);
  }

  async view(name) {
    await chooseView(this.studio, name);
  }

  async fit() {
    await (await canvasTool(this.studio, 'Fit diagram')).click();
  }

  /** Select a diagram element, fit the diagram beside its Properties, and return the Properties region. */
  async select(id) {
    await button(this.canvas, id).click();
    const properties = await showProperties(this.studio);
    await this.fit();
    return properties;
  }

  async run() {
    await button(this.studio, 'Run simulation').click();
    await expect(this.studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
  }

  /** The Results view of the run just made, with the workload outcome cards at the top of the frame. */
  async results(name, milestone) {
    await this.view('Results');
    await expect(this.studio.getByRole('listitem').filter({ hasText: milestone })).toHaveCount(1);
    await this.screenshot(name, this.studio.getByRole('heading', { name: 'Workload outcomes', exact: true }));
  }

  async openTrace() {
    const toggle = this.studio.getByText('View first replication trace', { exact: true });
    await toggle.click();
    await this.studio.getByRole('combobox', { name: 'Original request', exact: true }).selectOption('stage-cues:2');
    await this.studio.getByRole('checkbox', { name: 'Offers and milestones only', exact: true }).check();
    return this.studio.getByRole('table', { name: 'First replication trace', exact: true });
  }

  async traceExcerpt(name, events) {
    await this.page.setViewportSize(tableViewport);
    const table = await this.openTrace();
    await expect(table.getByRole('row')).toHaveCount(events.length + 1);
    await expect(table.getByRole('columnheader', { name: 'Milestone', exact: true })).toBeVisible();
    for (const [time, kind, subject] of events) {
      const row = table.getByRole('row').filter({ has: this.page.getByRole('cell', { name: subject, exact: true }) });
      await expect(row.getByRole('cell', { name: kind, exact: true })).toBeVisible();
      await expect(row.getByRole('rowheader')).toHaveText(String(time));
    }
    const panel = this.studio.locator('details').filter({ has: this.page.getByRole('table', { name: 'First replication trace', exact: true }) });
    const trace = await panel.screenshot({ caret: 'hide', animations: 'disabled' });
    await this.compose(name, [[dataUrl(trace)]]);
    await this.page.setViewportSize(viewport);
  }

  /** Crops of a table's caption, its header row and `rows`, each as wide as the table's rows. */
  async rows(table, rows) {
    const excerpt = [];
    let width;
    for (const row of [table.getByRole('row').first(), ...rows]) {
      await expect(row).toHaveCount(1);
      await row.scrollIntoViewIfNeeded();
      const cells = row.locator(':scope > :is(th, td)');
      const [left, right] = await Promise.all([cells.first().boundingBox(), cells.last().boundingBox()]);
      width = right.x + right.width - left.x;
      const height = Math.max(left.height, right.height);
      const image = await this.page.screenshot({ clip: { x: left.x, y: left.y, width, height }, caret: 'hide', animations: 'disabled' });
      excerpt.push(dataUrl(image));
    }
    const caption = table.locator('caption');
    await caption.scrollIntoViewIfNeeded();
    const box = await caption.boundingBox();
    const title = await this.page.screenshot({ clip: { x: box.x, y: box.y, height: box.height, width } });
    return [dataUrl(title), ...excerpt];
  }

  /** An excerpt of one measurement table of the Results view: its caption, header, and the row that `rowName` heads. */
  async measurement(name, tableName, rowName) {
    await this.page.setViewportSize(tableViewport);
    await this.view('Results');
    await showAllMeasurements(this.studio);
    const table = this.studio.getByRole('table', { name: tableName, exact: true });
    const row = table.getByRole('row').filter({ has: this.page.getByRole('rowheader', { name: rowName, exact: true }) });
    await this.compose(name, [await this.rows(table, [row])]);
    await this.page.setViewportSize(viewport);
  }

  /** Both examples as versions of one project, named after their styles, compared in Compare versions. */
  async compareVersions() {
    await openMenu(this.studio);
    await field(this.studio, 'Example design').selectOption(call.id);
    await button(this.studio, 'Add example as version').click();
    await expect(this.studio.getByText(/^Version: /)).toBeVisible();
    await renameOpenVersion(this.studio, call.version);
    await openVersion(this.studio, 'main');
    await renameOpenVersion(this.studio, events.version);
    await this.page.setViewportSize(tableViewport);
    await openMenu(this.studio, 'Compare versions');
    const comparison = this.studio.getByRole('region', { name: 'Compare versions', exact: true });
    await field(comparison, 'Reference version').selectOption(call.version);
    await button(comparison, 'Run and compare').click();
    await expect(comparison.getByRole('status').filter({ hasText: 'Compared 2 versions.' })).toBeVisible();
    const table = comparison.getByRole('table', { name: 'Quality attributes by version', exact: true });
    await expect(table.getByRole('columnheader')).toHaveText(['Measure', `${call.version} (reference)`, events.version]);
    return table;
  }

  /** Crops of the comparison table: its caption and header, then per workload its group row and the named measures. */
  async comparisonRows(table, groups) {
    const rows = Object.entries(groups).flatMap(([workload, measures]) => {
      const group = table.getByRole('rowgroup', { name: `Performance · ${workload}`, exact: true });
      return [group.getByRole('row').first(), ...measures.map(measure => group.getByRole('row')
        .filter({ has: this.page.getByRole('rowheader', { name: measure, exact: true }) }))];
    });
    return this.rows(table, rows);
  }

  async compose(name, groups) {
    const edit = await this.page.context().newPage();
    try {
      await edit.setViewportSize({ width: 960, height: 540 });
      // Only the real Studio image crops are visible in this edited excerpt.
      await edit.setContent(`<body style="margin:0;min-height:540px;padding:30px 22px;background:#fff;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:22px">
        ${groups.map(images => `<div>${images.map(src => `<img alt="" style="display:block;width:100%;height:auto" src="${src}">`).join('')}</div>`).join('')}
        </body>`);
      await edit.evaluate(async () => {
        const images = [...document.images];
        await Promise.all(images.map(image => image.decode()));
        const ratio = images.reduce((sum, image) => sum + image.naturalHeight / image.naturalWidth, 0);
        const gap = (document.body.childElementCount - 1) * 22;
        const width = Math.floor(Math.min(916, (480 - gap) / ratio));
        for (const group of document.body.children) group.style.width = `${width}px`;
      });
      if (await edit.locator('body').evaluate(body => body.scrollHeight > 540)) throw Error(`Excerpt ${name} exceeds the frame.`);
      await edit.screenshot({ path: path.join(this.directory, `${name}.png`) });
      console.log(`Captured ${name} (edited excerpt of ${groups.flat().length} real UI crops)`);
    } finally { await edit.close(); }
  }
}

async function record(recording, base) {
  const { studio, canvas } = recording;
  await recording.open(base);

  // The Menu, where a student finds both examples.
  await openMenu(studio);
  await field(studio, 'Example design').selectOption(call.id);
  await recording.screenshot('examples-menu', field(studio, 'Example design'));
  await recording.loadExample(call);

  await recording.view('Workloads');
  let properties = await recording.select('stage-cues');
  await expect(field(properties, 'Completion deadline (ms)')).toHaveValue('700');
  await recording.screenshot('workload', field(properties, 'Completion deadline (ms)'));
  await properties.getByText('Output milestones', { exact: true }).click();
  await expect(field(properties, 'Milestone deadline (ms)').first()).toHaveValue('80');
  await recording.screenshot('milestones', field(properties, 'Request classes').first());

  await recording.view('Deployment');
  await recording.fit();
  await recording.screenshot('deployment');
  for (const [component, service] of [['display', /20 ms/], ['archive', /120 ms/]]) {
    await recording.view('Deployment');
    properties = await recording.select(component);
    await button(properties, 'Open behavior').click();
    await expect(canvas.getByText(service)).toBeVisible();
    await recording.fit();
    await recording.screenshot(`${component}-behavior`);
  }

  await recording.view('Architecture');
  await recording.fit();
  await recording.screenshot('call-architecture');
  properties = await recording.select('display-call');
  await recording.screenshot('call-connector', properties.getByRole('button', { name: /return to desk\.displayReply/ }));
  await recording.run();
  await recording.results('call-results', 'display · 1 of 3 on time (80 ms deadline)');
  await recording.traceExcerpt('call-trace', [[60, 'Arrival', 'desk.offer'], [280.0106, 'Output', 'display.displayed'],
    [400.0136, 'Output', 'archive.recorded'], [400.0151, 'Output', 'desk.confirmed']]);
  await recording.measurement('call-display-latency', 'Output milestone latency', 'stage-cues · display');

  await recording.loadExample(events, { replace: true });
  await recording.view('Architecture');
  await recording.fit();
  await recording.screenshot('event-architecture');
  properties = await recording.select('show-cue-bus');
  await recording.screenshot('event-connector', properties.getByRole('button', { name: /subscriber to archive\.cue/ }));
  await recording.run();
  await recording.results('event-results', 'display · 3 of 3 on time (80 ms deadline)');
  await recording.traceExcerpt('event-trace', [[60, 'Arrival', 'desk.offer'], [60, 'Output', 'desk.accepted'],
    [80.0015, 'Output', 'display.displayed'], [360.0015, 'Output', 'archive.recorded']]);
  await recording.measurement('event-display-latency', 'Output milestone latency', 'stage-cues · display');
  await recording.measurement('compare-operator', 'Observed output milestones', 'operator-notes · display');

  const table = await recording.compareVersions();
  const compose = async (name, groups) => recording.compose(name, [await recording.comparisonRows(table, groups)]);
  await compose('compare-archive', { 'stage-cues': ['On time at archive'], 'operator-notes': ['On time at archive'] });
  await compose('compare-signals', { 'stage-cues': ['On time at confirmed', 'On time at accepted'] });
  await compose('compare-summary', {
    'stage-cues': ['On time at display', 'On time at archive'], 'operator-notes': ['On time at archive'],
  });
}

async function main() {
  const [base, directory] = process.argv.slice(2);
  if (!base || !directory) throw Error('Usage: node scripts/tools/capture-architecture-studio-lesson.js <local Studio origin> <capture directory>');
  fs.mkdirSync(directory, { recursive: true });
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const context = await browser.newContext({ viewport, colorScheme: 'light', reducedMotion: 'reduce', deviceScaleFactor: 1.5 });
    const page = await context.newPage();
    await record(new Recording(page, directory), base);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
