// Write and run in Python: the Code view opens the design as a generated Python tutorial in a new tab, where the
// student writes each component type's handlers, checks them against their specifications, and runs the whole system
// on a simulated clock next to the simulator's results.
const { expect, test } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { newDesign, openStudio, paletteTool } = require('./helpers/architecture-studio');

const runPath = '/SEBook/tools/architecture-studio-run';
const studioAudit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const runAudit = { feature: 'architecture-studio', include: 'body' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const runLabel = 'Write and run in Python';
// Loading Pyodide (and the isolation reload the debugger needs) takes a while on a cold cache.
const pythonReady = { timeout: 120_000 };

const studioModules = '../js/architecture-studio/';
const engine = import(`${studioModules}analysis.mjs`);
const examples = import(`${studioModules}examples.mjs`);
const codeModels = import(`${studioModules}code-model.mjs`);
const printers = import(`${studioModules}code-printers/index.mjs`);
const program = import(`${studioModules}code-printers/python-program.mjs`);
const tutorial = import(`${studioModules}code-run-tutorial.mjs`);

/** The relay's reference solution of each type file, as the generator writes it, and the id its tutorial saves under. */
async function relaySolutions() {
  const { inspectArchitecture } = await engine;
  const { studioExamples } = await examples;
  const { buildCodeModel } = await codeModels;
  const { codeNames } = await printers;
  const { printPythonProgram } = await program;
  const { runTutorialId, typeSignatures } = await tutorial;
  const model = structuredClone(studioExamples.find(entry => entry.id === 'relay').model);
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const naming = codeNames('python', code);
  const files = printPythonProgram(code, naming, model, { bodies: 'solution', inspection }).files
    .filter(file => file.typeId && !file.readonly);
  return { id: runTutorialId(model), types: typeSignatures(model),
    files: Object.fromEntries(files.map(file => [file.path, file.content])) };
}

/** Open the relay's receiver as code in the Studio, then Write and run, and wait until the tutorial is ready. */
async function openRunPage(page, context) {
  const studio = await openStudio(page);
  await button(studio.getByRole('region', { name: 'Diagram canvas', exact: true }), 'receiver').click();
  await button(studio.getByRole('region', { name: 'Properties', exact: true }), 'Show component receiver as code').click();
  const [run] = await Promise.all([context.waitForEvent('page'), button(studio, runLabel).click()]);
  await expect(run.getByRole('heading', { level: 1, name: 'Write and run in Python' })).toBeVisible();
  await expect(run.getByRole('status').filter({ hasText: /^Ready\.$/ })).toBeVisible(pythonReady);
  return run;
}

const output = run => run.getByRole('region', { name: 'Program output', exact: true });
const editor = run => run.locator('.monaco-editor .view-lines').first();

/**
 * Replace the open file's whole text, as a student pasting code does. The edit goes through Monaco's own edit API on
 * the focused editor, as a paste does: the system clipboard is unreliable for a background tab in a headless browser.
 * Nothing waits for the worker: Run and Test My Work write every edited file before they run.
 */
async function pasteIntoEditor(run, text) {
  await editor(run).click();
  await expect(run.locator('.monaco-editor.focused')).toHaveCount(1);
  await run.evaluate(value => {
    const focused = window.monaco.editor.getEditors().find(each => each.hasTextFocus());
    focused.executeEdits('paste', [{ range: focused.getModel().getFullModelRange(), text: value }]);
  }, text);
}

async function runProgram(run) {
  await button(run, '▶ Run').click();
}

test.use({ viewport: { width: 1600, height: 1000 } });

test('Write and run opens the design as a tutorial whose first step is the receiver\'s stub', async ({ page, context }) => {
  test.setTimeout(180_000);
  const run = await openRunPage(page, context);
  await expect(run.getByText('Design: Interplanetary Relay', { exact: true })).toBeVisible();
  await expect(run.getByText('Step 1 of 6', { exact: true })).toBeVisible();
  await expect(run.getByRole('heading', { name: 'How a handler is written' })).toBeVisible();
  await expect(button(run, 'receiver.py')).toBeVisible();
  await expect(editor(run)).toContainText('class Receiver(Component):');
  await a11yCheckpoint(run, 'Architecture Studio run page, first step', runAudit);

  // Nothing is written yet: the run stops at the first handler it calls and names where to write it.
  await runProgram(run);
  await expect(output(run)).toContainText('Receiver.on_receive is not written yet. Write it in receiver.py (step 1).');
});

test('a written handler passes its step\'s checks, the run then stops at the next type, and a reload keeps the work', async ({ page, context }) => {
  test.setTimeout(240_000);
  const { files } = await relaySolutions();
  const run = await openRunPage(page, context);
  await pasteIntoEditor(run, files['receiver.py']);
  await button(run, '✓ Test My Work').click();
  await expect(run.getByText('All 1 test passed.', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(run.getByText('on_receive: works 0 ms, sends on dispatch', { exact: true }).first()).toBeVisible();

  await runProgram(run);
  await expect(output(run)).toContainText('Decoder.on_decode is not written yet. Write it in decoder.py (step 2).');

  await run.reload();
  await expect(run.getByRole('status').filter({ hasText: /^Ready\.$/ })).toBeVisible(pythonReady);
  await runProgram(run);
  await expect(output(run), 'the written receiver was restored, so the run gets past it')
    .toContainText('Decoder.on_decode is not written yet. Write it in decoder.py (step 2).');
});

test('with every handler written, the final step runs the system and every compared metric matches', async ({ page, context }) => {
  test.setTimeout(300_000);
  const { id, files } = await relaySolutions();
  // The student's earlier work: every type file written, the type steps passed, the final step open.
  await context.addInitScript(([key, saved]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, saved);
  }, [`tutorial-progress-${id}`, JSON.stringify({
    step: 5, stepsUnlocked: [0, 1, 2, 3, 4, 5], stepsPassed: [0, 1, 2, 3, 4], stepsVisited: [], quizPassed: [],
    files: Object.fromEntries(Object.entries(files).map(([path, content]) => [path, { content, language: 'python' }])),
  })]);
  const run = await openRunPage(page, context);
  await expect(run.getByText('Step 6 of 6', { exact: true })).toBeVisible();
  const expected = run.getByRole('table', { name: 'The simulator\'s results for this design\'s experiment' });
  await expect(expected.getByRole('columnheader', { name: 'Simulator', exact: true })).toBeVisible();
  await expect(expected.getByRole('rowheader', { name: 'workloads.contact.completed', exact: true })).toBeVisible();

  await runProgram(run);
  await expect(output(run)).toContainText(/metric\s+simulator\s+this run\s+verdict\s+reason/, { timeout: 120_000 });
  await expect(output(run)).toContainText(/workloads\.contact\.completed\s+80\s+\S+\s+matches/);
  await expect(output(run)).not.toContainText('differs');
  const comparison = run.getByRole('table', { name: 'Last run compared with the simulator', exact: true });
  for (const column of ['Metric', 'Python run', 'Simulator', 'Verdict', 'Reason']) {
    await expect(comparison.getByRole('columnheader', { name: column, exact: true })).toBeVisible();
  }
  const completed = comparison.getByRole('row', { name: /^workloads\.contact\.completed / });
  await expect(completed.getByRole('rowheader')).toHaveText('workloads.contact.completed');
  await expect(completed.getByRole('cell').nth(1)).toHaveText('80');
  await expect(completed.getByRole('cell').nth(2)).toHaveText('matches');
  await expect(comparison.getByRole('cell', { name: 'differs', exact: true })).toHaveCount(0);

  await button(run, '✓ Test My Work').click();
  // Every handler's check again (the relay has 7), then the run's comparison.
  await expect(run.getByText('All 8 tests passed.', { exact: true })).toBeVisible({ timeout: 120_000 });
  await a11yCheckpoint(run, 'Architecture Studio run page, final step', runAudit);
});

test('RF4: Stop ends a handler that never returns, and the page keeps working', async ({ page, context }) => {
  test.setTimeout(300_000);
  const { files } = await relaySolutions();
  const run = await openRunPage(page, context);
  const looping = files['receiver.py'].replace(/await self\.work\(0\)\n\s+await self\.dispatch\.send\(frame\)/,
    'print("the receiver starts looping")\n        while True:\n            pass');
  expect(looping).toContain('while True:');
  await pasteIntoEditor(run, looping);
  await runProgram(run);
  // Stop once the handler loops, as its print shows: Stop while the files are still being written, before any handler
  // runs, restarts the worker instead.
  await expect(output(run)).toContainText('the receiver starts looping');
  await button(run, '⏸ Stop').click();
  await expect(output(run)).toContainText(/Stopped while Receiver\.on_receive was running \(receiver\.py, line \d+\)\./);
  await expect(output(run)).toContainText('Execution stopped.');
  await expect(output(run), 'the interrupt ends the run; the worker is not restarted').not.toContainText('restarting');

  await pasteIntoEditor(run, files['receiver.py']);
  await runProgram(run);
  await expect(output(run)).toContainText('Decoder.on_decode is not written yet. Write it in decoder.py (step 2).');
});

test('work on an earlier version of the design carries over for the types that did not change', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { types, files } = await relaySolutions();
  const earlier = 'architecture-studio-run-earlier';
  // An earlier tutorial of the relay whose Decoder had other handlers: both files were written there.
  await context.addInitScript(([designs, progressKey, progress]) => {
    if (localStorage.getItem(progressKey) !== null) return;
    localStorage.setItem('architecture-studio-run-designs', designs);
    localStorage.setItem(progressKey, progress);
  }, [JSON.stringify({ [earlier]: { name: 'Interplanetary Relay', openedAt: 1, types: { ...types, 'decoder.py': 'other' } } }),
    `tutorial-progress-${earlier}`, JSON.stringify({ step: 1, files: {
      'receiver.py': { content: files['receiver.py'], language: 'python' },
      'decoder.py': { content: files['decoder.py'], language: 'python' },
    } })]);
  const run = await openRunPage(page, context);
  const notice = run.getByRole('region', { name: 'Your earlier work on this design', exact: true });
  await expect(notice).toContainText('Carried over from your earlier work on this design: receiver.py.');
  await expect(notice).toContainText('Started from new stubs, because their component types changed or had no saved '
    + 'work: decoder.py, forwarder.py, archive.py, alert_receiver.py.');
  await runProgram(run);
  await expect(output(run), 'the receiver was carried over, the decoder was not')
    .toContainText('Decoder.on_decode is not written yet. Write it in decoder.py (step 2).');
});

/** An earlier tutorial of the relay with saved work on the receiver and the decoder, whose types `changed`. */
async function earlierWork(context, changed) {
  const { types, files } = await relaySolutions();
  const earlier = 'architecture-studio-run-earlier';
  const signatures = { ...types, ...Object.fromEntries(changed.map(path => [path, 'other'])) };
  await context.addInitScript(([designs, progressKey, progress]) => {
    if (localStorage.getItem(progressKey) !== null) return;
    localStorage.setItem('architecture-studio-run-designs', designs);
    localStorage.setItem(progressKey, progress);
  }, [JSON.stringify({ [earlier]: { name: 'Interplanetary Relay', openedAt: 1, types: signatures } }),
    `tutorial-progress-${earlier}`, JSON.stringify({ step: 1, files: {
      'receiver.py': { content: files['receiver.py'], language: 'python' },
      'decoder.py': { content: files['decoder.py'], language: 'python' },
    } })]);
}

test('earlier work that cannot carry over is still reported, never dropped silently', async ({ page, context }) => {
  test.setTimeout(180_000);
  await earlierWork(context, ['receiver.py', 'decoder.py', 'forwarder.py', 'archive.py', 'alert_receiver.py']);
  const run = await openRunPage(page, context);
  const notice = run.getByRole('region', { name: 'Your earlier work on this design', exact: true });
  await expect(notice).toContainText('Nothing was carried over from your earlier work on this design.');
  await expect(notice).toContainText('Started from new stubs, because their component types changed or had no saved '
    + 'work: receiver.py, decoder.py, forwarder.py, archive.py, alert_receiver.py.');
  await expect(notice).toContainText('Your earlier work stays saved under that version of the design.');
});

test('at 320 by 256 pixels the notice and the workspace are reachable by scrolling the page', async ({ page, context }) => {
  test.setTimeout(180_000);
  await earlierWork(context, ['decoder.py']);
  const run = await openRunPage(page, context);
  await run.setViewportSize({ width: 320, height: 256 });
  // Headings stay larger than the page's text (CLAUDE.md, minimum font sizes): h1 at least 1.7 and h2 at least 1.4 times.
  const sizes = await run.evaluate(() => Object.fromEntries(['body', 'h1', '#studio-run-carried-title'].map(selector =>
    [selector, parseFloat(getComputedStyle(document.querySelector(selector)).fontSize)])));
  expect(sizes.h1 / sizes.body, 'the page title').toBeGreaterThanOrEqual(1.7);
  expect(sizes['#studio-run-carried-title'] / sizes.body, 'the notice heading').toBeGreaterThanOrEqual(1.4);
  const notice = run.getByRole('region', { name: 'Your earlier work on this design', exact: true });
  await notice.evaluate(element => element.scrollIntoView({ block: 'end' }));
  await expect.poll(() => notice.evaluate(element => element.getBoundingClientRect().bottom <= window.innerHeight),
    { message: 'the end of the notice scrolls into view' }).toBe(true);
  expect(await run.evaluate(() => document.documentElement.scrollWidth), 'no scrolling sideways').toBeLessThanOrEqual(320);
  const workspace = run.locator('#studio-run-workspace');
  await workspace.evaluate(element => element.scrollIntoView({ block: 'start' }));
  const box = await workspace.boundingBox();
  expect(box.height, 'the workspace keeps a usable height').toBeGreaterThanOrEqual(200);
});

test('a failed check says what differed from the specification', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { files } = await relaySolutions();
  const run = await openRunPage(page, context);
  await pasteIntoEditor(run, files['receiver.py'].replace('await self.work(0)', 'await self.work(5)'));
  await button(run, '✓ Test My Work').click();
  await expect(run.getByText('Worked 5 ms; the specification works 0 ms.', { exact: true }).first())
    .toBeVisible({ timeout: 60_000 });
});

