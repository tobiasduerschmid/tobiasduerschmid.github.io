// Names from the design adapted to each language's naming convention. One rule for every language: a name that
// is a keyword gets a trailing `_`, and a name that collides with an earlier one in the same scope gets `2`, `3`, …
// in declaration order. `designNames` applies the rule once for a whole design: module-level names (component
// classes, state enums, event types, assembly, connector and policy classes) share one scope, and each class's
// members share another. A framework class never renames a design name: where a design name takes a framework class's
// name, the design's code refers to that framework class through the framework's namespace, `studio`.
import { frameworkClassNames } from '../code-framework.mjs';
import { parseCodeTarget } from '../code-targets.mjs';

/** Words of an identifier: camel humps, runs of capitals, and digits kept with the word before them. */
const words = id => String(id ?? '').match(/[A-Z]+(?![a-z])\d*|[A-Z]?[a-z]+\d*|\d+/g) ?? [];
const capitalized = word => `${word[0].toUpperCase()}${word.slice(1)}`;

const pascalCase = id => words(id).map(capitalized).join('');
const snakeCase = id => words(id).map(word => word.toLowerCase()).join('_');
const upperSnakeCase = id => words(id).map(word => word.toUpperCase()).join('_');

const pythonKeywords = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
  'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
  'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']);

// TypeScript: the reserved words of strict-mode JavaScript (class bodies and modules are strict), the names strict
// mode forbids as bindings, `constructor` (a field of that name is no field), and the global values an enum member or
// a local must not take.
const typescriptKeywords = new Set(['arguments', 'await', 'break', 'case', 'catch', 'class', 'const', 'constructor',
  'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'eval', 'export', 'extends', 'false', 'finally',
  'for', 'function', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'package',
  'private', 'protected', 'public', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof',
  'var', 'void', 'while', 'with', 'yield', 'undefined', 'NaN', 'Infinity']);

// Java: the reserved keywords, the literals, and the restricted identifiers that cannot name a type or a local.
const javaKeywords = new Set(['_', 'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class',
  'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'false', 'final', 'finally', 'float', 'for',
  'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'null', 'package',
  'permits', 'private', 'protected', 'public', 'record', 'return', 'sealed', 'short', 'static', 'strictfp', 'super',
  'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'true', 'try', 'var', 'void', 'volatile', 'while',
  'yield']);

// C++: the keywords and alternative tokens of C++20; `std` (a member or local of that name would hide the standard
// namespace the design's code names); and the macros in lower case that the standard headers the framework includes
// define, on libc++ and libstdc++ alike, since a name could expand into one. Types and constants never take a macro's
// all-capitals form (`INFINITY`, `ERANGE`, `BUFSIZ`): C++ writes them with one capital per word (`cppPascalCase`).
const cppKeywords = new Set(['alignas', 'alignof', 'and', 'and_eq', 'asm', 'auto', 'bitand', 'bitor', 'bool', 'break',
  'case', 'catch', 'char', 'char8_t', 'char16_t', 'char32_t', 'class', 'compl', 'concept', 'const', 'consteval',
  'constexpr', 'constinit', 'const_cast', 'continue', 'co_await', 'co_return', 'co_yield', 'decltype', 'default',
  'delete', 'do', 'double', 'dynamic_cast', 'else', 'enum', 'explicit', 'export', 'extern', 'false', 'float', 'for',
  'friend', 'goto', 'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept', 'not', 'not_eq', 'nullptr',
  'operator', 'or', 'or_eq', 'private', 'protected', 'public', 'register', 'reinterpret_cast', 'requires', 'return',
  'short', 'signed', 'sizeof', 'static', 'static_assert', 'static_cast', 'struct', 'switch', 'template', 'this',
  'thread_local', 'throw', 'true', 'try', 'typedef', 'typeid', 'typename', 'union', 'unsigned', 'using', 'virtual',
  'void', 'volatile', 'wchar_t', 'while', 'xor', 'xor_eq', 'std',
  'alloca', 'assert', 'clearerr_unlocked', 'errno', 'feof_unlocked', 'ferror_unlocked', 'fileno_unlocked', 'fropen',
  'fwopen', 'getc_unlocked', 'getchar_unlocked', 'howmany', 'htonl', 'htonll', 'htons', 'major', 'makedev',
  'math_errhandling', 'minor', 'ntohl', 'ntohll', 'ntohs', 'offsetof', 'pthread_cleanup_pop', 'pthread_cleanup_push',
  'putc_unlocked', 'putchar_unlocked', 'ru_first', 'ru_last', 'sa_handler', 'sa_sigaction', 'setjmp', 'sigmask',
  'stderr', 'stdin', 'stdout', 'sv_onstack', 'va_arg', 'va_copy', 'va_end', 'va_start', 'w_coredump', 'w_retcode',
  'w_stopsig', 'w_stopval', 'w_termsig']);
