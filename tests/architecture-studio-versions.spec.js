const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { chooseView, menuToggle, newVersion, openMenu, openStudio, openVersion, renameOpenVersion, showText, showVersions, versionSummary } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');
const { contrastOnPaper } = require('./print-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const draftKey = 'architecture-studio-draft';
const checkpointScope = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

async function relayDesign(title) {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const design = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  design.title = title;
  return design;
}

/** Two versions of the relay: `main`, and `faster`, made from main with a note, open. */
async function twoVersions() {
  const main = await relayDesign('Relay main');
  const faster = await relayDesign('Relay faster');
  return {
    project: 1,
    open: 'faster',
    versions: [
      { name: 'main', design: main },
      { name: 'faster', from: 'main', note: 'no delay on the first wire', design: faster },
    ],
  };
}

async function openFile(studio, value, title) {
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(value));
  if (title) await expect(studio.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

/** The text and file name of the download that `label` under Project starts. */
async function download(studio, label) {
  await openMenu(studio);
  const pending = studio.page().waitForEvent('download');
  await button(studio, label).click();
  const file = await pending;
  const pieces = [];
  for await (const piece of await file.createReadStream()) pieces.push(piece);
  return { text: Buffer.concat(pieces).toString(), name: file.suggestedFilename() };
}

const storedDraft = page => page.evaluate(key => localStorage.getItem(key), draftKey);

async function renameDesign(studio, name) {
  await openMenu(studio);
  await studio.getByLabel('Design name', { exact: true }).fill(name);
  await button(studio, 'Save design name').click();
  await expect(studio.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('a plain design downloads and saves as a standalone System', async ({ page }) => {
  const studio = await openStudio(page);
  const design = await relayDesign('Plain relay');
  const singleVersion = { project: 1, open: 'main', versions: [{ name: 'main', design }] };

  // A fresh page opens the first file at once; after an edit, the second asks before replacing.
  for (const [index, file] of [design, singleVersion].entries()) {
    await openFile(studio, file);
    if (index > 0) await button(page, 'Replace design').click();
    await expect(studio.getByRole('heading', { name: 'Plain relay', exact: true })).toBeVisible();
    const saved = await download(studio, 'Download DSL');
    expect(saved.name).toBe('plain-relay.arch');
    expect(saved.text).toMatch(/^System\s/);
    expect(await studioFiles.readDesign(saved.text)).toEqual(design);
    expect(await storedDraft(page)).toBe(saved.text);
    await expect(button(studio, 'Download this version')).toBeHidden();
    await renameDesign(studio, 'Edited relay');
  }
});

test('a project file opens on its open version and round-trips', async ({ page }) => {
  const studio = await openStudio(page);
  const project = await twoVersions();
  await openFile(studio, project, 'Relay faster');

  const whole = await download(studio, 'Download DSL');
  expect(whole.name).toBe('relay-faster.arch');
  expect(whole.text).toMatch(/^Project\s/);
  expect(await studioFiles.readProject(whole.text)).toEqual(project);
  const open = await download(studio, 'Download this version');
  expect(open.name).toBe('relay-faster-faster.arch');
  expect(open.text).toMatch(/^System\s/);
  expect(await studioFiles.readDesign(open.text)).toEqual(project.versions[1].design);
  await a11yCheckpoint(page, 'Project menu of a design with two versions', checkpointScope);

  await page.reload();
  await expect(studio.getByRole('heading', { name: 'Relay faster', exact: true })).toBeVisible();
  expect(await studioFiles.readProject(await storedDraft(page))).toEqual(project);
  expect((await download(studio, 'Download DSL')).text).toBe(whole.text);
});

test('a broken project names the version and opens nothing', async ({ page }) => {
  const studio = await openStudio(page);
  const project = await twoVersions();
  const broken = structuredClone(project.versions[0].design);
  broken.instances[0].type = 'MissingComponentType';
  project.versions.push({ name: 'b', from: 'main', design: broken });
  await openFile(studio, project);
  await expect(studio.getByRole('alert')).toContainText('Version “b”: ');
  await expect(studio.getByRole('heading', { name: 'Interplanetary Relay', exact: true })).toBeVisible();
  await expect(button(studio, 'Download this version')).toBeHidden();
});

test('replacing several versions asks with their number', async ({ page }) => {
  const studio = await openStudio(page);
  await openFile(studio, await twoVersions(), 'Relay faster');

  await openMenu(studio);
  await button(studio, 'New design').click();
  const dialog = page.getByRole('dialog', { name: 'Replace all 2 versions?' });
  await expect(dialog).toContainText('Replacing the design removes all 2 versions of this project. Download DSL first if you want a copy.');
  await a11yCheckpoint(page, 'Confirmation before replacing two versions', { feature: 'architecture-studio' });
  await button(dialog, 'Cancel').click();
  await expect(studio.getByRole('heading', { name: 'Relay faster', exact: true })).toBeVisible();

  await openMenu(studio);
  await button(studio, 'New design').click();
  await button(dialog, 'Replace design').click();
  await expect(studio.getByRole('heading', { name: 'Untitled architecture', exact: true })).toBeVisible();
  await expect(button(studio, 'Download this version')).toBeHidden();
  expect((await studioFiles.readProject(await storedDraft(page))).versions).toHaveLength(1);
});

test('a full browser store keeps the versions', async ({ page }) => {
  const studio = await openStudio(page);
  const project = await twoVersions();
  await openFile(studio, project, 'Relay faster');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); };
  });

  await renameDesign(studio, 'Relay faster, edited');
  await expect(studio.getByRole('status').filter({ hasText: 'This draft could not be saved in your browser. Download DSL to keep a copy.' })).toBeVisible();
  const saved = await studioFiles.readProject((await download(studio, 'Download DSL')).text);
  expect(saved.versions.map(version => [version.name, version.design.title])).toEqual([
    ['main', 'Relay main'], ['faster', 'Relay faster, edited'],
  ]);
  expect(saved.open).toBe('faster');
});

