// The Python printer: a component type is a class with one `async def on_<port>` handler per input, outputs are
// typed `Output` members declared in `__init__` and sent with `await`, states are an `Enum` that guards handlers,
// and a timer is `self.after(ms, handler)`. Stubs hold the derived comment and the sends; origin marks are
// trailing comments. The system's wiring is a function `build_system(platform)` and an assembly is a class whose
// `__init__` takes its host roles: a creation is an assignment that runs a component on its host, a binding is one
// call on the output (`connect`) or on the connector's role (`attach`). A customized connector type is a class whose
// `__init__` composes its elements and declares its roles. An output with a routing attachment passes its policy:
// the framework's class of a built-in one, or the design's own class of an inline one, which fills the framework's
// `RoutingPolicy` as a stub. A watchdog's class passes its Watch's values to the framework watchdog it extends and
// holds the Watch's input; a Heartbeat routine is begun in `began`. A component's life-cycle times are a comment on its
// creation line. A style claim's reading is a block of comments. Every name comes from the design's naming table.
import { heartbeatComment, routingPhrase, unhandledInputComment, unhandledTimerComment } from '../code-comments.mjs';
import { portTarget } from '../code-targets.mjs';
import { elementLink, lineWriter } from './line-writer.mjs';
import { placeholderEvent } from './naming.mjs';
import {
  arrivingAt, eventTypeLink, frameworkLink, frameworkText, inputMethods, lifecycleNote, membersOfKind, printCommentBlock,
  printInputMethod, printWorkloads, stateLink, watchInputComment, wiringComments,
} from './printer-parts.mjs';

/**
 * Names Python code and the framework already use. `Enum` is imported from `enum`, and, in a design that declares
 * event types, an event type named like the built-in exceptions `Exception` or `TimeoutError` would hide one the
 * framework catches, so those are reserved there (a design without a hierarchy keeps the names it always had; the
 * framework's classes take no design name: the naming table qualifies one a design name takes, `studio.Publisher`); `after` is the framework's
 * timer method and `state` the attribute that holds a component's current state, and `platform`, `serving`, `began`,
 * `stopped`, `send_heartbeats` and `take_in` belong to its life cycle and to a watchdog's Watch, as do the public
 * members of the framework's watchdogs (`watch`, `heard`, `interval_ms`, …), which a watchdog's port must not hide; `platform` is the
 * system function's parameter, and `studio`, the framework module, must not be hidden by one of its locals; the public
 * members of the framework's `Connector` (and of its line classes) must not be shadowed by a role attribute.
 */
export const pythonReservedNames = {
  module: ['Enum'],
  hierarchy: ['Exception', 'TimeoutError'],
  member: ['after', 'state', 'platform', 'serving', 'began', 'stopped', 'send_heartbeats', 'take_in',
    'watch', 'uses', 'echoed', 'heard', 'send_ping', 'suspected', 'interval_ms', 'timeout_ms', 'on_failure'],
  wiring: ['platform', 'studio'],
  connector: ['offer', 'settle', 'add_sender', 'add_receiver', 'renamed', 'add'],
};

/**
 * What an output passes after its owner: its routing policy, the framework class of a built-in policy or the design's
 * class of an inline one. Weights are on the bindings.
 */
function routingArgument(routing, { naming }) {
  if (routing?.policyTarget) return [', routing=', elementLink(naming.targetName(routing.policyTarget), routing.policyTarget), '()'];
  if (!routing?.policy) return [];
  const concept = `policy:${routing.policy}`;
  return [', routing=', ...frameworkLink(naming, concept), '()'];
}

/** A class line: its base class, marked with the style claim that decided it. */
function classLine(out, name, unit, naming) {
  const base = unit.base ? ['(', ...frameworkLink(naming, unit.base.concept), ')'] : [];
  out.line(0, [`class ${name}`, ...base, ':'], { member: unit.id, marked: true, origin: unit.base?.origin ?? unit.origin });
}

function printStateEnum(out, unit, { naming, typeId }) {
  out.line(0, [`class ${naming.stateEnumName(typeId)}(Enum):`], { member: unit.id });
  for (const member of membersOfKind(unit, 'state')) {
    out.line(1, [`${naming.constantName(typeId, member.data.state)} = ${JSON.stringify(member.data.state)}`],
      { member: member.id, origin: member.origin, marked: true });
  }
  out.blank();
  out.blank();
}