const cppPascalCase = id => words(id).map(word => capitalized(word.toLowerCase())).join('');

const conventions = {
  python: {
    // How the design's code names a framework class that a design name takes.
    qualifier: 'studio.',
    keywords: pythonKeywords,
    typeName: pascalCase,
    memberName: snakeCase,
    handlerName: portId => `on_${snakeCase(portId)}`,
    constantName: upperSnakeCase,
    stateEnumName: className => `${className}State`,
    // A class's file: a module named in snake case.
    fileName: className => `${snakeCase(className)}.py`,
  },
  typescript: {
    // How the design's code names a framework class that a design name takes.
    qualifier: 'studio.',
    keywords: typescriptKeywords,
    typeName: pascalCase,
    memberName: id => words(id).map((word, index) => (index ? capitalized(word) : word.toLowerCase())).join(''),
    handlerName: portId => `on${pascalCase(portId)}`,
    constantName: pascalCase,
    stateEnumName: className => `${className}State`,
    // A class's file: a module named in kebab case.
    fileName: className => `${words(className).map(word => word.toLowerCase()).join('-')}.ts`,
  },
  java: {
    // How the design's code names a framework class that a design name takes.
    qualifier: 'studio.',
    keywords: javaKeywords,
    typeName: pascalCase,
    memberName: id => words(id).map((word, index) => (index ? capitalized(word.toLowerCase()) : word.toLowerCase())).join(''),
    handlerName: portId => `on${pascalCase(portId)}`,
    constantName: upperSnakeCase,
    stateEnumName: className => `${className}State`,
    // A class's file: one public class per file, named as the class.
    fileName: className => `${className}.java`,
    // An input port is bound as its `Input` field, named like the port; its method is `on<Port>`.
    inputIsField: true,
  },
  cpp: {
    // How the design's code names a framework class that a design name takes.
    qualifier: 'studio::',
    keywords: cppKeywords,
    typeName: cppPascalCase,
    memberName: snakeCase,
    handlerName: portId => `on_${snakeCase(portId)}`,
    constantName: cppPascalCase,
    stateEnumName: className => `${className}State`,
    // A class's file: a header named in snake case.
    fileName: className => `${snakeCase(className)}.hpp`,
    // The constant that states an event type of the hierarchy to the framework, beside its struct (`declare_event`).
    declarationName: eventName => `${eventName}Declared`,
  },
};

/**
 * The file a class of the given name lives in, after the language's convention, such as `ping_echo_watchdog.py` or
 * `PingEchoWatchdog.java`.
 * @param {string} language A language id of `codeLanguages`.
 * @param {string} className The class name as the code prints it.
 */
export const codeFileName = (language, className) => conventions[language].fileName(className);

/**
 * Makes each name of one scope distinct, keeping the first of equal names and numbering the later ones.
 * @param {string[]} scopeNames Names in declaration order.
 * @returns {string[]} The names to print, in the same order.
 */
export function unique(scopeNames) {
  const used = new Set();
  return scopeNames.map(name => {
    let candidate = name;
    for (let suffix = 2; used.has(candidate); suffix += 1) candidate = `${name}${suffix}`;
    used.add(candidate);
    return candidate;
  });
}