// The Version panel: one design kept as several versions, each continued separately.

const canvasOf = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const propertiesOf = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const savedStatus = (studio, text) => studio.getByRole('status').filter({ hasText: text });

/** The Transfer delay field of the relay's alert wire, shown in Properties. */
async function transferDelay(studio) {
  await chooseView(studio, 'Architecture');
  await button(canvasOf(studio), /forwarder\.alert to alerts\.notify/).press('Enter');
  return propertiesOf(studio).getByLabel('Transfer delay (ms)', { exact: true });
}

async function showResults(studio) {
  await chooseView(studio, 'Results');
  return studio.getByRole('region', { name: 'Results', exact: true });
}

const noResults = 'Run a simulation to see results here.';

test('a new version starts as a copy and is continued separately', async ({ page }) => {
  const studio = await openStudio(page);
  const original = await (await transferDelay(studio)).inputValue();
  expect(original).not.toBe('0');

  await newVersion(studio, 'faster', { note: 'no delay on the first wire' });
  await expect(savedStatus(studio, 'Created version faster from main.')).toBeVisible();
  const versions = await showVersions(studio);
  await expect(versions.getByRole('radio', { name: 'faster', exact: true })).toBeChecked();
  await expect(versions.getByRole('radio', { name: 'faster', exact: true }))
    .toHaveAccessibleDescription('from main no delay on the first wire');
  await expect(versions.getByRole('radio', { name: 'main', exact: true })).toHaveAccessibleDescription('');
  await a11yCheckpoint(page, 'Version panel with two versions', checkpointScope);

  await (await transferDelay(studio)).fill('0');
  await expect(button(studio, 'Undo')).toBeEnabled();
  await page.reload();
  await expect(versionSummary(studio, 'faster')).toBeVisible();
  await expect(await transferDelay(studio)).toHaveValue('0');

  await openVersion(studio, 'main');
  await expect(savedStatus(studio, 'Opened version main.')).toBeVisible();
  await expect(await transferDelay(studio)).toHaveValue(original);
});

