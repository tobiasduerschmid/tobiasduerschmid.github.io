// The Java printer: a component type is a class whose ports are fields, an `Output` per output port, injected by the
// wiring, and an `Input` per input port, named like the port, that binds it to the port's method (`this::onDecode`),
// which tries the port's handlers; states are an `enum` and a field that guards handlers, and a timer is
// `after(ms, wake)`. Stubs hold the derived comment and the
// sends; origin marks are trailing comments. The system's wiring is a static method `buildSystem(Platform platform)`
// and an assembly a class whose constructor takes its host roles: a creation runs a component on its host, a binding
// is one call on the output (`connect`) or on a connector's role, looked up by name (`role("publish").attach`). A
// connector instance takes its settings (`with`) and the names the design gives its roles (`renamed`). A customized
// connector type is a class whose constructor composes its elements and declares its roles. An output with a routing
// attachment passes its policy: the framework's class of a built-in one, or the design's own class of an inline one,
// which fills the framework's `RoutingPolicy` as a stub. A watchdog's class passes its ping event and its Watch's
// values to the framework watchdog it extends and holds the Watch's input; a Heartbeat routine is begun in `began`. A
// component's life-cycle times are a comment on its creation line. A style claim's reading is a block of comments. Printed
// classes are package-private: a Code view shows fragments of the design's own package, which imports the framework's
// package `studio`. Every name comes from the design's naming table.
import { heartbeatComment, routingPhrase, unhandledInputComment, unhandledTimerComment } from '../code-comments.mjs';
import { portTarget } from '../code-targets.mjs';
import { elementLink, lineWriter } from './line-writer.mjs';
import { placeholderEvent } from './naming.mjs';
import {
  arrivingAt, eventTypeLink, frameworkLink, frameworkText, inputMethods, lifecycleNote, membersOfKind, methodOrigin,
  printCommentBlock, printInputMethod, printWorkloads, stateLink, watchInputComment, wiringComments,
} from './printer-parts.mjs';

/**
 * The types of `java.lang` and `java.util` that printed code and the code it is part of use. A design class of the same
 * name in the design's package would hide them.
 */
const jdkNames = ['Boolean', 'Class', 'Double', 'IllegalArgumentException', 'IllegalStateException', 'Integer',
  'InterruptedException', 'List', 'Long', 'Map', 'Math', 'Number', 'Object', 'Override', 'Runnable',
  'RuntimeException', 'String', 'SuppressWarnings', 'System', 'Thread', 'Throwable'];

/**
 * Names Java code and the framework already use. At module level, the JDK types it names: the framework's classes
 * take no design name, since the design's package only imports them (`import studio.*;`) and the naming table
 * qualifies one a design name takes (`studio.Publisher`). In a class, `state` is the field that holds the current
 * state, `waitingPlaces` the component's own field, and `platform`, `serving`, `began`, `stopped`, `sendHeartbeats`
 * and `takeIn` belong to its life cycle and to a watchdog's Watch; `platform` is also the wiring method's parameter.
 * Roles are looked up by name, so no connector member constrains them.
 */
export const javaReservedNames = {
  module: jdkNames,
  // `Error` and `Exception`, which an event type of a hierarchy is often named like; a design without one keeps the
  // names it always had.
  hierarchy: ['Error', 'Exception'],
  member: ['state', 'waitingPlaces', 'platform', 'serving', 'began', 'stopped', 'sendHeartbeats', 'takeIn'],
  wiring: ['platform'],
  connector: [],
};

/**
 * A Java literal for a setting or parameter value from the design document. A whole number beyond the range of an
 * `int` is a `long` literal, which a `double` parameter (every time) also takes.
 */
export function javaLiteral(value) {
  if (value === null || value === undefined) return 'null';
  if (Number.isInteger(value) && Math.abs(value) > 2 ** 31 - 1) return `${value}L`;
  return JSON.stringify(value);
}

// A positional argument with the framework parameter it fills named before it in a comment: `named("delayMs", 10)`.
const named = (parameter, literal) => `/* ${parameter} */ ${literal}`;

/** The constructor arguments of each connector element, in the framework's order. */
const elementParameters = {
  join: ['timeoutMs'],
  buffer: ['scope', 'capacity', 'whenFull'],
  distribute: ['to'],
  transfer: ['delayMs'],
  deliver: ['whenBusy', 'retryMs'],
  reply: ['timeoutMs', 'replyDelayMs', 'callerWaits'],
};