/**
 * The naming functions of a language. Each turns a design id into a legal identifier of that language.
 * @param {string} language A language id of `codeLanguages`.
 * @returns {{ typeName: (id: string) => string, memberName: (id: string) => string,
 *   handlerName: (portId: string) => string, constantName: (id: string) => string,
 *   unique: (scopeNames: string[]) => string[] }}
 */
export function names(language) {
  const convention = conventions[language];
  const legal = name => {
    const word = /^[A-Za-z_]/.test(name) ? name : `_${name}`;
    return convention.keywords.has(word) ? `${word}_` : word;
  };
  return {
    typeName: id => legal(convention.typeName(id)),
    memberName: id => legal(convention.memberName(id)),
    handlerName: portId => legal(convention.handlerName(portId)),
    constantName: id => legal(convention.constantName(id)),
    unique,
  };
}

const membersOfKind = (unit, kind) => unit.members.filter(member => member.kind === kind);
const componentClasses = codeModel => codeModel.units.filter(unit => unit.kind === 'component-class');

/** The event type of a handler whose input port is not declared, so it has no event of its own. */
export const placeholderEvent = 'Event';

/** Every event type the design's ports carry, in order of first mention; a missing event is the placeholder. */
function eventsOf(units) {
  const ports = units.flatMap(unit => unit.members.filter(member => ['output', 'input', 'handler', 'watch', 'periodic'].includes(member.kind)
    || (member.kind === 'comment' && member.data.unhandled)));
  return [...new Set(ports.map(member => member.data.event ?? placeholderEvent))];
}

/**
 * The member names of one class: outputs and the method of each handled input in one scope after the framework's
 * reserved members; every handler of an input is a branch of that input's one method. Where an input is bound as a
 * field (Java), the fields share a scope: the outputs, then one field per handled input, named like its port.
 */
function classScope(unit, naming, reservedMembers) {
  const outputs = membersOfKind(unit, 'output');
  const inputs = membersOfKind(unit, 'input');
  const states = membersOfKind(unit, 'state');
  const outputNames = outputs.map(member => naming.memberName(member.data.port));
  const scoped = naming.unique([...reservedMembers, ...outputNames,
    ...inputs.map(member => naming.handlerName(member.data.input))]).slice(reservedMembers.length);
  const fields = naming.unique([...reservedMembers, ...outputNames, ...inputs.map(member => naming.memberName(member.data.input))])
    .slice(reservedMembers.length + outputs.length);
  const constants = naming.unique(states.map(member => naming.constantName(member.data.state)));
  const methodOf = new Map(inputs.map((member, index) => [member.data.input, scoped[outputs.length + index]]));
  // A Watch's input is an attribute that holds the Watch's own input port, named like its port beside the rest.
  const watch = membersOfKind(unit, 'watch')[0];
  const watchField = watch && naming.unique([...reservedMembers, ...scoped, naming.memberName(watch.data.input)]).at(-1);
  return {
    watchInputs: new Map(watch ? [[watch.data.input, watchField]] : []),
    outputs: new Map(outputs.map((member, index) => [member.data.port, scoped[index]])),
    handlers: new Map(membersOfKind(unit, 'handler').map(member => [member.target.id, methodOf.get(member.data.input)])),
    methodOf,
    fieldOf: new Map(inputs.map((member, index) => [member.data.input, fields[index]])),
    constants: new Map(states.map((member, index) => [member.data.state, constants[index]])),
  };
}

/** The occurrence a creation member creates: a component, an assembly or a connector instance. */
const createdId = member => member.data.instance ?? member.data.assembly ?? member.data.connector;

/**
 * Names a draft's bindings or an assembly's boundary ports use that the scope does not declare; they get names of
 * their own after the occurrences.
 */
function unknownEnds(unit) {
  const ends = membersOfKind(unit, 'binding').flatMap(member => [member.data.from, member.data.to, member.data.endpoint]);
  const boundary = unit.kind === 'assembly-class' ? [...unit.data.inputs.map(port => port.to), ...unit.data.outputs.map(port => port.from)] : [];
  return [...new Set([...ends, ...boundary].filter(end => end?.kind === 'unknown').map(end => end.member))];
}

