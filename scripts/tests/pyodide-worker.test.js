const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { createPyodideWorker } = require('./helpers/pyodide-worker');

function output(worker, type) {
  return worker.messages.filter(message => message.type === type).map(message => message.text).join('');
}

for (const [argument, exitCode] of [
  ['', 0], ['None', 0], ['0', 0], ['7', 7], ['-3', -3], ['False', 0], ['True', 1],
]) {
  test(`sys.exit(${argument}) reports status ${exitCode} without a traceback`, async t => {
    const worker = createPyodideWorker(t);
    const result = await worker.request({ type: 'runCode', code: `import sys; sys.exit(${argument})` });
    assert.equal(result.exitCode, exitCode);
    assert.equal(output(worker, 'stderr'), '');
    const next = await worker.request({ type: 'runCode', code: 'print("next run")' });
    assert.equal(next.exitCode, 0, 'an exit must not terminate the Python runtime');
    assert.match(output(worker, 'stdout'), /next run/);
  });
}

for (const reason of ['0', '', 'SystemExit: 0 is not a successful exit', 'missing input']) {
  test(`a string exit reason ${JSON.stringify(reason)} reports failure and prints the reason`, async t => {
    const worker = createPyodideWorker(t);
    const result = await worker.request({ type: 'runCode', code: `import sys; sys.exit(${JSON.stringify(reason)})` });
    assert.equal(result.exitCode, 1);
    assert.equal(output(worker, 'stderr'), reason + '\n');
  });
}

test('ordinary exceptions mentioning SystemExit remain failures with diagnostics', async t => {
  const worker = createPyodideWorker(t);
  const result = await worker.request({
    type: 'runCode', code: 'raise RuntimeError("SystemExit: 0 was unexpected")',
  });
  assert.equal(result.exitCode, 1);
  assert.match(output(worker, 'stderr'), /RuntimeError: SystemExit: 0 was unexpected/);
});

for (const suffix of ['', ' from cause']) {
  test(`an outer exception remains a failure with ${suffix ? 'explicit' : 'implicit'} SystemExit context`, async t => {
    const worker = createPyodideWorker(t);
    const result = await worker.request({ type: 'runCode', code: [
      'try:',
      '    raise SystemExit(0)',
      'except SystemExit as cause:',
      `    raise ValueError("failed after exit")${suffix}`,
    ].join('\n') });
    assert.equal(result.exitCode, 1);
    assert.match(output(worker, 'stderr'), /ValueError: failed after exit/);
  });
}

test('SystemExit subclasses retain their integer exit status', async t => {
  const worker = createPyodideWorker(t);
  const result = await worker.request({ type: 'runCode', code: [
    'class Finished(SystemExit): pass',
    'raise Finished(-4)',
  ].join('\n') });
  assert.equal(result.exitCode, -4);
  assert.equal(output(worker, 'stderr'), '');
});

test('noninteger exit codes remain error reasons even when numerically zero', async t => {
  const worker = createPyodideWorker(t);
  const result = await worker.request({ type: 'runCode', code: 'import sys; sys.exit(0.0)' });
  assert.equal(result.exitCode, 1);
  assert.equal(output(worker, 'stderr'), '0.0\n');
});

test('source diagnostics retain the original filename and line number', async t => {
  const worker = createPyodideWorker(t);
  const result = await worker.request({ type: 'runCode', code: [
    'number = 1',
    'number += 1',
    'raise ValueError("source line")',
  ].join('\n') });
  assert.equal(result.exitCode, 1);
  assert.match(output(worker, 'stderr'), /File "<exec>", line 3, in <module>/);
  assert.match(output(worker, 'stderr'), /ValueError: source line/);
});

test('execution helpers survive learner names and the ordinary globals reset', async t => {
  const worker = createPyodideWorker(t);
  const first = await worker.request({ type: 'runCode', code: [
    'execute_with_exit_status = eval_code_async = source = namespace = None',
    'SystemExit = ValueError',
    'import sys; sys.exit(0)',
  ].join('\n') });
  assert.equal(first.exitCode, 0);
  const second = await worker.request({ type: 'runCode', code: [
    'assert "source" not in globals()',
    'assert "SystemExit" not in globals()',
    'import asyncio',
    'await asyncio.sleep(0)',
    'print("fresh globals and top-level await")',
  ].join('\n') });
  assert.equal(second.exitCode, 0);
  assert.match(output(worker, 'stdout'), /fresh globals and top-level await/);
});