/** The values a watchdog's class passes to the framework watchdog it extends: its ping event, then its Watch's. */
function watchArguments(watch, naming) {
  const { method, intervalMs, timeoutMs, onFailure } = watch.data;
  const ping = method === 'ping-echo' ? [`ping=${naming.eventName('Ping')}, `] : [];
  return [...ping, `interval_ms=${pythonLiteral(intervalMs)}, timeout_ms=${pythonLiteral(timeoutMs)}, on_failure=${pythonLiteral(onFailure)}`];
}

function printInit(out, unit, scope) {
  const { naming, typeId, program } = scope;
  const [watch] = membersOfKind(unit, 'watch');
  // A runnable program passes a component's life-cycle times on to the framework's `Component` (`mttf_ms`, `startup_ms`).
  const [parameter, passed] = program ? [', **life_cycle: float | None', '**life_cycle'] : ['', ''];
  out.line(1, [`def __init__(self${parameter}) -> None:`], { member: unit.id });
  if (watch) {
    out.line(2, ['super().__init__(', ...watchArguments(watch, naming), passed && `, ${passed}`, ')'],
      { member: watch.id, origin: watch.origin, marked: true });
  } else out.line(2, [`super().__init__(${passed})`], { member: unit.id });
  for (const member of membersOfKind(unit, 'output')) {
    const { routing } = member.data;
    const at = { member: member.id, origin: member.origin };
    if (routing?.telemetry) out.line(2, [`# ${routingPhrase}${routing.telemetry}`], at);
    out.line(2, [`self.${naming.outputName(typeId, member.data.port)}: `, ...frameworkLink(naming, 'output-port'),
      `[${naming.eventName(member.data.event)}] = ${frameworkText(naming, 'output-port')}(self`, ...routingArgument(routing, scope), ')'],
    { ...at, marked: true });
    printWorkloads(out, 2, scope.workloads.filter(workload => workload.data.completes?.output === member.data.port), 'completes', naming);
  }
  if (watch) {
    const { input, event, inputPart } = watch.data;
    out.line(2, [`self.${naming.watchInput(typeId, input)}: `, ...frameworkLink(naming, 'input-port'), `[${naming.eventName(event)}] = self.take_in`],
      { member: watch.id, part: inputPart, origin: watch.origin, note: watchInputComment(input) });
  }
  const initial = membersOfKind(unit, 'state').find(member => member.data.initial);
  if (initial) {
    out.line(2, [`self.state = ${naming.stateEnumName(typeId)}.`, stateLink(scope.naming, scope.typeId, initial.data.state)],
      { member: initial.id, origin: initial.origin });
  }
}

/** The Heartbeat routines, begun when the component begins serving: each a periodic task of the framework's. */
function printBegan(out, routines, { naming, typeId }) {
  for (const [index, member] of routines.entries()) {
    const at = { member: member.id, origin: member.origin };
    if (index === 0) {
      out.line(1, ['def began(self) -> None:'], at);
      out.line(2, ['super().began()'], at);
    }
    out.remark(2, [heartbeatComment(member.data)], at);
    out.line(2, ['self.send_heartbeats(self.', elementLink(naming.outputName(typeId, member.data.output), portTarget('output', typeId, member.data.output)),
      `, ${naming.eventName(member.data.event)})`], { ...at, marked: true });
  }
}

/**
 * What a send passes on its output, as Python (code-model.mjs, `sendOf`): the handled item, or a new event of the type
 * it sends, which `fresh(className)` writes (`Alarm(...)` in the Code view, `Alarm.of(frame)` in a runnable program).
 */
export function pythonSent({ as, how }, param, naming, fresh) {
  if (how === 'item' || how === 'cast') return param;
  const made = fresh(naming.eventName(as));
  return how === 'either' ? `${param} if isinstance(${param}, ${naming.eventName(as)}) else ${made}` : made;
}

/** An event guard's test, `isinstance(reply, Failed)`, with the type as a link to its declaration. */
export const pythonIsA = (param, event, naming) => [`isinstance(${param}, `, eventTypeLink(naming, event), ')'];

