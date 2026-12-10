// The TypeScript printer: a component type is a class with one `async on<Port>` handler method per input; an output
// is a typed callback, a `readonly` field `Output<Event>` that a handler awaits to send; states are a string `enum`
// that guards handlers, and a timer is `this.after(ms, this.onPort)`. Stubs hold the derived comment and the sends;
// origin marks are trailing comments. The system's wiring is a function `buildSystem(platform)` whose locals are the
// occurrences, and an assembly is a class whose constructor takes its host roles as one options object and wires its
// members as locals; its boundary ports are its fields. A creation runs a component on its host, a binding is one call
// on the output (`connect`) or on the connector's role (`attach`); where Python passes keywords, TypeScript passes an
// options object (`{ queue: 16 }`, `{ delayMs: 10 }`). A customized connector type is a class whose constructor
// composes its elements and whose fields are its roles. An output with a routing attachment passes its policy: the
// framework's class of a built-in one, or the design's own class of an inline one, which fills the framework's
// `RoutingPolicy` as a stub. A watchdog's class passes its Watch's values to the framework watchdog it extends and
// holds the Watch's input; a Heartbeat routine is begun in `began`. A component's life-cycle times are a comment on its
// creation line. A style claim's reading is a block of comments. Every name comes from the naming table.
import { heartbeatComment, routingPhrase, unhandledInputComment, unhandledTimerComment } from '../code-comments.mjs';
import { portTarget } from '../code-targets.mjs';
import { elementLink, lineWriter } from './line-writer.mjs';
import { placeholderEvent } from './naming.mjs';
import {
  arrivingAt, eventTypeLink, frameworkLink, frameworkText, inputMethods, lifecycleNote, membersOfKind, printCommentBlock,
  printInputMethod, printWorkloads, stateLink, watchInputComment, wiringComments,
} from './printer-parts.mjs';

/**
 * Names TypeScript code and the framework already use. At module level: `Promise`, which every handler returns (the
 * framework's classes take no design name: the naming table qualifies one a design name takes, `studio.Publisher`);
 * and, in a design that declares event types, `Error`, the global error class an event type of a hierarchy is often
 * named like (a design without one keeps the names it always had).
 * In a component or assembly class: the public and protected members of the framework's `Component` and of
 * `SendsOnlyOver`, the base of its role classes, `state`, which holds a component's current state, `hosts`, an assembly constructor's parameter,
 * `studio`, the framework's namespace, which an assembly's locals must not hide, and the members of a component's life
 * cycle and of a watchdog's Watch (`platform`, `serving`, `began`, `stopped`, `sendHeartbeats`, `takeIn`, and the
 * framework watchdogs' public members, `watch`, `heard`, `intervalMs`, …). Among the system function's
 * locals: `platform`, its parameter, `studio`, and `console`, the global the framework reports failures through. Beside
 * a connector's roles: the public and protected members of the framework's `Connector` and of its line classes.
 */
export const typescriptReservedNames = {
  module: ['Promise'],
  hierarchy: ['Error'],
  member: ['after', 'state', 'admit', 'admitted', 'canAdmit', 'room', 'waitingPlaces', 'maySendOver', 'calling',
    'sendsOver', 'waits', 'hosts', 'studio', 'platform', 'serving', 'began', 'stopped', 'sendHeartbeats', 'takeIn',
    'watch', 'uses', 'echoed', 'heard', 'sendPing', 'suspected', 'intervalMs', 'timeoutMs', 'onFailure'],
  wiring: ['platform', 'studio', 'console'],
  connector: ['offer', 'settle', 'addSender', 'addReceiver', 'renamed', 'add', 'callerWaits', 'elements', 'receivers',
    'handOver', 'routing', 'senders', 'returns', 'chosen'],
};

/** A TypeScript literal for a setting or parameter value from the design document. */
export function typescriptLiteral(value) {
  return value === null || value === undefined ? 'null' : JSON.stringify(value);
}

