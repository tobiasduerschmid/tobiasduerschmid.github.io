// Agreement of the Python platform with the Studio's simulator: every design the Studio offers to run (each example,
// each tactic applied to it, the special designs, and designs that each use one thing the simulator models that no
// example uses) runs with the reference solution of every handler on the
// simulated platform (studio_platform.py, in python3), and every metric the simulator's results compare matches
// within the tolerance (code-run-results.mjs, `tolerance`). This keeps the platform from drifting from the engine. A
// design with an inline routing policy is the one exception: its run stops with the policy's own message.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { designsToRun, engineFeatureDesigns } = require('./architecture-studio-code-runners/designs.js');
const { inParallel, missingPlatform, runIn, writeProgram } = require('./architecture-studio-code-runners/python.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const codeModels = import('../../js/architecture-studio/code-model.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const program = import('../../js/architecture-studio/code-printers/python-program.mjs');
const runResults = import('../../js/architecture-studio/code-run-results.mjs');
const routing = import('../../js/architecture-studio/code-routing.mjs');

/**
 * The designs the engine refuses to run, so that the Studio does not offer to write and run them, each with the
 * reason: the replicas of greenhouse-control land on a host no network link reaches, and the other three are built for
 * a printing rule and have no workload.
 */
const refused = {
  'greenhouse-control + replicate-and-distribute on sensor': 'No physical network path',
  'greenhouse-control + replicate-and-distribute on plant': 'No physical network path',
  'greenhouse-control + replicate-and-distribute on controller': 'No physical network path',
  'greenhouse-control + replicate-and-distribute on actuator': 'No physical network path',
  'nested with host roles bound in the other order': 'Add at least one workload',
  'types named Component and Pipe': 'Add at least one workload',
  'several handlers for one input': 'Add at least one workload',
};

/** Runs main.py's experiment as main.py does and prints the comparison rows. */
const compared = `
import json
from pathlib import Path
import main
from studio_platform import compare
results = main.run_design()
print(json.dumps({"results": results, "rows": compare(json.loads(Path("expected_results.json").read_text()), results)}))
`;

/** Each design the engine runs, with its reference solution program and the simulator's expected results. */
async function runnableDesigns() {
  const { analyzeArchitecture, inspectArchitecture, validateArchitecture } = await engine;
  const { buildCodeModel } = await codeModels;
  const { codeNames } = await printers;
  const { printPythonProgram } = await program;
  const { expectedResults } = await runResults;
  const { hasInlinePolicy } = await routing;
  const designs = [];
  for (const { name, model } of [...await designsToRun(), ...await engineFeatureDesigns()]) {
    if (validateArchitecture(model, { forRun: true }).length) continue;
    const inspection = inspectArchitecture(model);
    const code = buildCodeModel(model, inspection);
    const { files } = printPythonProgram(code, codeNames('python', code), model, { bodies: 'solution', inspection });
    const expected = expectedResults(model, analyzeArchitecture(model));
    designs.push({ name, files, expected, inlinePolicy: (model.types ?? []).some(hasInlinePolicy) });
  }
  return designs;
}

const shown = value => (typeof value === 'number' ? Number(value.toPrecision(5)) : value);

test('the designs the engine refuses to run are only the known ones', async () => {
  const { validateArchitecture } = await engine;
  const found = {};
  for (const { name, model } of await designsToRun()) {
    const issues = validateArchitecture(model, { forRun: true });
    if (issues.length) found[name] = issues[0].message;
  }
  assert.deepEqual(Object.keys(found).sort(), Object.keys(refused).sort());
  for (const [name, reason] of Object.entries(refused)) assert.ok(found[name].startsWith(reason), `${name}: ${found[name]}`);
});

const skip = missingPlatform() ?? false;

test('every design the Studio runs matches the simulator on every compared metric', { skip }, async () => {
  const designs = await runnableDesigns();
  const runs = await inParallel(designs, async ({ name, files, expected, inlinePolicy }) => {
    const folder = writeProgram(files, { 'expected_results.json': JSON.stringify(expected) });
    try {
      return { name, inlinePolicy, run: await runIn(folder, compared) };
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
  let comparedRows = 0;
  const differs = {};
  for (const { name, inlinePolicy, run } of runs) {
    if (inlinePolicy) {
      assert.notEqual(run.status, 0, `${name}: the run did not stop`);
      assert.match(run.stderr, /NotImplementedError: \w+\.choose is an inline routing policy, which this run does not model/, name);
      continue;
    }
    assert.equal(run.status, 0, `${name}: ${run.stderr}`);
    const { results, rows } = JSON.parse(run.stdout);
    assert.equal(results.stoppedEarly, false, `${name}: the run stopped early at its event budget`);
    if (name === 'relay routed by sampled telemetry') {
      assert.ok(rows.length > 0 && rows.every(row => row.verdict === 'not compared' && /sampled telemetry/.test(row.reason)), name);
    }
    const judged = rows.filter(row => row.verdict !== 'not compared');
    comparedRows += judged.length;
    const differing = judged.filter(row => row.verdict !== 'matches').map(row =>
      `${row.metric}: simulator ${shown(row.expected.mean)} (${shown(row.expected.low)} to ${shown(row.expected.high)}), python ${shown(row.actual)}`);
    if (differing.length) differs[name] = differing;
  }
  assert.deepEqual(differs, {});
  assert.ok(runs.some(run => run.inlinePolicy), 'no design with an inline routing policy ran');
  // Event types: the arrival mix, sizes by type, rules by type, sends as a type, the completion type, the type a timer
  // carries, and a join's type where the branches have no one join.
  for (const name of ['uploads', 'replies whose event types form a diamond', 'a timer that carries the type of the upload it was set for',
    'a join whose branches have no one join']) assert.ok(runs.some(run => run.name === name), `${name} did not run`);
  assert.ok(comparedRows > 1000, `only ${comparedRows} metrics were compared`);
});