/** Python's pieces of an input port's method (printer-parts.mjs, `printInputMethod`). */
function methodSyntax(out, scope) {
  const { naming, typeId } = scope;
  const stateIs = (state, test) => [`self.state ${test} ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, state)];
  return {
    signature: (port, param) => ['async def ', elementLink(naming.handlerFor(typeId, port.data.input), port.target),
      `(self, ${param}: ${naming.eventName(port.data.event)}) -> None:`],
    guardReturns: ({ data: { state, is, requestClass } }, param) => [
      ...(state ? [['if ', ...stateIs(state, 'is not'), ': return']] : []),
      ...(is ? [['if not ', ...pythonIsA(param, is, naming), ': return']] : []),
      ...(requestClass ? [[`if ${param}.request_class != ${JSON.stringify(requestClass)}: return`]] : []),
    ],
    condition: ({ data: { state, is, requestClass } }, param) => {
      const tests = [...(state ? [stateIs(state, 'is')] : []), ...(is ? [pythonIsA(param, is, naming)] : []),
        ...(requestClass ? [[`${param}.request_class == ${JSON.stringify(requestClass)}`]] : [])];
      return tests.length ? tests.flatMap((test, index) => [...(index ? [' and '] : []), ...test]) : null;
    },
    branch: (keyword, condition) => (keyword === 'else' ? ['else:'] : [`${keyword} `, ...condition, ':']),
    /** What every alternative does: its sends, its state move and its timers. */
    effects(handler, depth, param) {
      const at = { member: handler.id, origin: handler.origin };
      const { always } = handler.data;
      for (const port of always.sends) {
        const argument = pythonSent(handler.data.sent[port], param, naming, name => `${name}(...)`);
        out.line(depth, ['await self.', elementLink(naming.outputName(typeId, port), portTarget('output', typeId, port)),
          `.send(${argument})`], at);
      }
      let statements = always.sends.length;
      if (always.nextState) {
        statements += 1;
        out.line(depth, [`self.state = ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, always.nextState.state)],
          { ...at, part: always.nextState.part });
      }
      for (const timer of always.timers) {
        const method = naming.handlerFor(typeId, timer.input);
        if (method) statements += 1;
        const pieces = method
          ? [`self.after(${timer.delayMs}, self.`, elementLink(method, portTarget('input', typeId, timer.input)), ')']
          : [`# ${unhandledTimerComment(timer)}`];
        out.line(depth, pieces, { ...at, part: timer.part });
      }
      return statements;
    },
    emptyBody: ['pass'],
    endChain: null,
    close: null,
  };
}

function printComponentClass(out, unit, { naming, program }) {
  const typeId = unit.target.id;
  const methods = inputMethods(unit);
  const scope = { naming, typeId, program,
    workloads: membersOfKind(unit, 'comment').filter(member => member.target.kind === 'workload') };
  const states = membersOfKind(unit, 'state');
  const comments = membersOfKind(unit, 'comment').filter(member => member.data.unhandled);
  if (states.length) printStateEnum(out, unit, scope);
  classLine(out, naming.typeName(typeId), unit, naming);
  // The roles later style claims give the class; the first claim's role is its base class.
  for (const member of membersOfKind(unit, 'comment').filter(item => item.target.kind === 'style-claim')) {
    out.line(1, [`# ${member.data.text}`], { member: member.id, origin: member.origin });
  }
  const routines = membersOfKind(unit, 'periodic');
  const hasInit = states.length > 0 || membersOfKind(unit, 'output').length > 0 || membersOfKind(unit, 'watch').length > 0;
  const blocks = [
    ...(hasInit ? [() => printInit(out, unit, scope)] : []),
    ...(routines.length ? [() => printBegan(out, routines, scope)] : []),
    ...methods.map(method => () => {
      const [, param] = naming.local.unique(['self', naming.local.memberName(method.port.data.event ?? placeholderEvent)]);
      if (program) program.printMethod(out, method, scope, param, methodSyntax(out, scope));
      else printInputMethod(out, method, scope, param, methodSyntax(out, scope));
    }),
    ...(comments.length ? [() => comments.forEach(member => {
      out.line(1, [`# ${unhandledInputComment(member.data)}`], { member: member.id, origin: member.origin, marked: true });
      printWorkloads(out, 1, arrivingAt(scope.workloads, member.data.input), 'arrives', naming);
    })] : []),
  ];
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block();
  });
  if (!blocks.length) out.line(1, ['pass'], { member: unit.id });
}