test('each version keeps its own history', async ({ page }) => {
  const studio = await openStudio(page);
  const delay = await transferDelay(studio);
  const original = await delay.inputValue();
  await delay.fill('0');
  await expect(button(studio, 'Undo')).toBeEnabled();

  await newVersion(studio, 'faster');
  await expect(button(studio, 'Undo')).toBeDisabled();
  await expect(button(studio, 'Redo')).toBeDisabled();

  await openVersion(studio, 'main');
  await button(studio, 'Undo').click();
  await expect(await transferDelay(studio)).toHaveValue(original);
  await openVersion(studio, 'faster');
  await expect(await transferDelay(studio)).toHaveValue('0');
});

test('a version shows its own results again', async ({ page }) => {
  const studio = await openStudio(page);
  await button(studio, 'Run simulation').click();
  await expect(savedStatus(studio, 'Simulation complete.')).toBeVisible();
  const results = await showResults(studio);
  await expect(results.getByRole('heading', { name: 'Workload outcomes', exact: true })).toBeVisible();

  await newVersion(studio, 'faster');
  await expect(results).toContainText(noResults);
  await a11yCheckpoint(page, 'Results of a version that has not run', checkpointScope);

  await openVersion(studio, 'main');
  await expect(results.getByRole('heading', { name: 'Workload outcomes', exact: true })).toBeVisible();
  await expect(results).not.toContainText(noResults);
  await expect(savedStatus(studio, 'Running simulation…')).toHaveCount(0);
});

test('rename and note follow through', async ({ page }) => {
  const studio = await openStudio(page);
  await newVersion(studio, 'faster');
  await openVersion(studio, 'main');

  await showVersions(studio);
  await button(studio, 'Rename').click();
  const name = studio.getByLabel('Version name', { exact: true });
  await expect(name).toHaveValue('main');
  for (const [refused, sentence] of [
    ['faster', 'A version named “faster” already exists.'],
    ['a/b', 'Use only letters, digits, spaces, hyphens, underscores and periods in a version name.'],
  ]) {
    await name.fill(refused);
    await button(studio, 'Rename version').click();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toHaveAccessibleDescription(sentence);
  }
  await a11yCheckpoint(page, 'Version name refused', checkpointScope);
  await name.fill('base');
  await button(studio, 'Rename version').click();
  await expect(savedStatus(studio, 'Renamed version main to base.')).toBeVisible();
  await expect(versionSummary(studio, 'base')).toBeVisible();

  const versions = await showVersions(studio);
  await expect(versions.getByRole('radio', { name: 'faster', exact: true })).toHaveAccessibleDescription('from base');
  await openVersion(studio, 'faster');
  await showVersions(studio);
  await button(studio, 'Edit note').click();
  await studio.getByLabel('Note (optional)', { exact: true }).fill('one replica more');
  await button(studio, 'Save note').click();
  await expect(savedStatus(studio, 'Saved the note of faster.')).toBeVisible();
  await expect(versions.getByRole('radio', { name: 'faster', exact: true })).toHaveAccessibleDescription('from base one replica more');

  await page.reload();
  const restored = await showVersions(studio);
  await expect(restored.getByRole('radio')).toHaveCount(2);
  await expect(restored.getByRole('radio', { name: 'base', exact: true })).toBeVisible();
});

test('delete asks and keeps the others', async ({ page }) => {
  const studio = await openStudio(page);
  await newVersion(studio, 'faster');

  await showVersions(studio);
  await button(studio, 'Delete').click();
  const dialog = page.getByRole('dialog', { name: 'Delete version faster?' });
  await expect(dialog).toContainText('This removes faster and its design from the project and cannot be undone. To keep a copy, cancel and choose Download this version in the Menu first.');
  await a11yCheckpoint(page, 'Confirmation before deleting a version', { feature: 'architecture-studio' });
  await button(dialog, 'Cancel').click();
  await expect(versionSummary(studio, 'faster')).toBeVisible();

  await showVersions(studio);
  await button(studio, 'Delete').click();
  await button(dialog, 'Delete version').click();
  await expect(savedStatus(studio, 'Deleted version faster. Opened main.')).toBeVisible();
  expect(await storedDraft(page)).not.toContain('"project"');
});