/** An options object of design values in the language's names, such as `{ delayMs: 3 }`; empty without any. */
function optionsText(values, naming) {
  const entries = Object.entries(values).map(([key, value]) => `${naming.local.memberName(key)}: ${typescriptLiteral(value)}`);
  return entries.length ? `{ ${entries.join(', ')} }` : '';
}

/**
 * What an output passes after its owner: its routing policy, the framework class of a built-in policy or the design's
 * class of an inline one. Weights are on the bindings.
 */
function routingArgument(routing, { naming }) {
  if (routing?.policyTarget) {
    return [', { routing: new ', elementLink(naming.targetName(routing.policyTarget), routing.policyTarget), '() }'];
  }
  if (!routing?.policy) return [];
  const concept = `policy:${routing.policy}`;
  return [', { routing: new ', ...frameworkLink(naming, concept), '() }'];
}

/** A class line: its base class, marked with the style claim that decided it; `{}` closes a class with no body. */
function classLine(out, name, unit, naming, body = true) {
  const base = unit.base ? [' extends ', ...frameworkLink(naming, unit.base.concept)] : [];
  out.line(0, [`class ${name}`, ...base, body ? ' {' : ' {}'], { member: unit.id, marked: true, origin: unit.base?.origin ?? unit.origin });
}

function printStateEnum(out, unit, { naming, typeId }) {
  out.line(0, [`enum ${naming.stateEnumName(typeId)} {`], { member: unit.id });
  for (const member of membersOfKind(unit, 'state')) {
    out.line(1, [`${naming.constantName(typeId, member.data.state)} = ${JSON.stringify(member.data.state)},`],
      { member: member.id, origin: member.origin, marked: true });
  }
  out.line(0, ['}'], { member: unit.id });
  out.blank();
}

/** The fields of a component class: an `Output` per output port, then the state it starts in. */
function printFields(out, unit, scope) {
  const { naming, typeId } = scope;
  for (const member of membersOfKind(unit, 'output')) {
    const { routing } = member.data;
    const at = { member: member.id, origin: member.origin };
    if (routing?.telemetry) out.line(1, [`// ${routingPhrase}${routing.telemetry}`], at);
    out.line(1, [`readonly ${naming.outputName(typeId, member.data.port)}: `, ...frameworkLink(naming, 'output-port'),
      `<${naming.eventName(member.data.event)}> = ${frameworkText(naming, 'output-port')}(this`, ...routingArgument(routing, scope), ');'],
    { ...at, marked: true });
    printWorkloads(out, 1, scope.workloads.filter(workload => workload.data.completes?.output === member.data.port), 'completes', naming);
  }
  const [watch] = membersOfKind(unit, 'watch');
  if (watch) {
    const { input, event, inputPart } = watch.data;
    out.line(1, [`readonly ${naming.watchInput(typeId, input)}: `, ...frameworkLink(naming, 'input-port'), `<${naming.eventName(event)}> = this.takeIn;`],
      { member: watch.id, part: inputPart, origin: watch.origin, note: watchInputComment(input) });
  }
  const states = membersOfKind(unit, 'state');
  if (!states.length) return;
  const initial = states.find(member => member.data.initial);
  const stateEnum = naming.stateEnumName(typeId);
  if (initial) out.line(1, [`state = ${stateEnum}.`, stateLink(scope.naming, scope.typeId, initial.data.state), ';'], { member: initial.id, origin: initial.origin });
  else out.line(1, [`state?: ${stateEnum};`], { member: unit.id });
}

/** A watchdog's constructor: it passes its ping event and its Watch's values to the framework watchdog it extends. */
function printWatchConstructor(out, watch, { naming }) {
  const { method, intervalMs, timeoutMs, onFailure } = watch.data;
  const ping = method === 'ping-echo' ? [`ping: () => new ${naming.eventName('Ping')}(), `] : [];
  const at = { member: watch.id, origin: watch.origin };
  out.line(1, ['constructor() {'], at);
  out.line(2, ['super({ ', ...ping, `intervalMs: ${typescriptLiteral(intervalMs)}, timeoutMs: ${typescriptLiteral(timeoutMs)}, `,
    `onFailure: ${typescriptLiteral(onFailure)} });`], { ...at, marked: true });
  out.line(1, ['}'], at);
}

