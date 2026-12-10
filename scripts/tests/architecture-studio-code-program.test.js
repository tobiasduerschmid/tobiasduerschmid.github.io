// The whole-program Python printer (js/architecture-studio/code-printers/python-program.mjs): every file of a design's
// runnable program, with each handler a stub (its specification as a comment, then a raise) or the reference solution.
// The printed program is also run with python3, so that the files import one another and build a system that runs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { designsToRun } = require('./architecture-studio-code-runners/designs.js');
const { missingPlatform } = require('./architecture-studio-code-runners/python.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const codeModels = import('../../js/architecture-studio/code-model.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const program = import('../../js/architecture-studio/code-printers/python-program.mjs');

const frameworkFolder = path.resolve(__dirname, '../../js/architecture-studio/code-frameworks/python');

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The design's code model and Python naming table, as the Code view builds them. */
async function codeOf(model) {
  const { inspectArchitecture } = await engine;
  const { buildCodeModel } = await codeModels;
  const { codeNames } = await printers;
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  return { inspection, code, naming: codeNames('python', code) };
}

async function programOf(model, bodies) {
  const { printPythonProgram } = await program;
  const { inspection, code, naming } = await codeOf(model);
  return printPythonProgram(code, naming, model, { bodies, inspection });
}

const fileOf = (printed, name) => printed.files.find(file => file.path === name);

test('the stub of a handler states its specification and raises', async () => {
  const printed = await programOf(await exampleModel('relay'), 'stub');
  const decoder = fileOf(printed, 'decoder.py');
  assert.equal(decoder.readonly, false);
  assert.equal(decoder.typeId, 'Decoder');
  assert.equal(decoder.content, `from __future__ import annotations

from studio_framework import Component, Output

from events import Frame


class Decoder(Component):
    def __init__(self, **life_cycle: float | None) -> None:
        super().__init__(**life_cycle)
        self.decoded: Output[Frame] = Output(self)

    async def on_decode(self, frame: Frame) -> None:
        # Works 820 ms, sends on decoded.
        raise NotImplementedError("Decoder.on_decode is not written yet")
`);
});

test('a specification names guards in trying order, shared work, outcomes and what no guard admits', async () => {
  const { specificationComment } = await program;
  const type = { id: 'Decoder', states: ['Ready', 'Busy'], inputs: [{ id: 'decode', event: 'Frame' }],
    outputs: [{ id: 'decoded', event: 'Frame' }, { id: 'retry', event: 'Frame' }],
    handlers: [
      { input: 'decode', outcomes: [
        { probability: 0.7, durationMs: 820, emit: ['decoded'] },
        { probability: 0.3, durationMs: 820, emit: ['retry'], timers: [{ input: 'recheck', delayMs: 500 }] }] },
      { input: 'decode', state: 'Ready', requestClass: 'Priority',
        outcomes: [{ probability: 1, durationMs: 820, emit: ['decoded'], nextState: 'Busy' }] },
    ] };
  assert.deepEqual(specificationComment(type, 'decode'), [
    'In READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY.',
    'Otherwise: works 820 ms; 70 %: sends on decoded; 30 %: sends on retry and starts timer recheck in 500 ms.',
  ]);
  const guardedOnly = { ...type, handlers: [type.handlers[1]] };
  assert.deepEqual(specificationComment(guardedOnly, 'decode'), [
    'In READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY.',
    'Otherwise: the item is rejected.',
  ]);
});

test('the solution of a handler with two outcomes draws one with pick', async () => {
  const printed = await programOf(await exampleModel('relay'), 'solution');
  const forwarder = fileOf(printed, 'forwarder.py').content;
  assert.match(forwarder, /^ {8}await self\.work\(0\)\n {8}match self\.pick\(0\.8, 0\.2\):\n {12}case 0:\n {16}await self\.save\.send\(frame\)\n {12}case 1:\n {16}await self\.alert\.send\(Alert\.of\(frame\)\)\n {16}await self\.save\.send\(frame\)$/m);
  assert.doesNotMatch(forwarder, /NotImplementedError/);
});

test('the solution guards on state and request class, then works, moves, starts timers and sends', async () => {
  const printed = await programOf(await exampleModel('greenhouse-control'), 'solution');
  const bed = fileOf(printed, 'growing_bed.py').content;
  assert.match(bed, / {8}if self\.state is GrowingBedState\.DRY:\n {12}await self\.work\(0\)\n {12}await self\.dry\.send\(Dry\.of\(sample\)\)\n {8}elif self\.state is GrowingBedState\.WET:/);
  // As the engine finishes a service: the state changes and the timers start before the sends.
  assert.match(bed, / {8}await self\.work\(0\)\n {8}self\.state = GrowingBedState\.WET\n {8}self\.after\(12, self\.on_evaporate\)\n {8}await self\.watered\.send\(Applied\.of\(water\)\)/);
});

test('a renamed port renames its stub and every file that names it', async () => {
  const model = await exampleModel('relay');
  model.types.find(type => type.id === 'Decoder').inputs[0].id = 'parse';
  model.types.find(type => type.id === 'Decoder').handlers[0].input = 'parse';
  for (const connection of model.connections) connection.to = connection.to.replace(/\.decode$/, '.parse');
  const printed = await programOf(model, 'stub');
  assert.match(fileOf(printed, 'decoder.py').content,
    /async def on_parse\(self, frame: Frame\) -> None:\n {8}# Works 820 ms, sends on decoded\.\n {8}raise NotImplementedError\("Decoder\.on_parse is not written yet"\)/);
  assert.match(fileOf(printed, 'system.py').content, /decoder1\.on_parse\)/);
  for (const file of printed.files) assert.doesNotMatch(file.content, /on_decode/, file.path);
});

test('a component\'s mean time to failure and startup time are arguments of its creation', async () => {
  const printed = await programOf(await exampleModel('watched-worker'), 'stub');
  assert.match(fileOf(printed, 'system.py').content, /\.run\(Worker\(mttf_ms=20_000, startup_ms=1_000\), queue=8\)$/m);
  assert.match(fileOf(printed, 'main.py').content, /"Server": \{"slots": 2, "mttf_ms": None, "mttr_ms": None\}/);
});

test('a dispatch connection binds with its own weight, as the simulator weighs it first', async () => {
  const model = await exampleModel('relay');
  model.types.find(type => type.id === 'Receiver').routes = [{ output: 'dispatch', policy: 'weighted-random',
    weights: { 'decoder2.decode': 5 } }];
  model.connections.find(connection => connection.id === 'dispatch1').weight = 3;
  model.connections.find(connection => connection.id === 'dispatch2').weight = 4;
  const system = fileOf(await programOf(model, 'solution'), 'system.py').content;
  assert.match(system, /receiver\.dispatch\.connect\(Dispatch, decoder1\.on_decode, weight=3\)/);
  assert.match(system, /receiver\.dispatch\.connect\(Dispatch, decoder2\.on_decode, weight=4\)/);
});

test('the Code view prints every design as it did, whatever the program printer prints', async () => {
  const { printUnit } = await printers;
  const { printPythonProgram } = await program;
  for (const { name, model } of await designsToRun()) {
    const { inspection, code, naming } = await codeOf(model);
    const shown = () => code.units.map(unit => printUnit('python', unit, { naming }).text).join('\n\n');
    const before = shown();
    printPythonProgram(code, naming, model, { bodies: 'solution', inspection });
    printPythonProgram(code, naming, model, { bodies: 'stub', inspection });
    assert.equal(shown(), before, name);
    assert.doesNotMatch(before, /life_cycle|NotImplementedError|return locals|mttf_ms=|self\.work\(|self\.pick\(/, name);
  }
});

test('two types whose names differ only in case get distinct classes and files', async () => {
  const { blankModel } = await import('../../js/architecture-studio/model.mjs');
  const item = id => ({ id, event: 'Item' });
  const model = { ...blankModel(),
    types: [
      { id: 'Decoder', inputs: [item('take')], outputs: [item('out')],
        handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] }] },
      { id: 'decoder', inputs: [item('take')], outputs: [],
        handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 2, emit: [] }] }] },
    ],
    hosts: [{ id: 'Rack', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [{ id: 'first', type: 'Decoder', host: 'Rack', queue: 1 }, { id: 'second', type: 'decoder', host: 'Rack', queue: 1 }],
    connections: [{ id: 'link', from: 'first.out', to: 'second.take', mode: 'queue', delayMs: 0 }],
  };
  const printed = await programOf(model, 'stub');
  const editable = printed.files.filter(file => !file.readonly);
  assert.deepEqual(editable.map(file => [file.path, file.typeId]), [['decoder.py', 'Decoder'], ['decoder2.py', 'decoder']]);
  assert.match(fileOf(printed, 'decoder.py').content, /^class Decoder\(Component\):$/m);
  assert.match(fileOf(printed, 'decoder2.py').content, /^class Decoder2\(Component\):$/m);
  assert.match(fileOf(printed, 'system.py').content, /^from decoder2 import Decoder2$/m);
});

