// The whole-program Python printer: every file of a design's runnable program, so that a student writes each handler
// and runs the whole system on the simulated platform. A component type's class, the system's wiring, and the
// assembly, connector and policy classes are printed as the Code view prints them (python.mjs), with their imports;
// only what running needs differs: each input port's method is a stub (its specification as a comment, then a raise)
// or the reference solution, a component's life-cycle times are arguments of its creation, and the wiring returns its
// occurrences. Beside them: the event types (`events.py`), the authored design (`design.arch`), and
// `main.py`, which runs the experiment, compares its results with the simulator's and writes that comparison to
// `comparison.json` for the page to show as a table. The framework and the platform
// are listed for the caller to fill in. Names come from the design's naming table; files are named as the Code view's
// Files list names them.
import { printDesignDsl } from '../studio-dsl.mjs';
import { frameworkClassNames } from '../code-framework.mjs';
import { unhandledTimerComment } from '../code-comments.mjs';
import { handlerSpec, specificationLines } from '../code-specification.mjs';
import { portTarget } from '../code-targets.mjs';
import { elementLink } from './line-writer.mjs';
import { codeFileName, placeholderEvent, unique } from './naming.mjs';
import { arrivingAt, chosenHandlers, membersOfKind, methodOrigin, printWorkloads, stateLink } from './printer-parts.mjs';
import { printPython, pythonLiteral, pythonSent } from './python.mjs';

export { specificationComment } from '../code-specification.mjs';

/**
 * @typedef {{ path: string, content: string, readonly: boolean, typeId?: string, injected?: boolean }} ProgramFile
 * A file of the program. `typeId` names the component type whose class it holds; `injected` marks a file whose content
 * the caller supplies (the framework and the platform), which is empty here.
 */

/** The files every program has besides the design's own classes, and the modules a design file must not hide. */
const fixedFiles = { events: 'events', system: 'system', main: 'main', design: 'design.arch',
  framework: 'studio_framework', platform: 'studio_platform' };

/** The module of the design's event types. */
export const eventsModule = fixedFiles.events;
const reservedModules = [...Object.values(fixedFiles).map(name => name.replace(/\.arch$/, '')), 'studio_checks',
  'expected_results', '__future__', 'abc', 'asyncio', 'builtins', 'codecs', 'collections', 'contextlib', 'contextvars',
  'copy', 'dataclasses', 'enum', 'functools', 'heapq', 'inspect', 'io', 'itertools', 'js', 'json', 'keyword', 'logging',
  'math', 'numbers', 'operator', 'os', 'pathlib', 'pyodide', 'random', 're', 'selectors', 'signal', 'socket', 'string',
  'sys', 'threading', 'time', 'traceback', 'types', 'typing', 'warnings', 'weakref'];

const frameworkNames = new Set(Object.values(frameworkClassNames));

/** A number as Python source, with digits grouped by `_` from 1,000 up, such as `20_000`. */
export function pythonNumber(value) {
  if (!Number.isInteger(value) || Math.abs(value) < 1000 || Math.abs(value) >= 1e21) return pythonLiteral(value);
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '_');
}

const about = member => ({ member: member.id, origin: member.origin });


/** The statement a method that is not written yet runs, such as `raise NotImplementedError("Decoder.on_decode …")`. */
export const unwrittenStatement = (className, method) => `raise NotImplementedError("${className}.${method} is not written yet")`;

/**
 * What one outcome does after its processing time, as statements at `depth`, in the order the engine finishes a
 * service (simulator.ts, `finishService`): its state move, its timers, then its sends in the design's order, each
 * passing the item on, or a new event for the same request of the type it sends as (the outcome's stated type, else
 * the output's). Returns how many statements it wrote.
 */