test('a grader rejects learner tests that exit instead of checking behavior', async t => {
  const worker = createPyodideWorker(t);
  const gradingSource = fs.readFileSync(path.resolve(__dirname, '../../assets/tutorials/python_test_grading.py'), 'utf8');
  const setup = await worker.request({ type: 'runCode', code: "import sys, pyodide_js; sys.path.insert(0, '/tutorial'); await pyodide_js.loadPackage('pytest')" });
  assert.equal(setup.exitCode, 0);
  await worker.request({ type: 'write', path: '/tutorial/grading.py', content: gradingSource });
  await worker.request({ type: 'write', path: '/tutorial/service.py', content: 'def reward(): return 50\n' });
  const gradingCommand = [
    'from grading import check_suite',
    'check_suite("/tutorial/test_service.py", "service", "def reward(): return 50\\n")',
  ].join('\n');
  await worker.request({ type: 'write', path: '/tutorial/test_service.py', content: 'from service import reward\ndef test_reward(): assert reward() == 50\n' });
  const reference = await worker.request({ type: 'runCode', code: gradingCommand, silent: true });
  assert.equal(reference.exitCode, 0, 'the same grader must accept a valid test first');
  await worker.request({ type: 'write', path: '/tutorial/test_service.py', content: [
    'def test_reward():',
    '    raise SystemExit(0)',
  ].join('\n') });
  const result = await worker.request({ type: 'runCode', silent: true, code: gradingCommand });
  assert.equal(result.exitCode, 1, 'a rejected pytest suite must not become a successful worker result');
  assert.equal(output(worker, 'stderr'), '', 'silent assessment must keep its existing output policy');
});

test('pytest status is preserved for passing and failing toolbar runs', async t => {
  const worker = createPyodideWorker(t);
  await worker.request({ type: 'runCode', code: "import pyodide_js; await pyodide_js.loadPackage('pytest')" });
  await worker.request({ type: 'write', path: '/tutorial/test_pass.py', content: 'def test_pass(): assert 2 + 2 == 4\n' });
  await worker.request({ type: 'write', path: '/tutorial/test_fail.py', content: 'def test_fail(): assert 2 + 2 == 5\n' });
  const passing = await worker.request({ type: 'runCode', code: 'import pytest; raise SystemExit(pytest.main(["/tutorial/test_pass.py", "-q"]))' });
  assert.equal(passing.exitCode, 0);
  const failing = await worker.request({ type: 'runCode', code: 'import pytest; raise SystemExit(pytest.main(["/tutorial/test_fail.py", "-q"]))' });
  assert.equal(failing.exitCode, 1);
  assert.match(output(worker, 'stdout'), /1 passed/);
  assert.match(output(worker, 'stdout'), /1 failed/);
});

// ---- Opt-in options of the generated Studio tutorial ------------------------
// Only a tutorial that sets them uses these; without them the worker answers exactly as before.

for (const captureErrors of [false, true]) {
  test(`a silent check that fails ${captureErrors ? 'returns' : 'does not return'} its error text ${
    captureErrors ? 'when asked' : 'by default'}`, async t => {
    const worker = createPyodideWorker(t);
    const result = await worker.request({ type: 'runCode', silent: true, ...(captureErrors ? { captureErrors } : {}),
      code: 'assert 1 == 2, "Sent on retry; the specification sends on decoded."' });
    assert.equal(result.exitCode, 1);
    assert.equal(output(worker, 'stderr'), '', 'a silent check streams nothing');
    if (captureErrors) assert.match(result.errorText, /AssertionError: Sent on retry; the specification sends on decoded\./);
    else assert.equal('errorText' in result, false);
    const passing = await worker.request({ type: 'runCode', silent: true, captureErrors, code: 'assert True' });
    assert.equal(passing.exitCode, 0);
    assert.equal(passing.errorText, undefined);
  });
}

test('an interrupt buffer the page shares raises KeyboardInterrupt in a run that never returns', async t => {
  const worker = createPyodideWorker(t);
  // The page sets the shared byte to 2 (SIGINT) while the run loops; here a helper thread does, a second later.
  await worker.send({ type: 'interruptBuffer', interruptAfterMs: 1000 });
  // The Studio's platform turns the interrupt into an ordinary error naming the handler, as this code does: a
  // KeyboardInterrupt that left the run's top level would escape Pyodide's browser loop instead of failing the run.
  const stopped = await worker.request({ type: 'runCode', code: [
    'try:',
    '    while True:',
    '        pass',
    'except KeyboardInterrupt:',
    '    raise RuntimeError("stopped in the loop") from None',
  ].join('\n') });
  assert.equal(stopped.exitCode, 1);
  assert.match(output(worker, 'stderr'), /RuntimeError: stopped in the loop/);
  const next = await worker.request({ type: 'runCode', code: 'print("runs again")' });
  assert.equal(next.exitCode, 0, 'the interrupt is spent; the next run is not interrupted');
  assert.match(output(worker, 'stdout'), /runs again/);
});