test('a design that cannot run says why and links back to the Studio', async ({ page }) => {
  const { studioExamples } = await examples;
  const model = structuredClone(studioExamples.find(entry => entry.id === 'relay').model);
  model.workloads = [];
  // Handed over as the Studio names the tab it opens.
  await page.addInitScript(name => { window.name = name; },
    `architecture-studio-run-payload:${JSON.stringify({ type: 'architecture-studio-run-design', model })}`);
  await page.goto(runPath);
  await expect(page.getByRole('status')).toContainText('This design cannot run yet');
  await expect(page.getByRole('link', { name: 'Architecture Studio', exact: true })).toBeVisible();
});

test('a new tab takes the design handed to it, not an older one in the session storage it copied from its opener', async ({ page }) => {
  const { studioExamples } = await examples;
  const fresh = structuredClone(studioExamples.find(entry => entry.id === 'relay').model);
  const stale = { ...structuredClone(fresh), title: 'An older design' };
  // A tab opened with window.open starts with a copy of its opener's session storage; the Studio names the tab with
  // the design it hands over. Seeded once, before the page's first load, as the browser does.
  await page.addInitScript(([key, prefix, older, handed]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    sessionStorage.setItem(key, JSON.stringify({ model: older }));
    window.name = prefix + JSON.stringify({ type: 'architecture-studio-run-design', model: handed });
  }, ['architecture-studio-run-payload', 'architecture-studio-run-payload:', stale, fresh]);
  await page.goto(runPath);
  await expect(page.getByText('Design: Interplanetary Relay', { exact: true })).toBeVisible(pythonReady);
});

test('RF5: the page opened directly says how to open it from the Studio', async ({ page }) => {
  await page.goto(runPath);
  await expect(page.getByRole('status')).toHaveText('No design was handed over.');
  const studioLink = page.getByRole('link', { name: 'Architecture Studio', exact: true });
  await expect(studioLink).toHaveAttribute('href', '/SEBook/tools/architecture-studio');
  await expect(page.getByText(/show any element as Code, and choose Write and run in Python/)).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio run page opened directly', runAudit);
});

test('Write and run is offered only for a design the engine can run, and says what to fix', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await (await paletteTool(studio, 'New component')).click();
  await studio.getByRole('region', { name: 'Properties', exact: true })
    .getByRole('button', { name: /^Show component .+ as code$/ }).click();
  const offer = button(studio, runLabel);
  await expect(offer).toBeDisabled();
  await expect(offer).toHaveAccessibleDescription('Fix the model problems before writing and running it.');
  await expect(studio.getByText('Fix the model problems before writing and running it.', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio code view, Write and run unavailable', studioAudit);
});