/** What an output passes after its owner: the framework class of a built-in policy or the design's own class. */
function routingArgument(routing, { naming }) {
  if (routing?.policyTarget) {
    return [', new ', elementLink(naming.targetName(routing.policyTarget), routing.policyTarget), '()'];
  }
  if (!routing?.policy) return [];
  const concept = `policy:${routing.policy}`;
  return [', new ', ...frameworkLink(naming, concept), '()'];
}

/** A class line: its base class, marked with the style claim that decided it. */
function classLine(out, name, unit, naming) {
  const base = unit.base ? [' extends ', ...frameworkLink(naming, unit.base.concept)] : [];
  out.line(0, [`class ${name}`, ...base, ' {'], { member: unit.id, marked: true, origin: unit.base?.origin ?? unit.origin });
}

function printStateEnum(out, unit, { naming, typeId }) {
  out.line(0, [`enum ${naming.stateEnumName(typeId)} {`], { member: unit.id });
  for (const member of membersOfKind(unit, 'state')) {
    out.line(1, [`${naming.constantName(typeId, member.data.state)},`], { member: member.id, origin: member.origin, marked: true });
  }
  out.line(0, ['}'], { member: unit.id });
  out.blank();
}

/**
 * The ports and the state: an `Output` field per output port, an `Input` field per handled input port, named like the
 * port and bound to the port's one method, which the wiring binds, and the state field.
 */
function printFields(out, unit, scope) {
  const { naming, typeId } = scope;
  for (const member of membersOfKind(unit, 'output')) {
    const { routing } = member.data;
    const at = { member: member.id, origin: member.origin };
    if (routing?.telemetry) out.line(1, [`// ${routingPhrase}${routing.telemetry}`], at);
    out.line(1, ['final ', ...frameworkLink(naming, 'output-port'),
      `<${naming.eventName(member.data.event)}> ${naming.outputName(typeId, member.data.port)} = new `,
      ...frameworkLink(naming, 'output-port'), '<>(this', ...routingArgument(routing, scope), ');'],
    { ...at, marked: true });
    printWorkloads(out, 1, scope.workloads.filter(workload => workload.data.completes?.output === member.data.port), 'completes', naming);
  }
  for (const method of inputMethods(unit)) {
    const member = method.port;
    out.line(1, ['final ', ...frameworkLink(naming, 'input-port'),
      `<${naming.eventName(member.data.event)}> `, elementLink(naming.inputField(typeId, member.data.input), member.target),
      ' = new ', ...frameworkLink(naming, 'input-port'), `<>(this, this::${naming.handlerFor(typeId, member.data.input)});`],
    { member: member.id, origin: methodOrigin(method), marked: true });
  }
  const [watch] = membersOfKind(unit, 'watch');
  if (watch) {
    const { input, event, inputPart } = watch.data;
    out.line(1, ['final ', ...frameworkLink(naming, 'input-port'), `<${naming.eventName(event)}> ${naming.watchInput(typeId, input)} = takeIn();`],
      { member: watch.id, part: inputPart, origin: watch.origin, note: watchInputComment(input) });
  }
  const states = membersOfKind(unit, 'state');
  if (!states.length) return;
  const initial = states.find(member => member.data.initial);
  const enumName = naming.stateEnumName(typeId);
  if (initial) {
    out.line(1, [`${enumName} state = ${enumName}.`, stateLink(scope.naming, scope.typeId, initial.data.state), ';'],
      { member: initial.id, origin: initial.origin });
  } else {
    out.line(1, [`${enumName} state;`], { member: unit.id });
  }
}

/** A watchdog's constructor: it passes its ping event and its Watch's values to the framework watchdog it extends. */
function printWatchConstructor(out, watch, { naming, typeId }) {
  const { method, intervalMs, timeoutMs, onFailure } = watch.data;
  const ping = method === 'ping-echo' ? [`${naming.eventName('Ping')}::new, `] : [];
  const at = { member: watch.id, origin: watch.origin };
  out.line(1, [`${naming.typeName(typeId)}() {`], at);
  out.line(2, ['super(', ...ping, `${named('intervalMs', javaLiteral(intervalMs))}, ${named('timeoutMs', javaLiteral(timeoutMs))}, `,
    `${named('onFailure', javaLiteral(onFailure))});`], { ...at, marked: true });
  out.line(1, ['}'], at);
}

