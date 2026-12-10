// The C++ printer: a component type is a class with one handler `void on_<port>(const E& item)` per input, outputs
// are `Output<E>` members owned by `this` and sent with `.send(item)`, states are an `enum class` that guards
// handlers, and a timer is `after(ms, &Type::on_x)`. Stubs hold the derived comment and the sends; origin marks are
// trailing comments. The system's wiring is a function `build_system(Platform& platform)` whose locals are references
// to what the platform keeps: a component runs on its host (`host.run<Type>(queue)`), and a connector or an assembly
// is made by the platform (`platform.make<Class>(…)`). An assembly is a class whose constructor takes its host roles,
// creates its members in its initializer list and binds them in its body; its members and boundary ports are data
// members. A binding is one call on the output (`connect<Line>(receiver)`) or on the connector's role
// (`role("name").attach(port)`), and an input port is bound as `port(component, &Type::on_x)`. Connector settings and
// element parameters are designated initializers, in the order the framework's structs declare them. A customized
// connector type is a class whose constructor composes its elements and offers its roles. An output with a routing
// attachment passes its policy: the framework's class of a built-in one, or the design's own class of an inline one,
// which fills the framework's `RoutingPolicy` as a stub. A watchdog's class passes its ping event and its Watch's
// values to the framework watchdog it extends and holds the Watch's input, which the wiring binds as it is; a Heartbeat
// routine is begun in `began`. A component's life-cycle times are a comment on its creation line. A style claim's
// reading is a block of comments. Every name
// comes from the design's naming table. The design's code is meant to live in a namespace of its own that uses the
// framework's (`using namespace studio;`), where a design class named like a framework class hides it: the naming
// table then qualifies that framework class (`studio::Publisher`).
import { namedConnectorProtocols } from '../analysis.mjs';
import { catalogEntry, monitoringConnectorKinds } from '../connector-catalog.mjs';
import { heartbeatComment, routingPhrase, unhandledInputComment, unhandledTimerComment } from '../code-comments.mjs';
import { portTarget } from '../code-targets.mjs';
import { elementLink, lineWriter } from './line-writer.mjs';
import { placeholderEvent } from './naming.mjs';
import {
  arrivingAt, chosenHandlers, eventTypeLink, frameworkLink, inputMethods, lifecycleNote, membersOfKind, printCommentBlock,
  printInputMethod, printWorkloads, stateLink, watchInputComment, wiringComments,
} from './printer-parts.mjs';

/**
 * Names C++ code and the framework already use. At module level none: the design's namespace declares its own names,
 * which hide the framework's, and the naming table qualifies a framework class or type a design name takes
 * (`studio::Publisher`, `studio::Settings`). Inside a class: the public members of `Component` and its role classes,
 * `state` for the current state, `port`, which binds an input port, and the members of a component's life cycle and of
 * a watchdog's Watch (`platform`, `serving`, `began`, `stopped`, `send_heartbeats`, `take_in`). Among the system's locals: its parameter
 * `platform`, and `port`. Roles are looked up by name (`role("…")`), so no role name can shadow a member of `Connector`.
 */
export const cppReservedNames = {
  module: [],
  member: ['after', 'state', 'admit', 'try_admit', 'can_admit', 'admitted', 'stop', 'waiting_places', 'may_send_over',
    'waits', 'port', 'platform', 'serving', 'began', 'stopped', 'send_heartbeats', 'take_in'],
  wiring: ['platform', 'port'],
  connector: [],
};

/** A C++ literal for a setting or parameter value from the design document. */
export function cppLiteral(value) {
  if (value === true) return 'true';
  if (value === false) return 'false';
  if (value === null || value === undefined) return 'std::nullopt';
  return JSON.stringify(value);
}

/**
 * The fields of the framework's `Settings` and of each element's `Parameters`, in declaration order, by their document
 * names: C++ requires designated initializers in that order.
 */