/**
 * The names of each wiring scope: `''` for the system's wiring and the definition id for an assembly class. In an
 * assembly class, occurrences are attributes beside the framework's reserved members and the boundary ports; in the
 * system's wiring they are locals beside the idiom's reserved locals. A name a draft's binding uses that the scope
 * does not declare is named like an occurrence, so it never prints as the name of a real one.
 */
function wiringScopes(codeModel, naming, { member: reservedMembers, wiring: reservedLocals }) {
  const scopes = new Map();
  for (const unit of codeModel.units.filter(item => item.kind === 'wiring' || item.kind === 'assembly-class')) {
    const isClass = unit.kind === 'assembly-class';
    const reserved = isClass ? reservedMembers : reservedLocals;
    const boundary = isClass ? [...unit.data.inputs, ...unit.data.outputs].map(port => port.port) : [];
    const occurrences = [...membersOfKind(unit, 'creation').map(createdId), ...unknownEnds(unit)];
    const scoped = naming.unique([...reserved, ...[...boundary, ...occurrences].map(naming.memberName)]).slice(reserved.length);
    const roles = isClass ? unit.data.hostRoles : [];
    const roleNames = naming.unique(['self', ...roles.map(naming.memberName)]).slice(1);
    scopes.set(isClass ? unit.target.id : '', {
      boundary: new Map(boundary.map((port, index) => [port, scoped[index]])),
      occurrences: new Map(occurrences.map((id, index) => [id, scoped[boundary.length + index]])),
      hostRoles: new Map(roles.map((role, index) => [role, roleNames[index]])),
    });
  }
  return scopes;
}

/**
 * Library connector types the design's code names by their own name: the customized ones, each a class of its own,
 * and any type a creation names that the code model has no catalog concept for.
 */
function ownConnectorTypes(codeModel) {
  const classes = codeModel.units.filter(unit => unit.kind === 'connector-class').map(unit => unit.target.id);
  const creations = codeModel.units.flatMap(unit => membersOfKind(unit, 'creation'));
  return [...new Set([...classes, ...creations.filter(member => member.data.of === 'connector' && !member.data.concept)
    .map(member => member.data.type)])];
}

/**
 * The role names of each connector type: unique beside the public members of the framework's connector class, so
 * that a role attribute never shadows one of them.
 */
function roleScopes(codeModel, naming, reservedConnector) {
  return new Map((codeModel.connectorTypes ?? []).map(type => {
    const scoped = naming.unique([...reservedConnector, ...type.roles.map(role => naming.memberName(role.id))])
      .slice(reservedConnector.length);
    return [type.id, new Map(type.roles.map((role, index) => [role.id, scoped[index]]))];
  }));
}

/**
 * The naming table of one design in one language, built once from its code model.
 * @param {string} language
 * @param {{ units: import('../code-model.mjs').Unit[] }} codeModel
 * @param {{ module?: string[], hierarchy?: string[], member?: string[], wiring?: string[], connector?: string[] }} reserved
 *   Names the language and the framework's members already use: at module level, the language's own (such as Python's
 *   `Enum`, never a framework class), and those reserved only in a design that declares event types (`hierarchy`,
 *   such as Python's `Exception`), so that a design without a hierarchy keeps the names it always had; inside every
 *   component and assembly class (such as `after`); among the locals of the system's wiring (such as `platform`); and
 *   as public members of the framework's connector class, beside a connector's roles (such as `offer`).
 * @returns {{ typeName: (typeId: string) => string, eventName: (event: string) => string,
 *   stateEnumName: (typeId: string) => string, declarationName: (event: string) => string|undefined, outputName: (typeId: string, port: string) => string,
 *   handlerName: (handlerId: string) => string, handlerFor: (typeId: string, input: string) => string|null,
 *   inputField: (typeId: string, input: string) => string|null,
 *   constantName: (typeId: string, state: string) => string, targetName: (target: object) => string|null,
 *   assemblyName: (definitionId: string) => string, connectorTypeName: (typeId: string) => string,
 *   occurrenceName: (scope: string|undefined, id: string) => string,
 *   boundaryName: (definitionId: string, port: string) => string,
 *   hostRoleName: (definitionId: string, role: string) => string,
 *   roleName: (role: string, typeId?: string) => string,
 *   inputName: (typeId: string, input: string) => string, watchInput: (typeId: string, input: string) => string|null,
 *   frameworkClass: (concept: string) => { qualifier: string, name: string },
 *   frameworkName: (className: string) => string, local: ReturnType<typeof names> }}
 */