/** The Heartbeat routines, begun when the component begins serving: each a periodic task of the framework's. */
function printBegan(out, routines, { naming, typeId }) {
  for (const [index, member] of routines.entries()) {
    const at = { member: member.id, origin: member.origin };
    if (index === 0) {
      out.line(1, ['override began(): void {'], at);
      out.line(2, ['super.began();'], at);
    }
    out.remark(2, [heartbeatComment(member.data)], at);
    out.line(2, ['this.sendHeartbeats(this.', elementLink(naming.outputName(typeId, member.data.output), portTarget('output', typeId, member.data.output)),
      `, () => new ${naming.eventName(member.data.event)}());`], { ...at, marked: true });
    if (index === routines.length - 1) out.line(1, ['}'], at);
  }
}

/** What a send passes on its output (code-model.mjs, `sendOf`): the handled item, or a new event of the type it sends. */
function sent({ as, how }, param, naming) {
  const name = naming.eventName(as);
  return { item: param, cast: `${param} as ${name}`, new: `new ${name}()`,
    either: `${param} instanceof ${name} ? ${param} : new ${name}()` }[how];
}

/** TypeScript's pieces of an input port's method (printer-parts.mjs, `printInputMethod`). */
function methodSyntax(out, scope) {
  const { naming, typeId } = scope;
  const stateIs = (state, test) => [`this.state ${test} ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, state)];
  const isA = (param, event) => [`${param} instanceof `, eventTypeLink(naming, event)];
  return {
    signature: (port, param) => ['async ', elementLink(naming.handlerFor(typeId, port.data.input), port.target),
      `(${param}: ${naming.eventName(port.data.event)}): Promise<void> {`],
    guardReturns: ({ data: { state, is, requestClass } }, param) => [
      ...(state ? [['if (', ...stateIs(state, '!=='), ') return;']] : []),
      ...(is ? [['if (!(', ...isA(param, is), ')) return;']] : []),
      ...(requestClass ? [[`if (${param}.requestClass !== ${JSON.stringify(requestClass)}) return;`]] : []),
    ],
    condition: ({ data: { state, is, requestClass } }, param) => {
      const tests = [...(state ? [stateIs(state, '===')] : []), ...(is ? [isA(param, is)] : []),
        ...(requestClass ? [[`${param}.requestClass === ${JSON.stringify(requestClass)}`]] : [])];
      return tests.length ? tests.flatMap((test, index) => [...(index ? [' && '] : []), ...test]) : null;
    },
    branch: (keyword, condition) => ({ if: ['if (', ...(condition ?? []), ') {'],
      elif: ['} else if (', ...(condition ?? []), ') {'], else: ['} else {'] })[keyword],
    /** What every alternative does: its sends, its state move and its timers. */
    effects(handler, depth, param) {
      const at = { member: handler.id, origin: handler.origin };
      const { always } = handler.data;
      for (const port of always.sends) {
        out.line(depth, ['await this.', elementLink(naming.outputName(typeId, port), portTarget('output', typeId, port)),
          `(${sent(handler.data.sent[port], param, naming)});`], at);
      }
      if (always.nextState) {
        out.line(depth, [`this.state = ${naming.stateEnumName(typeId)}.`, stateLink(naming, typeId, always.nextState.state), ';'],
          { ...at, part: always.nextState.part });
      }
      for (const timer of always.timers) {
        const method = naming.handlerFor(typeId, timer.input);
        const pieces = method
          ? [`this.after(${timer.delayMs}, this.`, elementLink(method, portTarget('input', typeId, timer.input)), ');']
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
  const scope = { naming, typeId,
    workloads: membersOfKind(unit, 'comment').filter(member => member.target.kind === 'workload') };
  const states = membersOfKind(unit, 'state');
  const claims = membersOfKind(unit, 'comment').filter(member => member.target.kind === 'style-claim');
  const unhandled = membersOfKind(unit, 'comment').filter(member => member.data.unhandled);
  const [watch] = membersOfKind(unit, 'watch');
  const routines = membersOfKind(unit, 'periodic');
  const hasFields = states.length > 0 || membersOfKind(unit, 'output').length > 0 || Boolean(watch);
  const blocks = [
    ...(hasFields ? [() => printFields(out, unit, scope)] : []),
    ...(watch ? [() => printWatchConstructor(out, watch, scope)] : []),
    ...(routines.length ? [() => printBegan(out, routines, scope)] : []),
    ...methods.map(method => () => printInputMethod(out, method, scope,
      naming.local.memberName(method.port.data.event ?? placeholderEvent), methodSyntax(out, scope))),
    ...(unhandled.length ? [() => unhandled.forEach(member => {
      out.line(1, [`// ${unhandledInputComment(member.data)}`], { member: member.id, origin: member.origin, marked: true });
      printWorkloads(out, 1, arrivingAt(scope.workloads, member.data.input), 'arrives', naming);
    })] : []),
  ];
  if (states.length) printStateEnum(out, unit, scope);
  classLine(out, naming.typeName(typeId), unit, naming, blocks.length > 0 || claims.length > 0);
  // The roles later style claims give the class; the first claim's role is its base class.
  for (const member of claims) out.line(1, [`// ${member.data.text}`], { member: member.id, origin: member.origin });
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block();
  });
  if (blocks.length || claims.length) out.line(0, ['}'], { member: unit.id });
}

