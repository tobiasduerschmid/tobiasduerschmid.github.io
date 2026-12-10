// The generated "Write and run in Python" tutorial (js/architecture-studio/code-run-tutorial.mjs): one step per
// component type that has handlers, in design order, each with its file and its handlers' checks, then a final step
// that runs the system; the id the tutorial saves under; and what an earlier tutorial of the design carries over.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { designsToRun, watchedByHeartbeat } = require('./architecture-studio-code-runners/designs.js');
const { missingPlatform, runChecks } = require('./architecture-studio-code-runners/python.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const codeModels = import('../../js/architecture-studio/code-model.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const program = import('../../js/architecture-studio/code-printers/python-program.mjs');
const checks = import('../../js/architecture-studio/code-run-checks.mjs');
const results = import('../../js/architecture-studio/code-run-results.mjs');
const tutorial = import('../../js/architecture-studio/code-run-tutorial.mjs');

const frameworkFolder = path.resolve(__dirname, '../../js/architecture-studio/code-frameworks/python');
const sources = {
  frameworkSource: fs.readFileSync(path.join(frameworkFolder, 'studio_framework.py'), 'utf8'),
  platformSource: fs.readFileSync(path.join(frameworkFolder, 'studio_platform.py'), 'utf8'),
  checksSource: fs.readFileSync(path.join(frameworkFolder, 'studio_checks.py'), 'utf8'),
};
const tutorialSetup = "import sys; sys.path.insert(0, '/tutorial')";

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The tutorial the page builds for `model`, with the engine's results for it. */
async function built(model) {
  const { analyzeArchitecture } = await engine;
  const { buildRunTutorial } = await tutorial;
  return buildRunTutorial(model, analyzeArchitecture(model), sources);
}

/** The printed program and the handler checks of `model`, independently of the tutorial module. */
async function programOf(model, bodies = 'stub') {
  const { inspectArchitecture } = await engine;
  const { buildCodeModel } = await codeModels;
  const { codeNames } = await printers;
  const { printPythonProgram } = await program;
  const { handlerChecks } = await checks;
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const naming = codeNames('python', code);
  return { files: printPythonProgram(code, naming, model, { bodies, inspection }).files, checks: handlerChecks(code, naming) };
}

/** The class → step mapping `main.py` declares, which names the step in "Write it in decoder.py (step 2)". */
function declaredSteps(mainSource) {
  const block = mainSource.match(/^STEPS = \{\n([\s\S]*?)\n\}/m);
  if (!block) return {};
  return Object.fromEntries([...block[1].matchAll(/"(\w+)": (\d+),/g)].map(([, name, step]) => [name, Number(step)]));
}

const fileIn = (step, name) => step.files.find(file => file.path === name);
const lastOf = list => list[list.length - 1];

/** The relay with the Decoder's input port `decode` renamed to `parse`, everywhere it is used. */
function withDecoderPortRenamed(model) {
  const decoder = model.types.find(type => type.id === 'Decoder');
  decoder.inputs[0].id = 'parse';
  decoder.handlers[0].input = 'parse';
  for (const connection of model.connections) connection.to = connection.to.replace(/\.decode$/, '.parse');
  return model;
}

test('a design opens as one step per component type with handlers, in design order, then Run the system', async () => {
  const model = await exampleModel('relay');
  const config = await built(model);
  const { files } = await programOf(model);
  const editable = files.filter(file => file.typeId && !file.readonly).map(file => file.path);
  assert.deepEqual(editable, ['receiver.py', 'decoder.py', 'forwarder.py', 'archive.py', 'alert_receiver.py']);
  assert.deepEqual(config.steps.map(step => step.open_file), [...editable, 'main.py']);
  assert.equal(lastOf(config.steps).title, 'Run the system');
  // An unwritten handler names its step by the number main.py declares: it must be that step of the tutorial.
  const steps = declaredSteps(fileIn(config.steps[0], 'main.py').content);
  assert.deepEqual(steps, { Receiver: 1, Decoder: 2, Forwarder: 3, Archive: 4, AlertReceiver: 5 });
  assert.deepEqual(config.steps.map(step => step.title), ['Write Receiver', 'Write Decoder', 'Write Forwarder',
    'Write Archive', 'Write AlertReceiver', 'Run the system']);
  for (const step of config.steps.slice(0, -1)) {
    assert.equal(step.files.find(file => file.path === step.open_file).readonly, false, step.title);
  }
});

test('every step runs main.py over the whole program, with only the type files editable', async () => {
  const model = await exampleModel('relay');
  const config = await built(model);
  const { analyzeArchitecture } = await engine;
  const { expectedResults } = await results;
  const { files } = await programOf(model);
  for (const step of config.steps) {
    assert.equal(step.run_file, 'main.py');
    const paths = step.files.map(file => file.path).sort();
    assert.deepEqual(paths, [...files.map(file => file.path), 'studio_checks.py', 'expected_results.json'].sort());
    for (const file of step.files) {
      const printed = files.find(each => each.path === file.path);
      assert.equal(Boolean(file.readonly), printed ? printed.readonly : true, file.path);
    }
  }
  const first = config.steps[0];
  assert.equal(fileIn(first, 'decoder.py').content, files.find(file => file.path === 'decoder.py').content);
  assert.match(fileIn(first, 'decoder.py').content, /raise NotImplementedError\("Decoder\.on_decode is not written yet"\)/);
  assert.equal(fileIn(first, 'studio_framework.py').content, sources.frameworkSource);
  assert.equal(fileIn(first, 'studio_platform.py').content, sources.platformSource);
  assert.equal(fileIn(first, 'studio_checks.py').content, sources.checksSource);
  assert.deepEqual(JSON.parse(fileIn(first, 'expected_results.json').content),
    JSON.parse(JSON.stringify(expectedResults(model, analyzeArchitecture(model)))));
});

test('the tutorial runs on Pyodide with its folder importable, checks gating Next, the debugger and linter on', async () => {
  const config = await built(await exampleModel('relay'));
  assert.equal(config.backend, 'pyodide');
  assert.ok(config.setupCommands.includes(tutorialSetup), 'without it main.py cannot import studio_platform');
  assert.equal(config.requireTests, true);
  assert.equal(config.debugger, true);
  assert.equal(config.linter, true);
  assert.equal(config.disableQuiz, true);
  assert.equal(config.autosaveType, 'files');
  // The runtime options only this tutorial sets: Run writes every edited file first, a failed check says what
  // differed, and Stop interrupts the running handler before it restarts the worker.
  assert.equal(config.syncFilesOnRun, true);
  assert.equal(config.testDetails, true);
  assert.equal(config.interruptibleRuns, true);
  const { runTutorialId } = await tutorial;
  assert.equal(config.tutorialId, runTutorialId(await exampleModel('relay')));
});

test('each check of a handler is in the step of its type, and only there', async () => {
  for (const id of ['relay', 'greenhouse-control', 'checkout']) {
    const model = await exampleModel(id);
    const config = await built(model);
    const { files, checks: rows } = await programOf(model);
    const typeSteps = config.steps.slice(0, -1);
    for (const step of typeSteps) {
      const typeId = files.find(file => file.path === step.open_file).typeId;
      assert.deepEqual(step.tests, rows.filter(row => row.typeId === typeId)
        .map(({ description, command }) => ({ description, command })), `${id}: ${step.title}`);
    }
    assert.equal(typeSteps.flatMap(step => step.tests).length, rows.length, id);
  }
});

test('the instructor solution of a step is its type file with every handler written', async () => {
  const model = await exampleModel('relay');
  const config = await built(model);
  const { files: solutions } = await programOf(model, 'solution');
  for (const step of config.steps.slice(0, -1)) {
    assert.deepEqual(step.solution.files.map(file => file.path), [step.open_file]);
    assert.equal(step.solution.files[0].content, solutions.find(file => file.path === step.open_file).content);
  }
  const final = lastOf(config.steps);
  assert.deepEqual(final.solution.files.map(file => file.path), config.steps.slice(0, -1).map(step => step.open_file));
});

test('each step states its ports and states and lists its handlers\' specifications', async () => {
  const config = await built(await exampleModel('greenhouse-control'));
  const bed = config.steps.find(step => step.open_file === 'growing_bed.py');
  assert.match(bed.instructionsHTML, /<code>on_measure<\/code>/);
  assert.match(bed.instructionsHTML, /<code>self\.watered<\/code>/);
  assert.match(bed.instructionsHTML, /<code>GrowingBedState\.DRY<\/code>/);
  assert.match(bed.instructionsHTML, /<li>In DRY: works 0 ms, sends on dry\.<\/li>/);
  assert.match(bed.instructionsHTML, /<li>Works 0 ms, sends on watered, moves to WET and starts timer evaporate in 12 ms\.<\/li>/);
  // The idiom is explained once, on the first step.
  assert.match(config.steps[0].instructionsHTML, /await self\.work\(/);
  assert.doesNotMatch(bed.instructionsHTML, /match self\.pick\(/);
});

test('the final step checks every handler again, then runs the whole system and compares it, shown first as a table of the simulator\'s results', async () => {
  const model = await exampleModel('relay');
  const config = await built(model);
  const { checks: rows } = await programOf(model);
  const final = lastOf(config.steps);
  assert.deepEqual(final.tests.slice(0, -1), rows.map(({ description, command }) => ({ description, command })));
  const run = lastOf(final.tests);
  assert.match(run.description, /matches the simulator/);
  assert.match(final.instructionsHTML, /<table[\s\S]*<th scope="col">Metric<\/th>[\s\S]*<th scope="col">Simulator<\/th>/);
  assert.match(final.instructionsHTML, /workloads\.contact\.completed/);
});

test('a handler changed against its specification after its step fails the final step, though the run matches', { skip: missingPlatform() ?? false }, async () => {
  const config = await built(await exampleModel('relay'));
  const final = lastOf(config.steps);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-run-tutorial-'));
  try {
    for (const file of [...final.files, ...final.solution.files]) fs.writeFileSync(path.join(folder, file.path), file.content);
    // Within the run's tolerance, but not what Receiver.on_receive's specification says (works 0 ms).
    const receiver = path.join(folder, 'receiver.py');
    fs.writeFileSync(receiver, fs.readFileSync(receiver, 'utf8').replace('await self.work(0)', 'await self.work(3)'));
    const results = await runChecks(folder, final.tests.map(({ description, command }) =>
      ({ description, command: command.replaceAll('/tutorial', folder) })));
    assert.equal(lastOf(results).passed, true, `the run itself still matches: ${lastOf(results).message}`);
    assert.ok(results.some(result => !result.passed && /Worked 3 ms; the specification works 0 ms\./.test(result.message)),
      JSON.stringify(results.filter(result => !result.passed)));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('a run that reaches its event budget fails the final step, saying how to shorten it and that the code is kept', { skip: missingPlatform() ?? false }, async () => {
  const config = await built(await exampleModel('relay'));
  const final = lastOf(config.steps);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-run-tutorial-'));
  try {
    for (const file of [...final.files, ...final.solution.files]) fs.writeFileSync(path.join(folder, file.path), file.content);
    // The browser's budget of two million events takes seconds to reach; a budget of 1000 stops this run as early.
    const smallBudget = 'import studio_platform\nstudio_platform.run_experiment.__kwdefaults__["max_events"] = 1000\n';
    const run = lastOf(final.tests);
    const [result] = await runChecks(folder, [{ description: run.description,
      command: smallBudget + run.command.replaceAll('/tutorial', folder) }]);
    assert.equal(result.passed, false);
    assert.match(result.message, /stopped early at its event budget/);
    assert.match(result.message, /Shorten the horizon or the number of runs in the Studio; your code is kept\./);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('RF1: a type without handlers gets no step, and the design still ends with Run the system', async () => {
  const model = await watchedByHeartbeat();
  const config = await built(model);
  const { files } = await programOf(model);
  const handlerless = files.filter(file => file.typeId && file.readonly).map(file => file.path);
  assert.ok(handlerless.length > 0, 'the design has a type without handlers');
  for (const step of config.steps) assert.ok(!handlerless.includes(step.open_file), step.title);
  assert.equal(lastOf(config.steps).title, 'Run the system');
  const writable = files.filter(file => file.typeId && !file.readonly).length;
  assert.equal(config.steps.length, writable + 1);
});

test('a design with an inline routing policy passes its final step on the handler checks alone', async () => {
  const designs = await designsToRun();
  const { model } = designs.find(design => design.name === 'relay with an inline routing policy');
  const config = await built(model);
  const { checks: rows } = await programOf(model);
  const final = lastOf(config.steps);
  assert.deepEqual(final.tests, rows.map(({ description, command }) => ({ description, command })));
  assert.match(final.instructionsHTML, /inline routing policy/);
});

test('every example design the engine can run becomes a tutorial whose steps cover every check', async () => {
  const { validateArchitecture } = await engine;
  for (const { name, model } of await designsToRun()) {
    if (validateArchitecture(model, { forRun: true }).length) continue;
    const config = await built(model);
    const { files, checks: rows } = await programOf(model);
    const writable = files.filter(file => file.typeId && !file.readonly);
    assert.equal(config.steps.length, writable.length + 1, name);
    const covered = config.steps.flatMap(step => step.tests.map(row => row.description));
    for (const row of rows) assert.ok(covered.includes(row.description), `${name}: ${row.description}`);
  }
});

test('the saved-work id ignores layout, the design name and the experiment, and follows the code', async () => {
  const { runTutorialId } = await tutorial;
  const original = runTutorialId(await exampleModel('relay'));
  assert.match(original, /^architecture-studio-run-[0-9a-z]+$/);
  const renamed = await exampleModel('relay');
  renamed.title = 'Another name';
  const reseeded = await exampleModel('relay');
  reseeded.experiment = { ...reseeded.experiment, seed: 99, horizonMs: 50000 };
  const busier = await exampleModel('relay');
  busier.workloads[0].intervalMs = 100;
  for (const model of [renamed, reseeded, busier]) assert.equal(runTutorialId(model), original);
  assert.notEqual(runTutorialId(withDecoderPortRenamed(await exampleModel('relay'))), original);
  assert.notEqual(runTutorialId(await exampleModel('pipeline')), original);
});

test('carried files keep the work on unchanged types and start changed ones from new stubs, listing both', async () => {
  const { carriedFiles, typeSignatures } = await tutorial;
  const before = await exampleModel('relay');
  const previous = {
    types: typeSignatures(before),
    files: {
      'receiver.py': { content: '# my receiver\n', language: 'python' },
      'decoder.py': { content: '# my decoder\n', language: 'python' },
    },
  };
  const after = withDecoderPortRenamed(await exampleModel('relay'));
  const carried = carriedFiles(previous, after);
  assert.deepEqual(carried.files, { 'receiver.py': '# my receiver\n' });
  assert.deepEqual(carried.carried, ['receiver.py']);
  assert.deepEqual(carried.regenerated, ['decoder.py', 'forwarder.py', 'archive.py', 'alert_receiver.py']);
});

test('nothing is carried from an earlier tutorial without saved work', async () => {
  const { carriedFiles } = await tutorial;
  const carried = carriedFiles({ types: {}, files: {} }, await exampleModel('relay'));
  assert.deepEqual(carried.files, {});
  assert.deepEqual(carried.carried, []);
});

test('a design with event types explains its type tests and sends once, and its id changes with its hierarchy', async () => {
  const { runTutorialId } = await tutorial;
  const model = await exampleModel('uploads');
  const config = await built(model);
  assert.match(config.steps[0].instructionsHTML, /<code>if isinstance\(reply, Failed\):<\/code>/);
  assert.ok(config.steps.slice(1).every(step => !step.instructionsHTML.includes('isinstance(')), 'once, on the first step');
  assert.doesNotMatch((await built(await exampleModel('relay'))).steps[0].instructionsHTML, /isinstance/);
  const reparented = structuredClone(model);
  reparented.eventTypes.find(declaration => declaration.id === 'TimedOut').parents = ['Reply'];
  assert.notEqual(runTutorialId(reparented), runTutorialId(model), 'the code depends on the parents of its event types');
});