export function designNames(language, codeModel, { module: alwaysReserved = [], hierarchy: reservedInHierarchy = [],
  member: reservedMembers = [], wiring: reservedLocals = [], connector: reservedConnector = [] } = {}) {
  const naming = names(language);
  const classes = componentClasses(codeModel);
  const typeIds = classes.map(unit => unit.target.id);
  const stateful = classes.filter(unit => membersOfKind(unit, 'state').length);
  // The event types of the hierarchy that no port carries follow, so that declaring one renames no earlier name.
  const declaredEvents = codeModel.units.filter(unit => unit.kind === 'event-type').map(unit => unit.target.id);
  const reservedModule = [...alwaysReserved, ...(declaredEvents.length ? reservedInHierarchy : [])];
  const portEvents = eventsOf(classes);
  const events = [...portEvents, ...declaredEvents.filter(event => !portEvents.includes(event))];
  const classNames = typeIds.map(naming.typeName);
  const proposedEnums = stateful.map(unit => naming.typeName(conventions[language].stateEnumName(
    classNames[typeIds.indexOf(unit.target.id)])));
  const assemblyIds = codeModel.units.filter(unit => unit.kind === 'assembly-class').map(unit => unit.target.id);
  const connectorTypeIds = ownConnectorTypes(codeModel);
  const policyUnits = codeModel.units.filter(unit => unit.kind === 'policy-class');
  // Assembly classes, connector types and policies come last, so that adding wiring renames none of the earlier names.
  const moduleNames = naming.unique([...reservedModule, ...classNames, ...proposedEnums, ...events.map(naming.typeName),
    ...[...assemblyIds, ...connectorTypeIds].map(naming.typeName), ...policyUnits.map(unit => naming.typeName(unit.name))])
    .slice(reservedModule.length);
  const designModuleNames = new Set(moduleNames);
  const wiringStart = typeIds.length + stateful.length + events.length;
  const assemblyNames = new Map(assemblyIds.map((id, index) => [id, moduleNames[wiringStart + index]]));
  const connectorTypeNames = new Map(connectorTypeIds.map((id, index) => [id, moduleNames[wiringStart + assemblyIds.length + index]]));
  const policyStart = wiringStart + assemblyIds.length + connectorTypeIds.length;
  const policyNames = new Map(policyUnits.map((unit, index) => [unit.target.id, moduleNames[policyStart + index]]));
  const wiring = wiringScopes(codeModel, naming, { member: reservedMembers, wiring: reservedLocals });
  const typeNames = new Map(typeIds.map((id, index) => [id, moduleNames[index]]));
  const enumNames = new Map(stateful.map((unit, index) => [unit.target.id, moduleNames[typeIds.length + index]]));
  const eventNames = new Map(events.map((event, index) => [event, moduleNames[typeIds.length + stateful.length + index]]));
  // Each declaration's name comes after every other module-level name, so it renames none of them.
  const { declarationName } = conventions[language];
  const proposedDeclarations = declarationName ? declaredEvents.map(event => declarationName(eventNames.get(event))) : [];
  const declarationNames = new Map(naming.unique([...reservedModule, ...moduleNames, ...proposedDeclarations])
    .slice(reservedModule.length + moduleNames.length).map((name, index) => [declaredEvents[index], name]));
  const scopes = new Map(classes.map(unit => [unit.target.id, classScope(unit, naming, reservedMembers)]));
  const roles = roleScopes(codeModel, naming, reservedConnector);
  const table = {
    typeName: typeId => typeNames.get(typeId) ?? naming.typeName(typeId),
    eventName: event => eventNames.get(event ?? placeholderEvent) ?? naming.typeName(event ?? placeholderEvent),
    stateEnumName: typeId => enumNames.get(typeId),
    /** The constant that declares an event type of the hierarchy, where the language has one (C++); else undefined. */
    declarationName: event => declarationNames.get(event),
    outputName: (typeId, port) => scopes.get(typeId)?.outputs.get(port) ?? naming.memberName(port),
    handlerName: handlerId => scopes.get(parseCodeTarget({ kind: 'handler', id: handlerId })?.type)?.handlers.get(handlerId),
    /** The method an input port is bound to, which tries its handlers; null when no handler handles the input. */
    handlerFor: (typeId, input) => scopes.get(typeId)?.methodOf.get(input) ?? null,
    /** The field that binds a handled input port, where the language binds a port as a field (Java); else null. */
    inputField: (typeId, input) => (conventions[language].inputIsField ? scopes.get(typeId)?.fieldOf.get(input) ?? null : null),
    constantName: (typeId, state) => scopes.get(typeId)?.constants.get(state),
    assemblyName: definitionId => assemblyNames.get(definitionId) ?? naming.typeName(definitionId),
    connectorTypeName: typeId => connectorTypeNames.get(typeId) ?? naming.typeName(typeId),
    /** An occurrence's variable or attribute in its scope: `undefined` for the system, else the definition id. */
    occurrenceName: (scope, id) => wiring.get(scope ?? '')?.occurrences.get(id) ?? naming.memberName(id),
    boundaryName: (definitionId, port) => wiring.get(definitionId)?.boundary.get(port) ?? naming.memberName(port),
    hostRoleName: (definitionId, role) => wiring.get(definitionId)?.hostRoles.get(role) ?? naming.memberName(role),
    /** A role of a connector type as an attribute of its connector; without a type, the role id converted. */
    roleName: (role, typeId) => roles.get(typeId)?.get(role) ?? naming.memberName(role),
    /**
     * What the wiring binds an input port as: its `Input` field where the language binds fields (Java), else its one
     * method; the port's own name when no handler handles it.
     */
    inputName: (typeId, input) => table.inputField(typeId, input) ?? table.handlerFor(typeId, input)
      ?? table.watchInput(typeId, input) ?? naming.memberName(input),
    /** The attribute that holds a watchdog's Watch input, which takes in echoes or heartbeats itself; else null. */
    watchInput: (typeId, input) => scopes.get(typeId)?.watchInputs.get(input) ?? null,
    /** A framework class as the design's code names it: qualified only where a design name takes its name. */
    frameworkName: className => (designModuleNames.has(className) ? `${conventions[language].qualifier}${className}` : className),
    /** A framework concept's class, with the qualifier the design's code writes before it (empty, mostly). */
    frameworkClass: concept => {
      const name = frameworkClassNames[concept];
      return { qualifier: designModuleNames.has(name) ? conventions[language].qualifier : '', name };
    },
    local: naming,
  };
  const occurrence = target => table.occurrenceName(target.scope, target.id);
  const byWiringKind = {
    instance: occurrence,
    assembly: occurrence,
    connector: occurrence,
    host: target => target.id,
    role: target => {
      const dot = target.id.lastIndexOf('.');
      return table.roleName(target.id.slice(dot + 1), target.id.slice(0, dot));
    },
    'assembly-definition': target => table.assemblyName(target.id),
    'connector-type': target => table.connectorTypeName(target.id),
    'event-type': target => table.eventName(target.id),
    /** A routing attachment is named by the class of its inline policy; a built-in one has no name of the design. */
    route: target => policyNames.get(target.id) ?? null,
  };
  const byKind = {
    type: parts => table.typeName(parts.type),
    input: parts => table.inputName(parts.type, parts.port),
    output: parts => table.outputName(parts.type, parts.port),
    handler: (parts, target) => table.handlerName(target.id),
    state: parts => table.constantName(parts.type, parts.state),
  };
  table.targetName = target => {
    if (Object.hasOwn(byWiringKind, target.kind)) return byWiringKind[target.kind](target);
    const parts = parseCodeTarget(target);
    return parts && byKind[target.kind] ? byKind[target.kind](parts, target) ?? null : null;
  };
  return table;
}