test('a design whose types have no handler has no file to write', async () => {
  const model = await exampleModel('relay');
  for (const type of model.types) type.handlers = [];
  const printed = await programOf(model, 'stub');
  assert.deepEqual(printed.files.filter(file => !file.readonly), []);
});

test('the program lists its fixed files, the framework and platform for the caller to fill in', async () => {
  const printed = await programOf(await exampleModel('relay'), 'stub');
  const paths = printed.files.map(file => file.path);
  for (const name of ['events.py', 'system.py', 'main.py', 'design.arch', 'studio_framework.py', 'studio_platform.py']) {
    assert.ok(paths.includes(name), name);
    assert.equal(fileOf(printed, name).readonly, true, name);
  }
  assert.equal(new Set(paths).size, paths.length);
  const { parseDesignDsl } = await engine;
  const nested = await exampleModel('nested');
  const nestedProgram = await programOf(nested, 'stub');
  assert.deepEqual(parseDesignDsl(fileOf(nestedProgram, 'design.arch').content), nested);
  assert.match(fileOf(printed, 'events.py').content, /^class Frame\(_Event\):\n {4}event: ClassVar\[str\] = "Frame"$/m);
});

test('the run finds every component the simulator measures, assemblies and tactic copies included', async () => {
  const { runNames } = await program;
  for (const { name, model } of await designsToRun()) {
    const { inspection, code, naming } = await codeOf(model);
    let names;
    try {
      names = runNames(code, naming, inspection.model);
    } catch (error) {
      assert.fail(`${name}: ${error.message}`);
    }
    assert.deepEqual(Object.keys(names.components).sort(), inspection.model.instances.map(item => item.id).sort(), name);
    for (const workload of inspection.model.workloads) {
      assert.ok(names.ports[workload.target], `${name}: ${workload.target}`);
      assert.ok(names.ports[workload.completion], `${name}: ${workload.completion}`);
    }
  }
});