function printEffects(out, handler, outcome, depth, param, scope) {
  const { naming, typeId } = scope;
  const at = about(handler);
  let statements = 0;
  if (outcome.nextState !== undefined) {
    statements += 1;
    out.line(depth, [`self.state = ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, outcome.nextState)], at);
  }
  for (const timer of outcome.timers) {
    const method = naming.handlerFor(typeId, timer.input);
    if (method) statements += 1;
    out.line(depth, method ? [`self.after(${pythonNumber(timer.delayMs)}, self.`,
      elementLink(method, portTarget('input', typeId, timer.input)), ')'] : [`# ${unhandledTimerComment(timer)}`], at);
  }
  for (const port of outcome.emit) {
    const argument = pythonSent(outcome.sent[port], param, naming, name => `${name}.of(${param})`);
    out.line(depth, ['await self.', elementLink(naming.outputName(typeId, port), portTarget('output', typeId, port)),
      `.send(${argument})`], at);
  }
  return statements + outcome.emit.length;
}

/**
 * One handler's solution at `depth`: its processing time, then its effects; several outcomes are a `match` on the
 * platform's weighted draw, `self.pick`, with the processing time before it when every outcome shares it.
 */
function printSolution(out, handler, depth, param, scope) {
  const outcomes = handler.data.alternatives;
  const at = about(handler);
  const work = (ms, level) => out.line(level, [`await self.work(${pythonNumber(ms)})`], at);
  if (!outcomes.length) {
    out.line(depth, ['pass'], at);
    return;
  }
  if (outcomes.length === 1) {
    work(outcomes[0].durationMs, depth);
    printEffects(out, handler, outcomes[0], depth, param, scope);
    return;
  }
  const shared = outcomes.every(outcome => outcome.durationMs === outcomes[0].durationMs);
  if (shared) work(outcomes[0].durationMs, depth);
  out.line(depth, [`match self.pick(${outcomes.map(outcome => pythonLiteral(outcome.probability)).join(', ')}):`], at);
  outcomes.forEach((outcome, index) => {
    out.line(depth + 1, [`case ${index}:`], at);
    if (!shared) work(outcome.durationMs, depth + 2);
    const statements = printEffects(out, handler, outcome, depth + 2, param, scope);
    if (shared && !statements) out.line(depth + 2, ['pass'], at);
  });
}

/**
 * An input port's whole method in a runnable program: its signature, the workloads arriving there, its specification,
 * then a stub's raise or the solution, which tries the handlers in the engine's order as the Code view does.
 */
const methodPrinter = bodies => (out, method, scope, param, syntax) => {
  const { port } = method;
  const { naming, typeId } = scope;
  out.line(1, syntax.signature(port, param), { member: port.id, origin: methodOrigin(method), marked: true });
  printWorkloads(out, 2, arrivingAt(scope.workloads, port.data.input), 'arrives', naming);
  const chosen = chosenHandlers(method);
  const constantOf = state => naming.constantName(typeId, state);
  for (const line of specificationLines(chosen.map(handlerSpec), constantOf)) out.remark(2, [line], about(port));
  if (bodies === 'stub') {
    out.line(2, [unwrittenStatement(naming.typeName(typeId), naming.handlerFor(typeId, port.data.input))], about(port));
    return;
  }
  if (chosen.length === 1) {
    const [only] = chosen;
    for (const pieces of syntax.guardReturns(only, param)) out.line(2, pieces, about(only));
    printSolution(out, only, 2, param, scope);
    return;
  }
  chosen.forEach((handler, index) => {
    const condition = syntax.condition(handler, param);
    out.line(2, syntax.branch(index === 0 ? 'if' : condition ? 'elif' : 'else', condition), about(handler));
    printSolution(out, handler, 3, param, scope);
  });
};

/** A component creation's life-cycle arguments, such as `mttf_ms=20_000, startup_ms=1_000`; empty with the defaults. */
function lifeCycleArguments({ mttfMs, startupMs }) {
  return [...(mttfMs != null ? [`mttf_ms=${pythonNumber(mttfMs)}`] : []),
    ...(startupMs ? [`startup_ms=${pythonNumber(startupMs)}`] : [])].join(', ');
}

const programMode = bodies => ({
  printMethod: methodPrinter(bodies),
  lifeCycleArguments,
  notModeled: (className, method) => `raise NotImplementedError("${className}.${method} is an inline routing policy, which this run does not model")`,
});

/** The names a unit's file defines at module level. */
function definedNames(unit, naming) {
  const typeId = unit.target.id;
  if (unit.kind === 'component-class') return [naming.typeName(typeId), naming.stateEnumName(typeId)].filter(Boolean);
  if (unit.kind === 'assembly-class') return [naming.assemblyName(typeId)];
  if (unit.kind === 'connector-class') return [naming.connectorTypeName(typeId)];
  if (unit.kind === 'wiring') return ['build_system'];
  return [naming.targetName(unit.target)];
}

/** The names a piece of Python source uses, leaving out comments, strings and attributes after a dot. */
function usedNames(text) {
  const code = text.replace(/"(?:[^"\\\n]|\\.)*"/g, '""').replace(/#.*$/gm, '');
  return new Set(code.match(/(?<![.\w])[A-Za-z_]\w*/g) ?? []);
}

/**
 * The import lines of a module whose body is `text`: `Enum`, the framework's classes it names (and the framework as
 * `studio`, where a design name takes a framework class's name), then the design's names it takes from other files.
 */
function importLines(text, defined, modules) {
  const used = [...usedNames(text)].filter(name => !defined.has(name));
  const fromDesign = new Map();
  for (const name of used.filter(item => modules.has(item))) {
    fromDesign.set(modules.get(name), [...(fromDesign.get(modules.get(name)) ?? []), name]);
  }
  const fromFramework = used.filter(name => frameworkNames.has(name) && !modules.has(name)).sort();
  const groups = [
    used.includes('Enum') ? ['from enum import Enum'] : [],
    [...(used.includes('studio') ? [`import ${fixedFiles.framework} as studio`] : []),
      ...(fromFramework.length ? [`from ${fixedFiles.framework} import ${fromFramework.join(', ')}`] : [])],
    [...fromDesign].sort(([left], [right]) => (left === fixedFiles.events ? -1 : right === fixedFiles.events ? 1
      : left.localeCompare(right))).map(([module, names]) => `from ${module} import ${names.sort().join(', ')}`),
  ].filter(group => group.length);
  return ['from __future__ import annotations', ...groups.map(group => ['', ...group]).flat()];
}

/** A Python module: its imports, two blank lines, its body, and a final newline. */
const moduleText = (imports, body) => `${imports.join('\n')}\n\n\n${body}\n`;

/**
 * Every event type the design's code names or its hierarchy declares, with the design's id it stands for, in order of
 * first mention.
 */
function eventTypes(codeModel, naming) {
  const units = codeModel.units;
  const events = units.flatMap(unit => [
    ...unit.members.filter(member => ['output', 'input', 'handler', 'watch', 'periodic'].includes(member.kind)
      || (member.kind === 'comment' && member.data.unhandled)).map(member => member.data.event),
    ...unit.members.filter(member => member.kind === 'watch' && member.data.method === 'ping-echo').map(() => 'Ping'),
    ...(unit.kind === 'assembly-class' ? [...unit.data.inputs, ...unit.data.outputs].map(port => port.event) : []),
    ...(unit.kind === 'event-type' ? [unit.target.id] : []),
  ].map(event => event ?? placeholderEvent));
  const byName = new Map();
  for (const event of events) if (!byName.has(naming.eventName(event))) byName.set(naming.eventName(event), event);
  return [...byName];
}

/**
 * `events.py`: one dataclass per event type, carrying the request it belongs to. The types of the design's hierarchy
 * follow the others, parents first, each inheriting from its parents in the design's one order of event types
 * (code-model.mjs, `ordered`), so that every class has a method resolution order.
 */
function eventsFile(codeModel, naming) {
  const hierarchy = codeModel.units.filter(unit => unit.kind === 'event-type');
  const declared = new Set(hierarchy.map(unit => unit.target.id));
  const plain = eventTypes(codeModel, naming).filter(([, event]) => !declared.has(event));
  const types = [...plain.map(([name, event]) => [name, event, []]),
    ...hierarchy.map(unit => [naming.eventName(unit.target.id), unit.target.id, unit.data.ordered.map(naming.eventName)])];
  const example = types.length ? types[0][0] : 'Item';
  const classes = types.map(([name, event, parents]) =>
    `@dataclass(eq=False)\nclass ${name}(${parents.length ? parents.join(', ') : '_Event'}):\n    event: ClassVar[str] = ${JSON.stringify(event)}`);
  const subtypes = hierarchy.find(unit => unit.data.parents.length);
  const isA = subtypes ? `\n\nA type of the design's event type hierarchy inherits from its parents, so
\`isinstance(item, ${naming.eventName(subtypes.data.parents[0])})\` holds for a ${naming.eventName(subtypes.target.id)} too.` : '';
  return `"""The design's event types. The design gives an event no fields, so an event carries only the request it
belongs to: its id, by which a Join groups the branches of one request, and its request class, which a handler's
guard and a subscriber's match compare. \`${example}.of(item)\` is a new ${example} for the request \`item\` belongs to.${isA}

It is read-only: the Studio writes it from the design."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, ClassVar, Self

from ${fixedFiles.platform} import current_request


@dataclass(eq=False)
class _Event:
    """What every event carries: the request it belongs to."""

    request_id: str | None = None
    request_class: str | None = None
    event: ClassVar[str] = ""

    @classmethod
    def of(cls, item: Any) -> Self:
        """A new event of this type for the request that \`item\` belongs to. An item a timer delivers carries no
        request: the new event belongs to the request whose work set the timer."""
        request = item if getattr(item, "request_id", None) is not None else current_request()
        return cls(getattr(request, "request_id", None), getattr(request, "request_class", None))
${classes.map(text => `\n\n${text}`).join('\n')}
`;
}

/**
 * Where the run finds what the simulator measures: each executable instance (assembly expansions and tactic copies
 * included, named as the engine names them, `outer--inner--work`) as the path of attributes from the wiring's
 * occurrences to its component, such as `outer.inner.work`; and each port a workload's requests arrive at, complete
 * at or are asserted at, `instance.port`, as the member the code names it.
 * @param {import('../code-model.mjs').CodeModel} codeModel
 * @param {ReturnType<import('./index.mjs').codeNames>} naming The design's Python naming table.
 * @param {object} executable The design as the engine runs it (`inspectArchitecture(model).model`).
 * @returns {{ components: Record<string, string>, ports: Record<string, string> }}
 */
export function runNames(codeModel, naming, executable) {
  const classes = new Map(codeModel.units.filter(unit => unit.kind === 'assembly-class').map(unit => [unit.target.id, unit]));
  const components = {};
  const walk = (unit, scope, idPrefix, pathPrefix) => {
    for (const creation of membersOfKind(unit, 'creation')) {
      const { of, instance, assembly, definition } = creation.data;
      if (of === 'component') components[`${idPrefix}${instance}`] = `${pathPrefix}${naming.occurrenceName(scope, instance)}`;
      if (of === 'assembly') {
        walk(classes.get(definition), definition, `${idPrefix}${assembly}--`, `${pathPrefix}${naming.occurrenceName(scope, assembly)}.`);
      }
    }
  };
  walk(codeModel.units.find(unit => unit.kind === 'wiring'), undefined, '', '');
  const typeOf = new Map(executable.instances.map(item => [item.id, item.type]));
  const ports = {};
  const outputName = address => {
    const [id, port] = address.split('.');
    return naming.outputName(typeOf.get(id), port);
  };
  for (const { target, completion, assertions = [] } of executable.workloads ?? []) {
    const [targetId, input] = target.split('.');
    ports[target] = naming.inputName(typeOf.get(targetId), input);
    for (const address of [completion, ...assertions.map(assertion => assertion.output)]) ports[address] = outputName(address);
  }
  return { components, ports };
}

/** A dict of Python literals, one entry per line. */
function dictLiteral(entries, value) {
  if (!entries.length) return '{}';
  return `{\n${entries.map(([key, item]) => `    ${JSON.stringify(key)}: ${value(item)},`).join('\n')}\n}`;
}

const hostLiteral = ({ slots, mttfMs, mttrMs }) => `{"slots": ${pythonNumber(slots ?? 1)}, "mttf_ms": ${
  mttfMs == null ? 'None' : pythonNumber(mttfMs)}, "mttr_ms": ${mttrMs == null ? 'None' : pythonNumber(mttrMs)}}`;

/** The host, workload, connectivity and behavior records the Python platform uses at run time. */
function runtimeLiteral(model) {
  const fields = ['hosts', 'sites', 'siteLinks', 'networkLinks', 'eventSizes', 'types', 'instances', 'connections',
    'connectorTypes', 'connectorInstances', 'workloads', 'experiment', 'eventTypes'];
  return dictLiteral(fields.filter(key => model[key] !== undefined).map(key => [key, model[key]]), value => {
    if (!Array.isArray(value) || !value.length) return pythonLiteral(value);
    return `[\n${value.map(row => `        ${pythonLiteral(row)},`).join('\n')}\n    ]`;
  });
}

/** `main.py`: declares the hosts, the steps and where the run finds what it measures, runs, and prints. */
function mainFile({ executable, steps, names }) {
  return `"""Runs the design's experiment on the simulated platform and prints its results, then compares them with the
simulator's results for the same experiment, which the Studio writes to expected_results.json.

The Studio compiles design.arch into the wiring and experiment in this program. Edit the DSL in the Studio
and regenerate the program when the architecture changes. Run starts this file.
Write the handlers in the files for the component types."""
from __future__ import annotations

import json
from pathlib import Path

from ${fixedFiles.platform} import compare, run_experiment
from ${fixedFiles.system} import build_system

# The design's hosts: their processor slots, and their mean times to failure and to repair (None: it never fails).
HOSTS = ${dictLiteral((executable.hosts ?? []).map(host => [host.id, host]), hostLiteral)}

# The step of the tutorial in which each class's handlers are written, so that an unwritten one names its step.
STEPS = ${dictLiteral([...steps], pythonNumber)}

# Where the wiring keeps each component the simulator measures, by the component's id in the simulator's results.
COMPONENTS = ${dictLiteral(Object.entries(names.components), JSON.stringify)}

# The ports where the workloads' requests arrive and complete, as the code names them.
PORTS = ${dictLiteral(Object.entries(names.ports), JSON.stringify)}

# Executable occurrences and experiment inputs compiled from design.arch.
_RUNTIME = ${runtimeLiteral(executable)}


def run_design() -> dict:
    return run_experiment(build_system, _RUNTIME, hosts=HOSTS, steps=STEPS, components=COMPONENTS, ports=PORTS)


def shown(value: object) -> str:
    if value is None:
        return "-"
    return f"{value:.4g}" if isinstance(value, float) else str(value)


def table(header: list[str], rows: list[list[object]]) -> None:
    """Print rows under a header, each column as wide as its widest cell."""
    cells = [header, *[[shown(value) for value in row] for row in rows]]
    widths = [max(len(row[column]) for row in cells) for column in range(len(header))]
    for row in cells:
        print("  ".join(cell.ljust(width) for cell, width in zip(row, widths)).rstrip())
    print()


def main() -> None:
    comparison = Path("comparison.json")
    comparison.unlink(missing_ok=True)  # the page shows the comparison of this run only
    results = run_design()
    early = ", stopped early at the event budget" if results["stoppedEarly"] else ""
    print(f"Ran {results['runs']} of ${executable.experiment.replications} runs{early}. Each number is a mean over the runs.")
    print()
    table(["workload", "completed", "throughput/s", "mean latency ms", "lost", "availability"],
          [[name, each["completed"], each["throughputPerSecond"], each["meanLatencyMs"], each["lost"], each["availability"]]
           for name, each in results["workloads"].items()])
    table(["component", "handled", "availability", "crashes", "restarts"],
          [[name, each["admitted"], each["availability"], each["crashes"], each["restarts"]]
           for name, each in results["instances"].items()])
    expected = Path("expected_results.json")
    if not expected.exists():
        print("There are no simulator results to compare with.")
        return
    simulator = json.loads(expected.read_text())
    tolerance = simulator["tolerance"]
    print(f"Compared with the simulator: a metric matches within its {tolerance['interval']:.0%} interval or within "
          f"{tolerance['relative']:.0%} of its mean, whichever is wider.")
    print()
    rows = compare(simulator, results)
    table(["metric", "simulator", "this run", "verdict", "reason"],
          [[row["metric"], (row["expected"] or {}).get("mean"), row["actual"], row["verdict"], row["reason"]]
           for row in rows])
    comparison.write_text(json.dumps({"tolerance": tolerance, "rows": rows}))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        # The Stop button outside any handler, such as while the tables print.
        raise SystemExit("Stopped by the Stop button.") from None
`;
}

/** A unit's file name, as the Code view's Files list names it. */
const unitFileName = (unit, naming) => codeFileName('python', naming.targetName(unit.target) ?? unit.name);

/** The units of the program that have modules of their own: not a style claim's reading, nor an event type (`events`). */
const moduleUnits = codeModel => codeModel.units.filter(unit => unit.kind !== 'comment-block' && unit.kind !== 'event-type');

/**
 * The module each unit of the program is in, by unit: the wiring in `system`; every other class in the module the Code
 * view's Files list names, unless a fixed file or a standard module the program imports has that name, when it gets
 * `2`, `3`, … The events are in `events`.
 * @param {import('../code-model.mjs').CodeModel} codeModel
 * @param {ReturnType<import('./index.mjs').codeNames>} naming The design's Python naming table.
 * @returns {Map<object, string>}
 */
export function programModules(codeModel, naming) {
  const units = moduleUnits(codeModel);
  const classUnits = units.filter(unit => unit.kind !== 'wiring');
  const stems = unique([...reservedModules, ...classUnits.map(unit => unitFileName(unit, naming).replace(/\.py$/, ''))])
    .slice(reservedModules.length);
  return new Map([...classUnits.map((unit, index) => [unit, stems[index]]),
    ...units.filter(unit => unit.kind === 'wiring').map(unit => [unit, fixedFiles.system])]);
}

/**
 * Every file of a design's runnable Python program.
 * @param {import('../code-model.mjs').CodeModel} codeModel
 * @param {ReturnType<import('./index.mjs').codeNames>} naming The design's Python naming table.
 * @param {object} model The authored design document.
 * @param {{ bodies: 'stub'|'solution', inspection: { model: object } }} options `bodies`: whether each input port's
 *   method is a stub or the reference solution. `inspection` is `inspectArchitecture(model)`, whose executable design
 *   provides the lowered runtime records for the generated Python runner.
 * @returns {{ files: ProgramFile[] }}
 */
export function printPythonProgram(codeModel, naming, model, { bodies, inspection }) {
  if (!['stub', 'solution'].includes(bodies)) throw new Error(`A program's handlers are stubs or solutions, not ${bodies}.`);
  const program = programMode(bodies);
  const units = moduleUnits(codeModel);
  const moduleOf = programModules(codeModel, naming);
  const events = eventTypes(codeModel, naming);
  const modules = new Map([...events.map(([name]) => [name, fixedFiles.events]),
    ...units.flatMap(unit => definedNames(unit, naming).map(name => [name, moduleOf.get(unit)]))]);
  const steps = new Map();
  const files = units.map(unit => {
    const body = printPython(unit, { naming, program }).text;
    const defined = new Set(definedNames(unit, naming));
    const file = { path: `${moduleOf.get(unit)}.py`, content: moduleText(importLines(body, defined, modules), body), readonly: true };
    if (unit.kind !== 'component-class') return file;
    const writable = membersOfKind(unit, 'input').length > 0;
    if (writable) steps.set(naming.typeName(unit.target.id), steps.size + 1);
    return { ...file, readonly: !writable, typeId: unit.target.id };
  });
  const executable = inspection.model;
  const names = runNames(codeModel, naming, executable);
  return {
    files: [
      { path: `${fixedFiles.events}.py`, content: eventsFile(codeModel, naming), readonly: true },
      ...files,
      { path: `${fixedFiles.framework}.py`, content: '', readonly: true, injected: true },
      { path: `${fixedFiles.platform}.py`, content: '', readonly: true, injected: true },
      { path: fixedFiles.design, content: printDesignDsl(model), readonly: true },
      { path: `${fixedFiles.main}.py`, content: mainFile({ executable, steps, names }), readonly: true },
    ],
  };
}