test('the Version control appears with the second version and leaves with the last but one', async ({ page }) => {
  const studio = await openStudio(page);
  const control = studio.getByText(/^Version: /);
  await expect(control).toBeHidden();
  await a11yCheckpoint(page, 'Workspace header of a design with one version', checkpointScope);

  await newVersion(studio, 'faster');
  await expect(control).toBeVisible();
  await expect(savedStatus(studio, 'Created version faster from main.')).toBeVisible();
  await openMenu(studio);
  await expect(button(studio, 'New version from this one')).toBeHidden();

  await showVersions(studio);
  await button(studio, 'Delete').click();
  await button(page.getByRole('dialog', { name: 'Delete version faster?' }), 'Delete version').click();
  await expect(savedStatus(studio, 'Deleted version faster. Opened main.')).toBeVisible();
  await expect(control).toBeHidden();
  await expect(menuToggle(studio)).toBeFocused();
  await a11yCheckpoint(page, 'Workspace header after the last but one version is deleted', checkpointScope);
});

test('the Menu closes once its Project section has made the first version', async ({ page }) => {
  const studio = await openStudio(page);
  await newVersion(studio, 'faster');

  // The Menu made the version; it must not stay open over the workspace while focus is on the new Version control.
  await expect(menuToggle(studio)).toHaveAttribute('aria-expanded', 'false');
  await expect(studio.getByLabel('Design name', { exact: true })).toBeHidden();
  // The text sits in a span of the control, so focus is asserted on the control itself.
  await expect(studio.locator('summary').filter({ hasText: /^Version: faster$/ })).toBeFocused();
  // The Properties panel, which the open menu covered, can be used at once.
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'decoder1').click();
  await studio.getByRole('region', { name: 'Properties', exact: true }).getByLabel('Waiting capacity', { exact: true }).click();
});

test('with versions the tabs and menus keep their rows at 1280 px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  // At 1280 px the views are folded into the View button, which keeps its row like the Menu.
  const tab = button(studio, 'View: Architecture');
  const menu = menuToggle(studio);
  const rows = async () => [(await tab.boundingBox()).y, (await menu.boundingBox()).y];
  const before = await rows();
  await newVersion(studio, 'faster');
  await expect.poll(rows, { message: 'the view tabs and the Menu stay on their rows' }).toEqual(before);
});

test('an example becomes a version', async ({ page }) => {
  const studio = await openStudio(page);
  await newVersion(studio, 'faster');
  await showVersions(studio);
  await studio.getByLabel('Example to add', { exact: true }).selectOption('pipeline');
  // The Menu's Project section has its own Add example as version; this one is the Version panel's.
  await button(studio.locator('[data-studio-version]'), 'Add example as version').click();
  await expect(savedStatus(studio, 'Added the example Inspection pipeline as version pipeline.')).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Inspection pipeline', exact: true })).toBeVisible();
  const versions = await showVersions(studio);
  await expect(versions.getByRole('radio', { name: 'pipeline', exact: true })).toHaveAccessibleDescription('');

  await openVersion(studio, 'main');
  await expect(studio.getByRole('heading', { name: 'Interplanetary Relay', exact: true })).toBeVisible();
});