/**
 * Where a scope's names are: locals of the system function or of an assembly class's constructor; hosts as
 * `platform.host("…")` at the top and as `hosts.{role}` in a class.
 */
function wiringScope(unit, { naming }) {
  // The assembly definition whose class this is; undefined for the system's wiring.
  const scope = unit.kind === 'assembly-class' ? unit.target.id : undefined;
  const hostPieces = name => (scope === undefined
    ? ['platform.host("', elementLink(name, { kind: 'host', id: name }), '")'] : [`hosts.${naming.hostRoleName(scope, name)}`]);
  const occurrence = (kind, id) => [elementLink(naming.occurrenceName(scope, id), scope === undefined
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
    return [`${naming.occurrenceName(scope, bound.member)}.${naming.local.memberName(bound.port)}`];
  };
  return { naming, scope, hostPieces, occurrence, end };
}

const creationPrinters = {
  component: (member, at) => [`const ${at.naming.occurrenceName(at.scope, member.data.instance)} = `,
    ...at.hostPieces(member.data.host ?? member.data.hostRole), '.run(new ',
    elementLink(at.naming.typeName(member.data.type), { kind: 'type', id: member.data.type }), '()',
    ...(member.data.queue === undefined ? [] : [`, { queue: ${member.data.queue} }`]), ');'],
  assembly: (member, at) => {
    const roles = member.data.hosts.flatMap(({ role, host }, index) => [index ? ', ' : '',
      `${at.naming.hostRoleName(member.data.definition, role)}: `, ...at.hostPieces(host)]);
    return [`const ${at.naming.occurrenceName(at.scope, member.data.assembly)} = new `,
      elementLink(at.naming.assemblyName(member.data.definition), { kind: 'assembly-definition', id: member.data.definition }),
      ...(roles.length ? ['({ ', ...roles, ' });'] : ['();'])];
  },
  connector: (member, at) => {
    const { concept, type, settings, roles = {} } = member.data;
    const connectorClass = concept ? frameworkLink(at.naming, concept)
      : [elementLink(at.naming.connectorTypeName(type), { kind: 'connector-type', id: type })];
    // A catalog type that names a role otherwise than its framework class says so, so that attachments use its names.
    const renames = Object.entries(roles).map(([framework, own]) => `${at.naming.local.memberName(framework)}: `
      + JSON.stringify(at.naming.roleName(own, type)));
    return [`const ${at.naming.occurrenceName(at.scope, member.data.connector)} = new `, ...connectorClass,
      `(${optionsText(settings, at.naming)})`, ...(renames.length ? [`.renamed({ ${renames.join(', ')} })`] : []), ';'];
  },
};

const bindingPrinters = {
  line: (member, at) => {
    const { from, to, concept, delayMs, weight } = member.data;
    const options = optionsText({ ...(delayMs ? { delayMs } : {}), ...(weight === undefined ? {} : { weight }) }, at.naming);
    return [...at.end(from, 'output'), '.connect(', ...frameworkLink(at.naming, concept), ', ', ...at.end(to, 'input'),
      ...(options ? [`, ${options}`] : []), ');'];
  },
  attachment: (member, at) => {
    const { connector, direction, endpoint, match, event } = member.data;
    const roleTarget = member.refs.find(ref => ref.kind === 'role');
    const options = [...(match === undefined ? [] : [[`match: ${JSON.stringify(match)}`]]),
      ...(event === undefined ? [] : [['event: ', eventTypeLink(at.naming, event)]])];
    return [...at.occurrence('connector', connector), '.', elementLink(at.naming.targetName(roleTarget), roleTarget),
      '.attach(', ...at.end(endpoint, direction === 'input' ? 'output' : 'input'),
      ...(options.length ? [', { ', ...options.flatMap((option, index) => [index ? ', ' : '', ...option]), ' }'] : []), ');'];
  },
};

/**
 * The body of a wiring scope at `depth`: the experiment, the creations, then the bindings, each network element
 * stated before the first line it carries; an assembly ends by setting its boundary ports.
 */
function printWiringBody(out, unit, at, depth) {
  const { opening, carriersOf } = wiringComments(out, unit, depth);
  const statement = member => () => {
    carriersOf(member);
    const printLine = member.kind === 'creation' ? creationPrinters[member.data.of] : bindingPrinters[member.data.via];
    out.line(depth, printLine(member, at), { member: member.id, origin: member.origin, marked: true, note: lifecycleNote(member) });
  };
  const boundary = (port, bound, direction) => () => out.line(depth,
    [`this.${at.naming.boundaryName(at.scope, port.port)} = `, ...at.end(bound, direction), ';'], { member: unit.id, part: port.id });
  const blocks = [
    membersOfKind(unit, 'creation').map(statement),
    membersOfKind(unit, 'binding').map(statement),
    unit.kind === 'assembly-class' ? [
      ...unit.data.inputs.map(port => boundary(port, port.to, 'input')),
      ...unit.data.outputs.map(port => boundary(port, port.from, 'output')),
    ] : [],
  ].filter(block => block.length);
  // The opening comments sit directly under the signature; the blocks after them are separated by a blank line.
  opening();
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block.forEach(print => print());
  });
}