/** The Heartbeat routines, begun when the component begins serving: each a periodic task of the framework's. */
function printBegan(out, routines, { naming, typeId }) {
  for (const [index, member] of routines.entries()) {
    const at = { member: member.id, origin: member.origin };
    if (index === 0) {
      out.line(1, ['@Override'], at);
      out.line(1, ['public void began() {'], at);
      out.line(2, ['super.began();'], at);
    }
    out.remark(2, [heartbeatComment(member.data)], at);
    out.line(2, ['sendHeartbeats(', elementLink(naming.outputName(typeId, member.data.output), portTarget('output', typeId, member.data.output)),
      `, ${naming.eventName(member.data.event)}::new);`], { ...at, marked: true });
    if (index === routines.length - 1) out.line(1, ['}'], at);
  }
}

/**
 * What a send passes on its output (code-model.mjs, `sendOf`): the handled item, or a new event of the type it sends.
 * A type of the hierarchy is an interface, so a new one is an instance of an anonymous class that implements it.
 */
function sent({ as, how, hierarchy }, param, naming) {
  const name = naming.eventName(as);
  const made = hierarchy ? `new ${name}() {}` : `new ${name}(/* ... */)`;
  return { item: param, cast: `(${name}) ${param}`, new: made,
    either: `${param} instanceof ${name} ? (${name}) ${param} : ${made}` }[how];
}

/** Java's pieces of an input port's method (printer-parts.mjs, `printInputMethod`). */
function methodSyntax(out, scope) {
  const { naming, typeId } = scope;
  const stateIs = (state, test) => [`state ${test} ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, state)];
  const isA = (param, event) => [`${param} instanceof `, eventTypeLink(naming, event)];
  return {
    // The port's name, a link, is its `Input` field; the method is plain.
    signature: (port, param) => [`void ${naming.handlerFor(typeId, port.data.input)}(${naming.eventName(port.data.event)} ${param}) {`],
    guardReturns: ({ data: { state, is, requestClass } }, param) => [
      ...(state ? [['if (', ...stateIs(state, '!='), ') return;']] : []),
      ...(is ? [['if (!(', ...isA(param, is), ')) return;']] : []),
      ...(requestClass ? [[`if (!${JSON.stringify(requestClass)}.equals(${param}.requestClass())) return;`]] : []),
    ],
    condition: ({ data: { state, is, requestClass } }, param) => {
      const tests = [...(state ? [stateIs(state, '==')] : []), ...(is ? [isA(param, is)] : []),
        ...(requestClass ? [[`${JSON.stringify(requestClass)}.equals(${param}.requestClass())`]] : [])];
      return tests.length ? tests.flatMap((test, index) => [...(index ? [' && '] : []), ...test]) : null;
    },
    branch: (keyword, condition) => ({ if: ['if (', ...(condition ?? []), ') {'],
      elif: ['} else if (', ...(condition ?? []), ') {'], else: ['} else {'] })[keyword],
    /** What every alternative does: its sends, its state move and its timers, which pass the input's field. */
    effects(handler, depth, param) {
      const at = { member: handler.id, origin: handler.origin };
      const { always } = handler.data;
      for (const port of always.sends) {
        out.line(depth, [elementLink(naming.outputName(typeId, port), portTarget('output', typeId, port)),
          `.send(${sent(handler.data.sent[port], param, naming)});`], at);
      }
      if (always.nextState) {
        out.line(depth, [`state = ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, always.nextState.state), ';'],
          { ...at, part: always.nextState.part });
      }
      for (const timer of always.timers) {
        const field = naming.inputField(typeId, timer.input);
        const pieces = field
          ? [`after(${javaLiteral(timer.delayMs)}, `, elementLink(field, portTarget('input', typeId, timer.input)), ');']
          : [`// ${unhandledTimerComment(timer)}`];
        out.line(depth, pieces, { ...at, part: timer.part });
      }
      return always.sends.length + (always.nextState ? 1 : 0) + always.timers.length;
    },
    emptyBody: null,
    endChain: ['}'],
    close: ['}'],
  };
}