test('work in flight at a switch stays in its own version', async ({ page }) => {
  const studio = await openStudio(page);
  const original = await (await transferDelay(studio)).inputValue();
  await newVersion(studio, 'faster');
  await openVersion(studio, 'main');

  // A Properties value still being typed lands in the version it was typed in.
  await (await transferDelay(studio)).fill('0');
  await openVersion(studio, 'faster');
  await expect(await transferDelay(studio)).toHaveValue(original);
  await openVersion(studio, 'main');
  await expect(await transferDelay(studio)).toHaveValue('0');

  // Unapplied text is not discarded without asking.
  await showText(studio);
  const source = studio.getByLabel('DSL source', { exact: true });
  const typed = `${await source.inputValue()}\n// unapplied`;
  await source.fill(typed);
  const versions = await showVersions(studio);
  await versions.getByRole('radio', { name: 'faster', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Open version faster?' });
  await expect(dialog).toContainText('Opening another version discards unapplied text. Apply or copy that text first if you want to keep it.');
  await button(dialog, 'Cancel').click();
  await expect(versionSummary(studio, 'main')).toBeVisible();
  await expect(versions.getByRole('radio', { name: 'main', exact: true })).toBeChecked();
  await expect(source).toHaveValue(typed);
  await versions.getByRole('radio', { name: 'faster', exact: true }).click();
  await button(dialog, 'Open version').click();
  await expect(versionSummary(studio, 'faster')).toBeVisible();

  // A run started in one version never shows in another.
  await openVersion(studio, 'main');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**/architecture-studio/worker.mjs*', async route => { await held; await route.continue(); });
  await button(studio, 'Run simulation').click();
  await expect(button(studio, 'Cancel simulation')).toBeVisible();
  await openVersion(studio, 'faster');
  await expect(button(studio, 'Cancel simulation')).toBeHidden();
  release();
  const results = await showResults(studio);
  await expect(results).toContainText(noResults);
  await openVersion(studio, 'main');
  await expect(results).toContainText(noResults);
  await expect(savedStatus(studio, 'Simulation complete.')).toHaveCount(0);
  await a11yCheckpoint(page, 'Version opened while a run was stopped', checkpointScope);
});

test('the panel works by keyboard and at 320 px', async ({ page }) => {
  const studio = await openStudio(page);
  await newVersion(studio, 'faster');
  await newVersion(studio, 'watched', { note: 'a watchdog pings the decoder' });
  const versions = await showVersions(studio);
  const watched = versions.getByRole('radio', { name: 'watched', exact: true });
  await watched.focus();
  await page.keyboard.press('ArrowUp');
  await expect(versionSummary(studio, 'faster')).toBeVisible();
  await expect(versions.getByRole('radio', { name: 'faster', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(versionSummary(studio, 'main')).toBeVisible();
  await expect(versions.getByRole('radio', { name: 'main', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(studio, 'New version from this one')).toBeFocused();

  await page.setViewportSize({ width: 320, height: 720 });
  // On a phone the Version control heads the Menu, still open.
  await openMenu(studio);
  for (const dark of [false, true]) {
    await page.evaluate(on => document.documentElement.classList.toggle('dark-mode', on), dark);
    await expect(versions).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: 'the open Version panel fits 320 px' }).toBeLessThanOrEqual(0);
    await a11yCheckpoint(page, `Version panel at 320 px, ${dark ? 'dark' : 'light'}`, checkpointScope);
  }
});

// Compare versions: every chosen version runs with the reference's run settings, side by side by quality attribute.

/** A front step hands each job to a slower worker over the connection `delivery`; one run, no randomness. */
function queueWorker({ replications = 1 } = {}) {
  const type = (id, durationMs) => ({ id, inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs, emit: ['done'] }] }] });
  return {
    version: 1, title: 'Queue worker',
    types: [type('Step', 4), type('Entry', 1)],
    instances: [{ id: 'front', type: 'Entry', host: 'Shared', queue: 8 }, { id: 'worker', type: 'Step', host: 'Shared', queue: 8 }],
    hosts: [{ id: 'Shared', slots: 4, mttfMs: null, mttrMs: null, idleW: 1, activeW: 5, downW: 0 }],
    connections: [{ id: 'delivery', from: 'front.done', to: 'worker.take', mode: 'queue', delayMs: 1 }],
    workloads: [{ id: 'jobs', target: 'front.take', completion: 'worker.done', schedule: 'periodic', startMs: 0,
      intervalMs: 3, untilMs: 150, deadlineMs: 12 }],
    experiment: { horizonMs: 300, replications, seed: 7 },
  };
}

/** The worker replicated twice by tactic, as `tactic-1`. */
function replicatedWorker(options) {
  return { ...queueWorker(options), tacticApplications: [{ id: 'tactic-1', request: { id: 'replicate-and-distribute', instanceId: 'worker',
    ingressConnectionId: 'delivery', replicas: [{ id: 'worker-2', host: 'Shared' }, { id: 'worker-3', host: 'Shared' }], requireDistinctHosts: false } }] };
}

/** main, `replicated` made from it, and `watched`: replicated with a spare host. main is open, so it is the reference. */
function threeVersions() {
  const watched = replicatedWorker();
  watched.hosts.push({ id: 'spare', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  return {
    project: 1, open: 'main', versions: [
      { name: 'main', design: queueWorker() },
      { name: 'replicated', from: 'main', note: 'three workers', design: replicatedWorker() },
      { name: 'watched', from: 'main', design: watched },
    ],
  };
}

async function openComparison(studio) {
  await openMenu(studio);
  await button(studio, 'Compare versions').click();
  return studio.getByRole('region', { name: 'Compare versions', exact: true });
}

const comparisonTable = comparison => comparison.getByRole('table', { name: 'Quality attributes by version', exact: true });
const comparisonStatus = (comparison, text) => comparison.getByRole('status').filter({ hasText: text });

async function runComparison(comparison, versions) {
  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, `Compared ${versions} versions.`)).toBeVisible();
}

test('with one version the comparison says how to make another, and Project adds an example as a version', async ({ page }) => {
  const studio = await openStudio(page);
  const comparison = await openComparison(studio);
  await expect(comparison).toContainText('Save another version to compare: in the Menu, choose New version from this one.');
  await expect(button(comparison, 'Run and compare')).toBeHidden();
  await a11yCheckpoint(page, 'Compare versions with one version', checkpointScope);

  await openMenu(studio);
  await studio.getByLabel('Example design', { exact: true }).selectOption('pipeline');
  await button(studio, 'Add example as version').click();
  await expect(savedStatus(studio, 'Added the example Inspection pipeline as version pipeline.')).toBeVisible();
  await expect(versionSummary(studio, 'pipeline')).toBeVisible();
  await expect(button(comparison, 'Run and compare')).toBeVisible();
  const chosen = comparison.getByRole('group', { name: 'Versions to compare', exact: true });
  await expect(chosen.getByRole('checkbox')).toHaveCount(2);
  await expect(comparison.getByLabel('Reference version', { exact: true })).toHaveValue('main');
});

test('three versions compare side by side with their differences', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const studio = await openStudio(page);
  await openFile(studio, threeVersions(), 'Queue worker');
  const comparison = await openComparison(studio);
  const chosen = comparison.getByRole('group', { name: 'Versions to compare', exact: true });
  for (const name of ['main', 'replicated', 'watched']) await expect(chosen.getByRole('checkbox', { name, exact: true })).toBeChecked();
  await expect(comparison.getByLabel('Reference version', { exact: true })).toHaveValue('main');

  await chosen.getByRole('checkbox', { name: 'main', exact: true }).uncheck();
  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Check the reference version to compare with it.')).toBeVisible();
  await chosen.getByRole('checkbox', { name: 'replicated', exact: true }).uncheck();
  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Choose at least two versions to compare.')).toBeVisible();
  await chosen.getByRole('checkbox', { name: 'main', exact: true }).check();
  await chosen.getByRole('checkbox', { name: 'replicated', exact: true }).check();

  await runComparison(comparison, 3);
  await expect(comparison.getByRole('heading', { name: 'Comparison of 3 versions', exact: true })).toBeVisible();
  const table = comparisonTable(comparison);
  expect(await table.getByRole('columnheader').allTextContents()).toEqual(['Measure', 'main (reference)', 'replicated', 'watched']);
  await expect(table.getByRole('rowgroup', { name: 'Performance · jobs', exact: true })
    .getByRole('row', { name: 'Mean latency 26 ms 6 ms 20 ms less better 6 ms 20 ms less better', exact: true })).toBeVisible();
  await expect(table.getByRole('rowgroup', { name: 'Resource use', exact: true })
    .getByRole('row', { name: 'Component occurrences 2 4 2 more worse 4 2 more worse', exact: true })).toBeVisible();
  await expect(table.getByRole('row', { name: 'Hosts 1 1 the same 2 1 more worse', exact: true })).toBeVisible();
  await expect(comparison.getByRole('list', { name: 'Summary by version', exact: true }).getByRole('listitem')).toHaveText([
    'replicated: better on 3 measures, worse on 5, the same on 4. Worse: completed per second for jobs, requests lost for jobs, component occurrences, mean energy, utilization of the busiest host.',
    'watched: better on 3 measures, worse on 7, the same on 2. Worse: completed per second for jobs, requests lost for jobs, hosts, processing lanes, component occurrences, mean energy, utilization of the busiest host.',
  ]);
  await expect(comparison.getByRole('heading', { name: 'What differs from main', exact: true })).toBeVisible();
  await expect(comparison.getByRole('list', { name: 'replicated', exact: true }).getByRole('listitem')).toHaveText(['Tactic tactic-1 added.']);
  await expect(comparison.getByRole('list', { name: 'watched', exact: true }).getByRole('listitem')).toHaveText(['Host spare added.', 'Tactic tactic-1 added.']);
  await a11yCheckpoint(page, 'Comparison of three versions, light', checkpointScope);

  await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
  await a11yCheckpoint(page, 'Comparison of three versions, dark', checkpointScope);
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(table).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    { message: 'the comparison scrolls inside its own region at 320 px' }).toBeLessThanOrEqual(0);
  await a11yCheckpoint(page, 'Comparison of three versions at 320 px, dark', checkpointScope);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('html')).not.toHaveClass(/\bdark-mode\b/);
  await expect(button(comparison, 'Run and compare')).toBeHidden();
  await expect(chosen).toBeHidden();
  await expect(table).toBeVisible();
  const worse = table.getByRole('row', { name: /^Hosts / }).getByText('worse', { exact: true });
  expect(await contrastOnPaper(worse), 'a judgement reads on paper').toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ media: 'screen' });

  await button(comparison, 'Open version watched').click();
  await expect(versionSummary(studio, 'watched')).toBeVisible();
  await expect(table, 'opening a version does not change what was compared').toBeVisible();
});

