// The exact checks of a design's handlers (js/architecture-studio/code-run-checks.mjs and the read-only harness
// studio_checks.py): one row per alternative of every handler, in the specification's words, whose Python command runs
// the handler alone and names each difference from its specification. The commands run with python3: every reference
// solution passes them, every stub fails them as not written, and a solution mutated against its specification fails
// at least one.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { designsToRun, handlersOfOneInput } = require('./architecture-studio-code-runners/designs.js');
const { inParallel, missingPlatform, runChecks, writeProgram } = require('./architecture-studio-code-runners/python.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const codeModels = import('../../js/architecture-studio/code-model.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const program = import('../../js/architecture-studio/code-printers/python-program.mjs');
const runChecksModule = import('../../js/architecture-studio/code-run-checks.mjs');

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The design's printed program (`bodies`: stub or solution) and its handler checks. */
async function printed(model, bodies) {
  const { inspectArchitecture } = await engine;
  const { buildCodeModel } = await codeModels;
  const { codeNames } = await printers;
  const { printPythonProgram } = await program;
  const { handlerChecks } = await runChecksModule;
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const naming = codeNames('python', code);
  return { files: printPythonProgram(code, naming, model, { bodies, inspection }).files, checks: handlerChecks(code, naming) };
}

const descriptions = checks => checks.map(check => check.description);

test('a check row per alternative states the handler, its guard, its share and what it does', async () => {
  const { checks } = await printed(await handlersOfOneInput(), 'solution');
  assert.deepEqual(descriptions(checks.filter(check => check.typeId === 'Gate')), [
    'on_open in CLOSED (50 %): works 1 ms, sends on out, moves to OPEN and starts timer tick in 5 ms',
    'on_open in CLOSED (50 %): works 2 ms, sends on out and alarm, moves to OPEN',
    'on_open with an Urgent request: works 1 ms, sends on alarm',
    'on_open otherwise: the item is rejected',
    'on_tick: works 0 ms, moves to CLOSED',
  ]);
  assert.deepEqual(descriptions(checks.filter(check => check.typeId === 'Echo')), [
    'on_in in READY with a Priority request: works 1 ms, sends on out',
    'on_in otherwise: works 2 ms, sends on out',
  ]);
});

test('a check command imports the current code and calls the harness for its alternative', async () => {
  const { checks } = await printed(await handlersOfOneInput(), 'solution');
  const [first] = checks.filter(check => check.typeId === 'Gate');
  assert.match(first.command, /^from studio_checks import check_handler, fresh$/m);
  assert.match(first.command, /^Gate, GateState, Pulse, = fresh\("gate\.Gate", "gate\.GateState", "events\.Pulse"\)$/m);
  assert.match(first.command, /check_handler\(Gate, "on_open", state=GateState\.CLOSED, request_class=None,\s+alternative=0, event=Pulse/);
  assert.match(first.command, /"draws": \[0\.5, 0\.5\]/);
  assert.match(first.command, /"timers": \[\("on_tick", "tick", 5\)\]/);
  // The guarded handler tried after the state's: under a state where the first does not hold.
  const urgent = checks.find(check => check.description.startsWith('on_open with an Urgent'));
  assert.match(urgent.command, /state=GateState\.OPEN, request_class="Urgent"/);
});

test('a renamed port renames its checks, and a changed outcome changes what they expect', async () => {
  const model = await exampleModel('relay');
  const decoder = model.types.find(type => type.id === 'Decoder');
  decoder.inputs[0].id = 'parse';
  decoder.handlers[0].input = 'parse';
  decoder.handlers[0].outcomes[0].durationMs = 640;
  for (const connection of model.connections) connection.to = connection.to.replace(/\.decode$/, '.parse');
  const { checks } = await printed(model, 'stub');
  const mine = checks.filter(check => check.typeId === 'Decoder');
  assert.deepEqual(descriptions(mine), ['on_parse: works 640 ms, sends on decoded']);
  assert.match(mine[0].command, /check_handler\(Decoder, "on_parse",/);
  assert.match(mine[0].command, /"works_ms": 640/);
});

const skip = missingPlatform() ?? false;

/** Runs the checks of each design's program, in parallel; resolves `[{ name, results }]`. */
async function checked(designs, bodies) {
  return inParallel(designs, async ({ name, model, files, checks }) => {
    const ofProgram = files && checks ? { files, checks } : await printed(model, bodies);
    const folder = writeProgram(ofProgram.files);
    try {
      return { name, results: await runChecks(folder, checks ?? ofProgram.checks) };
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
}

test('every reference solution passes every check of its design', { skip }, async () => {
  const runs = await checked(await designsToRun(), 'solution');
  assert.ok(runs.reduce((sum, run) => sum + run.results.length, 0) > 300);
  for (const { name, results } of runs) {
    assert.deepEqual(results.filter(result => !result.passed), [], name);
  }
});

test('every stub fails every check of its type as not written yet', { skip }, async () => {
  const { studioExamples } = await examples;
  const runs = await checked(studioExamples.map(({ id, model }) => ({ name: id, model: structuredClone(model) })), 'stub');
  for (const { name, results } of runs) {
    for (const result of results) {
      assert.equal(result.passed, false, `${name}: ${result.description}`);
      assert.match(result.message, /^\w+\.on_\w+ is not written yet\.$/, `${name}: ${result.description}`);
    }
  }
});

/**
 * Ways to break a handler against its specification, each applied to the first handler it applies to: a send on the
 * wrong output, a wrong next state, a wrong processing time, the weights of two different outcomes swapped, and a
 * missing branch (a guarded handler of an input with several, or else the last outcome of a handler with several, its
 * share given to the first). Each
 * changes the design the solution is printed from, never the design the checks are written from.
 */
const mutations = {
  'wrong output': (type, handler) => {
    const outcome = handler.outcomes.find(each => each.emit.length);
    const other = outcome && type.outputs.find(port => !outcome.emit.includes(port.id));
    if (!other) return false;
    outcome.emit[0] = other.id;
    return true;
  },
  // Where the state it ends in is known: a move, or no move under a state guard (a move to the guard's state is none).
  'wrong next state': (type, handler) => {
    const outcome = handler.outcomes[0];
    const ends = outcome?.nextState ?? handler.state;
    const other = ends !== undefined && (type.states ?? []).find(state => state !== ends);
    if (!other) return false;
    outcome.nextState = other;
    return true;
  },
  'wrong time': (_, handler) => {
    if (!handler.outcomes.length) return false;
    handler.outcomes[0].durationMs += 1;
    return true;
  },
  'swapped weights': (_, handler) => {
    const [first, second] = handler.outcomes;
    if (!second || first.probability === second.probability) return false;
    [first.probability, second.probability] = [second.probability, first.probability];
    return true;
  },
  'missing branch': (type, handler) => {
    const others = type.handlers.filter(each => each !== handler && each.input === handler.input);
    if (others.length && (handler.state !== undefined || handler.requestClass !== undefined)) {
      type.handlers.splice(type.handlers.indexOf(handler), 1);
      return true;
    }
    if (handler.outcomes.length < 2) return false;
    handler.outcomes[0].probability += handler.outcomes.pop().probability;
    return true;
  },
};

/** The design with `mutate` applied to its first handler it applies to, and that handler's type; null for none. */
function mutated(model, mutate) {
  const copy = structuredClone(model);
  for (const type of copy.types) {
    for (const handler of type.handlers ?? []) {
      if (mutate(type, handler)) return { model: copy, typeId: type.id };
    }
  }
  return null;
}

/**
 * What a failed check of each kind of mutant names: the difference, in a sentence that sets what the handler did
 * against what the specification says. A missing branch shows as whatever the remaining code does instead.
 */
const named = {
  'wrong output': /(^|\. )Sent on .+; the specification sends on /,
  'wrong next state': /(^|\. )(Stayed in|Moved to) \w+; the specification (moves to|stays in) \w+\./,
  'wrong time': /(^|\. )Worked [\d.]+ ms; the specification works [\d.]+ ms\./,
  'swapped weights': /(^|\. )Drew pick\(.*\); the specification draws pick\(.*\)\./,
  'missing branch': /(^|\. )(Worked|Drew|Sent|Stayed in|Moved to|Started) .+; the specification /,
};

test('a solution that differs from its specification fails at least one check, which names the difference', { skip }, async () => {
  const { studioExamples } = await examples;
  const designs = [...studioExamples.map(({ id, model }) => ({ name: id, model })), { name: 'several handlers', model: await handlersOfOneInput() }];
  const mutants = [];
  for (const { name, model } of designs) {
    const { checks } = await printed(model, 'solution');
    for (const [kind, mutate] of Object.entries(mutations)) {
      const found = mutated(model, mutate);
      if (!found) continue;
      const { files } = await printed(found.model, 'solution');
      mutants.push({ name: `${name}: ${kind}`, kind, files, checks: checks.filter(check => check.typeId === found.typeId) });
    }
  }
  assert.deepEqual(new Set(mutants.map(mutant => mutant.kind)), new Set(Object.keys(mutations)));
  const kinds = new Map(mutants.map(mutant => [mutant.name, mutant.kind]));
  for (const { name, results } of await checked(mutants)) {
    const failed = results.filter(result => !result.passed);
    assert.ok(failed.some(result => named[kinds.get(name)].test(result.message)),
      `${name}: no failed check names the difference: ${JSON.stringify(failed.map(result => result.message))}`);
  }
});

test('a check of a rule for an event type delivers an event of that type, and states the type it sends', async () => {
  const { replyDiamond } = require('./architecture-studio-code-runners/designs.js');
  const { checks } = await printed(replyDiamond(), 'solution');
  assert.deepEqual(descriptions(checks), [
    'on_save (75 %): works 4 ms, sends reply as Stored',
    'on_save (25 %): works 9 ms, sends reply as TimedOut',
    'on_answer only for Failed: works 3 ms, sends on done and alarm',
    'on_answer otherwise: works 2 ms, sends on done and alarm',
  ]);
  const [, , failed, other] = checks;
  assert.match(failed.command, /^Desk, Failed, = fresh\("desk\.Desk", "events\.Failed"\)$/m);
  assert.match(failed.command, /alternative=0, event=Failed, expected=/);
  assert.match(failed.command, /"sends": \[\("done", "done", "Failed"\), \("alarm", "alarm", "Failed"\)\]/,
    'a Failed passes on as itself, on a Reply output and on an Alert output alike');
  assert.match(other.command, /alternative=0, event=Reply, expected=/);
  assert.match(other.command, /"sends": \[\("done", "done", "Reply"\), \("alarm", "alarm", "Alert"\)\]/,
    'a Reply is no Alert, so the other rule sends a new Alert');
});

test('a solution that sends the output\'s type where its specification sends a stated type fails, naming both types', { skip }, async () => {
  const { replyDiamond } = require('./architecture-studio-code-runners/designs.js');
  const model = replyDiamond();
  const { checks } = await printed(model, 'solution');
  const plain = replyDiamond();
  for (const outcome of plain.types.find(type => type.id === 'Store').handlers[0].outcomes) delete outcome.emitAs;
  const { files } = await printed(plain, 'solution');
  const [{ results }] = await checked([{ name: 'sends a Reply', files, checks: checks.filter(check => check.typeId === 'Store') }]);
  assert.deepEqual(results.map(result => result.message), [
    'Sent a Reply on reply; the specification sends a Stored.',
    'Sent a Reply on reply; the specification sends a TimedOut.',
  ]);
});