function printComponentClass(out, unit, { naming }) {
  const typeId = unit.target.id;
  const methods = inputMethods(unit);
  const outputs = membersOfKind(unit, 'output');
  // A timer passes the `Input` field of the input it triggers.
  const scheduled = new Set(membersOfKind(unit, 'handler').flatMap(member => member.data.always.timers.map(timer => timer.input)));
  const scope = { naming, typeId,
    // The fields a method body names without `this.`, which its parameter must not hide.
    fields: ['state', ...outputs.map(member => naming.outputName(typeId, member.data.port)),
      ...methods.filter(({ port }) => scheduled.has(port.data.input)).map(({ port }) => naming.inputField(typeId, port.data.input))],
    workloads: membersOfKind(unit, 'comment').filter(member => member.target.kind === 'workload') };
  const states = membersOfKind(unit, 'state');
  const comments = membersOfKind(unit, 'comment').filter(member => member.data.unhandled);
  if (states.length) printStateEnum(out, unit, scope);
  classLine(out, naming.typeName(typeId), unit, naming);
  // The roles later style claims give the class; the first claim's role is its base class.
  for (const member of membersOfKind(unit, 'comment').filter(item => item.target.kind === 'style-claim')) {
    out.line(1, [`// ${member.data.text}`], { member: member.id, origin: member.origin });
  }
  const [watch] = membersOfKind(unit, 'watch');
  const routines = membersOfKind(unit, 'periodic');
  const hasFields = states.length > 0 || outputs.length > 0 || methods.length > 0 || Boolean(watch);
  const blocks = [
    ...(hasFields ? [() => printFields(out, unit, scope)] : []),
    ...(watch ? [() => printWatchConstructor(out, watch, scope)] : []),
    ...(routines.length ? [() => printBegan(out, routines, scope)] : []),
    ...methods.map(method => () => printInputMethod(out, method, scope,
      naming.local.unique([...scope.fields, naming.local.memberName(method.port.data.event ?? placeholderEvent)]).at(-1),
      methodSyntax(out, scope))),
    ...(comments.length ? [() => comments.forEach(member => {
      out.line(1, [`// ${unhandledInputComment(member.data)}`], { member: member.id, origin: member.origin, marked: true });
      printWorkloads(out, 1, arrivingAt(scope.workloads, member.data.input), 'arrives', naming);
    })] : []),
  ];
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block();
  });
  out.line(0, ['}'], { member: unit.id });
}

/**
 * Where a scope's names are: `this.` fields in an assembly class, locals in the system's method; hosts as
 * `platform.host("…")` at the top and as host-role parameters in a class.
 */
function wiringScope(unit, { naming }) {
  // The assembly definition whose class this is; undefined for the system's wiring.
  const scope = unit.kind === 'assembly-class' ? unit.target.id : undefined;
  const prefix = scope === undefined ? '' : 'this.';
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
  return { naming, scope, prefix, hostPieces, occurrence, end };
}

/** The class a creation makes, as pieces with a link: a component type, an assembly class, or a connector class. */
const createdClass = {
  component: (member, at) => [elementLink(at.naming.typeName(member.data.type), { kind: 'type', id: member.data.type })],
  assembly: (member, at) => [elementLink(at.naming.assemblyName(member.data.definition),
    { kind: 'assembly-definition', id: member.data.definition })],
  connector: (member, at) => (member.data.concept ? frameworkLink(at.naming, member.data.concept)
    : [elementLink(at.naming.connectorTypeName(member.data.type), { kind: 'connector-type', id: member.data.type })]),
};

/** What a creation assigns: running a component on its host, constructing an assembly or a connector. */
const creationValues = {
  component: (member, at) => [...at.hostPieces(member.data.host ?? member.data.hostRole), '.run(new ',
    ...createdClass.component(member, at), '()', ...(member.data.queue === undefined ? [] : [`, ${named('queue', member.data.queue)}`]), ')'],
  // The hosts are passed in the order the definition takes its host roles, which is the order the creation lists them.
  assembly: (member, at) => ['new ', ...createdClass.assembly(member, at), '(',
    ...member.data.hosts.flatMap(({ host }, index) => [index ? ', ' : '', ...at.hostPieces(host)]), ')'],
  connector: (member, at) => {
    const { settings, roles = {}, type } = member.data;
    const withs = Object.entries(settings).map(([key, value]) => `.with(${JSON.stringify(key)}, ${javaLiteral(value)})`);
    // A catalog type that names a role otherwise than its framework class says so, so that attachments use its names.
    const renames = Object.entries(roles)
      .map(([framework, own]) => `.renamed(${JSON.stringify(at.naming.local.memberName(framework))}, `
        + `${JSON.stringify(at.naming.roleName(own, type))})`);
    return ['new ', ...createdClass.connector(member, at), '()', ...withs, ...renames];
  },
};

/** The name a creation gives what it creates in its scope. */
const createdName = (member, at) => at.naming.occurrenceName(at.scope, member.data.instance ?? member.data.assembly
  ?? member.data.connector);