function printWiring(out, unit, options) {
  out.line(0, ['function buildSystem(platform: ', ...frameworkLink(options.naming, 'platform'), '): void {'],
    { member: unit.id });
  printWiringBody(out, unit, wiringScope(unit, options), 1);
  out.line(0, ['}'], { member: unit.id });
}

/** An assembly definition: its boundary ports are fields, and its constructor takes its host roles and wires it. */
function printAssemblyClass(out, unit, options) {
  const { naming: table } = options;
  const definition = unit.target.id;
  const at = { member: unit.id };
  classLine(out, table.assemblyName(definition), unit, table);
  const ports = [...unit.data.inputs.map(port => ['input-port', port]), ...unit.data.outputs.map(port => ['output-port', port])];
  for (const [concept, port] of ports) {
    out.line(1, [`readonly ${table.boundaryName(definition, port.port)}: `, ...frameworkLink(table, concept),
      `<${table.eventName(port.event)}>;`], { ...at, part: port.id });
  }
  if (ports.length) out.blank();
  const roles = unit.data.hostRoles.flatMap((role, index) => [index ? ', ' : '', `${table.hostRoleName(definition, role)}: `,
    ...frameworkLink(table, 'host')]);
  out.line(1, roles.length ? ['constructor(hosts: { ', ...roles, ' }) {'] : ['constructor() {'], at);
  out.line(2, ['super();'], at);
  printWiringBody(out, unit, wiringScope(unit, options), 2);
  out.line(1, ['}'], at);
  out.line(0, ['}'], at);
}

/**
 * A customized connector type: its fields are its roles, each with its direction and, for a reply role, its phase;
 * its constructor composes its elements in pipeline order with the type's values and passes on an instance's settings.
 */