/**
 * Writes the program's files, with the framework and platform and any `extra` files, into a new folder and runs
 * main.py there. `read` names files to read back after the run (null when the run left none).
 */
function runProgram(printed, { extra = [], read = [] } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-program-'));
  try {
    for (const file of [...printed.files, ...extra]) {
      const content = file.injected ? fs.readFileSync(path.join(frameworkFolder, file.path), 'utf8') : file.content;
      fs.writeFileSync(path.join(folder, file.path), content);
    }
    const run = spawnSync('python3', ['main.py'], { cwd: folder, encoding: 'utf8',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, maxBuffer: 1 << 26 });
    const left = Object.fromEntries(read.map(name => [name,
      fs.existsSync(path.join(folder, name)) ? fs.readFileSync(path.join(folder, name), 'utf8') : null]));
    return { ...run, left };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const skip = missingPlatform() ?? false;

test('a stub program stops at its first unwritten handler, naming its file and step', { skip }, async () => {
  const run = runProgram(await programOf(await exampleModel('relay'), 'stub'));
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /NotWritten: Receiver\.on_receive is not written yet\. Write it in receiver\.py \(step 1\)\./);
});

test('a run writes its comparison with the simulator to comparison.json, for the page to show as a table', { skip }, async () => {
  const { analyzeArchitecture } = await engine;
  const { expectedResults } = await import('../../js/architecture-studio/code-run-results.mjs');
  const model = await exampleModel('relay');
  const expected = { path: 'expected_results.json', content: JSON.stringify(expectedResults(model, analyzeArchitecture(model))) };
  const run = runProgram(await programOf(model, 'solution'), { extra: [expected], read: ['comparison.json'] });
  assert.equal(run.status, 0, run.stderr);
  const comparison = JSON.parse(run.left['comparison.json']);
  assert.deepEqual(comparison.tolerance, { relative: 0.1, interval: 0.95 });
  const completed = comparison.rows.find(row => row.metric === 'workloads.contact.completed');
  assert.equal(completed.verdict, 'matches');
  assert.equal(completed.expected.mean, 80);
  assert.equal(typeof completed.actual, 'number');
  for (const row of comparison.rows) assert.ok(['matches', 'differs', 'not compared'].includes(row.verdict), row.metric);
});

test('a run that stops removes the comparison of an earlier run', { skip }, async () => {
  const stale = { path: 'comparison.json', content: '{"rows": []}' };
  const run = runProgram(await programOf(await exampleModel('relay'), 'stub'), { extra: [stale], read: ['comparison.json'] });
  assert.notEqual(run.status, 0);
  assert.equal(run.left['comparison.json'], null);
});

/** Runs `script` with python3 in a folder that holds the program's files, the framework and the platform. */
function runScript(printed, script) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-program-'));
  try {
    for (const file of printed.files) {
      const content = file.injected ? fs.readFileSync(path.join(frameworkFolder, file.path), 'utf8') : file.content;
      fs.writeFileSync(path.join(folder, file.path), content);
    }
    return spawnSync('python3', ['-c', script], { cwd: folder, encoding: 'utf8',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, maxBuffer: 1 << 26 });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('events.py declares a diamond of event types parents first, each class with a method resolution order', { skip }, async () => {
  const { replyDiamond } = require('./architecture-studio-code-runners/designs.js');
  const printed = await programOf(replyDiamond(), 'stub');
  const events = fileOf(printed, 'events.py').content;
  const declared = [...events.matchAll(/^class (\w+)\((.*)\):$/gm)].map(match => `${match[1]}(${match[2]})`);
  assert.deepEqual(declared, ['_Event()', 'Upload(_Event)', 'Alert(_Event)', 'Reply(_Event)', 'Stored(Reply)',
    'Failed(Alert, Reply)', 'TimedOut(Failed)'].filter(line => line !== '_Event()'));
  const run = runScript(printed, 'import events\nprint(" ".join(each.__name__ for each in events.TimedOut.__mro__))');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), 'TimedOut Failed Alert Reply _Event object');
  // The desk's solution imports each type its guards and sends name.
  assert.match(fileOf(await programOf(replyDiamond(), 'solution'), 'desk.py').content, /^from events import Alert, Failed, Reply$/m);
});