const settingFields = ['delayMs', 'capacity', 'overflow', 'retryMs', 'timeoutMs', 'replyDelayMs', 'blocking'];
const parameterFields = {
  join: ['timeoutMs'],
  buffer: ['scope', 'capacity', 'whenFull'],
  distribute: ['to'],
  transfer: ['delayMs'],
  deliver: ['whenBusy', 'retryMs'],
  reply: ['timeoutMs', 'replyDelayMs', 'callerWaits'],
};

/** `.name = value` for each entry of `values`, in the order of `fields`; any other key follows, in its own order. */
function designated(values, fields, naming) {
  const keys = [...fields.filter(key => Object.hasOwn(values, key)), ...Object.keys(values).filter(key => !fields.includes(key))];
  return keys.map(key => `.${naming.local.memberName(key)} = ${cppLiteral(values[key])}`);
}

/** The class line, with its base class marked with the style claim that decided it, and the access line under it. */
function classHead(out, name, unit, naming) {
  const base = unit.base ? [' : public ', ...frameworkLink(naming, unit.base.concept)] : [];
  out.line(0, [`class ${name}`, ...base, ' {'], { member: unit.id, marked: true, origin: unit.base?.origin ?? unit.origin });
}

const publicLine = (out, unit) => out.line(0, ['public:'], { member: unit.id });
const closeClass = (out, unit) => out.line(0, ['};'], { member: unit.id });

/**
 * What an output passes after its owner: its routing policy, the framework class of a built-in policy or the design's
 * class of an inline one. Weights are on the bindings.
 */
function routingArgument(routing, { naming }) {
  if (routing?.policyTarget) {
    return [', std::make_shared<', elementLink(naming.targetName(routing.policyTarget), routing.policyTarget), '>()'];
  }
  if (!routing?.policy) return [];
  const concept = `policy:${routing.policy}`;
  return [', std::make_shared<', ...frameworkLink(naming, concept), '>()'];
}

function printStateEnum(out, unit, { naming, typeId }) {
  out.line(0, [`enum class ${naming.stateEnumName(typeId)} {`], { member: unit.id });
  for (const member of membersOfKind(unit, 'state')) {
    out.line(1, [`${naming.constantName(typeId, member.data.state)},`], { member: member.id, origin: member.origin, marked: true });
  }
  out.line(0, ['};'], { member: unit.id });
  out.blank();
}

/** The data members: one `Output<E>` per output port, and the current state. */
function printDeclarations(out, unit, scope) {
  const { naming, typeId } = scope;
  for (const member of membersOfKind(unit, 'output')) {
    const { routing } = member.data;
    const at = { member: member.id, origin: member.origin };
    if (routing?.telemetry) out.line(1, [`// ${routingPhrase}${routing.telemetry}`], at);
    out.line(1, [...frameworkLink(naming, 'output-port'), `<${naming.eventName(member.data.event)}> `
      + `${naming.outputName(typeId, member.data.port)}{this`, ...routingArgument(routing, scope), '};'], { ...at, marked: true });
    printWorkloads(out, 1, scope.workloads.filter(workload => workload.data.completes?.output === member.data.port), 'completes', naming);
  }
  const [watch] = membersOfKind(unit, 'watch');
  if (watch) {
    const { input, inputPart } = watch.data;
    out.line(1, [...frameworkLink(naming, 'input-port'), ` ${naming.watchInput(typeId, input)} = take_in();`],
      { member: watch.id, part: inputPart, origin: watch.origin, note: watchInputComment(input) });
  }
  const states = membersOfKind(unit, 'state');
  if (!states.length) return;
  const initial = states.find(member => member.data.initial);
  const enumName = naming.stateEnumName(typeId);
  if (initial) {
    out.line(1, [`${enumName} state = ${enumName}::`, stateLink(scope.naming, scope.typeId, initial.data.state), ';'], { member: initial.id, origin: initial.origin });
  } else {
    out.line(1, [`${enumName} state{};  // the design names no initial state`], { member: unit.id });
  }
}