/** A Python literal for a setting or parameter value from the design document. */
export function pythonLiteral(value) {
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (value === null || value === undefined) return 'None';
  if (Array.isArray(value)) return `[${value.map(pythonLiteral).join(', ')}]`;
  if (typeof value === 'object') {
    const pairs = Object.entries(value).filter(([, item]) => item !== undefined);
    return `{${pairs.map(([key, item]) => `${JSON.stringify(key)}: ${pythonLiteral(item)}`).join(', ')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Where a scope's names are: `self.` attributes in an assembly class, locals in the system function, hosts as
 * `platform.host("…")` at the top and as host-role parameters in a class.
 */
function wiringScope(unit, { naming, program }) {
  // The assembly definition whose class this is; undefined for the system's wiring.
  const scope = unit.kind === 'assembly-class' ? unit.target.id : undefined;
  const prefix = scope === undefined ? '' : 'self.';
  const hostPieces = name => (scope === undefined
    ? ['platform.host("', elementLink(name, { kind: 'host', id: name }), '")'] : [naming.hostRoleName(scope, name)]);
  const occurrence = (kind, id) => [prefix, elementLink(naming.occurrenceName(scope, id), scope === undefined
    ? { kind, id } : { kind, id, scope })];
  /** One end of a binding: the occurrence and its port, as the thing that sends or receives. */
  const end = (bound, direction) => {
    if (bound.kind === 'instance') {
      const port = direction === 'output'
        ? elementLink(naming.outputName(bound.type, bound.port), portTarget('output', bound.type, bound.port))
        : elementLink(naming.inputName(bound.type, bound.port), portTarget('input', bound.type, bound.port));
      return [...occurrence('instance', bound.member), '.', port];
    }
    if (bound.kind === 'assembly') {
      return [...occurrence('assembly', bound.member), `.${naming.boundaryName(bound.definition, bound.port)}`];
    }
    return [`${prefix}${naming.occurrenceName(scope, bound.member)}.${naming.local.memberName(bound.port)}`];
  };
  return { naming, scope, prefix, hostPieces, occurrence, end, program };
}

const creationPrinters = {
  component: (member, at) => [at.prefix, at.naming.occurrenceName(at.scope, member.data.instance), ' = ',
    ...at.hostPieces(member.data.host ?? member.data.hostRole), '.run(',
    elementLink(at.naming.typeName(member.data.type), { kind: 'type', id: member.data.type }),
    `(${at.program?.lifeCycleArguments(member.data) ?? ''})`,
    ...(member.data.queue === undefined ? [] : [`, queue=${member.data.queue}`]), ')'],
  assembly: (member, at) => {
    const roles = member.data.hosts.flatMap(({ role, host }, index) => [index ? ', ' : '',
      `${at.naming.hostRoleName(member.data.definition, role)}=`, ...at.hostPieces(host)]);
    return [at.prefix, at.naming.occurrenceName(at.scope, member.data.assembly), ' = ',
      elementLink(at.naming.assemblyName(member.data.definition), { kind: 'assembly-definition', id: member.data.definition }),
      '(', ...roles, ')'];
  },
  connector: (member, at) => {
    const { concept, type, settings, roles = {} } = member.data;
    const connectorClass = concept ? frameworkLink(at.naming, concept)
      : [elementLink(at.naming.connectorTypeName(type), { kind: 'connector-type', id: type })];
    const settingsText = Object.entries(settings).map(([key, value]) => `${at.naming.local.memberName(key)}=${pythonLiteral(value)}`);
    // A catalog type that names a role otherwise than its framework class says so, so that attachments use its names.
    const renames = Object.entries(roles).map(([framework, own]) => `${at.naming.local.memberName(framework)}=`
      + JSON.stringify(at.naming.roleName(own, type)));
    return [at.prefix, at.naming.occurrenceName(at.scope, member.data.connector), ' = ', ...connectorClass,
      `(${settingsText.join(', ')})`, ...(renames.length ? [`.renamed(${renames.join(', ')})`] : [])];
  },
};

const bindingPrinters = {
  line: (member, at) => {
    const { from, to, concept, delayMs, weight } = member.data;
    return [...at.end(from, 'output'), '.connect(', ...frameworkLink(at.naming, concept), ', ', ...at.end(to, 'input'),
      ...(delayMs ? [`, delay_ms=${delayMs}`] : []), ...(weight === undefined ? [] : [`, weight=${weight}`]), ')'];
  },
  attachment: (member, at) => {
    const { connector, direction, endpoint, match, event } = member.data;
    const roleTarget = member.refs.find(ref => ref.kind === 'role');
    return [...at.occurrence('connector', connector), '.', elementLink(at.naming.targetName(roleTarget), roleTarget),
      '.attach(',
      ...at.end(endpoint, direction === 'input' ? 'output' : 'input'),
      ...(match === undefined ? [] : [`, match=${JSON.stringify(match)}`]),
      ...(event === undefined ? [] : [', event=', eventTypeLink(at.naming, event)]), ')'];
  },
};

/**
 * The body of a wiring scope at `depth`: the experiment, the creations, then the bindings, each network element
 * stated before the first line it carries; an assembly ends with its boundary ports.
 * Returns how many statements (lines that are not comments) it wrote.
 */
function printWiringBody(out, unit, at, depth) {
  const { opening, carriersOf } = wiringComments(out, unit, depth);
  const statement = member => () => {
    carriersOf(member);
    const printLine = member.kind === 'creation' ? creationPrinters[member.data.of] : bindingPrinters[member.data.via];
    const note = at.program ? null : lifecycleNote(member);
    out.line(depth, printLine(member, at), { member: member.id, origin: member.origin, marked: true, note });
  };
  const blocks = [
    membersOfKind(unit, 'creation').map(statement),
    membersOfKind(unit, 'binding').map(statement),
    unit.kind === 'assembly-class' ? [
      ...unit.data.inputs.map(port => () => out.line(depth, [`self.${at.naming.boundaryName(at.scope, port.port)} = `,
        ...at.end(port.to, 'input')], { member: unit.id, part: port.id })),
      ...unit.data.outputs.map(port => () => out.line(depth, [`self.${at.naming.boundaryName(at.scope, port.port)} = `,
        ...at.end(port.from, 'output')], { member: unit.id, part: port.id })),
    ] : [],
  ].filter(block => block.length);
  // The opening comments sit directly under the signature; the blocks after them are separated by a blank line.
  opening();
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block.forEach(print => print());
  });
  return blocks.reduce((count, block) => count + block.length, 0);
}

function printWiring(out, unit, options) {
  const at = wiringScope(unit, options);
  // A runnable program's wiring returns its occurrences by name, where the run looks up the components it measures.
  const returns = options.program ? 'dict[str, object]' : 'None';
  out.line(0, ['def build_system(platform: ', ...frameworkLink(options.naming, 'platform'), `) -> ${returns}:`],
    { member: unit.id });
  const statements = printWiringBody(out, unit, at, 1);
  if (options.program) {
    if (statements) out.blank();
    out.line(1, ['return locals()'], { member: unit.id });
  } else if (!statements) out.line(1, ['pass'], { member: unit.id });
}

function printAssemblyClass(out, unit, options) {
  const at = wiringScope(unit, options);
  const { naming: table } = options;
  classLine(out, table.assemblyName(unit.target.id), unit, table);
  const roles = unit.data.hostRoles.flatMap(role => [`, ${table.hostRoleName(unit.target.id, role)}: `, ...frameworkLink(table, 'host')]);
  out.line(1, ['def __init__(self', ...roles, ') -> None:'], { member: unit.id });
  out.line(2, ['super().__init__()'], { member: unit.id });
  printWiringBody(out, unit, at, 2);
}

/**
 * A customized connector type: its `__init__` composes its elements in pipeline order with the type's values, passes
 * on an instance's settings, and declares each role with its direction and, for a reply role, its phase.
 */
function printConnectorClass(out, unit, { naming }) {
  const link = concept => frameworkLink(naming, concept);
  out.line(0, [`class ${naming.connectorTypeName(unit.target.id)}(`, ...link(unit.base.concept), '):'], { member: unit.id, marked: true });
  out.line(1, ['def __init__(self, **settings: object) -> None:'], { member: unit.id });
  out.line(2, ['super().__init__('], { member: unit.id });
  for (const member of membersOfKind(unit, 'compose')) {
    const values = Object.entries(member.data.parameters)
      .map(([key, value]) => `${naming.local.memberName(key)}=${pythonLiteral(value)}`);
    out.line(3, [...link(member.data.concept), `(${values.join(', ')}),`], { member: member.id, origin: member.origin, marked: true });
  }
  out.line(3, ['**settings,'], { member: unit.id });
  out.line(2, [')'], { member: unit.id });
  for (const member of membersOfKind(unit, 'role')) {
    const { role, direction, phase } = member.data;
    const where = [direction, ...(phase === 'request' ? [] : [phase])].map(text => JSON.stringify(text)).join(', ');
    out.line(2, [`self.${naming.roleName(role, unit.target.id)} = `, ...link('connector-role'), `(self, ${where})`],
      { member: member.id, origin: member.origin, marked: true });
  }
}

/**
 * An inline routing policy: a stub of the framework's policy interface whose `choose` states the policy's steps and
 * its updates on choosing, and whose `settled` (only when it has any) its updates when a receiver is done.
 */
function printPolicyClass(out, unit, { naming, program }) {
  const link = concept => frameworkLink(naming, concept);
  const { telemetry, choose, settled } = unit.data;
  const className = naming.targetName(unit.target);
  classLine(out, className, unit, naming);
  const at = { member: unit.id };
  // A runnable program does not model an inline policy: its methods raise, as an unwritten handler does.
  const body = method => (program ? [program.notModeled(className, method)] : ['pass']);
  if (telemetry) out.line(1, [`# ${telemetry}`], at);
  out.line(1, ['def choose(self, receivers: list[', ...link('input-port'), '], item: object) -> ', ...link('input-port'), ' | None:'], at);
  for (const step of choose) out.line(2, [`# ${step}`], at);
  out.line(2, body('choose'), at);
  if (!settled.length) return;
  out.blank();
  out.line(1, ['def settled(self, receiver: ', ...link('input-port'), ') -> None:'], at);
  for (const step of settled) out.line(2, [`# ${step}`], at);
  out.line(2, body('settled'), at);
}

/**
 * An event type of the hierarchy: a class that inherits from each of its parents, in the design's one order of event
 * types (code-model.mjs, `ordered`), so that every class has a method resolution order. A guard tests it with
 * `isinstance`, which holds for the type's subtypes too.
 */
function printEventType(out, unit, { naming }) {
  const parents = unit.data.ordered.flatMap((parent, index) => [index ? ', ' : '', eventTypeLink(naming, parent)]);
  out.line(0, [`class ${naming.eventName(unit.target.id)}`, ...(parents.length ? ['(', ...parents, ')'] : []), ':'],
    { member: unit.id, marked: true });
  out.line(1, ['pass'], { member: unit.id });
}

const unitPrinters = {
  'event-type': printEventType,
  'component-class': printComponentClass,
  'policy-class': printPolicyClass,
  'comment-block': printCommentBlock,
  'connector-class': printConnectorClass,
  'assembly-class': printAssemblyClass,
  wiring: printWiring,
};

/**
 * What the whole-program printer (python-program.mjs) changes so that a unit runs: `printMethod(out, method, scope,
 * param, syntax)` writes an input port's whole method (a stub or a solution) with this printer's `syntax` pieces;
 * `lifeCycleArguments(creation data)` gives a component creation's arguments (`mttf_ms=20_000`), which the Code view
 * states as a comment instead; `notModeled(className, method)` gives the statement an inline routing policy's method
 * raises. With it, a component class's `__init__` passes life-cycle times on, and the wiring returns its occurrences.
 * @typedef {{ printMethod: Function, lifeCycleArguments: (data: object) => string,
 *   notModeled: (className: string, method: string) => string }} ProgramMode
 */

/**
 * Prints one unit as Python.
 * @param {import('../code-model.mjs').Unit} unit
 * @param {{ naming: ReturnType<import('./naming.mjs').designNames>, program?: ProgramMode }} options `naming` is the
 *   design's Python naming table, which names every class of the design and of the framework. Without `program`, the
 *   unit is printed as the Code view shows it.
 * @returns {import('./line-writer.mjs').Printed}
 */
export function printPython(unit, { naming, program }) {
  const printUnitKind = unitPrinters[unit.kind];
  if (!printUnitKind) throw new Error(`The Python printer has no form for a ${unit.kind} unit.`);
  const out = lineWriter({ indent: '    ', comment: text => `# ${text}`, origin: unit.origin });
  printUnitKind(out, unit, { naming, program });
  return out.printed();
}