test('a solution sends as a stated type with that type\'s of, and passes the item on where it is one of the output\'s type', async () => {
  const { replyDiamond } = require('./architecture-studio-code-runners/designs.js');
  const printed = await programOf(replyDiamond(), 'solution');
  const store = fileOf(printed, 'store.py').content;
  assert.match(store, /^ {16}await self\.reply\.send\(Stored\.of\(upload\)\)$/m);
  assert.match(store, /^ {16}await self\.reply\.send\(TimedOut\.of\(upload\)\)$/m);
  const desk = fileOf(printed, 'desk.py').content;
  assert.match(desk, /^ {8}# Only for Failed: works 3 ms, sends on done and alarm\.$/m);
  assert.match(desk, /^ {8}if isinstance\(reply, Failed\):$/m);
  assert.match(desk, /^ {12}await self\.alarm\.send\(reply if isinstance\(reply, Alert\) else Alert\.of\(reply\)\)$/m);
});

test('the runtime records carry the event type hierarchy only where the design declares one', async () => {
  const main = async id => fileOf(await programOf(await exampleModel(id), 'solution'), 'main.py').content;
  assert.match(await main('uploads'), /^ {4}"eventTypes": \[\n {8}\{"id": "SmallUpload", "parents": \["Upload"\]\},$/m);
  assert.doesNotMatch(await main('relay'), /eventTypes/);
});

for (const id of ['relay', 'nested', 'greenhouse-control', 'watched-worker', 'show-cue-call', 'notifications', 'uploads']) {
  test(`the solution program of ${id} runs its experiment and prints the results`, { skip }, async () => {
    const run = runProgram(await programOf(await exampleModel(id), 'solution'));
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^workload +completed +throughput\/s +mean latency ms +lost +availability$/m);
    assert.match(run.stdout, /^component +handled +availability +crashes +restarts$/m);
  });
}