test('the reference version’s run settings apply to every version', async ({ page }) => {
  const studio = await openStudio(page);
  const project = threeVersions();
  project.versions = project.versions.slice(0, 2);
  project.versions[0].design.experiment.replications = 8;
  project.versions[1].design.experiment.replications = 2;
  await openFile(studio, project, 'Queue worker');
  const comparison = await openComparison(studio);

  await runComparison(comparison, 2);
  await expect(comparison).toContainText('Every version ran with the run settings of main: 300 ms simulated, 8 runs, seed 7, observation window 0 to 300 ms.');
  await expect(comparison).toContainText('replicated has other run settings of its own, which this comparison does not use.');

  await comparison.getByLabel('Reference version', { exact: true }).selectOption('replicated');
  await runComparison(comparison, 2);
  await expect(comparisonTable(comparison).getByRole('columnheader')).toHaveText(['Measure', 'replicated (reference)', 'main']);
  await expect(comparison).toContainText('Every version ran with the run settings of replicated: 300 ms simulated, 2 runs, seed 7, observation window 0 to 300 ms.');
  await expect(comparison).toContainText('main has other run settings of its own, which this comparison does not use.');
  const saved = await studioFiles.readProject(await storedDraft(page));
  expect(saved.versions.map(version => version.design.experiment.replications), 'the versions keep their own settings').toEqual([8, 2]);
});