const creationLine = (member, at) => (at.scope === undefined
  ? ['var ', createdName(member, at), ' = ', ...creationValues[member.data.of](member, at), ';']
  : [`this.${createdName(member, at)} = `, ...creationValues[member.data.of](member, at), ';']);

const bindingPrinters = {
  line: (member, at) => {
    const { from, to, concept, delayMs, weight } = member.data;
    const extra = weight !== undefined
      ? [`, ${named('delayMs', javaLiteral(delayMs ?? 0))}, ${named('weight', javaLiteral(weight))}`]
      : delayMs ? [`, ${named('delayMs', javaLiteral(delayMs))}`] : [];
    return [...at.end(from, 'output'), '.connect(', ...frameworkLink(at.naming, concept), '.class, ',
      ...at.end(to, 'input'), ...extra, ');'];
  },
  attachment: (member, at) => {
    const { connector, direction, endpoint, match, event } = member.data;
    const roleTarget = member.refs.find(ref => ref.kind === 'role');
    return [...at.occurrence('connector', connector), '.role("', elementLink(at.naming.targetName(roleTarget), roleTarget),
      '").attach(', ...at.end(endpoint, direction === 'input' ? 'output' : 'input'),
      ...(match === undefined ? [] : [`, ${named('match', JSON.stringify(match))}`]),
      ...(event === undefined ? [] : [', ', eventTypeLink(at.naming, event), '.class']), ');'];
  },
};

/**
 * The body of a wiring scope at `depth`: the experiment, the creations, then the bindings, each network element
 * stated before the first line it carries; an assembly ends with its boundary ports.
 */
function printWiringBody(out, unit, at, depth) {
  const { opening, carriersOf } = wiringComments(out, unit, depth);
  const statement = member => () => {
    carriersOf(member);
    const pieces = member.kind === 'creation' ? creationLine(member, at) : bindingPrinters[member.data.via](member, at);
    out.line(depth, pieces, { member: member.id, origin: member.origin, marked: true, note: lifecycleNote(member) });
  };
  const boundary = port => () => out.line(depth, [`this.${at.naming.boundaryName(at.scope, port.port)} = `,
    ...at.end(port.to ?? port.from, port.to ? 'input' : 'output'), ';'], { member: unit.id, part: port.id });
  const blocks = [
    membersOfKind(unit, 'creation').map(statement),
    membersOfKind(unit, 'binding').map(statement),
    unit.kind === 'assembly-class' ? [...unit.data.inputs, ...unit.data.outputs].map(boundary) : [],
  ].filter(block => block.length);
  // The opening comments sit directly under the signature; the blocks after them are separated by a blank line.
  opening();
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block.forEach(print => print());
  });
}

function printWiring(out, unit, options) {
  out.line(0, ['static void buildSystem(', ...frameworkLink(options.naming, 'platform'), ' platform) {'],
    { member: unit.id });
  printWiringBody(out, unit, wiringScope(unit, options), 1);
  out.line(0, ['}'], { member: unit.id });
}

/** An assembly's fields: one per occurrence it creates, typed by its class, then its boundary ports. */
function printAssemblyFields(out, unit, at) {
  for (const member of membersOfKind(unit, 'creation')) {
    const type = member.data.of === 'connector' ? frameworkText(at.naming, 'connector')
      : createdClass[member.data.of](member, at)[0].text;
    out.line(1, [`final ${type} ${createdName(member, at)};`], { member: member.id, origin: member.origin });
  }
  const port = (concept, { id, port: name, event }) => out.line(1, ['final ', ...frameworkLink(at.naming, concept),
    `<${at.naming.eventName(event)}> ${at.naming.boundaryName(at.scope, name)};`], { member: unit.id, part: id });
  unit.data.inputs.forEach(item => port('input-port', item));
  unit.data.outputs.forEach(item => port('output-port', item));
}

function printAssemblyClass(out, unit, options) {
  const at = wiringScope(unit, options);
  const { naming: table } = options;
  const name = table.assemblyName(unit.target.id);
  classLine(out, name, unit, table);
  const hasFields = membersOfKind(unit, 'creation').length + unit.data.inputs.length + unit.data.outputs.length > 0;
  if (hasFields) {
    printAssemblyFields(out, unit, at);
    out.blank();
  }
  const roles = unit.data.hostRoles.flatMap((role, index) => [index ? ', ' : '', ...frameworkLink(table, 'host'),
    ` ${table.hostRoleName(unit.target.id, role)}`]);
  out.line(1, [`${name}(`, ...roles, ') {'], { member: unit.id });
  printWiringBody(out, unit, at, 2);
  out.line(1, ['}'], { member: unit.id });
  out.line(0, ['}'], { member: unit.id });
}