/** A watchdog's constructor: it passes its ping event and its Watch's values to the framework watchdog it extends. */
function printWatchConstructor(out, unit, watch, { naming, typeId }) {
  const { method, intervalMs, timeoutMs, onFailure } = watch.data;
  const ping = method === 'ping-echo' ? [`.ping = make_event<${naming.eventName('Ping')}>`] : [];
  const values = [...ping, `.interval_ms = ${cppLiteral(intervalMs)}`, `.timeout_ms = ${cppLiteral(timeoutMs)}`,
    `.on_failure = ${cppLiteral(onFailure)}`];
  out.line(1, [`${naming.typeName(typeId)}() : `, ...frameworkLink(naming, unit.base.concept), `({${values.join(', ')}}) {}`],
    { member: watch.id, origin: watch.origin, marked: true });
}

/** The Heartbeat routines, begun when the component begins serving: each a periodic task of the framework's. */
function printBegan(out, unit, routines, { naming, typeId }) {
  for (const [index, member] of routines.entries()) {
    const at = { member: member.id, origin: member.origin };
    if (index === 0) {
      out.line(1, ['void began() override {'], at);
      out.line(2, [...frameworkLink(naming, unit.base.concept), '::began();'], at);
    }
    out.remark(2, [heartbeatComment(member.data)], at);
    out.line(2, ['send_heartbeats(', elementLink(naming.outputName(typeId, member.data.output), portTarget('output', typeId, member.data.output)),
      `, [] { return ${naming.eventName(member.data.event)}{}; });`], { ...at, marked: true });
    if (index === routines.length - 1) out.line(1, ['}'], at);
  }
}

/**
 * A send's statement (code-model.mjs, `sendOf`): it passes the handled item, or a new event of the type it sends. An
 * `either` send is an `if`, not one conditional expression: a conditional with a new event as one branch is a copy,
 * which would slice a subtype the handled item is, and the framework passes on only the handled item itself.
 */
function sendStatement(output, { as, how }, { param, naming, local }) {
  const name = naming.eventName(as);
  const send = value => [...output, `.send(${value});`];
  if (how === 'either') {
    return [`if (auto* ${local} = dynamic_cast<const ${name}*>(&${param})) `, ...send(`*${local}`), ' else ', ...send(`${name}{}`)];
  }
  return send({ item: param, cast: `dynamic_cast<const ${name}&>(${param})`, new: `${name}{}` }[how]);
}