test('a kept run is reused', async ({ page }) => {
  const studio = await openStudio(page);
  await openFile(studio, threeVersions(), 'Queue worker');
  let workers = 0;
  await page.route('**/architecture-studio/worker.mjs*', route => {
    workers += 1;
    return route.continue();
  });
  await button(studio, 'Run simulation').click();
  await expect(savedStatus(studio, 'Simulation complete.')).toBeVisible();
  expect(workers).toBe(1);

  const comparison = await openComparison(studio);
  await runComparison(comparison, 3);
  expect(workers, 'main’s own run is reused; replicated and watched run').toBe(3);
  await runComparison(comparison, 3);
  expect(workers, 'every comparison run is kept').toBe(3);
  await expect(comparisonTable(comparison)).toBeVisible();
});

test('a comparison stops cleanly and keeps nothing of a superseded design', async ({ page }) => {
  const studio = await openStudio(page);
  await openFile(studio, threeVersions(), 'Queue worker');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  // A held worker that was stopped meanwhile has its request cancelled, so continuing it may find nothing to continue.
  await page.route('**/architecture-studio/worker.mjs*', async route => { await held; await route.continue().catch(() => {}); });
  const stopped = 'The comparison stopped before every version ran. Choose Run and compare again.';

  let comparison = await openComparison(studio);
  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Running main (1 of 3)…')).toBeVisible();
  await button(studio, 'Cancel simulation').click();
  await expect(comparisonStatus(comparison, stopped)).toBeVisible();
  await expect(comparisonTable(comparison)).toHaveCount(0);
  await a11yCheckpoint(page, 'Comparison stopped by Cancel', checkpointScope);

  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Running main (1 of 3)…')).toBeVisible();
  await chooseView(studio, 'Architecture');
  await button(canvasOf(studio), /front\.done to worker\.take/).press('Enter');
  await propertiesOf(studio).getByLabel('Transfer delay (ms)', { exact: true }).fill('20');
  comparison = await openComparison(studio);
  await expect(comparisonStatus(comparison, stopped)).toBeVisible();
  release();
  await page.unroute('**/architecture-studio/worker.mjs*');
  await expect(comparisonTable(comparison)).toHaveCount(0);

  await runComparison(comparison, 3);
  await expect(comparisonTable(comparison).getByRole('row', { name: 'Mean latency 45 ms 6 ms 39 ms less better 6 ms 39 ms less better', exact: true }),
    'the edited main ran').toBeVisible();
});

test('a comparison superseded by a rename stops its run, so the next one starts at once', async ({ page }) => {
  const studio = await openStudio(page);
  await openFile(studio, threeVersions(), 'Queue worker');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**/architecture-studio/worker.mjs*', async route => { await held; await route.continue().catch(() => {}); });

  let comparison = await openComparison(studio);
  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Running main (1 of 3)…')).toBeVisible();
  await renameOpenVersion(studio, 'base');
  comparison = await openComparison(studio);
  await expect(comparisonStatus(comparison, 'A version changed. Choose Run and compare to refresh the comparison.')).toBeVisible();
  await expect(button(studio, 'Cancel simulation'), 'the superseded run stopped').toBeHidden();

  await button(comparison, 'Run and compare').click();
  await expect(comparisonStatus(comparison, 'Running base (1 of 3)…')).toBeVisible();
  await expect(savedStatus(studio, 'An analysis is already running')).toHaveCount(0);
  release();
  await page.unroute('**/architecture-studio/worker.mjs*');
  await expect(comparisonStatus(comparison, 'Compared 3 versions.')).toBeVisible();
  await expect(comparisonTable(comparison).getByRole('columnheader')).toHaveText(['Measure', 'base (reference)', 'replicated', 'watched']);
});