// ---- Architecture Studio programs on the ordinary worker -------------------
// A Studio design's generated Python program runs in a Pyodide tutorial with no change to the runtime: the tutorial
// writes its files to /tutorial/ through the ordinary write protocol, Run sends main.py through the ordinary run path,
// and each handler check is an ordinary Python test command. The platform runs its simulated loop inside that run and
// sets the browser's loop aside only for its duration, so a worker that ran a Studio program runs every other script
// exactly as a fresh worker does.

const studioFramework = path.resolve(__dirname, '../../js/architecture-studio/code-frameworks/python');

/** The setup command of a Pyodide tutorial whose files import one another; the Studio tutorial runs it too. */
const tutorialSetup = "import sys; sys.path.insert(0, '/tutorial')";

/** The relay example's program (`bodies`: stub or solution) with its injected files, and its handler checks. */
async function studioProgram(bodies) {
  const { inspectArchitecture, analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { buildCodeModel } = await import('../../js/architecture-studio/code-model.mjs');
  const { codeNames } = await import('../../js/architecture-studio/code-printers/index.mjs');
  const { printPythonProgram } = await import('../../js/architecture-studio/code-printers/python-program.mjs');
  const { expectedResults } = await import('../../js/architecture-studio/code-run-results.mjs');
  const { handlerChecks } = await import('../../js/architecture-studio/code-run-checks.mjs');
  const model = structuredClone(studioExamples.find(entry => entry.id === 'relay').model);
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const naming = codeNames('python', code);
  const files = printPythonProgram(code, naming, model, { bodies, inspection }).files.map(file => ({
    path: file.path,
    content: file.injected ? fs.readFileSync(path.join(studioFramework, file.path), 'utf8') : file.content,
  }));
  files.push(
    { path: 'studio_checks.py', content: fs.readFileSync(path.join(studioFramework, 'studio_checks.py'), 'utf8') },
    { path: 'expected_results.json', content: JSON.stringify(expectedResults(model, analyzeArchitecture(model))) },
  );
  return { files, checks: handlerChecks(code, naming) };
}

async function writeTutorialFiles(worker, files) {
  for (const file of files) {
    const reply = await worker.request({ type: 'write', path: `/tutorial/${file.path}`, content: file.content });
    assert.equal(reply.type, 'write_ok', file.path);
  }
}

/** One request's exit code and the output it streamed. */
async function ran(worker, message) {
  const start = worker.messages.length;
  const reply = await worker.request(message);
  const streamed = type => worker.messages.slice(start).filter(each => each.type === type).map(each => each.text).join('');
  return { exitCode: reply.exitCode, stdout: streamed('stdout'), stderr: streamed('stderr') };
}

/** The rows of main.py's comparison table, below its header. */
function comparisonRows(stdout) {
  const lines = stdout.split('\n');
  const header = lines.findIndex(line => /^metric +simulator +this run +verdict +reason$/.test(line));
  assert.notEqual(header, -1, `no comparison table in:\n${stdout}`);
  const end = lines.indexOf('', header);
  return lines.slice(header + 1, end === -1 ? undefined : end);
}

test('a Studio solution program run through the ordinary Run path matches the simulator on every metric', async t => {
  const worker = createPyodideWorker(t);
  const { files } = await studioProgram('solution');
  assert.equal((await ran(worker, { type: 'runCode', code: tutorialSetup, silent: true })).exitCode, 0);
  await writeTutorialFiles(worker, files);
  const run = await ran(worker, { type: 'run', path: '/tutorial/main.py' });
  assert.equal(run.exitCode, 0, run.stderr);
  assert.match(run.stdout, /^Ran \d+ of \d+ runs\. /m);
  const rows = comparisonRows(run.stdout);
  assert.ok(rows.length > 0, 'the run compared no metric');
  for (const row of rows) assert.match(row, /  matches(  |$)/, row);
});

test('a generated handler check runs as a Pyodide tutorial test: the solution passes it and the stub fails it', async t => {
  const worker = createPyodideWorker(t);
  const solution = await studioProgram('solution');
  const stub = await studioProgram('stub');
  const [check] = solution.checks;
  assert.ok(check, 'the relay design has no handler check');
  await writeTutorialFiles(worker, solution.files);
  const passing = await ran(worker, { type: 'runCode', code: check.command, silent: true });
  assert.equal(passing.exitCode, 0, `${check.description} failed against the reference solution`);
  await writeTutorialFiles(worker, stub.files);
  const failing = await ran(worker, { type: 'runCode', code: check.command, silent: true });
  assert.notEqual(failing.exitCode, 0, `${check.description} passed against a stub`);
});

test('a Studio stub program run in the worker stops at its first unwritten handler, naming its file and step', async t => {
  const worker = createPyodideWorker(t);
  const { files } = await studioProgram('stub');
  await ran(worker, { type: 'runCode', code: tutorialSetup, silent: true });
  await writeTutorialFiles(worker, files);
  const run = await ran(worker, { type: 'run', path: '/tutorial/main.py' });
  assert.notEqual(run.exitCode, 0);
  assert.match(run.stderr, /NotWritten: Receiver\.on_receive is not written yet\. Write it in receiver\.py \(step 1\)\./);
});

/**
 * Scripts as ordinary Pyodide tutorials write them, each after the tutorial's setup command: plain output, top-level
 * await, a task on the running loop, a tutorial module whose name a Studio program also uses, and a snapshot of the
 * interpreter state a run could leave behind.
 */
const ordinaryScripts = [
  { files: [], code: 'print("hello", 6 * 7)' },
  { files: [], code: [
    'import asyncio',
    'finished = []',
    'async def work():',
    '    await asyncio.sleep(0)',
    '    finished.append("task")',
    'task = asyncio.create_task(work())',
    'await asyncio.sleep(0)',
    'await task',
    'loop = asyncio.get_running_loop()',
    'print(type(loop).__name__, finished, asyncio.get_event_loop() is loop, asyncio.current_task() is not None)',
  ].join('\n') },
  // The relay program's events.py defines Frame; this tutorial's events.py does not.
  { files: [{ path: 'events.py', content: 'WHERE = "the ordinary tutorial"\n' }], code: [
    'import events',
    'print(getattr(events, "WHERE", None), hasattr(events, "Frame"))',
  ].join('\n') },
  { files: [], code: [
    'import asyncio, os, sys',
    'print("dont_write_bytecode", sys.dont_write_bytecode)',
    'print("recursion limit", sys.getrecursionlimit())',
    'print("other tasks on the running loop", len(asyncio.all_tasks()) - 1)',
    'print("path", sys.path)',
    'print("cwd", os.getcwd())',
  ].join('\n') },
];

/** Each ordinary script's exit code and output, in a worker that has run the tutorial's setup command. */
async function ordinaryOutputs(worker) {
  const outputs = [];
  for (const { files, code } of ordinaryScripts) {
    await writeTutorialFiles(worker, files);
    outputs.push(await ran(worker, { type: 'runCode', code }));
  }
  return outputs;
}

test('ordinary scripts behave in a worker that ran Studio programs exactly as in a fresh worker', async t => {
  const freshWorker = createPyodideWorker(t);
  assert.equal((await ran(freshWorker, { type: 'runCode', code: tutorialSetup, silent: true })).exitCode, 0);
  const fresh = await ordinaryOutputs(freshWorker);
  assert.deepEqual(fresh.map(output => output.exitCode), ordinaryScripts.map(() => 0), JSON.stringify(fresh));

  const worker = createPyodideWorker(t);
  const solution = await studioProgram('solution');
  const stub = await studioProgram('stub');
  assert.equal((await ran(worker, { type: 'runCode', code: tutorialSetup, silent: true })).exitCode, 0);
  await writeTutorialFiles(worker, solution.files);
  assert.equal((await ran(worker, { type: 'run', path: '/tutorial/main.py' })).exitCode, 0);
  assert.equal((await ran(worker, { type: 'runCode', code: solution.checks[0].command, silent: true })).exitCode, 0);
  await writeTutorialFiles(worker, stub.files);
  assert.notEqual((await ran(worker, { type: 'run', path: '/tutorial/main.py' })).exitCode, 0, 'the stub run must stop');

  assert.deepEqual(await ordinaryOutputs(worker), fresh);
});

test('the Pyodide tutorial runtime has no run path of its own for Studio programs', () => {
  // The Studio's programs run through the ordinary run, runCode and write messages (tests above); a branch for them in
  // the runtime would be a path ordinary tutorials could reach. Studio programs are recognisable by their modules.
  for (const file of ['js/pyodide-worker.js', 'js/tutorial-code.js']) {
    const source = fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    assert.doesNotMatch(source, /studio_(?:platform|framework|checks)|SimulatedLoop|run_experiment/, file);
  }
});