/** C++'s pieces of an input port's method (printer-parts.mjs, `printInputMethod`). */
function methodSyntax(out, scope) {
  const { naming, typeId } = scope;
  const stateIs = (state, test) => [`state ${test} ${naming.stateEnumName(typeId)}::`, stateLink(naming, typeId, state)];
  const isA = (param, event) => ['dynamic_cast<const ', eventTypeLink(naming, event), `*>(&${param})`];
  return {
    // A method that does not use its item keeps the name in a comment, as C++ writes an unused parameter.
    signature: (port, param) => ['void ', elementLink(naming.handlerFor(typeId, port.data.input), port.target),
      `(const ${naming.eventName(port.data.event)}& ${scope.uses(port) ? param : `/*${param}*/`}) {`],
    guardReturns: ({ data: { state, is, requestClass } }, param) => [
      ...(state ? [['if (', ...stateIs(state, '!='), ') return;']] : []),
      ...(is ? [['if (!', ...isA(param, is), ') return;']] : []),
      ...(requestClass ? [[`if (${param}.request_class != ${JSON.stringify(requestClass)}) return;`]] : []),
    ],
    condition: ({ data: { state, is, requestClass } }, param) => {
      const tests = [...(state ? [stateIs(state, '==')] : []), ...(is ? [isA(param, is)] : []),
        ...(requestClass ? [[`${param}.request_class == ${JSON.stringify(requestClass)}`]] : [])];
      return tests.length ? tests.flatMap((test, index) => [...(index ? [' && '] : []), ...test]) : null;
    },
    branch: (keyword, condition) => ({ if: ['if (', ...(condition ?? []), ') {'],
      elif: ['} else if (', ...(condition ?? []), ') {'], else: ['} else {'] })[keyword],
    /** What every alternative does: its sends, its state move and its timers. */
    effects(handler, depth, param) {
      const at = { member: handler.id, origin: handler.origin };
      const { always } = handler.data;
      for (const port of always.sends) {
        const sent = handler.data.sent[port];
        // The handled item as the type it is sent as, named apart from the class's members and the parameter.
        const local = naming.local.unique([...scope.memberNames, param, naming.local.memberName(sent.as)]).at(-1);
        out.line(depth, sendStatement([elementLink(naming.outputName(typeId, port), portTarget('output', typeId, port))], sent,
          { param, naming, local }), at);
      }
      if (always.nextState) {
        out.line(depth, [`state = ${naming.stateEnumName(typeId)}::`, stateLink(naming, typeId, always.nextState.state), ';'],
          { ...at, part: always.nextState.part });
      }
      for (const timer of always.timers) {
        const method = naming.handlerFor(typeId, timer.input);
        const pieces = method
          ? [`after(${timer.delayMs}, &${naming.typeName(typeId)}::`, elementLink(method, portTarget('input', typeId, timer.input)), ');']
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

/** The names a method's parameter must not take: the class's members and the framework's. */
function classMemberNames(unit, naming, typeId) {
  return [...cppReservedNames.member,
    ...membersOfKind(unit, 'output').map(member => naming.outputName(typeId, member.data.port)),
    ...membersOfKind(unit, 'input').map(member => naming.handlerFor(typeId, member.data.input))];
}

function printComponentClass(out, unit, { naming }) {
  const typeId = unit.target.id;
  const methods = inputMethods(unit);
  /**
   * Whether a method uses its item: a guard on its request class or its event type, or a send that passes it on, in a
   * handler the engine can choose.
   */
  const uses = port => chosenHandlers(methods.find(method => method.port === port)).some(({ data }) => Boolean(data.requestClass)
    || Boolean(data.is) || data.always.sends.some(output => data.sent[output].how !== 'new'));
  const memberNames = classMemberNames(unit, naming, typeId);
  const scope = { naming, typeId, uses, memberNames,
    workloads: membersOfKind(unit, 'comment').filter(member => member.target.kind === 'workload') };
  const states = membersOfKind(unit, 'state');
  const comments = membersOfKind(unit, 'comment').filter(member => member.data.unhandled);
  if (states.length) printStateEnum(out, unit, scope);
  classHead(out, naming.typeName(typeId), unit, naming);
  // The roles later style claims give the class; the first claim's role is its base class.
  for (const member of membersOfKind(unit, 'comment').filter(item => item.target.kind === 'style-claim')) {
    out.line(1, [`// ${member.data.text}`], { member: member.id, origin: member.origin });
  }
  const [watch] = membersOfKind(unit, 'watch');
  const routines = membersOfKind(unit, 'periodic');
  const declared = states.length > 0 || membersOfKind(unit, 'output').length > 0 || Boolean(watch);
  const blocks = [
    ...(declared ? [() => printDeclarations(out, unit, scope)] : []),
    ...(watch ? [() => printWatchConstructor(out, unit, watch, scope)] : []),
    ...(routines.length ? [() => printBegan(out, unit, routines, scope)] : []),
    // The parameter must not hide a member of the class, since members are used without `this->`.
    ...methods.map(method => () => printInputMethod(out, method, scope,
      naming.local.unique([...memberNames, naming.local.memberName(method.port.data.event ?? placeholderEvent)]).at(-1),
      methodSyntax(out, scope))),
    ...(comments.length ? [() => comments.forEach(member => {
      out.line(1, [`// ${unhandledInputComment(member.data)}`], { member: member.id, origin: member.origin, marked: true });
      printWorkloads(out, 1, arrivingAt(scope.workloads, member.data.input), 'arrives', naming);
    })] : []),
  ];
  if (blocks.length) publicLine(out, unit);
  blocks.forEach((block, index) => {
    if (index) out.blank();
    block();
  });
  closeClass(out, unit);
}

/**
 * The roles of a catalog type whose name in the design's code differs from the framework's: those the design renames,
 * and those the naming table writes otherwise, such as `return_` for `return`. The creation registers each under that
 * name, so that `role("…")` finds it by the name the attachments print. A customized type offers its roles under
 * those names itself.
 */
function renamedRoles({ concept, roles = {}, type }, naming) {
  if (!concept?.startsWith('connector:')) return [];
  const id = concept.slice('connector:'.length);
  // A monitoring connector's id is its kind; a catalog entry names its kind.
  const kind = monitoringConnectorKinds.find(entry => entry.id === id)?.kind ?? catalogEntry(id).kind;
  return namedConnectorProtocols[kind].roles.map(({ id }) => [id, naming.roleName(roles[id] ?? id, type)])
    .filter(([framework, printed]) => framework !== printed);
}

/** `Settings{…}` for a connector's creation: its settings, then the design's names for the roles it renames. */
function settingsPieces(member, naming) {
  const fields = designated(member.data.settings, settingFields, naming);
  const renames = renamedRoles(member.data, naming).map(([framework, printed]) => `{${JSON.stringify(framework)}, ${JSON.stringify(printed)}}`);
  if (renames.length) fields.push(`.roles = {${renames.join(', ')}}`);
  return fields.length ? [`${naming.frameworkName('Settings')}{${fields.join(', ')}}`] : [];
}

/**
 * Where a scope's names are: locals of the system function, or data members of an assembly class. Hosts are
 * `platform.host("…")` at the top and host-role parameters in a class.
 */
function wiringScope(unit, { naming }) {
  // The assembly definition whose class this is; undefined for the system's wiring.
  const scope = unit.kind === 'assembly-class' ? unit.target.id : undefined;
  const hostPieces = name => (scope === undefined
    ? ['platform.host("', elementLink(name, { kind: 'host', id: name }), '")'] : [naming.hostRoleName(scope, name)]);
  const occurrence = (kind, id) => [elementLink(naming.occurrenceName(scope, id), scope === undefined ? { kind, id } : { kind, id, scope })];
  /** One end of a binding: the output it sends from, or the input port it is bound to. */
  const end = (bound, direction) => {
    if (bound.kind === 'instance') {
      if (direction === 'output') {
        return [...occurrence('instance', bound.member), '.',
          elementLink(naming.outputName(bound.type, bound.port), portTarget('output', bound.type, bound.port))];
      }
      // A Watch's input is a data member that holds the Watch's own input port; any other input is a handler.
      const watched = naming.watchInput(bound.type, bound.port);
      if (watched) return [...occurrence('instance', bound.member), '.', elementLink(watched, portTarget('input', bound.type, bound.port))];
      return ['port(', ...occurrence('instance', bound.member), `, &${naming.typeName(bound.type)}::`,
        elementLink(naming.inputName(bound.type, bound.port), portTarget('input', bound.type, bound.port)), ')'];
    }
    if (bound.kind === 'assembly') {
      return [...occurrence('assembly', bound.member), `.${naming.boundaryName(bound.definition, bound.port)}`];
    }
    return [`${naming.occurrenceName(scope, bound.member)}.${naming.local.memberName(bound.port)}`];
  };
  const connectorClass = member => (member.data.concept ? frameworkLink(naming, member.data.concept)
    : [elementLink(naming.connectorTypeName(member.data.type), { kind: 'connector-type', id: member.data.type })]);
  // An occurrence no binding of the scope names is still created, and C++ is told that its name goes unused.
  const bound = new Set(unit.members.filter(member => member.kind === 'binding')
    .flatMap(({ data }) => [data.from, data.to, data.endpoint].filter(Boolean).map(end => end.member).concat(data.connector ?? [])));
  const local = member => (bound.has(created(member)) ? 'auto& ' : '[[maybe_unused]] auto& ');
  return { naming, scope, hostPieces, occurrence, end, connectorClass, local };
}

/** The host-role arguments of an assembly's creation, in the order its definition takes them, each named in a comment. */
const hostArguments = (member, at) => member.data.hosts.flatMap(({ role, host }, index) => [index ? ', ' : '',
  `/* ${at.naming.hostRoleName(member.data.definition, role)} */ `, ...at.hostPieces(host)]);

const typeLink = (member, at) => elementLink(at.naming.typeName(member.data.type), { kind: 'type', id: member.data.type });
const assemblyLink = (member, at) => elementLink(at.naming.assemblyName(member.data.definition),
  { kind: 'assembly-definition', id: member.data.definition });
const created = member => member.data.instance ?? member.data.assembly ?? member.data.connector;
// A positional argument with the framework parameter it fills named before it in a comment: `named("queue", 16)`.
const named = (parameter, literal) => `/* ${parameter} */ ${literal}`;
const queueArgument = member => (member.data.queue === undefined ? '' : named('queue', member.data.queue));

/** A creation in the system function: a reference to what the host runs or the platform makes. */
const systemCreations = {
  component: (member, at) => [at.local(member), ...at.occurrence('instance', member.data.instance), ' = ',
    ...at.hostPieces(member.data.host ?? member.data.hostRole), '.run<', typeLink(member, at), `>(${queueArgument(member)});`],
  assembly: (member, at) => [at.local(member), ...at.occurrence('assembly', member.data.assembly), ' = platform.make<',
    assemblyLink(member, at), '>(', ...hostArguments(member, at), ');'],
  connector: (member, at) => [at.local(member), ...at.occurrence('connector', member.data.connector), ' = platform.make<',
    ...at.connectorClass(member), '>(', ...settingsPieces(member, at.naming), ');'],
};

/** A creation in an assembly class: how its constructor initializes the member, and how the member is declared. */
const classCreations = {
  component: (member, at) => ({
    init: [`(${at.naming.hostRoleName(at.scope, member.data.hostRole ?? member.data.host)}.run<`, typeLink(member, at),
      `>(${queueArgument(member)}))`],
    type: [typeLink(member, at), '&'],
  }),
  assembly: (member, at) => ({ init: ['(', ...hostArguments(member, at), ')'], type: [assemblyLink(member, at)] }),
  connector: (member, at) => ({ init: ['(', ...settingsPieces(member, at.naming), ')'], type: at.connectorClass(member) }),
};

const bindingPrinters = {
  line: (member, at) => {
    const { from, to, concept, delayMs, weight } = member.data;
    const connection = [...(delayMs ? [`.delay_ms = ${delayMs}`] : []), ...(weight === undefined ? [] : [`.weight = ${weight}`])];
    return [...at.end(from, 'output'), '.connect<', ...frameworkLink(at.naming, concept), '>(', ...at.end(to, 'input'),
      ...(connection.length ? [`, {${connection.join(', ')}}`] : []), ');'];
  },
  attachment: (member, at) => {
    const { connector, direction, endpoint, match, event } = member.data;
    const roleTarget = member.refs.find(ref => ref.kind === 'role');
    return [...at.occurrence('connector', connector), '.role("', elementLink(at.naming.targetName(roleTarget), roleTarget), '").attach(',
      ...at.end(endpoint, direction === 'input' ? 'output' : 'input'),
      ...(match === undefined ? [] : [`, ${named('match', JSON.stringify(match))}`]),
      ...(event === undefined ? [] : [', typeid(', eventTypeLink(at.naming, event), ')']), ');'];
  },
};

function printWiring(out, unit, options) {
  const at = wiringScope(unit, options);
  const { opening, carriersOf } = wiringComments(out, unit, 1);
  out.line(0, ['void build_system(', ...frameworkLink(options.naming, 'platform'), '& platform) {'], { member: unit.id });
  opening();
  const blocks = [membersOfKind(unit, 'creation'), membersOfKind(unit, 'binding')].filter(block => block.length);
  blocks.forEach((block, index) => {
    if (index) out.blank();
    for (const member of block) {
      carriersOf(member);
      const printLine = member.kind === 'creation' ? systemCreations[member.data.of] : bindingPrinters[member.data.via];
      out.line(1, printLine(member, at), { member: member.id, origin: member.origin, marked: true, note: lifecycleNote(member) });
    }
  });
  out.line(0, ['}'], { member: unit.id });
}

/**
 * An assembly definition: its constructor takes its host roles, initializes each member in its initializer list and
 * binds them in its body; the members and the boundary ports are data members.
 */
function printAssemblyClass(out, unit, options) {
  const at = wiringScope(unit, options);
  const { naming } = options;
  const definitionId = unit.target.id;
  const className = naming.assemblyName(definitionId);
  const creations = membersOfKind(unit, 'creation');
  const bindings = membersOfKind(unit, 'binding');
  const { opening, carriersOf } = wiringComments(out, unit, 2);
  classHead(out, className, unit, naming);
  publicLine(out, unit);
  const roles = unit.data.hostRoles.flatMap((role, index) => [index ? ', ' : '', ...frameworkLink(naming, 'host'),
    `& ${naming.hostRoleName(definitionId, role)}`]);
  const body = bindings.length > 0 || membersOfKind(unit, 'comment').length > 0;
  const opens = body ? ' {' : ' {}';
  const explicit = unit.data.hostRoles.length === 1 ? 'explicit ' : '';
  out.line(1, [`${explicit}${className}(`, ...roles, ')', ...(creations.length ? [] : [opens])], { member: unit.id });
  creations.forEach((member, index) => {
    const name = naming.occurrenceName(definitionId, created(member));
    const last = index === creations.length - 1;
    out.line(2, [index ? '  ' : ': ', name, ...classCreations[member.data.of](member, at).init, last ? opens : ','],
      { member: member.id, origin: member.origin, note: lifecycleNote(member) });
  });
  if (body) {
    opening();
    for (const member of bindings) {
      carriersOf(member);
      out.line(2, bindingPrinters[member.data.via](member, at), { member: member.id, origin: member.origin, marked: true });
    }
    out.line(1, ['}'], { member: unit.id });
  }
  if (creations.length) out.blank();
  for (const member of creations) {
    const { type } = classCreations[member.data.of](member, at);
    out.line(1, [...type, ` ${naming.occurrenceName(definitionId, created(member))};`],
      { member: member.id, origin: member.origin, marked: true });
  }
  const boundary = [
    ...unit.data.inputs.map(port => [port, [...frameworkLink(naming, 'input-port'),
      ` ${naming.boundaryName(definitionId, port.port)} = `, ...at.end(port.to, 'input'), ';']]),
    ...unit.data.outputs.map(port => [port, [...frameworkLink(naming, 'output-port'),
      `<${naming.eventName(port.event)}>& ${naming.boundaryName(definitionId, port.port)} = `, ...at.end(port.from, 'output'), ';']]),
  ];
  if (boundary.length) out.blank();
  for (const [port, pieces] of boundary) out.line(1, pieces, { member: unit.id, part: port.id });
  closeClass(out, unit);
}

/**
 * A customized connector type: its constructor composes its elements in pipeline order with the type's values, passes
 * on an instance's settings, and offers each role with its direction and, for a reply role, its phase.
 */
function printConnectorClass(out, unit, { naming }) {
  const link = concept => frameworkLink(naming, concept);
  const name = naming.connectorTypeName(unit.target.id);
  classHead(out, name, unit, naming);
  publicLine(out, unit);
  out.line(1, [`explicit ${name}(const ${naming.frameworkName('Settings')}& settings = {})`], { member: unit.id });
  out.line(2, [': ', ...link(unit.base.concept), '({'], { member: unit.id });
  for (const member of membersOfKind(unit, 'compose')) {
    const values = designated(member.data.parameters, parameterFields[member.data.element] ?? [], naming);
    out.line(3, [`.${member.data.slot} = `, ...link(member.data.concept), values.length ? `({${values.join(', ')}}),` : '(),'],
      { member: member.id, origin: member.origin, marked: true });
  }
  out.line(2, ['}, settings) {'], { member: unit.id });
  for (const member of membersOfKind(unit, 'role')) {
    const { role, direction, phase } = member.data;
    const where = [`${naming.frameworkName('Direction')}::${direction}`,
      ...(phase === 'request' ? [] : [`${naming.frameworkName('Phase')}::${phase}`])].join(', ');
    out.line(2, [`offers(${JSON.stringify(naming.roleName(role, unit.target.id))}, ${where});`],
      { member: member.id, origin: member.origin, marked: true });
  }
  out.line(1, ['}'], { member: unit.id });
  closeClass(out, unit);
}

/**
 * An inline routing policy: a stub of the framework's policy interface whose `choose` states the policy's steps and
 * its updates on choosing, and whose `settled` (only when it has any) its updates when a receiver is done.
 */
function printPolicyClass(out, unit, { naming }) {
  const input = frameworkLink(naming, 'input-port');
  const { telemetry, choose, settled } = unit.data;
  classHead(out, naming.targetName(unit.target), unit, naming);
  publicLine(out, unit);
  const at = { member: unit.id };
  if (telemetry) out.line(1, [`// ${telemetry}`], at);
  out.line(1, ['const ', ...input, '* choose(const std::vector<const ', ...input, '*>& /*receivers*/, '
    + `const ${naming.frameworkName('Event')}& /*item*/) override {`], at);
  for (const step of choose) out.line(2, [`// ${step}`], at);
  out.line(2, ['return nullptr;'], at);
  out.line(1, ['}'], at);
  if (settled.length) {
    out.blank();
    out.line(1, ['void settled(const ', ...input, '* /*receiver*/) override {'], at);
    for (const step of settled) out.line(2, [`// ${step}`], at);
    out.line(1, ['}'], at);
  }
  closeClass(out, unit);
}

/**
 * An event type of the hierarchy: a struct that derives from each of its parents, virtually, so that a type with
 * several parents holds one of each ancestor (a diamond shares its top), and a guard tests it with `dynamic_cast`. A
 * root derives from the framework's `Event`, the facts every item carries. C++ cannot read a struct's bases at run
 * time, so the declaration also states them to the framework (`declare_event`), for a Join to find the type every
 * branch is, in a constant named after the type (`FailedDeclared`), numbered where a design name already takes it.
 */
function printEventType(out, unit, { naming }) {
  const bases = unit.data.parents.length ? unit.data.parents : [null];
  const pieces = bases.flatMap((parent, index) => [index ? ', ' : '', 'virtual ',
    parent === null ? naming.frameworkName('Event') : eventTypeLink(naming, parent)]);
  const name = naming.eventName(unit.target.id);
  out.line(0, [`struct ${name} : `, ...pieces, ' {};'], { member: unit.id, marked: true });
  const parents = unit.data.parents.flatMap(parent => [', ', eventTypeLink(naming, parent)]);
  out.line(0, [`inline const bool ${naming.declarationName(unit.target.id)} = ${naming.frameworkName('declare_event')}<${name}`, ...parents, '>();'],
    { member: unit.id });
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
 * Prints one unit as C++.
 * @param {import('../code-model.mjs').Unit} unit
 * @param {{ naming: ReturnType<import('./naming.mjs').designNames> }} options `naming` is the design's C++ naming
 *   table, which names every class of the design and of the framework.
 * @returns {import('./line-writer.mjs').Printed}
 */
export function printCpp(unit, { naming }) {
  const printUnitKind = unitPrinters[unit.kind];
  if (!printUnitKind) throw new Error(`The C++ printer has no form for a ${unit.kind} unit.`);
  const out = lineWriter({ indent: '    ', comment: text => `// ${text}`, origin: unit.origin });
  printUnitKind(out, unit, { naming });
  return out.printed();
}
