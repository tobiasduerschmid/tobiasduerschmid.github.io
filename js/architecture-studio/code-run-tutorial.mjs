// The tutorial in which a student writes a design's handlers and runs the whole system: the configuration the tutorial
// runtime (`TutorialCode`, js/tutorial-code.js) starts with, built from the design and the engine's results for it.
// One step per component type that has handlers, in the design's order, each opening the type's file with its
// handlers' checks; then "Run the system", whose check runs the experiment and compares it with the simulator. Every
// step holds the whole program, so Run always runs `main.py`. Also: the id the tutorial saves its work under, which
// follows only what the generated code depends on, and the work an earlier tutorial of the design can carry over.
// Pure: no DOM, no storage; the page that hosts the tutorial supplies the Python sources and the engine's results.
import { inspectArchitecture } from './analysis.mjs';
import { buildCodeModel } from './code-model.mjs';
import { hasInlinePolicy } from './code-routing.mjs';
import { codeNames } from './code-printers/index.mjs';
import { printPythonProgram } from './code-printers/python-program.mjs';
import { chosenHandlers, inputMethods, membersOfKind } from './code-printers/printer-parts.mjs';
import { handlerChecks } from './code-run-checks.mjs';
import { expectedResults, shownNumber } from './code-run-results.mjs';
import { handlerSpec, specificationLines } from './code-specification.mjs';

/** Every generated tutorial's id starts with this; the rest is the digest of what its code depends on. */
export const runTutorialPrefix = 'architecture-studio-run-';

/** What the worker runs once it starts, so that `main.py` and the checks import the program's modules. */
const importableFolder = "import sys; sys.path.insert(0, '/tutorial')";
const runFile = 'main.py';
const finalTitle = 'Run the system';

/**
 * The parts of a design its generated code depends on: the component types with their ports, states and handlers
 * (and so the event types), the event type hierarchy, the connector types, and the wiring. Not the title, the hosts'
 * parameters, the network, the workloads or the experiment, which the student's code never names.
 */
const codeKeys = ['types', 'instances', 'connections', 'connectorTypes', 'connectorInstances', 'assemblies',
  'assemblyLibrary', 'styleClaims', 'tacticApplications', 'eventTypes'];

/** JSON with every object's keys in order, so that equal values give equal text. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter(key => value[key] !== undefined)
      .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** A short, stable digest of a text (cyrb53: two 32-bit lanes mixed into 53 bits), in base 36. */