function printConnectorClass(out, unit, { naming }) {
  const link = concept => frameworkLink(naming, concept);
  classLine(out, naming.connectorTypeName(unit.target.id), unit, naming);
  const roles = membersOfKind(unit, 'role');
  for (const member of roles) {
    const { role, direction, phase } = member.data;
    const where = [direction, ...(phase === 'request' ? [] : [phase])].map(text => JSON.stringify(text)).join(', ');
    out.line(1, [`readonly ${naming.roleName(role, unit.target.id)} = new `, ...link('connector-role'), `(this, ${where});`],
      { member: member.id, origin: member.origin, marked: true });
  }
  if (roles.length) out.blank();
  out.line(1, [`constructor(settings: ${naming.frameworkName('ConnectorSettings')} = {}) {`], { member: unit.id });
  out.line(2, ['super(['], { member: unit.id });
  for (const member of membersOfKind(unit, 'compose')) {
    out.line(3, ['new ', ...link(member.data.concept), `(${optionsText(member.data.parameters, naming)}),`],
      { member: member.id, origin: member.origin, marked: true });
  }
  out.line(2, ['], settings);'], { member: unit.id });
  out.line(1, ['}'], { member: unit.id });
  out.line(0, ['}'], { member: unit.id });
}

/**
 * An inline routing policy: a stub of the framework's policy interface whose `choose` states the policy's steps and
 * its updates on choosing, and whose `settled` (only when it has any) its updates when a receiver is done.
 */
function printPolicyClass(out, unit, { naming }) {
  const input = frameworkLink(naming, 'input-port');
  const { telemetry, choose, settled } = unit.data;
  const at = { member: unit.id };
  classLine(out, naming.targetName(unit.target), unit, naming);
  if (telemetry) out.line(1, [`// ${telemetry}`], at);
  out.line(1, ['choose(receivers: ', ...input, '[], item: unknown): ', ...input, ' | null {'], at);
  for (const step of choose) out.line(2, [`// ${step}`], at);
  out.line(2, ['return null;'], at);
  out.line(1, ['}'], at);
  if (settled.length) {
    out.blank();
    out.line(1, ['settled(receiver: ', ...input, '): void {'], at);
    for (const step of settled) out.line(2, [`// ${step}`], at);
    out.line(1, ['}'], at);
  }
  out.line(0, ['}'], at);
}

/**
 * An event type of the hierarchy: a class that extends its first parent, so that a guard tests it with `instanceof`. A
 * TypeScript class has one base, so a type with further parents names them with the framework's `alsoIs`, after
 * which `instanceof` holds for those parents too. A root carries the request class a guard and a match compare.
 */
function printEventType(out, unit, { naming }) {
  const name = naming.eventName(unit.target.id);
  const [first, ...further] = unit.data.parents;
  const at = { member: unit.id };
  if (first === undefined) {
    out.line(0, [`class ${name} {`], { ...at, marked: true });
    out.line(1, ['readonly requestClass?: string;'], at);
    out.line(0, ['}'], at);
  } else out.line(0, [`class ${name} extends `, eventTypeLink(naming, first), ' {}'], { ...at, marked: true });
  if (further.length) {
    out.line(0, [`alsoIs(${name}`, ...further.flatMap(parent => [', ', eventTypeLink(naming, parent)]), ');'], at);
  }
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
 * Prints one unit as TypeScript.
 * @param {import('../code-model.mjs').Unit} unit
 * @param {{ naming: ReturnType<import('./naming.mjs').designNames> }} options `naming` is the design's TypeScript
 *   naming table, which names every class of the design and of the framework.
 * @returns {import('./line-writer.mjs').Printed}
 */
export function printTypeScript(unit, { naming }) {
  const printUnitKind = unitPrinters[unit.kind];
  if (!printUnitKind) throw new Error(`The TypeScript printer has no form for a ${unit.kind} unit.`);
  const out = lineWriter({ indent: '  ', comment: text => `// ${text}`, origin: unit.origin });
  printUnitKind(out, unit, { naming });
  return out.printed();
}
