const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../chromium-launch-options');

const viewport = { width: 1440, height: 1050 };
const call = { id: 'show-cue-call', title: 'Concert cues · call–return' };
const events = { id: 'show-cue-events', title: 'Concert cues · publish–subscribe' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const field = (area, name) => area.getByLabel(name, { exact: true });

class Recording {
  constructor(page, directory) {
    this.page = page;
    this.directory = directory;
    this.studio = page.getByRole('region', { name: 'Architecture Studio workspace', exact: true });
    this.canvas = this.studio.getByRole('region', { name: 'Diagram canvas', exact: true });
    this.properties = this.studio.getByRole('region', { name: 'Properties', exact: true });
  }

  async screenshot(name, target, width = 1280) {
    await target.scrollIntoViewIfNeeded();
    await this.page.mouse.move(0, 0);
    await this.page.evaluate(() => document.fonts.ready);
    const box = await target.boundingBox();
    if (!box) throw Error(`${name} is outside the browser view.`);
    const height = width * 9 / 16;
    const position = (start, size, frame, screen) => Math.max(0, Math.min(screen - frame,
      Math.round(start + Math.min(size, screen) / 2 - frame / 2)));
    const clip = {
      x: position(box.x, box.width, width, viewport.width),
      y: position(box.y, box.height, height, viewport.height), width, height,
    };
    await this.page.screenshot({ path: path.join(this.directory, `${name}.png`), clip, caret: 'hide', animations: 'disabled' });
    console.log(`Captured ${name} (${clip.x}, ${clip.y}, ${width}×${height})`);
  }

  async open(base) {
    await this.page.goto(new URL('/SEBook/tools/architecture-studio', base).href);
    await expect(button(this.canvas, 'receiver')).toBeVisible();
  }

  async loadExample({ id, title }, { replace = false } = {}) {
    await this.studio.getByText('Project', { exact: true }).click();
    await field(this.studio, 'Example design').selectOption(id);
    await button(this.studio, 'Load example').click();
    if (replace) await button(this.page, 'Replace design').click();
    await expect(this.studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await this.view('Architecture');
  }

  async view(name) {
    await button(this.studio, name).click();
  }

  async select(id) {
    await button(this.canvas, id).click();
    await expect(this.properties).toBeVisible();
  }

  async run() {
    await button(this.studio, 'Run simulation').click();
    await expect(this.studio.getByText('Simulation complete.', { exact: true })).toBeVisible();
  }

  async openTrace() {
    const toggle = this.studio.getByText('View first replication trace', { exact: true });
    await toggle.click();
    await this.studio.getByRole('combobox', { name: 'Original request', exact: true }).selectOption('stage-cues:2');
    await this.studio.getByRole('checkbox', { name: 'Offers and milestones only', exact: true }).check();
    return this.studio.getByRole('table', { name: 'First replication trace', exact: true });
  }

  async rows(table, selectedRows) {
    const excerpt = [];
    const header = table.getByRole('row').first();
    let width;
    for (const row of [header, ...selectedRows]) {
      await row.scrollIntoViewIfNeeded();
      const cells = row.locator(':scope > :is(th, td)');
      const [left, right] = await Promise.all([cells.first().boundingBox(), cells.last().boundingBox()]);
      width = right.x + right.width - left.x;
      const clip = { x: left.x, y: left.y, width, height: left.height };
      const image = await this.page.screenshot({ clip, caret: 'hide', animations: 'disabled' });
      excerpt.push(`data:image/png;base64,${image.toString('base64')}`);
    }
    const caption = table.locator('caption');
    await caption.scrollIntoViewIfNeeded();
    const box = await caption.boundingBox();
    const title = await this.page.screenshot({ clip: { x: box.x, y: box.y, height: box.height, width } });
    return [`data:image/png;base64,${title.toString('base64')}`, ...excerpt];
  }

  async traceExcerpt(name, events) {
    await this.page.setViewportSize({ width: 1056, height: viewport.height });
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
    await this.compose(name, [[`data:image/png;base64,${trace.toString('base64')}`]]);
    await this.page.setViewportSize(viewport);
  }

  comparisonRows(name, measures) {
    const table = this.studio.getByRole('table', { name, exact: true });
    const rows = measures.map(measure => table.getByRole('row').filter({ has: this.page.getByRole('rowheader', { name: measure, exact: true }) }));
    return this.rows(table, rows);
  }

  async comparison() {
    await this.page.setViewportSize({ width: 1056, height: viewport.height });
    await this.studio.getByText('Analysis', { exact: true }).click();
    await this.view('Compare designs');
    await field(this.studio, 'Baseline design').selectOption(call.id);
    await field(this.studio, 'Candidate design').selectOption(events.id);
    await button(this.studio, 'Simulate both designs').click();
    await expect(this.studio.getByText('Both simulations are complete.', { exact: true })).toBeVisible();

    const display = await this.comparisonRows('stage-cues · display', ['Applicable', 'Deadline (ms)', 'On time', 'Mean observed latency (ms)']);
    const operator = await this.comparisonRows('operator-notes · display', ['Offered', 'Applicable', 'Request classes']);
    const stageArchive = await this.comparisonRows('stage-cues · archive', ['Deadline (ms)', 'On time']);
    const operatorArchive = await this.comparisonRows('operator-notes · archive', ['Deadline (ms)', 'On time']);
    const confirmed = await this.comparisonRows('stage-cues · confirmed', ['Output', 'On time']);
    const accepted = await this.comparisonRows('stage-cues · accepted', ['Output', 'On time']);
    const displayCount = await this.comparisonRows('stage-cues · display', ['On time']);
    await this.compose('compare-display', [display]);
    await this.compose('compare-operator', [operator]);
    await this.compose('compare-archive', [stageArchive, operatorArchive]);
    await this.compose('compare-signals', [confirmed, accepted]);
    await this.compose('compare-summary', [displayCount, stageArchive, operatorArchive]);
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
  const { studio, canvas, properties } = recording;
  await recording.open(base);
  await recording.loadExample(call);
  await recording.view('Workloads');
  await recording.select('stage-cues');
  await button(studio, 'Fit diagram').click();
  await expect(field(properties, 'Completion deadline (ms)')).toHaveValue('700');
  await recording.screenshot('workload', properties, 1440);
  await properties.getByText('Output milestones', { exact: true }).click();
  await expect(field(properties, 'Milestone deadline (ms)').first()).toHaveValue('80');
  await recording.screenshot('milestones', field(properties, 'Milestone deadline (ms)').first(), 1360);

  await recording.view('Deployment');
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('deployment', canvas, 1440);
  await recording.select('display');
  await button(properties, 'Open behavior').click();
  await expect(canvas.getByText(/20 ms/)).toBeVisible();
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('display-behavior', canvas.getByText(/20 ms/), 1280);
  await studio.getByRole('button', { name: /^Back to / }).click();
  await recording.select('archive');
  await button(properties, 'Open behavior').click();
  await expect(canvas.getByText(/120 ms/)).toBeVisible();
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('archive-behavior', canvas.getByText(/120 ms/), 1280);

  await recording.view('Architecture');
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('call-architecture', canvas, 1328);
  await recording.select('display-call');
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('call-connector', properties.getByRole('button', { name: /return to desk\.displayReply/ }), 1440);
  await recording.run();
  await recording.traceExcerpt('call-trace', [[60, 'Arrival', 'desk.offer'], [280.0106, 'Output', 'display.displayed'],
    [660.0227, 'Output', 'archive.recorded'], [780.0272, 'Output', 'desk.confirmed']]);

  await recording.loadExample(events, { replace: true });
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('event-architecture', canvas, 1328);
  await recording.select('show-cue-bus');
  await button(studio, 'Fit diagram').click();
  await recording.screenshot('event-connector', properties.getByRole('button', { name: /subscriber to archive\.cue/ }), 1440);
  await recording.run();
  await recording.traceExcerpt('event-trace', [[60, 'Arrival', 'desk.offer'], [60, 'Output', 'desk.accepted'],
    [80.0015, 'Output', 'display.displayed'], [360.0015, 'Output', 'archive.recorded']]);
  await recording.comparison();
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