function digest(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const code = text => `<code>${escapeHtml(text)}</code>`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;

// The program of a design, printed once per design document: the page asks for the id, the signatures and the
// tutorial of the same design.
const programs = new WeakMap();

/**
 * The design's runnable program: its files with stubs and with solutions, its handler checks, and, for each component
 * type that has handlers, in design order, the type's file and class unit.
 */
function runProgram(model) {
  if (!programs.has(model)) {
    const inspection = inspectArchitecture(model);
    const codeModel = buildCodeModel(model, inspection);
    const naming = codeNames('python', codeModel);
    const print = bodies => printPythonProgram(codeModel, naming, model, { bodies, inspection }).files;
    const stubs = print('stub');
    const solutions = new Map(print('solution').map(file => [file.path, file.content]));
    const units = new Map(codeModel.units.filter(unit => unit.kind === 'component-class').map(unit => [unit.target.id, unit]));
    const writable = stubs.filter(file => file.typeId && !file.readonly)
      .map(file => ({ file, unit: units.get(file.typeId), type: typeOf(model, inspection, file.typeId) }));
    programs.set(model, { stubs, solutions, writable, naming, checks: handlerChecks(codeModel, naming) });
  }
  return programs.get(model);
}

/** A component type as the design defines it; a type a tactic added is defined in the executable design. */
const typeOf = (model, inspection, typeId) => (model.types ?? []).find(type => type.id === typeId)
  ?? (inspection.model.types ?? []).find(type => type.id === typeId);

/**
 * The id a design's tutorial saves its work under (`tutorial-progress-<id>`): the prefix and a digest of what the
 * generated code depends on, so that moving a box, renaming the design or changing the experiment keeps the work.
 * @param {object} model The design document.
 * @returns {string}
 */
export function runTutorialId(model) {
  return `${runTutorialPrefix}${digest(canonical(Object.fromEntries(codeKeys.map(key => [key, model[key]]))))}`;
}

/**
 * A digest of each editable type file's type, by the file's path: equal when the type's ports, states and handlers
 * are, so that a later tutorial of the design can carry the file's work over.
 * @param {object} model
 * @returns {Record<string, string>}
 */
export function typeSignatures(model) {
  return Object.fromEntries(runProgram(model).writable
    .map(({ file, type }) => [file.path, digest(canonical({ path: file.path, type }))]));
}

/**
 * The work of an earlier tutorial of a design that carries over to the design as it is now: the saved file of every
 * component type that did not change. Every other editable file starts from its new stub.
 * @param {{ types: Record<string, string>, files: Record<string, { content: string }> }} previous The earlier
 *   tutorial's `typeSignatures` and its saved files, as the tutorial runtime saves them.
 * @param {object} model The design as it is now.
 * @returns {{ files: Record<string, string>, carried: string[], regenerated: string[] }} The carried files' contents
 *   by path, and the editable files carried over and started afresh, in step order.
 */
export function carriedFiles(previous, model) {
  const signatures = typeSignatures(model);
  const result = { files: {}, carried: [], regenerated: [] };
  for (const [path, signature] of Object.entries(signatures)) {
    const saved = previous.files?.[path];
    if (previous.types?.[path] === signature && typeof saved?.content === 'string') {
      result.files[path] = saved.content;
      result.carried.push(path);
    } else {
      result.regenerated.push(path);
    }
  }
  return result;
}

/** The ports and states of a type's class, as its code names them. */
function portsAndStates(unit, naming) {
  const typeId = unit.target.id;
  const inputs = inputMethods(unit).map(({ port }) => `Input ${code(port.data.input)} takes ${
    code(naming.eventName(port.data.event))}: write ${code(naming.handlerFor(typeId, port.data.input))}.`);
  const outputs = membersOfKind(unit, 'output').map(({ data }) => `Output ${code(data.port)} sends ${
    code(naming.eventName(data.event))}: ${code(`self.${naming.outputName(typeId, data.port)}`)}.`);
  const states = membersOfKind(unit, 'state').map(({ data }) => `${
    code(`${naming.stateEnumName(typeId)}.${naming.constantName(typeId, data.state)}`)}${data.initial ? ' (initial)' : ''}`);
  return [
    '<h3>Ports</h3>', list([...inputs, ...outputs]),
    ...(states.length ? ['<h3>States</h3>', `<p>${states.join(', ')}</p>`] : []),
  ].join('');
}

/** Each handled input's method with its specification, one line per handler the engine can choose. */
function handlerChecklist(unit, naming) {
  const typeId = unit.target.id;
  const constantOf = state => naming.constantName(typeId, state);
  return ['<h3>Handlers</h3>', ...inputMethods(unit).map(method => `<p>${
    code(naming.handlerFor(typeId, method.port.data.input))}</p>${
    list(specificationLines(chosenHandlers(method).map(handlerSpec), constantOf).map(escapeHtml))}`)].join('');
}

/** How a handler is written, explained once, on the first step. */
const idiom = `<h3>How a handler is written</h3>
<p>Fill in all the behaviors the design needs. Each step is one component type: replace the <code>raise</code> of
each of its handlers with code that does what the comment above it specifies. The Run button runs <code>main.py</code>, the
whole design on a simulated clock; it stops at the first handler that is not written yet and names its file and
step. Test My Work checks each handler of the step exactly against its specification.</p>
<ul>
<li><code>await self.work(820)</code>: the processing time, in simulated milliseconds.</li>
<li><code>match self.pick(0.7, 0.3):</code> with <code>case 0:</code> and <code>case 1:</code>: a weighted choice
among outcomes. A handler with one outcome draws nothing.</li>
<li><code>await self.decoded.send(frame)</code>: a send on an output. For an output of another event type, send a new
event of the same request: <code>Alert.of(frame)</code>.</li>
<li><code>self.state = DecoderState.BUSY</code>: a state change.</li>
<li><code>self.after(500, self.on_recheck)</code>: a timer that delivers to an input.</li>
<li>A guard on the state or the request class: <code>if self.state is DecoderState.READY and
frame.request_class == "Priority":</code>. Several handlers of one input are branches of one method, tried in the
specification's order.</li>
</ul>
<p>For example, a handler specified as "In READY with a Priority request: works 820 ms, sends on decoded, moves to
BUSY. Otherwise: works 820 ms; 70 %: sends on decoded; 30 %: sends on retry and starts timer recheck in 500 ms." is
written as:</p>
<pre><code>async def on_decode(self, frame: Frame) -&gt; None:
    if self.state is DecoderState.READY and frame.request_class == "Priority":
        await self.work(820)
        self.state = DecoderState.BUSY
        await self.decoded.send(frame)
    else:
        await self.work(820)
        match self.pick(0.7, 0.3):
            case 0:
                await self.decoded.send(frame)
            case 1:
                self.after(500, self.on_recheck)
                await self.retry.send(frame)</code></pre>`;

/**
 * How a design's event types are written, explained after the idiom where the design declares a hierarchy: a rule for
 * a type tests the item with `isinstance`, and a send as a type makes a new event of it.
 */
const eventTypeIdiom = `<h3>Event types</h3>
<p>The design's event types are classes in <code>events.py</code>, and a type inherits from its parents.</p>
<ul>
<li>A rule for an event type: <code>if isinstance(reply, Failed):</code>, which holds for a Failed and for each of its
subtypes, such as a TimedOut.</li>
<li>A send as an event type: <code>await self.reply.send(TimedOut.of(upload))</code>, a new event of that type for
the same request.</li>
</ul>`;

/** The idiom a design's first step explains: the handler vocabulary, and its event types where it declares them. */
const idiomOf = model => (model.eventTypes?.length ? idiom + eventTypeIdiom : idiom);

/** The range in which a run's value matches the simulator's estimate, as `compare` in studio_platform.py judges it. */
function accepted({ mean, low, high }, relative) {
  const slack = Math.abs(mean) * relative;
  return [Math.min(low, mean - slack), Math.max(high, mean + slack)];
}

/** The simulator's results as a table, and the metrics it does not compare with their reasons. */
function expectedTable(expected) {
  const rows = ['workloads', 'instances'].flatMap(kind => Object.entries(expected[kind])
    .flatMap(([subject, metrics]) => Object.entries(metrics).map(([name, estimate]) => {
      const [from, to] = accepted(estimate, expected.tolerance.relative);
      return `<tr><th scope="row">${code(`${kind}.${subject}.${name}`)}</th><td>${shownNumber(estimate.mean)}</td><td>${
        shownNumber(from)} to ${shownNumber(to)}</td></tr>`;
    })));
  const table = rows.length ? `<table><caption>The simulator's results for this design's experiment</caption>
<thead><tr><th scope="col">Metric</th><th scope="col">Simulator</th><th scope="col">A run matches from</th></tr></thead>
<tbody>${rows.join('')}</tbody></table>` : '';
  const skipped = expected.notCompared.length ? `<h3>Not compared</h3>${list(expected.notCompared
    .map(({ metric, reason }) => `${code(metric)}: ${escapeHtml(reason)}`))}` : '';
  return table + skipped;
}

/** Test my work of the final step: the experiment run again on the student's code, every compared metric judged. */
const runCheck = {
  description: 'The run covers the whole experiment, and every compared metric matches the simulator',
  command: `import json
import sys
if "/tutorial" not in sys.path:
    sys.path.insert(0, "/tutorial")
from pathlib import Path
from studio_checks import fresh
from studio_platform import STOPPED_EARLY, compare
run_design, = fresh("main.run_design")
results = run_design()
assert not results["stoppedEarly"], STOPPED_EARLY
rows = compare(json.loads(Path("/tutorial/expected_results.json").read_text()), results)
differing = [row["metric"] for row in rows if row["verdict"] == "differs"]
assert not differing, "These metrics differ from the simulator: " + ", ".join(differing)
`,
};

/**
 * The final step's instructions and checks: every handler check, since a type file stays editable here after its own
 * step passed, then the run's comparison, unless the design has an unmodeled policy.
 */
function finalStep(model, expected, checks, experiment) {
  const inline = (model.types ?? []).some(hasInlinePolicy);
  const intro = `<p>The Run button runs the design's experiment on your code: ${experiment.replications} runs of ${
    experiment.horizonMs} simulated milliseconds each, from seed ${experiment.seed}. It prints each workload's and
each component's numbers, then compares them with the simulator's: a metric matches within the simulator's
${Math.round(expected.tolerance.interval * 100)} % interval or within ${Math.round(expected.tolerance.relative * 100)} %
of its mean, whichever is wider. Each row says "matches", "differs" or "not compared", with its reason.</p>`;
  const handlerTests = checks.map(({ description, command }) => ({ description, command }));
  if (inline) {
    return {
      instructionsHTML: `${intro}<p>This design has an inline routing policy, which this run does not model: the run
stops at the policy, and nothing is compared. Test My Work runs every handler's check instead.</p>`,
      tests: handlerTests,
    };
  }
  return {
    instructionsHTML: `${intro}<p>Test My Work checks every handler again, then runs the experiment and passes when
every compared metric matches.</p>${expectedTable(expected)}`,
    tests: [...handlerTests, runCheck],
  };
}

const fileLanguage = path => ({ arch: 'plaintext', json: 'json', py: 'python' })[path.split('.').at(-1)];

/**
 * The configuration of a design's tutorial, without what the page that hosts it adds (the worker's and the pop-outs'
 * URLs, instructor mode).
 * @param {object} model The design document; `validateArchitecture(model, { forRun: true })` reports no errors.
 * @param {import('./contracts.ts').AnalysisResult} analysis `analyzeArchitecture(model)`.
 * @param {{ frameworkSource: string, platformSource: string, checksSource: string }} sources The read-only Python
 *   files of js/architecture-studio/code-frameworks/python/.
 */
export function buildRunTutorial(model, analysis, { frameworkSource, platformSource, checksSource }) {
  const { stubs, solutions, writable, naming, checks } = runProgram(model);
  const expected = expectedResults(model, analysis);
  const injected = { 'studio_framework.py': frameworkSource, 'studio_platform.py': platformSource };
  const files = [
    ...stubs.map(file => ({ path: file.path, content: file.injected ? injected[file.path] : file.content,
      readonly: file.readonly })),
    { path: 'studio_checks.py', content: checksSource, readonly: true },
    { path: 'expected_results.json', content: `${JSON.stringify(expected, null, 2)}\n`, readonly: true },
  ].map(file => ({ ...file, language: fileLanguage(file.path) }));
  const solutionOf = path => ({ path, content: solutions.get(path), language: 'python' });
  const steps = writable.map(({ file, unit }, index) => ({
    title: `Write ${naming.typeName(file.typeId)}`,
    instructionsHTML: [
      `<p>Write the handlers of ${code(naming.typeName(file.typeId))} in ${code(file.path)}.</p>`,
      ...(index === 0 ? [idiomOf(model)] : []),
      portsAndStates(unit, naming),
      handlerChecklist(unit, naming),
    ].join(''),
    files,
    open_file: file.path,
    run_file: runFile,
    tests: checks.filter(row => row.typeId === file.typeId).map(({ description, command }) => ({ description, command })),
    solution: { files: [solutionOf(file.path)] },
  }));
  const final = finalStep(model, expected, checks, analysis.experiment);
  steps.push({
    title: finalTitle,
    instructionsHTML: (steps.length ? '' : idiomOf(model)) + final.instructionsHTML,
    files,
    open_file: runFile,
    run_file: runFile,
    tests: final.tests,
    solution: { files: writable.map(({ file }) => solutionOf(file.path)) },
  });
  return {
    backend: 'pyodide',
    tutorialId: runTutorialId(model),
    tutorialTitle: `Write and run: ${model.title}`,
    steps,
    setupCommands: [importableFolder],
    requireTests: true,
    autosaveType: 'files',
    resetType: 'files',
    disableQuiz: true,
    debugger: true,
    debuggerOptions: {},
    linter: true,
    fileTree: true,
    // The runtime's opt-in Pyodide options (tutorial-authoring skill §3.1): Run writes every edited type file first,
    // a failed check shows what differed, and Stop names the handler it interrupts.
    syncFilesOnRun: true,
    testDetails: true,
    interruptibleRuns: true,
    run_label: 'Run',
  };
}