/**
 * A customized connector type: its constructor composes its elements in pipeline order with the type's values, and
 * declares each role with its direction and, for a reply role, its phase.
 */
function printConnectorClass(out, unit, { naming }) {
  const link = concept => frameworkLink(naming, concept);
  const name = naming.connectorTypeName(unit.target.id);
  out.line(0, [`class ${name} extends `, ...link(unit.base.concept), ' {'], { member: unit.id, marked: true });
  out.line(1, [`${name}() {`], { member: unit.id });
  out.line(2, ['super('], { member: unit.id });
  const compose = membersOfKind(unit, 'compose');
  compose.forEach((member, index) => {
    const values = elementParameters[member.data.element].filter(key => member.data.parameters[key] !== undefined)
      .map(key => javaLiteral(member.data.parameters[key]));
    const after = index === compose.length - 1 ? ');' : ',';
    out.line(3, ['new ', ...link(member.data.concept), `(${values.join(', ')})${after}`],
      { member: member.id, origin: member.origin, marked: true });
  });
  if (!compose.length) out.line(3, [');'], { member: unit.id });
  for (const member of membersOfKind(unit, 'role')) {
    const { role, direction, phase } = member.data;
    const where = [naming.roleName(role, unit.target.id), direction, ...(phase === 'request' ? [] : [phase])]
      .map(text => JSON.stringify(text)).join(', ');
    out.line(2, ['new ', ...link('connector-role'), `(this, ${where});`], { member: member.id, origin: member.origin, marked: true });
  }
  out.line(1, ['}'], { member: unit.id });
  out.line(0, ['}'], { member: unit.id });
}

/**
 * An inline routing policy: a stub of the framework's policy whose `choose` states the policy's steps and its updates
 * on choosing, and whose `settled` (only when it has any) its updates when a receiver is done.
 */
function printPolicyClass(out, unit, { naming }) {
  const input = frameworkLink(naming, 'input-port');
  const { telemetry, choose, settled } = unit.data;
  classLine(out, naming.targetName(unit.target), unit, naming);
  const at = { member: unit.id };
  if (telemetry) out.line(1, [`// ${telemetry}`], at);
  out.line(1, ['@Override'], at);
  // The framework's methods are public, as everything a design in its own package uses.
  out.line(1, ['public ', ...input, '<?> choose(List<', ...input, '<?>> receivers, Object item) {'], at);
  for (const step of choose) out.line(2, [`// ${step}`], at);
  out.line(2, ['return null;'], at);
  out.line(1, ['}'], at);
  if (settled.length) {
    out.blank();
    out.line(1, ['@Override'], at);
    out.line(1, ['public void settled(', ...input, '<?> receiver) {'], at);
    for (const step of settled) out.line(2, [`// ${step}`], at);
    out.line(1, ['}'], at);
  }
  out.line(0, ['}'], at);
}

/**
 * An event type of the hierarchy: an interface, which extends each of its parents, so that a type may have several
 * and a guard tests it with `instanceof`. A root extends the framework's `Item`, the facts every item carries.
 */
function printEventType(out, unit, { naming }) {
  const parents = unit.data.parents.length
    ? unit.data.parents.flatMap((parent, index) => [index ? ', ' : '', eventTypeLink(naming, parent)])
    : [naming.frameworkName('Item')];
  out.line(0, [`interface ${naming.eventName(unit.target.id)} extends `, ...parents, ' {}'], { member: unit.id, marked: true });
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
 * Prints one unit as Java.
 * @param {import('../code-model.mjs').Unit} unit
 * @param {{ naming: ReturnType<import('./naming.mjs').designNames> }} options `naming` is the design's Java naming
 *   table, which names every class of the design and of the framework.
 * @returns {import('./line-writer.mjs').Printed}
 */
export function printJava(unit, { naming }) {
  const printUnitKind = unitPrinters[unit.kind];
  if (!printUnitKind) throw new Error(`The Java printer has no form for a ${unit.kind} unit.`);
  const out = lineWriter({ indent: '    ', comment: text => `// ${text}`, origin: unit.origin });
  printUnitKind(out, unit, { naming });
  return out.printed();
}
